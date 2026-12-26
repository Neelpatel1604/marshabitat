"""Make a small self-contained map, for pages that may not contact other servers.

Reads the full tiles in public/tiles and writes dist-phone/tiles.
"""
import io
import json
import struct
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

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


def smaller(p):
    """One stop's pictures, at a size that suits a phone."""
    blobs = {}
    for k, b, e in read_pack(p):
        if "-drive-" not in p.name:
            im = Image.open(io.BytesIO(b))
            im.thumbnail((2800, 640) if im.width > 1.9 * im.height else (960, 960), Image.LANCZOS)
            out = io.BytesIO()
            im.save(out, "JPEG", quality=70, optimize=True, progressive=True)
            b = min(b, out.getvalue(), key=len)
        blobs[k] = (b, e)
    write_pack(DST / "missions" / p.name, blobs)


def missions():
    for old in DST.glob("missions/*.bin"):
        old.unlink()
    with ProcessPoolExecutor(6) as ex:
        list(ex.map(smaller, sorted((OUT / "missions").glob("*.bin")), chunksize=8))
    for f in (OUT / "sites").glob("*/*.bin"):
        (DST / "sites" / f.parent.name).mkdir(parents=True, exist_ok=True)
        (DST / "sites" / f.parent.name / f.name).write_bytes(f.read_bytes())
    (DST / "sites.json").write_bytes((OUT / "sites.json").read_bytes())
    for d in ("missions", "sites"):
        fs = [*(DST / d).rglob("*.bin")]
        print(d, "files", len(fs), "MB", round(sum(f.stat().st_size for f in fs) / 1e6, 1), flush=True)


if __name__ == "__main__":
    CACHE.mkdir(parents=True, exist_ok=True)
    ids = [(z, y, x) for z in range(6) for y in range(2**z) for x in range(2 ** (z + 1))]
    with ThreadPoolExecutor(8) as ex:
        colour = list(ex.map(trek, ids))
    save("colour", GLOBAL, colour, {"mean": 0})
    for old in [*DST.glob("*/*.bin"), *DST.glob("sites/*/*.bin")]:
        if old.parent.name not in ("colour", "missions"):
            old.unlink()
    g = json.loads((OUT / "gray.json").read_text())
    save("gray", g["bands"], (t for p in (OUT / "gray").glob("*.bin") for t in read_pack(p)), {"mean": g["mean"]})
    h = json.loads((OUT / "height.json").read_text())
    save("height", HEIGHTS, (t for p in (OUT / "height").glob("*.bin") for t in read_pack(p)),
         {"ctxBox": h["ctxBox"], "siteBox": h["siteBox"]})
    d = json.loads((OUT / "detail.json").read_text())
    save("detail", DETAIL, (t for p in (OUT / "detail").glob("*.bin") for t in read_pack(p)), {"mean": d["mean"]})
    missions()
