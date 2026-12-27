"""Shared grid maths and pack format.

Tiles use a geographic quadtree: level z has 2^(z+1) x 2^z tiles, starting at
longitude -180, latitude +90. This matches NASA Trek and the Esri CTX service.
"""
import json
import shutil
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "public" / "tiles"
# Metres (east, north) that each map has to move to line up with the detailed HiRISE strip.
# Found by matching pictures in four slices of the strip. The stereo heights agree to about 50 m.
STEREO_SHIFT = (265, -472)
MOSAIC_SHIFT = (-57, 38)
CELLS = 64          # cells across one height tile
SIDE = CELLS + 3    # 65 edge-to-edge samples plus one border sample per side


def width(z):
    return 180.0 / 2**z


def tile_range(z, west, south, east, north):
    w = width(z)
    e = 1e-9
    return (int((west + 180) / w + e), int((90 - north) / w + e),
            int(np.ceil((east + 180) / w - e)), int(np.ceil((90 - south) / w - e)))


def write_pack(path, blobs):
    """blobs: {"z/x/y": (bytes, extra list)}. Header maps key to [offset, length, *extra]."""
    path.parent.mkdir(parents=True, exist_ok=True)
    index, off = {}, 0
    for k, (b, extra) in blobs.items():
        index[k] = [off, len(b), *extra]
        off += len(b)
    head = json.dumps(index, separators=(",", ":")).encode()
    head += b" " * (-(len(head) + 4) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<I", len(head)))
        f.write(head)
        for b, _ in blobs.values():
            f.write(b)


def swap(folder):
    """Put the new tiles in public/tiles/FOLDER.new in the place of the old ones, which are kept in data/tiles-last."""
    new, old, last = OUT / f"{folder}.new", OUT / folder, ROOT / "data" / "tiles-last" / folder
    if old.exists():
        shutil.rmtree(last, ignore_errors=True)
        shutil.copytree(old, last)
    old.mkdir(parents=True, exist_ok=True)
    keep = set()
    for f in new.glob("*.bin"):
        keep.add(f.name)
        f.replace(old / f.name)
    for f in old.glob("*.bin"):
        if f.name not in keep:
            f.unlink()
    new.rmdir()


def pack_name(bands, z, x, y):
    for lo, hi, key in bands:
        if lo <= z <= hi:
            s = z - key
            return f"{lo}-{x >> s}-{y >> s}"
    return None


# (lowest level, highest level, level whose tile names the pack)
HEIGHT_BANDS = [(0, 4, 0), (5, 6, 3), (7, 10, 7), (11, 13, 10), (14, 15, 12), (16, 17, 14)]
DETAIL_BANDS = [(11, 12, 10), (13, 14, 12), (15, 16, 14)]
