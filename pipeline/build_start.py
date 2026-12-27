"""Smaller copies of the first height files, so that the first screen opens quickly.

height/0-*.bin holds levels 0 to 4 in two files of 3 MB. This splits the same tiles into files of
levels 0 to 2 and of levels 3 and 4. Run it again after build_heights.py.
"""
import json
import struct

from common import OUT, write_pack, write_text

BANDS = [[0, 2, 0], [3, 4, 3]]


def main():
    packs = {}
    for f in sorted((OUT / "height").glob("0-*.bin")):
        b = f.read_bytes()
        n = struct.unpack("<I", b[:4])[0]
        for key, (off, size, *extra) in json.loads(b[4:4 + n]).items():
            z, x, y = map(int, key.split("/"))
            lo, _, at = next(k for k in BANDS if k[0] <= z <= k[1])
            name = f"{lo}-{x >> (z - at)}-{y >> (z - at)}"
            packs.setdefault(name, {})[key] = (b[4 + n + off:4 + n + off + size], extra)
    for name, blobs in packs.items():
        write_pack(OUT / "start" / f"{name}.bin", blobs)
    write_text(OUT / "start.json", json.dumps({"bands": BANDS, "packs": sorted(packs)}, separators=(",", ":")))
    print(len(packs), "files")


main()
