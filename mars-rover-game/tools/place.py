"""Packs a place on Mars for the game: measured heights, sharp photos, and how each source meets the next.

Usage: python tools/place.py jezero [folder with the source files]      (default ../../mars-data/heights)
Writes ground/jezero/. Nothing is drawn in, and measured heights are not changed. Where measured ground ends, the ground
outside it is moved to meet it, less and less over the distance in JOIN.
"""
import json, sys, time, zlib
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import mesa
from mesa import K

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT.parent.parent / "mars-data" / "heights"
SHARP = ROOT.parent / "data" / "sites" / "tiles" / "JEZ_hirise_soc_006_orthoMosaic_25cm_Eqc_latTs0_lon0_first_dd"
OUT = ROOT / "ground" / sys.argv[1]; OUT.mkdir(parents=True, exist_ok=True)
FINE = "JEZ_hirise_soc_006_DTM_MOLAtopography_DeltaGeoid_1m_Eqc_latTs0_lon0_blend40.tif"
WIDE = "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif"
BASE = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars/HRSC_MOLA_Blend/Mars_HRSC_MOLA_BlendDEM_Global_200mp_v2.tif"
BOX = (1400, 10800, 3072)                           # left, top and side of the 1 m part, in points of FINE
START = (77.25211, 18.45080)                        # longitude and latitude of the middle of the game map: gentle ground 116 m from the edge of the 1 m heights
JOIN = {"fine": 600.0, "wide": 2500.0}
t0 = time.time()

class Grid:
    """Heights with the middle of the first point at x, y (metres east and north) and a step. NaN is no data."""
    def __init__(s, a, x, y, step): s.a, s.x, s.y, s.step = np.asarray(a, "f4"), x, y, step if np.ndim(step) else (step, step)
    def at(s, X, Y):
        c, r = ((X - s.x) / s.step[0]).astype("f4"), ((s.y - Y) / s.step[1]).astype("f4")
        return cv2.remap(s.a, c, r, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=float("nan"))
    def points(s): return np.meshgrid(s.x + np.arange(s.a.shape[1]) * s.step[0], s.y - np.arange(s.a.shape[0]) * s.step[1])

def tif(name, box=None):
    im = Image.open(SRC / name); r, (x, y) = im.tag_v2[33550][0], im.tag_v2[33922][3:5]; l, t = box[:2] if box else (0, 0)
    a = np.asarray(im.crop((l, t, l + box[2], t + box[2])) if box else im).astype("f4").copy(); a[a < -30000] = np.nan
    return Grid(a, x + (l + .5) * r, y - (t + .5) * r, r)

def base(half):
    """The 200 m map of laser and stereo heights, only the rows and columns round this place."""
    import tifffile, fsspec, urllib.request
    from concurrent.futures import ThreadPoolExecutor
    with fsspec.open(BASE, block_size=1 << 18).open() as f:
        t = tifffile.TiffFile(f); p = t.pages[0]; g = p.tags; r = g["ModelPixelScaleTag"].value[0]; x, y = g["ModelTiepointTag"].value[3:5]; off = p.dataoffsets; bo = t.byteorder
    deg = r < 1; r, x, y = (r * K, x * K, y * K) if deg else (r, x, y)
    c0, r0, n = int((START[0] * K - half - x) / r), int((y - START[1] * K - half) / r), int(2 * half / r)
    def row(i): return np.frombuffer(urllib.request.urlopen(urllib.request.Request(BASE, headers={"Range": f"bytes={off[i] + c0 * 2}-{off[i] + (c0 + n) * 2 - 1}"}), timeout=40).read(), bo + "i2")
    with ThreadPoolExecutor(8) as ex: a = np.stack(list(ex.map(row, range(r0, r0 + n)))).astype("f4")
    return Grid(a, x + (c0 + .5) * r, y - (r0 + .5) * r, r)

