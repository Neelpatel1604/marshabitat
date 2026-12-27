"""Smaller copies of the first files a visitor needs, so that the first screen and the base open quickly.

The normal files hold up to 85 tiles each. This puts the same tiles, unchanged, into files of a few tiles:
the planet's first heights, and the heights and close photos around the base.
Run it again after build_heights.py or build_detail.py.
"""
import json
import struct

from common import OUT, tile_range, write_pack, write_text

BASE = (-167.94, 39.85)
# Lowest level, highest level, level that names the file, and how far from the base to go in degrees.
HEIGHT = [(0, 2, 0, None), (3, 4, 3, None), (5, 6, 5, 6), (11, 12, 11, 0.2), (13, 14, 13, 0.06), (15, 15, 14, 0.04), (16, 16, 14, 0.03)]
DETAIL = [(11, 12, 11, 0.2), (13, 13, 12, 0.08), (14, 14, 13, 0.05), (15, 15, 14, 0.03)]


def split(kind, bands):
    packs = {}
    for f in sorted((OUT / kind).glob("*.bin")):
        lo, hi = next((b[0], b[1]) for b in json.loads((OUT / f"{kind}.json").read_text())["bands"] if b[0] == int(f.name.split("-")[0]))
        if not any(b[0] <= hi and b[1] >= lo for b in bands):
            continue
        data = f.read_bytes()
        n = struct.unpack("<I", data[:4])[0]
        for key, (off, size, *extra) in json.loads(data[4:4 + n]).items():
            z, x, y = map(int, key.split("/"))
            band = next((b for b in bands if b[0] <= z <= b[1]), None)
            if not band:
                continue
            low, _, at, reach = band
            px, py = x >> (z - at), y >> (z - at)
            if reach:
                (lon, lat), east = BASE, reach * 1.3
                x0, y0, x1, y1 = tile_range(at, lon - east, lat - reach, lon + east, lat + reach)
                if not (x0 <= px < x1 and y0 <= py < y1):
                    continue
            packs.setdefault(f"{low}-{px}-{py}", {})[key] = (data[4 + n + off:4 + n + off + size], extra)
    for name, blobs in packs.items():
        write_pack(OUT / "start" / kind / f"{name}.bin", blobs)
    print(kind, len(packs), "files", sum(len(b) for p in packs.values() for b, _ in p.values()) // 2**20, "MB")
    return {"bands": [b[:3] for b in bands], "packs": sorted(packs)}


write_text(OUT / "start.json", json.dumps({"height": split("height", HEIGHT), "detail": split("detail", DETAIL)}, separators=(",", ":")))
