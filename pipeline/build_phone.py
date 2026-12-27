"""Make a small self-contained map, for pages that may not contact other servers.

Reads the full tiles in public/tiles and writes dist-phone/tiles.
With the word "missions" it only does the rovers and landers again.
"""
import io
import json
import struct
import sys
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
# The phone link holds 256 MB in all, so the mission sites stop at coarser levels there.
SITES = {"height": [(7, 12, 6)], "gray": [(8, 12, 7)], "detail": [(13, 14, 9)]}
DETAIL = [(13, 13, 9), (14, 14, 11), (15, 15, 12)]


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


def webp(im, q):
    out = io.BytesIO()
    im.save(out, "WEBP", quality=q, method=4)
    return out.getvalue()


def lighter(t, quality=45):
    """A photo tile as WebP, about half the size."""
    k, b, e = t
    return k, min(b, webp(Image.open(io.BytesIO(b)), quality), key=len), e


def touches(key, box):
    z, x, y = map(int, key.split("/"))
    w = width(z)
    return -180 + x * w < box[2] and -180 + (x + 1) * w > box[0] and 90 - (y + 1) * w < box[3] and 90 - y * w > box[1]


def smaller(p):
    """One stop's pictures, at a size that suits a phone."""
    blobs = {}
    for k, b, e in read_pack(p):
        w, q = (400, 28) if "-drive-" in p.name else (540, 34)
        im = Image.open(io.BytesIO(b)).convert("RGB")
        im.thumbnail((w * 2.4, w * 0.6) if im.width > 1.9 * im.height else (w, w), Image.LANCZOS)
        blobs[k] = (min(b, webp(im, q), key=len), e)
    return p.stem, blobs


def missions():
    for old in [*DST.glob("missions/*.bin"), *DST.glob("sites/*/*.bin")]:
        old.unlink()
    with ProcessPoolExecutor(6) as ex:
        groups, n, size, held = {}, 0, 0, {}              # several stops share a file, so there are fewer to send
        for stem, blobs in ex.map(smaller, sorted((OUT / "missions").glob("*.bin")), chunksize=8):
            more = sum(len(b) for b, _ in blobs.values())
            if held and size + more > 2.5e6:
                write_pack(DST / "missions" / f"{n}.bin", held)
                n, size, held = n + 1, 0, {}
            held.update({f"{stem}#{k}": v for k, v in blobs.items()})
            size += more
            groups[stem] = str(n)
        write_pack(DST / "missions" / f"{n}.bin", held)
    (DST / "missions.json").write_text(json.dumps(groups, separators=(",", ":")))
    man = json.loads((OUT / "sites.json").read_text())
    for kind, bands in SITES.items():                    # fewer and larger files, without the finest level
        packs = defaultdict(dict)
        tiles = [t for p in (OUT / "sites" / kind).glob("*.bin") for t in read_pack(p) if pack_name(bands, *map(int, t[0].split("/")))]
        if kind != "height":
            with ThreadPoolExecutor(6) as ex:
                tiles = list(ex.map(lighter, tiles))
        for k, b, e in tiles:
            packs[pack_name(bands, *map(int, k.split("/")))][k] = (b, e)
        for name, blobs in packs.items():
            write_pack(DST / "sites" / kind / f"{name}.bin", blobs)
        man[kind] = {"bands": bands, "packs": sorted(packs)}
    man["zones"] = [{**z, "max": 14} for z in man["zones"]]
    (DST / "sites.json").write_text(json.dumps(man))
    for d in ("missions", "sites"):
        fs = [*(DST / d).rglob("*.bin")]
        print(d, "files", len(fs), "MB", round(sum(f.stat().st_size for f in fs) / 1e6, 1), flush=True)


def ground():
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
    # The phone only shows close photos inside the first base's strip, so the ones round it stay out.
    near = [t for p in (OUT / "detail").glob("*.bin") for t in read_pack(p) if pack_name(DETAIL, *map(int, t[0].split("/"))) and touches(t[0], h["siteBox"])]
    with ThreadPoolExecutor(4) as ex:
        save("detail", DETAIL, ex.map(lambda t: lighter(t, 62), near), {"mean": d["mean"]})


if __name__ == "__main__":
    if "missions" not in sys.argv:
        ground()
    missions()
