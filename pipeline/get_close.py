"""Fetch the sharp photos and heights round the base and the other candidate sites into ../mars-data/close.

Sources, all free to use (CC0) and stored so that a part can be read without the whole file:
- HiRISE photos from the USGS copy, https://stac.astrogeology.usgs.gov/docs/data/mars/uncontrolled_hirise/
- CTX 20 m heights with their photo, https://stac.astrogeology.usgs.gov/docs/data/mars/ctxdtms
- HiRISE 1 m heights with their photo for Phlegra PM-1, https://stac.astrogeology.usgs.gov, collection mro_hirise_socet_dtms
  The University of Arizona made them. Its own server answered with error 500 twice on 26 December 2026, this is the USGS copy.
Planet heights come from pipeline/get_planet_heights.mjs.
"""
import urllib.request

import numpy as np
import rasterio
from rasterio.windows import Window, from_bounds

from common import *

DST = ROOT.parent / "mars-data" / "close"
S3 = "https://astrogeo-ard.s3-us-west-2.amazonaws.com/mars/mro/"
M = np.pi / 180 * 3396190
# name: (file, how much to shrink, box in degrees or None for all of it)
PHOTOS = {
    "base-056908": ("ESP_056908_2200_RED", 1, (-168.35, 39.62, -168.0, 40.04)),
    "base-094135": ("ESP_094135_2200_RED", 1, None),
    "base-093858": ("ESP_093858_2205_RED", 1, None),
    "base-093278": ("ESP_093278_2200_RED", 1, None),
    "base-060363-colour": ("ESP_060363_2200_COLOR", 2, None),
    "ap1-052490": ("ESP_052490_2200_RED", 2, None),
    "ap1-052701": ("ESP_052701_2200_RED", 2, None),
    "ap1-052490-core": ("ESP_052490_2200_RED", 1, (-157.95, 39.755, -157.85, 39.845)),
    "ap1-052490-colour": ("ESP_052490_2200_COLOR", 2, None),
    "ap9-060811": ("ESP_060811_2205_RED", 2, None),
    "ap9-060811-core": ("ESP_060811_2205_RED", 1, (-156.71, 39.975, -156.59, 40.065)),
    "ap9-060811-colour": ("ESP_060811_2205_COLOR", 2, None),
    "pm1-059507": ("ESP_059507_2155_RED", 2, None),
    "pm1-059507-core": ("ESP_059507_2155_RED", 1, (163.90, 35.185, 164.0, 35.275)),
    "pm1-059507-colour": ("ESP_059507_2155_COLOR", 2, None),
}
HEIGHTS = ["J20_052424_2201_XN_40N158W__J20_052490_2201_XN_40N158W", "J19_052068_2201_XN_40N158W__J20_052701_2200_XN_40N158W",
           "J16_050868_2201_XN_40N157W__J16_050934_2201_XN_40N157W", "K19_060811_2203_XN_40N156W__K18_060323_2203_XN_40N156W",
           "K16_059507_2158_XN_35N196W__K14_058795_2155_XN_35N196W"]
FINE = "hirise/controlled/dtm/ESP_059507_2155_ESP_058795_2155/"
FINE_FILES = {"pm1-1m_dtm.tif": "DTEEC_059507_2155_058795_2155_A01.tif", "pm1-1m_orthoimage.tif": "ESP_059507_2155_RED_C_01_ORTHO.tif"}


def photo(name, src, n, box):
    out = DST / f"{name}.tif"
    if out.exists():
        return
    with rasterio.open(f"/vsicurl/{S3}hirise/uncontrolled/{src}/{src}.tif", **({"OVERVIEW_LEVEL": 0} if n == 2 else {})) as d:
        w = Window(0, 0, d.width, d.height)
        if box:
            q = from_bounds(box[0] * M, box[1] * M, box[2] * M, box[3] * M, d.transform)
            w = q.round_offsets().round_lengths().intersection(w)
        p = dict(driver="GTiff", dtype=d.dtypes[0], count=d.count, width=int(w.width), height=int(w.height), crs=d.crs, nodata=d.nodata,
                 transform=d.window_transform(w), tiled=True, blockxsize=512, blockysize=512, compress="deflate", predictor=2, BIGTIFF="YES")
        part = out.with_suffix(".part")
        with rasterio.open(part, "w", **p) as o:
            for r in range(0, int(w.height), 1024):
                h = min(1024, int(w.height) - r)
                o.write(d.read(window=Window(w.col_off, w.row_off + r, w.width, h)), window=Window(0, r, w.width, h))
    part.replace(out)
    print(name, p["width"], p["height"], "MB", round(out.stat().st_size / 1e6), flush=True)


def whole(url, name):
    out = DST / name
    if out.exists():
        return
    part = out.with_suffix(".part")
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "mars-data-collector"}), timeout=60) as r, open(part, "wb") as f:
        while b := r.read(1 << 20):
            f.write(b)
    part.replace(out)
    print(name, "MB", round(out.stat().st_size / 1e6), flush=True)


if __name__ == "__main__":
    DST.mkdir(parents=True, exist_ok=True)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", GDAL_HTTP_MAX_RETRY=5, GDAL_HTTP_RETRY_DELAY=3, GDAL_CACHEMAX=256, GDAL_NUM_THREADS=2, GDAL_HTTP_USERAGENT="mars-data-collector"):
        for h in HEIGHTS:
            for k in ("dtm", "orthoimage"):
                whole(f"{S3}ctx/controlled/usgs/{h}/{h}_{k}.tif", f"{h[:10]}_{k}.tif")
        for name, f in FINE_FILES.items():
            whole(f"{S3}{FINE}{f}", name)
        for n, q in PHOTOS.items():
            photo(n, *q)
