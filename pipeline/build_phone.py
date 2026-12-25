"""Make a small self-contained map, for pages that may not contact other servers.

Reads the full tiles in public/tiles and writes dist-phone/tiles.
"""
import io
import json
import struct
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from common import *

DST = ROOT / "dist-phone" / "tiles"
CACHE = ROOT / "data" / "trek"
TREK = ("https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m"
        "/1.0.0/default/default028mm/{z}/{y}/{x}.jpg")
GLOBAL = [(0, 2, 0), (3, 4, 1), (5, 5, 2)]
HEIGHTS = GLOBAL + [(7, 10, 7), (11, 13, 9), (14, 15, 11), (16, 16, 12)]
DETAIL = [(11, 13, 9), (14, 14, 11), (15, 15, 12)]


def read_pack(p):
    b = p.read_bytes()
    n = struct.unpack("<I", b[:4])[0]
    for k, (off, size, *extra) in json.loads(b[4:4 + n]).items():
        yield k, b[4 + n + off:4 + n + off + size], extra


def save(kind, bands, tiles, extra):
    packs = defaultdict(dict)
    for k, b, e in tiles:
        name = pack_name(bands, *map(int, k.split("/")))
        if name:
            packs[name][k] = (b, e)
    for name, blobs in packs.items():
        write_pack(DST / kind / f"{name}.bin", blobs)
    (DST / f"{kind}.json").write_text(json.dumps({**extra, "bands": bands, "packs": sorted(packs)}))
    mb = sum(f.stat().st_size for f in (DST / kind).glob("*.bin")) / 1e6
    print(kind, "files", len(packs), "MB", round(mb, 1), flush=True)


def trek(t):
    z, y, x = t
    f = CACHE / f"{z}-{x}-{y}.jpg"
    for i in range(4):
        if f.exists() and f.stat().st_size > 500:
            break
        try:
            f.write_bytes(urllib.request.urlopen(TREK.format(z=z, x=x, y=y), timeout=15).read())
        except OSError:
            time.sleep(1 + i)
    out = io.BytesIO()                                   # the originals are about 50 KB each
    Image.open(f).convert("RGB").save(out, "JPEG", quality=78, optimize=True)
    return f"{z}/{x}/{y}", out.getvalue(), []


def region():
    """Photos around the site from the CC0 USGS image, about 22 m per pixel."""
    with rasterio.open(RAW / "ctx_ortho.tif") as d:
        a, m = d.read(1), np.pi / 180 * 3396190
        w, n, s = d.bounds.left / m, d.bounds.top / m, d.res[0] / m
    ok = a > -30000
    lo, hi = np.percentile(a[ok], [.5, 99.5])
    mean = float(a[ok].mean())
    v = (np.where(ok, a, mean) - lo) / (hi - lo)
    v = np.clip(v, 0, 1) * .75 + .15
    mean = float(v[ok].mean())
    pad = 1400                                           # black beyond the photo means no data
    v = np.pad(np.where(ok, v, 0), pad)
    small = v[: v.shape[0] // 8 * 8, : v.shape[1] // 8 * 8].reshape(v.shape[0] // 8, 8, -1, 8).min((1, 3)) > 0
    small = nd.binary_closing(small, iterations=3)       # ignore small holes, fade only at the outer edge
    edge = np.clip(nd.distance_transform_edt(small) * 8 * s * m / 6000, 0, 1)
    edge = nd.gaussian_filter(edge * edge * (3 - 2 * edge), 3)
    out, h = [], a.shape[0]
    for z in (8, 9, 10):
        x0, y0, x1, y1 = tile_range(z, w, n - h * s, w + a.shape[1] * s, n)
        px, r = width(z) / 512, max(1, round(width(z) / 512 / s))
        b = v[: v.shape[0] // r * r, : v.shape[1] // r * r]
        b = b.reshape(b.shape[0] // r, r, -1, r)
        b = np.where((b == 0).any((1, 3)), 0, b.mean((1, 3)))
        for y in range(y0, y1):
            for x in range(x0, x1):
                c = (-180 + x * width(z) + (np.arange(512) + .5) * px - w) / s + pad
                q = (n - (90 - y * width(z) - (np.arange(512) + .5) * px)) / s + pad
                ci, qi = (np.clip((t / r).astype(int), 0, k - 1) for t, k in ((c, b.shape[1]), (q, b.shape[0])))
                f = io.BytesIO()
                fade = nd.map_coordinates(edge, np.meshgrid(q / 8, c / 8, indexing="ij"), order=1)
                g = b[np.ix_(qi, ci)]                    # red holds the photo, green how much to use it
                rgb = np.stack([g, fade, g], 2) * 255
                Image.fromarray(rgb.astype(np.uint8)).save(f, "JPEG", quality=88, subsampling=0)
                out.append((f"{z}/{x}/{y}", f.getvalue(), []))
    return out, mean


if __name__ == "__main__":
    import rasterio
    from scipy import ndimage as nd
    CACHE.mkdir(parents=True, exist_ok=True)
    ids = [(z, y, x) for z in range(6) for y in range(2**z) for x in range(2 ** (z + 1))]
    with ThreadPoolExecutor(8) as ex:
        colour = list(ex.map(trek, ids))
    save("colour", GLOBAL, colour, {"mean": 0})
    gray, mean = region()
    save("gray", [(8, 10, 8)], gray, {"mean": round(mean, 3)})
    h = json.loads((OUT / "height.json").read_text())
    save("height", HEIGHTS, (t for p in (OUT / "height").glob("*.bin") for t in read_pack(p)),
         {"ctxBox": h["ctxBox"], "siteBox": h["siteBox"]})
    d = json.loads((OUT / "detail.json").read_text())
    save("detail", DETAIL, (t for p in (OUT / "detail").glob("*.bin") for t in read_pack(p)), {"mean": d["mean"]})