def pack(name, g, unit, copies=1):
    """16-bit steps of one unit above the lowest point, 0 for no data, then copies with half as many points each."""
    a, low, raw, sizes = g.a, float(np.nanmin(g.a)), [], []
    for _ in range(copies):
        raw.append(np.where(np.isfinite(a), np.round((np.nan_to_num(a) - low) / unit) + 1, 0).astype("<u2").tobytes()); sizes.append(a.shape[::-1])
        h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2; a = (a[:h:2, :w:2] + a[1:h:2, :w:2] + a[:h:2, 1:w:2] + a[1:h:2, 1:w:2]) / 4
    b = b"".join(raw); z = zlib.compress(b, 9); (OUT / f"{name}.bin").write_bytes(z)
    print(f"{name}: {sizes[0]}, {len(z) / 1e6:.1f} MB, {time.time() - t0:.0f} s", flush=True)
    return dict(file=f"{name}.bin", bytes=len(b), x=g.x, y=g.y, step=list(map(float, g.step)), unit=unit, low=low, sizes=sizes)

def join(top, under, reach, step, room):
    """What to add to the ground below so that it meets the better ground on top, on a coarse grid."""
    h, w = top.a.shape; n = int((w * top.step[0] + 2 * room) / step), int((h * top.step[1] + 2 * room) / step)
    g = Grid(np.zeros(n[::-1]), top.x - room, top.y + room, step); X, Y = g.points()
    d = top.at(X, Y) - under.at(X, Y); ok = np.isfinite(d)
    far, (j, i) = nd.distance_transform_edt(~ok, return_indices=True); far *= step
    side = cv2.GaussianBlur(np.where(ok, d, 0).astype("f4"), (0, 0), 2) / np.maximum(cv2.GaussianBlur(ok.astype("f4"), (0, 0), 2), 1e-3)
    out = side[j, i]; soft = cv2.GaussianBlur(np.where(ok, d, out).astype("f4"), (0, 0), 3); mix = np.clip(far / (6 * step), 0, 1)
    t = np.clip(1 - far / reach, 0, 1); g.a = np.where(ok, d, (out * (1 - mix) + soft * mix) * t * t * (3 - 2 * t)).astype("f4")
    e = d[ok & (nd.distance_transform_edt(ok) < 3)]; print(f"  differs at the edge by {np.median(e):+.1f} m, usually within {np.percentile(abs(e - np.median(e)), 80):.1f} m of that")
    return g

fine, wide = tif(FINE, BOX), tif(WIDE)
cx, cy = START[0] * K, START[1] * K
low = base(60000)
a, (x, y), st = mesa.window("dem", 0, fine.x - 1500, fine.y + 1500, fine.x + 4600, fine.y - 4600); near = Grid(np.where(a < -9000, np.nan, a), x, y, st)
a, (x, y), st = mesa.window("dem", 1, wide.x - 5000, wide.y + 5000, wide.x + 37000, wide.y - 36000); around = Grid(np.where(a < -9000, np.nan, a), x, y, st)
X, Y = fine.points(); d = (near.at(X, Y) - fine.a)[::4, ::4]; e = (wide.at(X, Y) - fine.a)[::4, ::4]
print(f"against the 1 m heights: MESA is {np.nanmedian(d):+.1f} m off, {np.nanmean(abs(d)):.1f} m on average; the 20 m map {np.nanmedian(e):+.1f}, {np.nanmean(abs(e)):.1f}")
info = dict(name="Jezero crater, on Perseverance's path", lon=START[0], lat=START[1], fine=pack("fine", fine, .02, 6), wide=pack("wide", wide, .02, 4), base=pack("base", low, 1.0))
inside = np.minimum(nd.distance_transform_edt(np.pad(np.isfinite(fine.a), 1))[1:-1, 1:-1], 40.0)[::4, ::4]
info["inside"] = pack("inside", Grid(inside, fine.x, fine.y, 4.0), .01)
for n, top, under, step in (("fine-mesa", fine, near, 20.0), ("fine-wide", fine, wide, 20.0), ("wide-mesa", wide, around, 80.0), ("wide-base", wide, low, 80.0)):
    print(n); r = JOIN[n[:4]]; info[n] = pack(n, join(top, under, r, step, r + 2 * step), .01)

