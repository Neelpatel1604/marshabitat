"""Sharp photos and heights round the base and the other candidate sites.

Usage: python pipeline/build_close.py [base|ap1|ap9|pm1 ...] then python pipeline/build_close.py join
Set TRY=longitude,latitude,metres to cut only the tiles near one place, for a quick look. A stopped run goes on where it was.
Fetch the files first with pipeline/get_close.py. Every photo is moved to line up with the 5 m photo under it, and takes
over that photo's broad light and dark, so that no edges show. Nothing is drawn in: a pixel is always a measured one.
"""
import io
import json
import os
import struct
import sys
import threading
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from copy import copy
from functools import lru_cache

import rasterio
from PIL import Image, ImageFile
from rasterio.windows import Window
from scipy import ndimage as nd

from build_phone import read_pack
from common import *
from grid import Grid, packed_heights, sample_planet

ImageFile.LOAD_TRUNCATED_IMAGES = True                   # a few 5 m tiles are cut off on the server itself
SRC = ROOT.parent / "mars-data" / "close"
CACHE = ROOT / "data" / "close"
M = np.pi / 180 * 3396190
PX, GRAYMEAN, MEAN = 512, .56, .5709
DETAILMEAN = MEAN * .8                                   # what the app divides by
FLAT = width(12) / PX                                    # degrees per dot of the 5 m photo
DETAIL = [(13, 14, 11), (15, 15, 12), (16, 16, 13), (17, 17, 14)]
HEIGHTS = [(7, 10, 7), (11, 13, 10), (14, 15, 12), (16, 16, 13)]
ESRI = "https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile/12/{}/{}"

# fine: 1 m heights and their photo, in the same way.
# photos: least sharp first, as (file, deepest level). colour: orbit colour strip. heights: as (heights, photo that goes with them, fade in metres).
AREAS = {
    "base": dict(at=(-167.95, 39.845), photos=[("base-056908.tif", 15), ("base-093278.tif", 15), ("base-093858.tif", 15), ("base-094135.tif", 15), ("strip", 17)], colour="base-060363-colour.tif", deep=1200, heights=[]),
    "ap1": dict(at=(-157.9, 39.8), photos=[("ap1-052701.tif", 15), ("ap1-052490.tif", 15), ("ap1-052490-core.tif", 16)], colour="ap1-052490-colour.tif",
                heights=[("J16_050868_dtm.tif", "J16_050868_orthoimage.tif", 1500), ("J19_052068_dtm.tif", "J19_052068_orthoimage.tif", 1500), ("J20_052424_dtm.tif", "J20_052424_orthoimage.tif", 1500)]),
    "ap9": dict(at=(-156.65, 40.02), photos=[("ap9-060811.tif", 15), ("ap9-060811-core.tif", 16)], colour="ap9-060811-colour.tif",
                heights=[("K19_060811_dtm.tif", "K19_060811_orthoimage.tif", 1500)]),
    "pm1": dict(at=(163.95, 35.23), photos=[("pm1-059507.tif", 15), ("pm1-059507-core.tif", 16)], colour="pm1-059507-colour.tif",
                heights=[("K16_059507_dtm.tif", "K16_059507_orthoimage.tif", 1500)], fine=("pm1-1m_dtm.tif", "pm1-1m_orthoimage.tif", 400)),
}


def tick():
    """Called often, so that a long run can pause for other work."""


