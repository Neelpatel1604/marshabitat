"""Cut the 5 m CTX photo around Erebus Montes into 512 px tiles, levels 8 to 12.

Source: Erebus_Montes_CTX_BlockAdj_dd, NASA/JPL/MSSS/USGS, use limits "none".
https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars/CTX_EZs/Erebus_Montes_CTX_BlockAdj_dd.tif
A 1.0 by 0.8 degree part of it is kept outside this project, in ../mars-data/landing-site.
"""
import io
import json
import sys
from collections import defaultdict

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from common import *

Image.MAX_IMAGE_PIXELS = None
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "mars-data" / "landing-site" / "erebus_ctx_5m.jpg"
BANDS = [(8, 10, 8), (11, 11, 9), (12, 12, 10)]
PX, TOP, LOW = 512, 12, 8
# Brightness and contrast of the online CTX photos here, so that the two can be mixed.
MEAN, SPREAD = 0.570, 0.122
EDGE = 2500                                              # metres over which the photo fades out

m = np.pi / 180 * 3396190
info = json.loads(SRC.with_suffix(".json").read_text())["bounds_deg"]
a = np.asarray(Image.open(SRC).convert("L"))
H, W = a.shape
dx, dy = (info["east"] - info["west"]) / W, (info["north"] - info["south"]) / H
west = info["west"] + MOSAIC_SHIFT[0] / (m * np.cos(np.radians(39.85)))
north = info["north"] + MOSAIC_SHIFT[1] / m

small = a[: H // 8 * 8, : W // 8 * 8].reshape(H // 8, 8, W // 8, 8).min((1, 3)) > 0
small = np.pad(nd.binary_fill_holes(nd.binary_closing(small, iterations=3)), 1)   # zeros inside are deep shadow
near = np.clip(nd.distance_transform_edt(small, sampling=(8 * dy * m, 8 * dx * m * np.cos(np.radians(39.85)))) / EDGE, 0, 1)
near = near * near * (3 - 2 * near)
ok = np.repeat(np.repeat(small[1:-1, 1:-1], 8, 0), 8, 1)
ok = np.pad(ok, ((0, H % 8), (0, W % 8)))
v = np.where(ok, (a - a[ok].mean()) / a[ok].std() * SPREAD + MEAN, MEAN).astype(np.float32)

# One sheet at the finest level, on whole tiles of the coarsest one. Red is the photo, green how much to use it.
f = 2 ** (TOP - LOW)
x0, y0, x1, y1 = (q * f for q in tile_range(LOW, west, north - H * dy, west + W * dx, north))
s = width(TOP) / PX
c = ((-180 + x0 * width(TOP) + (np.arange((x1 - x0) * PX) + .5) * s) - west) / dx - .5
r = (north - (90 - y0 * width(TOP) - (np.arange((y1 - y0) * PX) + .5) * s)) / dy - .5
c0, c1 = np.searchsorted(c, [0, W - 1])
r0, r1 = np.searchsorted(r, [0, H - 1])
photo = np.full((len(r), len(c)), MEAN, np.float32)
use = np.zeros_like(photo)
for k in range(r0, r1, 1024):
    rr, cc = np.meshgrid(r[k:min(k + 1024, r1)], c[c0:c1], indexing="ij")
    photo[k:k + rr.shape[0], c0:c1] = nd.map_coordinates(v, [rr, cc], order=1)
    use[k:k + rr.shape[0], c0:c1] = nd.map_coordinates(near, [rr / 8 + .5, cc / 8 + .5], order=1)

packs, n = defaultdict(dict), 0
for z in range(TOP, LOW - 1, -1):
    for y in range(photo.shape[0] // PX):
        for x in range(photo.shape[1] // PX):
            box = np.s_[y * PX:(y + 1) * PX, x * PX:(x + 1) * PX]
            u = use[box]
            if u.max() < .004:
                continue
            g = np.clip(photo[box], .12, 1)
            b = io.BytesIO()
            Image.fromarray((np.stack([g, u, g], 2) * 255).round().astype(np.uint8)).save(b, "JPEG", quality=76, subsampling=2 if u.min() > .996 else 0, optimize=True)
            X, Y = (x0 >> TOP - z) + x, (y0 >> TOP - z) + y
            packs[pack_name(BANDS, z, X, Y)][f"{z}/{X}/{Y}"] = (b.getvalue(), [int(u.min() > .996)])
            n += 1
    photo, use = (q.reshape(q.shape[0] // 2, 2, -1, 2).mean((1, 3)) for q in (photo, use))
for old in (OUT / "gray").glob("*.bin"):
    old.unlink()
for name, blobs in packs.items():
    write_pack(OUT / "gray" / f"{name}.bin", blobs)
# Everywhere else the online photos have this average, so ground here looks as bright as it really is.
(OUT / "gray.json").write_text(json.dumps({"mean": 0.56, "bands": BANDS, "packs": sorted(packs)}))
print("tiles", n, "packs", len(packs), "MB", round(sum(p.stat().st_size for p in (OUT / "gray").glob("*.bin")) / 1e6, 1))