# Sharp photo: the pieces of the 25 cm photo that lie along the rover's path, with see-through where there are none.
Z, PX = 17, .5; cell = 180 / 2 ** Z * K; n = int(fine.a.shape[0] / PX)
if not list(SHARP.glob(f"{Z}-*"))[:1]: Z = max(int(p.name.split("-")[0]) for p in SHARP.glob("*.png")); cell = 180 / 2 ** Z * K
l, t = fine.x - .5, fine.y + .5; c0, r0 = int((l + 180 * K) // cell), int((90 * K - t) // cell); m = int(fine.a.shape[0] / cell) + 2
big = np.zeros((m * 256, m * 256), "u1"); have = np.zeros_like(big)
for j in range(m):
    for i in range(m):
        p = SHARP / f"{Z}-{c0 + i}-{r0 + j}.png"
        if p.exists() and p.stat().st_size:
            q = np.asarray(Image.open(p).convert("LA")); big[j * 256:][:256, i * 256:][:, :256] = q[..., 0]; have[j * 256:][:256, i * 256:][:, :256] = (q[..., 1] > 0) & (q[..., 0] > 0)
s = cell / 256; u = (np.arange(n) + .5) * PX; mx, my = np.meshgrid((l + u + 180 * K - c0 * cell) / s - .5, (90 * K - t + u - r0 * cell) / s - .5)
grey, ok = cv2.remap(big, mx.astype("f4"), my.astype("f4"), cv2.INTER_AREA if s > PX else cv2.INTER_LINEAR).astype("f4"), cv2.remap(have, mx.astype("f4"), my.astype("f4"), cv2.INTER_NEAREST) > 0
ok = nd.binary_erosion(ok, iterations=3); print(f"sharp photo: level {Z}, {s:.2f} m, covers {ok.mean():.0%}", flush=True)
soft = nd.distance_transform_edt(ok[::4, ::4]) * 4 * PX; soft = cv2.resize(np.clip(soft / 60, 0, 1).astype("f4"), (n, n))
# Same overall brightness as the 6 m photo, which goes on where this one ends.
c, (x, y), st = mesa.window("photo", 0, l, t, l + n * PX, t - n * PX); cg = Grid(c, x, y, st); X, Y = np.meshgrid(l + u[::12], t - u[::12]); ref = cg.at(X, Y)
S = 14; g0, o0 = cv2.resize(np.where(ok, grey, 0), X.shape[::-1], interpolation=cv2.INTER_AREA), cv2.resize(ok.astype("f4"), X.shape[::-1], interpolation=cv2.INTER_AREA)
blur = lambda a: cv2.GaussianBlur(a, (0, 0), S); mean = blur(g0) / np.maximum(blur(o0), .02); want = blur(np.where(o0 > .5, ref, 0).astype("f4")) / np.maximum(blur((o0 > .5).astype("f4")), .02)
gain = np.clip(want / np.maximum(mean, 5), .4, 2.5); print("brightness made", np.round(np.percentile(gain[o0 > .5], [5, 50, 95]), 2), "times")
grey = np.clip(grey * cv2.resize(gain, (n, n)), 1, 255)
Image.fromarray(np.dstack([np.where(soft > 0, grey, 128).astype("u1"), (soft * 255).astype("u1")]), "LA").convert("RGBA").save(OUT / "sharp.webp", quality=96, alpha_quality=80, method=4)
print("sharp.webp", (OUT / "sharp.webp").stat().st_size / 1e6, "MB")
info["sharp"] = dict(file="sharp.webp", x=l, y=t, step=PX, size=n); info["tone"] = float(np.mean(ref))
(OUT / "place.json").write_text(json.dumps(info, indent=1)); print(f"{time.time() - t0:.0f} s")