class Raster:
    """A photo or height file whose dots are even steps of longitude and latitude."""

    def __init__(self, name):
        self.name = name
        path = RAW / "site_red_a.jp2" if name == "strip" else SRC / name
        self.d = d = rasterio.open(path)
        cs = d.crs.to_dict()
        m = np.pi / 180 * (cs.get("R") or cs.get("a") or 3396190)
        k = m * np.cos(np.radians(cs.get("lat_ts", 0)))
        self.w = (cs.get("lon_0", 0) + d.bounds.left / k + 180) % 360 - 180
        self.n = d.bounds.top / m
        self.dx, self.dy = d.res[0] / k, d.res[1] / m
        self.W, self.H = d.width, d.height
        self.box = (self.w, self.n - self.H * self.dy, self.w + self.W * self.dx, self.n)
        self.bad = []
        self.move = (np.zeros(6), np.zeros(6))           # degrees, as a gentle curve over the file
        self.flat, self.tiny, self.one = None, {}, threading.Lock()
        if path.suffix == ".jp2":                        # slow to open piece by piece, so it is unpacked once
            f = ROOT / "data" / "red_a.npy" if name == "strip" else CACHE / f"{name}.npy"
            if not f.exists():
                f.parent.mkdir(parents=True, exist_ok=True)
                part = f.with_suffix(".part")
                out = np.lib.format.open_memmap(part, "w+", d.dtypes[0], (d.height, d.width))
                for r in range(0, d.height, 2048):
                    h = min(2048, d.height - r)
                    out[r:r + h] = d.read(1, window=Window(0, r, d.width, h))
                out.flush()
                del out
                part.replace(f)
            self.flat = np.load(f, mmap_mode="r")
        self.low = -1e6 if name.endswith("dtm.tif") else 0

    def read(self, band, r0, c0, h, w):
        if self.flat is not None:
            return np.asarray(self.flat[r0:r0 + h, c0:c0 + w]).astype(np.float32)
        with self.one:                                   # a file can't be read from two places at once
            return self.d.read(band, window=Window(c0, r0, w, h)).astype(np.float32)

    def little(self, n):
        """The whole file in one band, n by n dots averaged into one, kept on disk. Read in thin rows to stay small in memory."""
        if n not in self.tiny:
            f = CACHE / f"{self.name}-{n}.npy"
            if not f.exists():
                f.parent.mkdir(parents=True, exist_ok=True)
                w, rows = self.W // n, []
                for r in range(0, self.H // n, 32):
                    tick()
                    h = min(32, self.H // n - r)
                    a = self.read(1, r * n, 0, h * n, w * n).reshape(h, n, w, n)
                    ok = (a > self.low) & (a < 65535) & (a > -20000)
                    k = ok.mean((1, 3), dtype=np.float32)
                    rows.append(np.where(k > .99, np.where(ok, a, 0).mean((1, 3)) / np.maximum(k, 1e-6), 0))
                part = f.with_suffix(".tmp.npy")
                np.save(part, np.concatenate(rows).astype(np.float32))
                part.replace(f)
            self.tiny[n] = np.load(f)
        return n, self.tiny[n]

    def curve(self, lon, lat):
        u, v = (lon - self.w) / (self.W * self.dx) * 2 - 1, (self.n - lat) / (self.H * self.dy) * 2 - 1
        q = (1, u, v, u * v, u * u, v * v)
        return sum(a * b for a, b in zip(self.move[0], q)), sum(a * b for a, b in zip(self.move[1], q))

    def at(self, lons, lats, band=1, order=3):
        """Values on a grid, and which of them are real. Points must not be much wider apart than the file's own."""
        lo, la = np.meshgrid(lons, lats)
        ex, ey = self.curve(lo, la)
        c, r = (lo - ex - self.w) / self.dx - .5, (self.n - la + ey) / self.dy - .5
        n = max(1, int((lats[0] - lats[1]) / self.dy + .3))
        if n >= 8 and band == 1 and self.low == 0:
            f, a = self.little(2 ** int(np.log2(n)))
            y, x = (r + .5) / f - .5, (c + .5) / f - .5
            c0, r0 = max(int(x.min()) - 3, 0), max(int(y.min()) - 3, 0)
            a = a[r0:int(y.max()) + 5, c0:int(x.max()) + 5]
            if min(a.shape) < 4:
                return np.zeros(lo.shape, np.float32), np.zeros(lo.shape, bool)
            ok = a > 0
            a = np.where(ok, a, a[ok].mean() if ok.any() else 0).astype(np.float32)
            good = nd.map_coordinates(ok.astype(np.float32), [y - r0, x - c0], order=1, cval=0) > .999
            return nd.map_coordinates(a, [y - r0, x - c0], order=1, mode="nearest"), good
        c0, r0 = max(int(c.min()) - 3 * n, 0), max(int(r.min()) - 3 * n, 0)
        c1, r1 = min(int(c.max()) + 4 * n, self.W), min(int(r.max()) + 4 * n, self.H)
        if c1 - c0 < 8 * n or r1 - r0 < 8 * n:
            return np.zeros(lo.shape, np.float32), np.zeros(lo.shape, bool)
        a = self.read(band, r0, c0, r1 - r0, c1 - c0)
        ok = (a > self.low) & (a < 65535) & np.isfinite(a) & (a > -20000)
        if n > 1:                                        # average the dots that fall in one step
            h, w = a.shape[0] // n, a.shape[1] // n
            a, k = (q[:h * n, :w * n].reshape(h, n, w, n) for q in (np.where(ok, a, 0), ok))
            k = k.mean((1, 3))
            a, ok = a.mean((1, 3)) / np.maximum(k, 1e-6), k > .99
        fill = a[ok].mean() if ok.any() else 0
        y, x = (r - r0 + .5) / n - .5, (c - c0 + .5) / n - .5
        good = nd.map_coordinates(ok.astype(np.float32), [y, x], order=1, cval=0) > .999
        return nd.map_coordinates(np.where(ok, a, fill).astype(np.float32), [y, x], order=order, mode="nearest", output=np.float32), good


def fetch(url, f):
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        for i in range(4):
            try:
                part = f.with_suffix(".tmp")
                part.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "mars-data-collector"}), timeout=60).read())
                part.replace(f)
                break
            except OSError:
                time.sleep(2 + 3 * i)
    return f.read_bytes()


