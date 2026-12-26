"""Merge MOLA (planet), Mars Express with MOLA (163 m, round the base), CTX (22 m) and HiRISE (1 m) heights into one tile pyramid."""
import json
from collections import defaultdict

import numpy as np
import rasterio
from scipy import ndimage as nd

from common import *
from grid import Grid, packed_heights, sample_mola, sample_planet

class Raster:
    """A raster whose pixels are linear in longitude and latitude."""

    def __init__(self, name, move=(0, 0)):
        with rasterio.open(RAW / name) as d:
            a = d.read(1)
            cs = d.crs.to_dict()
            rad = cs.get("R") or cs.get("a")
            m = np.pi / 180 * rad
            k = m * np.cos(np.radians(cs.get("lat_ts", 0)))
            self.w = cs.get("lon_0", 0) + d.bounds.left / k
            self.n = d.bounds.top / m
            self.dx, self.dy = d.res[0] / k, d.res[1] / m
            self.w += move[0] / (m * np.cos(np.radians(self.n)))
            self.n += move[1] / m
        if self.w > 180:
            self.w -= 360
        self.ok = a > -30000
        self.a = a
        h, w = a.shape
        self.box = (self.w, self.n - h * self.dy, self.w + w * self.dx, self.n)

    def sample(self, lons, lats, feather_m):
        """Heights and a 0..1 blend weight that fades over feather_m at the data edge."""
        c, r = (lons - self.w) / self.dx - 0.5, (self.n - lats) / self.dy - 0.5
        rr, cc = np.meshgrid(r.astype(np.float32), c.astype(np.float32), indexing="ij")
        px = self.dy * 59274.7
        s = max(1, int(feather_m / px / 12))
        ok = np.pad(self.ok[::s, ::s], 1)
        dist = nd.distance_transform_edt(ok).astype(np.float32) * s * px
        wt = nd.map_coordinates(dist, [rr / s + 1, cc / s + 1], order=1, cval=0)
        wt = np.clip((wt - 2 * s * px) / feather_m, 0, 1)
        filled = np.where(self.ok, self.a, self.a[self.ok].mean()).astype(np.float32)
        return nd.map_coordinates(filled, [rr, cc], order=1, mode="nearest"), wt * wt * (3 - 2 * wt)


packs = defaultdict(dict)


def add(grid, keep=lambda *b: True):
    n = 0
    for x, y, t in grid.tiles(keep):
        packs[pack_name(HEIGHT_BANDS, grid.z, x, y)][f"{grid.z}/{x}/{y}"] = packed_heights(t)
        n += 1
    print("level", grid.z, "tiles", n, flush=True)


# Whole planet, levels 6 down to 0. The border wraps across the date line.
g = Grid(6, 0, 0, 128, 64)
g.v = sample_mola((g.lons + 180) % 360 - 180, g.lats)
seam = (g.v[:, 1] + g.v[:, -2]) / 2                      # identical values on both sides
g.v[:, 1] = g.v[:, -2] = seam
for row in (1, -2):
    g.v[row, :] = g.v[row, 1:-2].mean()                  # one height at each pole
while True:
    add(g)
    if g.z == 0:
        break
    g = g.half()
    g.v[:, 0], g.v[:, -1] = g.v[:, -3], g.v[:, 2]

ctx, site = Raster("ctx_dtm.tif", STEREO_SHIFT), Raster("site_dtm.img")
print("ctx box", ctx.box, "\nsite box", site.box)


def overlaps(box):
    return lambda w, s, e, n: w < box[2] and e > box[0] and s < box[3] and n > box[1]


# Put both sets on the same vertical footing before blending.
lo, la = np.linspace(site.box[0], site.box[2], 400), np.linspace(site.box[3], site.box[1], 500)
hs, ws = site.sample(lo, la, 50)
hc, wc = ctx.sample(lo, la, 50)
d = (hs - hc)[(ws > .99) & (wc > .99)]
print(f"HiRISE minus CTX: median {np.median(d):.2f} m, spread {d.std():.2f} m")
ctx.a = np.where(ctx.ok, ctx.a + np.median(d), ctx.a)
lo2, la2 = np.linspace(ctx.box[0], ctx.box[2], 300), np.linspace(ctx.box[3], ctx.box[1], 300)
hc, wc = ctx.sample(lo2, la2, 2000)
dm = (hc - sample_planet(lo2, la2))[wc > .99]
print(f"CTX (shifted) minus planet: median {np.median(dm):.2f} m, spread {dm.std():.2f} m")

# Region at level 13, aligned to level 7 tiles.
r7 = tile_range(7, *ctx.box)
reg = Grid(13, *[v * 64 for v in r7])
reg.v = sample_planet(reg.lons, reg.lats)
hc, wc = ctx.sample(reg.lons, reg.lats, 2000)
# Bend the regional heights to meet the detailed ones, so no step shows at the edge.
h1, w1 = site.sample(reg.lons, reg.lats, 100)
known = w1 > .99
gap = np.where(known, h1 - hc, 0)
r0, r1 = np.where(known.any(1))[0][[0, -1]]
c0, c1 = np.where(known.any(0))[0][[0, -1]]
m = 130                                                  # about 2.6 km around the site
box = np.s_[max(r0 - m, 0):r1 + m, max(c0 - m, 0):c1 + m]
away, near = nd.distance_transform_edt(~known[box], return_indices=True)
g = nd.gaussian_filter(gap[box][tuple(near)], 4)
fade = np.clip(1 - away * 20.4 / 2400, 0, 1)
hc[box] += np.where(known[box], 0, g * fade * fade * (3 - 2 * fade))
reg.v += (hc - reg.v) * wc

# Site at level 17, aligned to level 13 tiles.
s13 = tile_range(13, *site.box)
fine = Grid(17, *[v * 16 for v in s13])
c = (fine.lons - reg.lons[0]) / (reg.lons[1] - reg.lons[0])
r = (reg.lats[0] - fine.lats) / (reg.lats[0] - reg.lats[1])
rr, cc = np.meshgrid(r.astype(np.float32), c.astype(np.float32), indexing="ij")
fine.v = nd.map_coordinates(reg.v, [rr, cc], order=1, mode="nearest")
hs, ws = site.sample(fine.lons, fine.lats, 120)
fine.v += (hs - fine.v) * ws
del rr, cc, hs
np.save(ROOT / "data" / "site_l17.npy", fine.v)

g = fine
while g.z > 13:
    add(g, overlaps(site.box))
    g = g.half()
r0, c0 = (g.y0 - reg.y0) * CELLS, (g.x0 - reg.x0) * CELLS
reg.v[r0 + 1:r0 + g.v.shape[0] - 1, c0 + 1:c0 + g.v.shape[1] - 1] = g.v[1:-1, 1:-1]
g = reg
while g.z >= 7:
    add(g, overlaps(ctx.box))
    if g.z == 7:
        break
    if g.x0 % 2 or g.y0 % 2:
        raise SystemExit("region is not aligned")
    g = g.half()

for name, blobs in packs.items():
    write_pack(OUT / "height" / f"{name}.bin", blobs)
size = sum(p.stat().st_size for p in (OUT / "height").glob("*.bin"))
(OUT / "height.json").write_text(json.dumps({
    "bands": HEIGHT_BANDS, "packs": sorted(packs), "ctxBox": ctx.box, "siteBox": site.box}))
print("packs", len(packs), "MB", round(size / 1e6, 1))
