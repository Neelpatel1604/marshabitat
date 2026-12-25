"""Packs the three SWIM ice maps into one small picture for the planner.

Source: Morgan and others 2025, https://doi.org/10.3847/PSJ/ad9b24, files from https://swim.psi.edu/SWIM4MIMProducts.php
Put Ci_0_1.zip, Ci_1_5.zip and Ci_5.zip in data/raw/swim, then run: python pipeline/build_ice.py
Red is 0 to 1 m deep, green is 1 to 5 m, blue is over 5 m. 0 means no data, and 1 to 201 means -1 to +1.
"""
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "swim"
OUT = ROOT / "src" / "mars" / "ice.webp"
W, H = 7200, 2400  # 20 squares per degree, 180 W to 180 E, 60 N to 60 S

bands = []
for n in ("0_1", "1_5", "5"):
    with rasterio.open(f"zip://{RAW / f'Ci_{n}.zip'}!SWIM4MIM_Ci_{n}.tif") as f:
        a = f.read(1).astype(np.float32)
        print(n, a.shape, f.crs and f.crs.to_proj4(), f.bounds, f.nodata, "range", np.nanmin(a[a > -5]), np.nanmax(a))
        west, east = f.bounds.left, f.bounds.right
    assert a.shape == (H, W), a.shape
    if west > -1:  # 0 to 360 E, so put 180 W first
        a = np.roll(a, W // 2, axis=1)
    ok = np.isfinite(a) & (a > -5)
    v = np.where(ok, np.round((np.clip(np.where(ok, a, 0), -1, 1) + 1) * 20) * 5 + 1, 0).astype(np.uint8)
    bands.append(v)


def at(lon, lat):
    c, r = int(((lon + 180) % 360) * 20), int((60 - lat) * 20)
    return [None if b[r, c] == 0 else round((int(b[r, c]) - 101) / 100, 2) for b in bands]


Image.fromarray(np.stack(bands, 2)).save(OUT, lossless=True, quality=100, method=6, exact=True)
print("size", OUT.stat().st_size // 1000, "KB")
print("fresh ice crater 34.8 N 189.9 E", at(189.9, 34.8))
for name, lon, lat in (("Erebus base", -167.952, 39.858), ("Phoenix crater side 55 N", -120, 55), ("Equator", 0, 0), ("Tharsis 10 N", -110, 10)):
    print(name, at(lon, lat))
print("site squares", [[at(lon, lat) for lon in (-167.98, -167.93, -167.89)] for lat in (39.88, 39.82, 39.77)])
