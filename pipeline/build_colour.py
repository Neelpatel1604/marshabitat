"""Pack the coarse levels of the planet's colour map, so that the app needs 104 fewer requests to NASA for a first look.

The tiles are NASA's own files, unchanged. pipeline/build_phone.py fetched them into data/trek.
"""
import json
from collections import defaultdict

from common import *

BANDS = [(0, 2, 0), (3, 4, 3), (5, 5, 4)]

packs = defaultdict(dict)
for f in sorted((ROOT / "data" / "trek").glob("*.jpg")):
    z, x, y = map(int, f.stem.split("-"))
    if (name := pack_name(BANDS, z, x, y)) and f.stat().st_size > 500:
        packs[name][f"{z}/{x}/{y}"] = (f.read_bytes(), [])
for name, blobs in packs.items():
    write_pack(OUT / "colour" / f"{name}.bin", blobs)
(OUT / "colour.json").write_text(json.dumps({"mean": 0, "bands": BANDS, "packs": sorted(packs)}))
print("tiles", sum(map(len, packs.values())), "files", len(packs), "MB", round(sum(p.stat().st_size for p in (OUT / "colour").glob("*.bin")) / 1e6, 1))