class Under:
    """The 5 m photo that the app already shows, as one sheet. This is what everything has to line up with."""

    def __init__(self, area, box):
        self.x0, self.y0, x1, y1 = tile_range(12, *box)
        self.a = np.zeros(((y1 - self.y0) * PX, (x1 - self.x0) * PX), np.float32)
        own = {}
        if area == "base":
            for p in (OUT / "gray").glob("12-*.bin"):
                own.update({k: (b, e) for k, b, e in read_pack(p) if e == [1]})

        def one(t):
            x, y = t
            b = own.get(f"12/{x}/{y}")
            if area == "base" and not b:
                return t, None
            v = np.array(Image.open(io.BytesIO(b[0] if b else fetch(ESRI.format(y, x), CACHE / "ctx" / f"{x}-{y}.jpg"))).convert("RGB"))[..., 0]
            if (v[-1] == 128).all():                     # the missing end of a cut-off tile is plain grey: leave it out
                v[max((v == 128).all(1).argmax() - 16, 0):] = 0
            return t, v
        with ThreadPoolExecutor(4) as ex:
            for (x, y), t in ex.map(one, [(x, y) for y in range(self.y0, y1) for x in range(self.x0, x1)]):
                if t is not None:
                    self.a[(y - self.y0) * PX:(y - self.y0 + 1) * PX, (x - self.x0) * PX:(x - self.x0 + 1) * PX] = t / 255
        self.ok = nd.binary_erosion(self.a > .03, iterations=2)
        H, W = self.a.shape
        self.lons, self.lats = -180 + self.x0 * width(12) + (np.arange(W) + .5) * FLAT, 90 - self.y0 * width(12) - (np.arange(H) + .5) * FLAT

    def coarser(self, n):
        """The same sheet with n by n dots averaged into one."""
        if n == 1:
            return self
        g, (H, W) = copy(self), (q // n for q in self.a.shape)
        g.a, k = (q[:H * n, :W * n].reshape(H, n, W, n).mean((1, 3), dtype=np.float32) for q in (self.a, self.ok))
        g.ok, g.lons, g.lats = k > .99, self.lons[:W * n].reshape(W, n).mean(1), self.lats[:H * n].reshape(H, n).mean(1)
        return g

    def soft(self, field, lons, lats, order=1):
        r, c = (self.lats[0] - lats) / FLAT, (lons - self.lons[0]) / FLAT
        r0, c0 = max(int(r[0]) - 3, 0), max(int(c[0]) - 3, 0)
        rr, cc = np.meshgrid(r - r0, c - c0, indexing="ij")
        return nd.map_coordinates(field[r0:int(r[-1]) + 5, c0:int(c[-1]) + 5], [rr, cc], order=order, mode="nearest")

    def part(self, box):
        """The rows and columns that a box covers."""
        c0, c1 = np.searchsorted(self.lons, [box[0], box[2]])
        r0, r1 = np.searchsorted(-self.lats, [-box[3], -box[1]])
        return np.s_[r0:r1, c0:c1]


def blur(a, ok, s):
    w = nd.gaussian_filter(ok.astype(np.float32), s)
    return nd.gaussian_filter(np.where(ok, a, 0).astype(np.float32), s) / np.maximum(w, 1e-3)


def broad(a, ok):
    """Broad light and dark (about 250 m), on a grid eight times coarser. Also how much of it was seen."""
    h, w = -(-a.shape[0] // 8), -(-a.shape[1] // 8)
    v, k = (np.pad(np.where(ok, q, 0).astype(np.float32), ((0, h * 8 - a.shape[0]), (0, w * 8 - a.shape[1]))).reshape(h, 8, w, 8).mean((1, 3)) for q in (a, 1))
    k = nd.gaussian_filter(k, 6)
    return nd.gaussian_filter(v, 6) / np.maximum(k, 1e-3), k


def full(field, shape):
    return np.repeat(np.repeat(field, 8, 0), 8, 1)[:shape[0], :shape[1]]


def sheet(src, under, s, band=1):
    """One file on the grid of the 5 m photo, a strip of rows at a time."""
    lons, lats = under.lons[s[1]], under.lats[s[0]]
    out = [src.at(lons, lats[r:r + 64] if len(lats) - r > 65 else lats[r:], band, 1) for r in range(0, len(lats) - 1, 64) if r == 0 or len(lats) - r > 1]
    return np.concatenate([o[0] for o in out]), np.concatenate([o[1] for o in out])


def edges(a, ok):
    d = blur(a, ok, 1.2) / np.maximum(blur(a, ok, 7), 1e-6) - 1
    return np.where(nd.binary_erosion(ok, iterations=3), d, 0)


def matches(a, b, reach, size=160, step=96):
    """Where small squares of a are found in b: middle row, middle column, move down, move right, how sure."""
    out = []
    for r in range(reach, a.shape[0] - size - reach, step):
        for c in range(reach, a.shape[1] - size - reach, step):
            p, q = a[r:r + size, c:c + size], b[r - reach:r + size + reach, c - reach:c + size + reach]
            if (p != 0).mean() < .9 or (q != 0).mean() < .9:
                continue
            p = p - p.mean()
            F = np.fft.rfft2(q)
            cc = np.fft.irfft2(F * np.conj(np.fft.rfft2(p, q.shape)), q.shape)[:2 * reach + 1, :2 * reach + 1]
            run = np.pad(np.cumsum(np.cumsum(q * q, 0), 1), ((1, 0), (1, 0)))
            e = run[size:, size:] - run[:-size, size:] - run[size:, :-size] + run[:-size, :-size]
            cc = cc / np.sqrt(np.maximum(e[:2 * reach + 1, :2 * reach + 1] * (p * p).sum(), 1e-12))
            i, j = np.unravel_index(cc.argmax(), cc.shape)
            if 0 < i < 2 * reach and 0 < j < 2 * reach:
                g = lambda u, v, w: (u - w) / max(2 * (u - 2 * v + w), -1e9) if u - 2 * v + w < 0 else 0
                out.append((r + size / 2, c + size / 2, i - reach + g(cc[i - 1, j], cc[i, j], cc[i + 1, j]), j - reach + g(cc[i, j - 1], cc[i, j], cc[i, j + 1]), cc[i, j]))
    return np.array(out)


def line_up(src, under, band=1):
    """Finds how a file has to move to lie on the 5 m photo, and prints how well it then fits."""
    mk = M * np.cos(np.radians(src.n))
    n = 4 if src.dy > 2 * FLAT else 1                    # 20 m files are compared in 20 m steps, and may lie 500 m off
    under, step = under.coarser(n), FLAT * n
    s = under.part(src.box)
    ground = edges(under.a[s], under.ok[s])
    for reach in (70, 14):                               # first anywhere within 350 m, or 1400 m, then again more finely
        a, ok = sheet(src, under, s, band)
        m = matches(edges(a, ok), ground, reach)
        if len(m) < 6:
            print(f"  {src.name}: only {len(m)} squares to compare, not moved", flush=True)
            return
        m = m[m[:, 4] > max(.25, np.percentile(m[:, 4], 25))]
        lon, lat = under.lons[s[1]][0] + m[:, 1] * step, under.lats[s[0]][0] - m[:, 0] * step
        east, north = m[:, 3] * step, -m[:, 2] * step
        good = (abs(east - np.median(east)) < 10 * step) & (abs(north - np.median(north)) < 10 * step)
        u, v = (lon - src.w) / (src.W * src.dx) * 2 - 1, (src.n - lat) / (src.H * src.dy) * 2 - 1
        full = np.stack([np.ones_like(u), u, v, u * v, u * u, v * v], 1)
        for _ in range(5):
            k = 6 if good.sum() > 40 else 3 if good.sum() > 14 else 1
            fit = [np.linalg.lstsq(full[good][:, :k], q[good], rcond=None)[0] for q in (east, north)]
            off = np.hypot((full[:, :k] @ fit[0] - east) * mk, (full[:, :k] @ fit[1] - north) * M)
            good = off < max(3 * np.median(off[good]), 6)
        src.move = tuple(old + np.pad(f, (0, 6 - k)) for old, f in zip(src.move, fit))
    a, ok = sheet(src, under, s, band)
    m = matches(edges(a, ok), ground, 14)
    m = m[m[:, 4] > .3]
    left = np.hypot(m[:, 3] * step * mk, m[:, 2] * step * M)
    print(f"  {src.name}: moved {src.move[0][0] * mk:+.0f} m east, {src.move[1][0] * M:+.0f} m north. After that {len(m)} squares are off by {np.median(left):.1f} m (middle), {np.percentile(left, 90):.1f} m (worst tenth), {(left > 15).sum()} left out", flush=True)
    src.bad = [(int(q[0]), int(q[1])) for q in m[left > 15]]  # hills seen from the side can't be put right by moving the photo


def placed(src, under, band=1):
    """Lines a file up, or takes the answer kept from an earlier run."""
    f = CACHE / f"{src.name}.move.json"
    if f.exists():
        q = json.loads(f.read_text())
        src.move, src.bad = tuple(np.array(m) for m in q["move"]), q["bad"]
        return
    line_up(src, under, band)
    write_text(f, json.dumps({"move": [list(map(float, m)) for m in src.move], "bad": src.bad}))


def prepare(src, under):
    """Broad light and dark of a file and of the photo under it, and where the file may be used."""
    s = src.s = under.part(src.box)
    a, ok = sheet(src, under, s)
    base, bok = under.a[s], under.ok[s]
    (src.broad, _), (wide, seen) = broad(a, ok), broad(base, bok)
    both = nd.binary_erosion(ok & bok, iterations=4)
    x, y = a[both] / full(src.broad, a.shape)[both] - 1, base[both] / full(wide, a.shape)[both] - 1
    q = lambda v: np.subtract(*np.percentile(v, [90, 10]))
    src.gain = float(np.clip(q(y) / q(x), 1, 4))
    src.wide = np.where(seen > .05, wide, base[bok].mean() if bok.any() else .55)
    fits = nd.binary_erosion(ok, iterations=1)
    for i, j in src.bad:
        fits[max(i - 100, 0):i + 100, max(j - 100, 0):j + 100] = False
    d = nd.distance_transform_edt(np.pad(fits, 1))[1:-1, 1:-1]
    f = np.clip((d - 1) / 30, 0, 1)                      # fades in over 150 m
    src.use = (f * f * (3 - 2 * f) * 255).astype(np.uint8)
    print(f"  {src.name}: contrast x{src.gain:.2f}", flush=True)


class View:
    """Reads fields made on part of the 5 m grid."""

    def __init__(self, under, s):
        self.lat, self.lon = under.lats[s[0]][0], under.lons[s[1]][0]

    def __call__(self, field, lons, lats, out):
        rr, cc = np.meshgrid((self.lat - lats) / FLAT, (lons - self.lon) / FLAT, indexing="ij")
        if out is None:                                  # broad fields are eight times coarser
            return nd.map_coordinates(field, [(rr + .5) / 8 - .5, (cc + .5) / 8 - .5], order=1, mode="nearest", output=np.float32)
        return nd.map_coordinates(field, [rr, cc], order=1, mode="constant", cval=0, output=np.float32) / 255


def photos(area):
    cfg = AREAS[area]
    srcs = [(Raster(n), z) for n, z in cfg["photos"]]
    box = [f(q) for f, q in zip((min, min, max, max), zip(*(s.box for s, _ in srcs)))]
    pad = .01
    under = Under(area, (box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad))
    colour = Raster(cfg["colour"]) if cfg.get("colour") else None
    for s, _ in srcs:
        if s.name != "strip":                            # the first base's own strip is where everything else was put
            placed(s, under)
        prepare(s, under)
        s.view = View(under, s.s)
    if colour:
        placed(colour, under)
        colour.s = under.part(colour.box)
        r, ok = sheet(colour, under, colour.s, 2)
        b, ok2 = sheet(colour, under, colour.s, 3)
        ok &= ok2
        # The blue-green values don't start at zero. Their line against red gives both the start and the usual share, so what
        # is left is how the ground differs in colour from its surroundings, not its exact colour.
        u, v = r[ok].astype(np.float64), b[ok].astype(np.float64)
        colour.ratio = float(((u - u.mean()) * (v - v.mean())).mean() / u.var())
        colour.zero = float(v.mean() - colour.ratio * u.mean())
        d = nd.distance_transform_edt(np.pad(nd.binary_erosion(ok), 1))[1:-1, 1:-1]
        colour.use, colour.view = (np.clip((d - 1) / 20, 0, 1) * 255).astype(np.uint8), View(under, colour.s)
        print(f"  {colour.name}: blue-green is {colour.ratio:.3f} of red, from {colour.zero:.0f}", flush=True)
        del r, b, u, v, ok, ok2, d
    lon0, lat0 = cfg["at"]
    k = np.cos(np.radians(lat0))

    def job(t):
        z, x, y = t
        s = width(z) / PX
        lons, lats = -180 + x * width(z) + (np.arange(PX) + .5) * s, 90 - y * width(z) - (np.arange(PX) + .5) * s
        got, layers = 0, []
        for src, deepest in reversed(srcs):              # the sharpest first, until the tile is full
            if lons[-1] < src.box[0] or lons[0] > src.box[2] or lats[0] < src.box[1] or lats[-1] > src.box[3]:
                continue
            w = src.view(src.use, lons, lats, 0.)
            if w.max() < .01:
                continue
            a, ok = src.at(lons, lats)
            w = np.where(ok, w, w * 0)
            layers.append((w, src.view(src.wide, lons, lats, None) * (1 + src.gain * (a / np.maximum(src.view(src.broad, lons, lats, None), 1) - 1))))
            if deepest >= z or z <= 15:
                got = max(got, w.max())
            if w.min() > .996:
                break
        if got < .01:
            return None
        top = 0 if layers[-1][0].min() > .996 else under.soft(under.a, lons, lats, 3)
        for w, v in reversed(layers):
            top = top * (1 - w) + v * w
        v = np.clip(top / GRAYMEAN * DETAILMEAN, .165, 1)
        rgb = v
        if colour:
            w = colour.view(colour.use, lons, lats, 0.)
            if w.max() > .01:
                r, ok = colour.at(lons, lats, 2, 1)
                b, ok2 = colour.at(lons, lats, 3, 1)
                f = 1.2 / (s * M)                        # colour is noisier than light and dark, so it is averaged over about 1.5 m
                q = nd.gaussian_filter(np.where(ok & ok2, b - colour.zero, colour.ratio), f) / np.maximum(nd.gaussian_filter(np.where(ok & ok2, r, 1), f), 1e-6) / colour.ratio
                q = 1 + (np.clip(q, .6, 1.6) - 1) * w * (ok & ok2)
                # Green lies between the two filters, and blue is worked out from them as the HiRISE team does for its colour pictures.
                m = np.stack([np.ones_like(q), .3 + .7 * q, np.clip(1.6 * q - .6, .2, 2)])
                rgb = v * m / (.3 * m[0] + .6 * m[1] + .1 * m[2])
        f = io.BytesIO()
        im = np.clip(rgb * 255, 0, 255).astype(np.uint8)
        Image.fromarray(im if im.ndim == 2 else np.moveaxis(im, 0, 2)).save(f, "JPEG", quality=80 if z > 15 else 77, optimize=True)
        return f"{z}/{x}/{y}", f.getvalue()

    out, spot = {}, [float(q) for q in os.environ["TRY"].split(",")] if "TRY" in os.environ else None
    for z in (13, 14, 15, 16, 17):
        todo = set()
        if whole_pack(CACHE / f"{area}-part-{z}.bin") and not spot:
            continue
        for src, deepest in srcs:
            b = src.box
            near = cfg.get("deep") if z == 17 and src is srcs[-1][0] else None
            if z > 15 and (deepest < 16 or z == 17 and not near):
                continue
            if near:
                b = (max(b[0], lon0 - near / M / k), max(b[1], lat0 - near / M), min(b[2], lon0 + near / M / k), min(b[3], lat0 + near / M))
            if spot:
                dy = spot[2] / M
                b = (max(b[0], spot[0] - dy / k), max(b[1], spot[1] - dy), min(b[2], spot[0] + dy / k), min(b[3], spot[1] + dy))
            x0, y0, x1, y1 = tile_range(z, *b)
            todo |= {(z, x, y) for x in range(x0, x1) for y in range(y0, y1)}
        todo, t0, n, mb = sorted(todo), time.time(), 0, 0
        for src, _ in srcs:
            if (n := int(width(z) / PX / src.dy + .3)) >= 8:
                src.little(2 ** int(np.log2(n)))
        with ThreadPoolExecutor(3) as ex:
            for at in range(0, len(todo), 480):          # saved in small parts, so that a stopped run loses little
                part, tiles = CACHE / f"{area}-part-{z}-{at:05}.bin", {}
                if whole_pack(part) and not spot:
                    continue
                for i in range(at, min(at + 480, len(todo)), 12):
                    tick()
                    tiles.update({r[0]: (r[1], []) for r in ex.map(job, todo[i:min(i + 12, at + 480)]) if r})
                if spot:
                    out.update(tiles)
                else:
                    write_pack(part, tiles)
                n, mb = n + len(tiles), mb + sum(len(b) for b, _ in tiles.values()) / 1e6
                print(area, "level", z, f"{min(at + 480, len(todo))} of {len(todo)}: {n} tiles, {mb:.1f} MB in {time.time() - t0:.0f} s", flush=True)
    return out, box


def heights(area, box):
    cfg = AREAS[area]
    c, r = .02, .02
    box = (box[0] - c, box[1] - r, box[2] + c, box[3] + r)
    reg = Grid(13, *[q * 64 for q in tile_range(7, *box)])
    reg.v = sample_planet(reg.lons, reg.lats)
    out = {}

    def lay(g, src, fade):
        # Only the part of the grid under the file, to stay small in memory.
        c0, c1 = np.searchsorted(g.lons, [src.box[0] - .01, src.box[2] + .01])
        r0, r1 = np.searchsorted(-g.lats, [-src.box[3] - .01, -src.box[1] + .01])
        part = g.v[r0:r1, c0:c1]
        rows = [np.stack(src.at(g.lons[c0:c1], g.lats[i:min(i + 257, r1)], 1, 1))[:, :256 if i + 257 < r1 else None] for i in range(r0, r1 - 1, 256)]
        v = np.concatenate(rows, 1)
        v, ok = v[0], v[1] > 0
        cell = width(g.z) / CELLS * M
        w = np.clip(nd.distance_transform_edt(np.pad(ok, 1), sampling=(cell, cell * np.cos(np.radians(g.lats.mean()))))[1:-1, 1:-1] / fade, 0, 1)
        w = w * w * (3 - 2 * w)
        d = (v - part)[w > .8]
        sink = float(np.median(d))
        print(f"  {src.name}: {sink:+.1f} m from the ground under it, moved to fit, spread {d.std():.1f} m", flush=True)
        part += np.where(ok, v - sink - part, 0) * w

    def lined_up(name, photo):
        guide = Raster(photo)
        placed(guide, Under(area, (guide.box[0] - .01, guide.box[1] - .01, guide.box[2] + .01, guide.box[3] + .01)))
        src = Raster(name)
        src.move = guide.move                            # both files cover the same ground, so they move alike
        return src

    for name, photo, fade in cfg["heights"]:
        lay(reg, lined_up(name, photo), fade)
    # Fade back to the planet map at the edge of the tiles that are kept, so that no step shows.
    x0, y0, x1, y1 = tile_range(13, *box)
    fr, fc = (np.clip(np.minimum(np.arange(n) - 2 - (lo - o) * CELLS, (hi - o) * CELLS - np.arange(n)) / 60, 0, 1).astype(np.float32)
              for n, lo, hi, o in zip(reg.v.shape, (y0, x0), (y1, x1), (reg.y0, reg.x0)))
    for i in range(0, len(fr), 512):
        f, land = np.minimum.outer(fr[i:i + 512], fc), sample_planet(reg.lons, reg.lats[i:i + 512])
        reg.v[i:i + 512] = land + (reg.v[i:i + 512] - land) * (f * f * (3 - 2 * f))

    def put(g, near):
        for x, y, t in g.tiles(lambda w, s, e, n: w < near[2] and e > near[0] and s < near[3] and n > near[1]):
            out[f"{g.z}/{x}/{y}"] = packed_heights(t)

    if cfg.get("fine"):
        src = lined_up(*cfg["fine"][:2])
        g = Grid(16, *[q * 8 for q in tile_range(13, *src.box)])
        r0, c0 = (g.y0 // 8 - reg.y0) * CELLS, (g.x0 // 8 - reg.x0) * CELLS
        near = reg.v[max(r0 - 8, 0):r0 + len(g.lats) // 8 + 12, max(c0 - 8, 0):c0 + len(g.lons) // 8 + 12]
        s = width(13) / CELLS
        rows = (reg.lats[max(r0 - 8, 0)] - g.lats) / s
        g.v = np.concatenate([nd.map_coordinates(near, np.meshgrid(q, (g.lons - reg.lons[max(c0 - 8, 0)]) / s, indexing="ij"), order=3, mode="nearest", output=np.float32) for q in np.array_split(rows, 12)])
        lay(g, src, cfg["fine"][2])
        while g.z > 13:
            put(g, src.box)
            g = g.half()
        r0, c0 = (g.y0 - reg.y0) * CELLS, (g.x0 - reg.x0) * CELLS
        reg.v[r0 + 1:r0 + g.v.shape[0] - 1, c0 + 1:c0 + g.v.shape[1] - 1] = g.v[1:-1, 1:-1]
    g = reg
    while True:
        put(g, box if g.z > 10 else (-180, -90, 180, 90))  # whole coarse tiles, so that nothing changes where one ends
        if g.z == 7:
            return out, box
        g = g.half()


def built(area, kind):
    """The files of an area that was built to the end, or None."""
    files = sorted(CACHE.glob(f"{area}-{'height' if kind == 'height' else 'part-*'}.bin"))
    levels = {f.stem.split("-")[2] for f in files} if kind == "detail" else {"13", "14", "15"}
    if not (CACHE / f"{area}.json").exists() or not files or not levels >= {"13", "14", "15"}:
        return None
    for f in files:
        if not whole_pack(f):
            raise SystemExit(f"{f} is cut off, build {area} again")
    return files


def join():
    """Puts the areas into the app's files. Tiles are copied one file at a time, so that little memory is needed."""
    if files := built("base", "detail"):
        packs = save("detail", DETAIL, files)
        write_text(OUT / "detail.json", json.dumps({"bands": DETAIL, "packs": packs, "mean": MEAN, "box": json.loads((CACHE / "base.json").read_text())["box"]}))
    else:
        print("the base isn't built to the end, so its photos stay as they are")
    areas = [a for a in AREAS if a != "base" and built(a, "detail") and built(a, "height")]
    if not areas:
        print("none of the other places is built to the end")
        return
    man = {"zones": [json.loads((CACHE / f"{a}.json").read_text()) for a in areas]}
    for kind, bands in (("height", HEIGHTS), ("detail", DETAIL)):
        man[kind] = {"bands": bands, "packs": save("close/" + kind, bands, [f for a in areas for f in built(a, kind)])}
    write_text(OUT / "close.json", json.dumps(man))


def save(folder, bands, files):
    where = defaultdict(dict)
    for f in files:
        with open(f, "rb") as d:
            n = struct.unpack("<I", d.read(4))[0]
            for key, (off, size, *extra) in json.loads(d.read(n)).items():
                where[pack_name(bands, *map(int, key.split("/")))].setdefault(key, (f, 4 + n + off, size, extra))

    def tiles():
        for name, some in where.items():
            blobs = {}
            for key, (f, at, size, extra) in some.items():
                with open(f, "rb") as d:
                    d.seek(at)
                    blobs[key] = (d.read(size), extra)
            yield name, blobs
    names = write_new(folder, tiles())
    swap(folder, names)
    print(folder, "files", len(names), "MB", round(sum(p.stat().st_size for p in (OUT / folder).glob("*.bin")) / 1e6, 1))
    return names


if __name__ == "__main__":
    os.environ.setdefault("GDAL_CACHEMAX", "96")         # megabytes
    CACHE.mkdir(parents=True, exist_ok=True)
    for area in sys.argv[1:] or [*AREAS, "join"]:
        if area == "join":
            join()
            continue
        t = time.time()
        blobs, box = photos(area)
        if "TRY" in os.environ:
            write_pack(CACHE / f"{area}-try.bin", blobs)
            continue
        if AREAS[area]["heights"]:
            hi, box = heights(area, box)
            write_pack(CACHE / f"{area}-height.bin", hi)
            print(area, "heights", len(hi), "MB", round(sum(len(b) for b, _ in hi.values()) / 1e6, 1))
        write_text(CACHE / f"{area}.json", json.dumps({"id": area, "box": [round(float(b), 5) for b in box], "max": 16, "place": True}))
        print(area, "done in", round(time.time() - t), "s", flush=True)
