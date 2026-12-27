"""Sharp photos and heights along every mission's path.

Usage: python pipeline/build_sites.py [site ...]   then   python pipeline/build_sites.py join
Set ONLY=heights or ONLY=photos to do half of a site again and keep the rest.
Photos come from the map tiles NASA's Mars Trek shows at each site, which share our tile grid, and heights from
its 1 m height maps. Everything fetched is kept in data/sites, so that a stopped run goes on where it was.
"""
import io
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache

import rasterio
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree

from common import *
from grid import Grid, packed_heights, sample_planet

CACHE = ROOT / "data" / "sites"
DATA = ROOT / "src" / "missions" / "data"
TREK = "https://trek.nasa.gov/tiles/Mars/EQ/{}/1.0.0/default/default028mm/{}/{}/{}.png"
DEM = "https://trek.nasa.gov/mars/trekarcgis/rest/services/{}/ImageServer/exportImage?"
# Fetched once by mars-data/scripts/get_heights.sh. The west of Jezero comes from pipeline/get_jezero_west.py.
FILES = ROOT.parent / "mars-data" / "heights"
M = np.pi / 180 * 3396190
PX, TOP, FINE = 512, 15, 16
GRAY = [(8, 10, 8), (11, 11, 9), (12, 12, 10)]
DETAIL = [(13, 14, 11), (15, 15, 12), (16, 16, 13)]
HEIGHTS = [(7, 10, 7), (11, 13, 10), (14, 15, 12), (16, 16, 13)]
ONLY = os.environ.get("ONLY")
NEAR, REACH = 210, 330                                   # metres from the path: full sharp photo, and none
MEAN, SPREAD, GRAYMEAN, DETAILMEAN = .57, .122, .56, .5709 * .8

# photo: sharp layer and its deepest level. wide: the softer photo round it. dems: heights, best last.
SITES = {
    "curiosity": dict(photo=("curiosity_hirise_mosaic", 16), wide=("Gale_CTX_BlockAdj_dd", 12), dems=["MSL_Gale_DEM_Mosaic_1m_v3.tif"]),
    "perseverance": dict(photo=("JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first_dd", 17), wide=("JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0", 13),
                         dems=["JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif", "JEZ_hirise_soc_006_DTM_MOLAtopography_DeltaGeoid_1m_Eqc_latTs0_lon0_blend40.tif", "MSR_hirise_soc_003_DTM_MOLATopography_DeltaGeoid_1m_Eqc_latTs0_lon0_Blend40.tif"]),
    "opportunity": dict(photo=("opportunity_hirise_mosaic", 17), wide=("S_Meridiani_Sinus_Planium_CTX_BlockAdj_dd", 12), dems=["DEM_1m_Endeavour_Crater_isis3_2017_04_14", "DTEEC_021747_1780_022380_1780_U01.IMG"]),
    "spirit": dict(photo=("spirit_hirise_mosaic", 17), wide=("Gusev_CTX_BlockAdj_dd", 12), dems=["DEM_1m_ColumbiaHills"]),
    "insight": dict(photo=("ESP_058005_1845_RED_spline_rect", 17), wide=("InSightCTXMosaic_112917", 13), dems=["InSight_HiRISE_CTX_HRSC_dem_mosaic_50pix_sigma5_exp3_gcs", "DTEEC_037262_1845_036761_1845_U01.IMG"]),
    "phoenix": dict(photo=("phoenix_hirise_mosaic", 16), wide=None, dems=["DTEPC_008591_2485_008644_2485_U01.IMG"]),
    "pathfinder": dict(photo=("sojourner_hirise_mosaic", 16), wide=None, dems=["DTEEC_002391_1995_001890_1995_A01.IMG"]),
    "viking1": dict(photo=("PSP_001521_2025_RED", 17), wide=("Viking_CTX_BlockAdj_dd", 12), dems=["DTEEC_001521_2025_001719_2025_U01.IMG"]),
    "viking2": dict(photo=("PSP_001501_2280_RED", 16), wide=("b16_015887_2280_xn_48n225w", 12), dems=["DTEEC_002055_2280_001976_2280_A01.IMG"]),
}


def fetch(url, f):
    """A file from NASA, kept on disk. An empty file means that there is nothing at that place."""
    if f.exists():
        return f.read_bytes()
    f.parent.mkdir(parents=True, exist_ok=True)
    for i in range(4):
        try:
            b = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "mars-data-collector"}), timeout=60).read()
            break
        except urllib.error.HTTPError as e:
            if e.code == 404:
                b = b""
                break
            if e.code in (403, 429):
                print("refused", e.code, url, flush=True)
                os._exit(3)                              # never press on against a site that says no
            time.sleep(2 + 3 * i)
        except OSError:
            time.sleep(2 + 3 * i)
    else:
        raise OSError(url)
    part = f.with_name(f"{f.name}.{threading.get_ident()}")
    part.write_bytes(b)
    try:
        part.replace(f)
    except PermissionError:                              # another thread got the same file first
        part.unlink(missing_ok=True)
    return b


class Layer:
    """A NASA map layer read as our 512 px tiles. Zero means no photo."""

    def __init__(self, name, top):
        self.name, self.top = name, top

    @lru_cache(400)
    def quarter(self, z, x, y):
        b = fetch(TREK.format(self.name, z, y, x), CACHE / "tiles" / self.name / f"{z}-{x}-{y}.png")
        if len(b) < 100:
            return np.zeros((256, 256), np.uint8)
        im = Image.open(io.BytesIO(b))
        g = np.asarray(im.convert("LA"))
        return np.where(g[..., 1] > 200, np.maximum(g[..., 0], 1), 0).astype(np.uint8)

    def tile(self, z, x, y):
        if z + 1 > self.top:                             # enlarge the deepest one there is
            n = 2 ** (z + 1 - self.top)
            big, k = self.tile(self.top - 1, x // n, y // n), PX // n
            part = big[y % n * k:(y % n + 1) * k, x % n * k:(x % n + 1) * k]
            out = np.asarray(Image.fromarray(part).resize((PX, PX), Image.BICUBIC))
            return np.where(np.asarray(Image.fromarray(part).resize((PX, PX), Image.NEAREST)) == 0, 0, np.maximum(out, 1))
        q = [self.quarter(z + 1, 2 * x + i, 2 * y + j) for j in (0, 1) for i in (0, 1)]
        return np.block([[q[0], q[1]], [q[2], q[3]]])


def line(site):
    """Points every few metres along the path, and the named places."""
    t = json.loads((DATA / f"trip-{site}.json").read_text(encoding="utf8"))
    info = next(m for m in json.loads((DATA / "missions.json").read_text(encoding="utf8")) if m["id"] == site)
    k = np.cos(np.radians(info["lat"]))
    near = [s for s in t["stops"] if np.hypot((s["lon"] - info["lon"]) * k, s["lat"] - info["lat"]) * M < 60000]
    p = np.array(t["path"] if len(t["path"]) > 1 else [(s["lon"], s["lat"]) for s in near], float)
    if site == "perseverance" and (DATA / "trip-ingenuity.json").exists():
        near += json.loads((DATA / "trip-ingenuity.json").read_text(encoding="utf8"))["stops"]
    out = [p]
    if len(t["path"]) > 1:
        for a, b in zip(p[:-1], p[1:]):
            n = int(np.hypot((b[0] - a[0]) * k, b[1] - a[1]) * M / 40)
            if n:
                out.append(a + (b - a) * np.linspace(0, 1, n + 2)[1:-1, None])
    named = np.array([(s["lon"], s["lat"]) for s in near if s["name"]], float)
    return np.concatenate([*out, named]), named, k


def tiles_near(pts, z, metres, k):
    w, found = width(z), set()
    for lon, lat in pts:
        dx, dy = metres / M / k, metres / M
        for x in range(int((lon - dx + 180) / w), int((lon + dx + 180) / w) + 1):
            for y in range(int((90 - lat - dy) / w), int((90 - lat + dy) / w) + 1):
                found.add((z, x, y))
    return found


def tone(a, stats):
    return (a.astype(np.float32) - stats[0]) / stats[1] * SPREAD + MEAN


def area(pts, k, margin=6000):
    x, y = margin / M / k, margin / M
    return pts[:, 0].min() - x, pts[:, 1].min() - y, pts[:, 0].max() + x, pts[:, 1].max() + y


def photos(site, pts, named, k):
    s = SITES[site]
    sharp, wide = Layer(*s["photo"]), Layer(*(s["wide"] or s["photo"]))
    w, so, e, n = area(pts, k)
    x0, y0, x1, y1 = (q * 16 for q in tile_range(8, w, so, e, n))
    a = np.zeros(((y1 - y0) * PX, (x1 - x0) * PX), np.uint8)
    ids = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if overlap(12, x, y, (w, so, e, n))]
    with ThreadPoolExecutor(4) as ex:
        for (x, y), t in zip(ids, ex.map(lambda i: wide.tile(12, *i), ids)):
            a[(y - y0) * PX:(y - y0 + 1) * PX, (x - x0) * PX:(x - x0 + 1) * PX] = t
    ok = a > 0
    stats = (float(a[ok].mean()), float(a[ok].std()))
    small = np.pad(ok[::16, ::16], 1)
    step = width(12) / PX * 16 * M
    far = np.clip(nd.distance_transform_edt(small, sampling=(step, step * k))[1:-1, 1:-1] / 2500, 0, 1)
    use = np.asarray(Image.fromarray((far * far * (3 - 2 * far)).astype(np.float32)).resize(a.shape[::-1], Image.BILINEAR))
    photo = np.where(ok, tone(a, stats), MEAN).astype(np.float32)
    gray, sheet = {}, photo
    for z in range(12, 7, -1):
        for y in range(photo.shape[0] // PX):
            for x in range(photo.shape[1] // PX):
                box = np.s_[y * PX:(y + 1) * PX, x * PX:(x + 1) * PX]
                u = use[box]
                if u.max() < .004:
                    continue
                g, b = np.clip(photo[box], .12, 1), io.BytesIO()
                Image.fromarray((np.stack([g, u, g], 2) * 255).round().astype(np.uint8)).save(b, "JPEG", quality=76, subsampling=2 if u.min() > .996 else 0, optimize=True)
                gray[f"{z}/{(x0 >> 12 - z) + x}/{(y0 >> 12 - z) + y}"] = (b.getvalue(), [int(u.min() > .996)])
        photo, use = (q.reshape(q.shape[0] // 2, 2, -1, 2).mean((1, 3)) for q in (photo, use))

    # The sharp photo close to the path. It melts into the softer one, which then carries on.
    tree = cKDTree(np.c_[pts[:, 0] * k, pts[:, 1]] * M)
    probe = sorted(tiles_near(pts, 13, 30, k))[::3][:24]
    v = np.concatenate([sharp.tile(*t)[::4, ::4].ravel() for t in probe])
    v = v[v > 0]
    under = np.concatenate([soft(sheet, (x0, y0), *t)[::4, ::4].ravel() for t in probe])
    fine = (float(v.mean()), float(v.std()))
    level, spread = float(np.median(under)), 1.15        # sharper photos hold a little more contrast
    detail = {}

    def job(t):
        z, x, y = t
        a = sharp.tile(z, x, y)
        lon, lat = -180 + (x + (np.arange(0, PX, 16) + 8) / PX) * width(z), 90 - (y + (np.arange(0, PX, 16) + 8) / PX) * width(z)
        lo, la = np.meshgrid(lon * k * M, lat * M)
        d, _ = tree.query(np.c_[lo.ravel(), la.ravel()])
        u = np.clip((REACH - d.reshape(lo.shape)) / (REACH - NEAR), 0, 1).astype(np.float32)
        u = np.asarray(Image.fromarray(u * u * (3 - 2 * u)).resize((PX, PX), Image.BILINEAR))
        hole = nd.uniform_filter((a == 0).astype(np.float32), 9)
        u = np.where(hole > .001, u * np.clip(1 - hole * 2, 0, 1) * (a > 0), u)
        if u.max() < .01:
            return None
        top = ((a.astype(np.float32) - fine[0]) / fine[1] * SPREAD * spread) + level
        v = soft(sheet, (x0, y0), z, x, y) * (1 - u) + top * u
        b = io.BytesIO()
        Image.fromarray(np.clip(v / GRAYMEAN * DETAILMEAN * 255, 42, 255).astype(np.uint8)).save(b, "JPEG", quality=78, optimize=True)
        return f"{z}/{x}/{y}", b.getvalue()

    todo = set().union(*(tiles_near(pts, z, REACH, k) for z in (13, 14, 15)), tiles_near(named, FINE, 110, k))
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(job, sorted(todo)):
            if r:
                detail[r[0]] = (r[1], [])
    return gray, detail, (w, so, e, n)


def soft(sheet, origin, z, x, y):
    """The softer photo, enlarged to one of our deeper tiles."""
    n = 2 ** (z - 12)
    r, c = ((np.arange(PX) + .5) / n - .5 + o for o in ((y / n - origin[1]) * PX, (x / n - origin[0]) * PX))
    rr, cc = np.meshgrid(r, c, indexing="ij")
    r0, c0 = max(int(r[0]) - 2, 0), max(int(c[0]) - 2, 0)
    return nd.map_coordinates(sheet[r0:int(r[-1]) + 4, c0:int(c[-1]) + 4], [rr - r0, cc - c0], order=1, mode="nearest")


def overlap(z, x, y, box):
    w = width(z)
    return -180 + x * w < box[2] and -180 + (x + 1) * w > box[0] and 90 - (y + 1) * w < box[3] and 90 - y * w > box[1]


def dem(name, g):
    """Heights from one NASA map on a grid, and where they are real."""
    s = width(g.z) / CELLS
    H, W = len(g.lats), len(g.lons)
    out = np.full((H, W), np.nan, np.float32)
    if "." in name:
        with rasterio.open(FILES / name) as d:
            cs = d.crs.to_dict()
            m = np.pi / 180 * (cs.get("R") or cs.get("a") or 3396190)
            lon = (g.lons - cs.get("lon_0", 0) + 180) % 360 - 180
            if cs.get("proj") == "stere":                # looking down on the north pole
                rho = 360 / np.pi * m * np.tan(np.radians(90 - g.lats) / 2)
                X, Y = np.outer(rho, np.sin(np.radians(lon))), -np.outer(rho, np.cos(np.radians(lon)))
            elif d.crs.is_geographic:
                X, Y = np.meshgrid(g.lons, g.lats)
            else:
                X, Y = np.meshgrid(lon * m * np.cos(np.radians(cs.get("lat_ts", 0))), g.lats * m)
            c, r = (X - d.bounds.left) / d.res[0] - .5, (d.bounds.top - Y) / d.res[1] - .5
            hit = (c > 0) & (c < d.width - 1) & (r > 0) & (r < d.height - 1)
            if not hit.any():
                return out
            c0, r0, c1, r1 = int(c[hit].min()), int(r[hit].min()), int(c[hit].max()) + 2, int(r[hit].max()) + 2
            n = max(1, int(s * (1 if d.crs.is_geographic else M) / d.res[1] + .01))   # read no finer than needed
            h, w = (r1 - r0) // n, (c1 - c0) // n
            f = CACHE / "heights" / f"{name}-{c0}-{r0}-{c1}-{r1}-{n}.npy"
            bad = d.nodata if d.nodata is not None else -32768
            if not f.exists():
                f.parent.mkdir(parents=True, exist_ok=True)
                parts = []
                for i in range(0, h, 256):
                    k = min(256, h - i)
                    q = d.read(1, window=((r0 + i * n, r0 + (i + k) * n), (c0, c0 + w * n))).astype(np.float32)
                    q[(q == bad) | (q < -20000) | (q > 30000)] = np.nan
                    parts.append(q.reshape(k, n, w, n).mean((1, 3)))
                part = f.with_suffix(".tmp.npy")
                np.save(part, np.concatenate(parts))
                part.replace(f)
            v = np.load(f)
            o = nd.map_coordinates(v, [(r[hit] - r0 + .5) / n - .5, (c[hit] - c0 + .5) / n - .5], order=1, mode="nearest", output=np.float32)
            out[hit] = o
        return out
    B = 1024
    for r in range(0, H, B):
        for c in range(0, W, B):
            la, lo = g.lats[r:r + B], g.lons[c:c + B]
            q = urllib.parse.urlencode({"bbox": f"{lo[0] - s / 2},{la[-1] - s / 2},{lo[-1] + s / 2},{la[0] + s / 2}", "bboxSR": 104905, "imageSR": 104905, "size": f"{len(lo)},{len(la)}",
                                        "format": "tiff", "pixelType": "F32", "noData": -99999, "interpolation": "RSP_BilinearInterpolation", "f": "image"})
            b = fetch(DEM.format(name) + q, CACHE / "heights" / f"{name}-{g.z}-{g.x0}-{g.y0}-{r}-{c}-{len(la)}-{len(lo)}.tif")
            try:
                with rasterio.MemoryFile(b) as f, f.open() as d:
                    v, ok = d.read(1), d.dataset_mask() > 0
            except rasterio.errors.RasterioIOError:
                print("no heights in one block", name, b[:120], flush=True)
                continue
            out[r:r + B, c:c + B] = np.where(ok & (v > -9000) & (v < 22000) & (v != 0), v, np.nan)
    return out


def lay(g, name, feather, sink=None):
    """Blend one height map over what is there, set to the same average height."""
    v = dem(name, g)
    ok = np.isfinite(v)
    if ok.sum() < 100:
        print("  nothing from", name[-50:], flush=True)
        return sink, ok
    cell = width(g.z) / CELLS * M
    wt = np.clip(nd.distance_transform_edt(np.pad(ok, 1), sampling=(cell, cell * np.cos(np.radians(g.lats.mean()))))[1:-1, 1:-1] / feather, 0, 1)
    wt = wt * wt * (3 - 2 * wt)
    if sink is None:
        sink = float(np.median((v - g.v)[wt > .9] if (wt > .9).any() else (v - g.v)[ok]))
        # These maps already share the rovers' height scale, so only a badly placed one is moved.
        off, sink = sink, sink if abs(sink) > 40 else 0.0
        print(f"  {name[-50:]}: covers {ok.mean():.0%}, {off:+.1f} m from the planet map, moved {-sink:+.1f} m, spread {np.nanstd((v - g.v)[ok]):.1f} m", flush=True)
    g.v += np.where(ok, v - sink - g.v, 0) * wt
    return sink, ok


def heights(site, pts, k, box):
    r7 = tile_range(7, *box)
    reg = Grid(13, *[q * 64 for q in r7])
    reg.v = sample_planet(reg.lons, reg.lats)
    # Only the part near the path is asked for, on whole level 11 tiles.
    r11 = tile_range(11, *box)
    part = Grid(13, *[q * 4 for q in r11])
    rr, cc = (part.y0 - reg.y0) * CELLS, (part.x0 - reg.x0) * CELLS
    view = np.s_[rr:rr + len(part.lats), cc:cc + len(part.lons)]
    part.v = reg.v[view].copy()
    sinks = {n: lay(part, n, 700)[0] for n in SITES[site]["dems"]}
    out = {}

    def put(g, keep, real=None):
        for x, y, t in g.tiles():
            r, c = (y - g.y0) * CELLS, (x - g.x0) * CELLS
            if real is not None and real[r:r + SIDE, c:c + SIDE].mean() < .1:
                continue                                 # no point in packing the planet map this finely
            if (g.z, x, y) in keep if isinstance(keep, set) else overlap(g.z, x, y, keep):
                out[f"{g.z}/{x}/{y}"] = packed_heights(t)

    if any("_1m" in n or ".IMG" in n for n in SITES[site]["dems"]):         # no point in going finer than the map itself
        m = 600
        near = (pts[:, 0].min() - m / M / k, pts[:, 1].min() - m / M, pts[:, 0].max() + m / M / k, pts[:, 1].max() + m / M)
        g = Grid(FINE, *[q * 8 for q in tile_range(13, *near)])
        a, b = np.meshgrid((part.lats[0] - g.lats) / (width(13) / CELLS), (g.lons - part.lons[0]) / (width(13) / CELLS), indexing="ij")
        g.v = nd.map_coordinates(part.v, [a, b], order=3, mode="nearest", output=np.float32)
        real = np.zeros(g.v.shape, bool)
        for n in SITES[site]["dems"]:
            if sinks[n] is not None and "_20m_" not in n and "50pix" not in n:
                real |= lay(g, n, 700, sinks[n])[1]
        while g.z > 13:
            put(g, tiles_near(pts, g.z, {16: 200, 15: 600, 14: 1500}[g.z], k), real)
            g = g.half()
            real = np.pad(real, 1, mode="edge")[::2, ::2][:g.v.shape[0], :g.v.shape[1]]
        a, b = (g.y0 - part.y0) * CELLS, (g.x0 - part.x0) * CELLS
        part.v[a + 1:a + g.v.shape[0] - 1, b + 1:b + g.v.shape[1] - 1] = g.v[1:-1, 1:-1]
    # Fade back to the planet map at the edge of the tiles that are kept, so that no step shows.
    x0, y0, x1, y1 = tile_range(13, *box)
    fr, fc = (np.clip(np.minimum(np.arange(n) - 2 - (lo - o) * CELLS, (hi - o) * CELLS - np.arange(n)) / 60, 0, 1)
              for n, lo, hi, o in zip(part.v.shape, (y0, x0), (y1, x1), (part.y0, part.x0)))
    f = np.minimum.outer(fr, fc)
    reg.v[view] += (part.v - reg.v[view]) * (f * f * (3 - 2 * f))
    g = reg
    while True:
        put(g, box)
        if g.z == 7:
            return out
        g = g.half()


def build(site):
    t = time.time()
    pts, named, k = line(site)
    if ONLY == "heights":
        box = area(pts, k)
        gray = detail = None
    else:
        gray, detail, box = photos(site, pts, named, k)
        print(site, "photos", len(gray), len(detail), "MB", round(sum(len(b) for q in (gray, detail) for b, _ in q.values()) / 1e6, 1), f"{time.time() - t:.0f}s", flush=True)
    hi = None if ONLY == "photos" else heights(site, pts, k, box)
    if hi:
        print(site, "heights", len(hi), "MB", round(sum(len(b) for b, _ in hi.values()) / 1e6, 1), f"{time.time() - t:.0f}s", flush=True)
    for kind, blobs in (("gray", gray), ("detail", detail), ("height", hi)):
        if blobs is not None:
            write_pack(CACHE / "built" / f"{site}-{kind}.bin", blobs)
    write_text(CACHE / "built" / f"{site}.json", json.dumps({"id": site, "box": [round(float(b), 5) for b in box], "max": FINE}))


def join():
    from build_phone import read_pack
    man = {"zones": [json.loads(f.read_text()) for f in sorted((CACHE / "built").glob("*.json"))]}
    for kind, bands in (("height", HEIGHTS), ("gray", GRAY), ("detail", DETAIL)):
        packs = defaultdict(dict)
        for z in man["zones"]:
            f = CACHE / "built" / f"{z['id']}-{kind}.bin"
            if not whole_pack(f):
                raise SystemExit(f"{f} is missing or cut off, build that site first")
            for key, b, extra in read_pack(f):
                packs[pack_name(bands, *map(int, key.split("/")))][key] = (b, extra)
        swap(f"sites/{kind}", write_new(f"sites/{kind}", packs.items()))
        man[kind] = {"bands": bands, "packs": sorted(packs)}
        print(kind, "files", len(packs), "MB", round(sum(p.stat().st_size for p in (OUT / "sites" / kind).glob("*.bin")) / 1e6, 1))
    write_text(OUT / "sites.json", json.dumps(man))


if __name__ == "__main__":
    want = sys.argv[1:] or [*SITES, "join"]
    for s in want:
        join() if s == "join" else build(s)
