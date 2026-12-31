"""Shared by the scripts here that split the planner's models into moving parts (Blender only).

A .bin file: header length (uint32), header (JSON), then for each piece its points (float x 3), normals (float x 3),
picture places (float x 2), colours as square roots (float x 4), extras (4 bytes: open sky, dust or glow, wear, lamp light)
and triangles (uint32). Everything is in Godot's axes: x right, y up, -z forward. scripts/parts.gd reads it.
"""
import json, struct, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FROM = ROOT.parent / "mars-habitat-simulator"
sys.path.insert(0, str(FROM / "models"))
sys.dont_write_bytecode = True
import kit                                   # noqa: E402
from kit import SURFACES                     # noqa: E402

plain_corners = kit.corners
seen, ids = {}, {}
def corners(part, cut, shift, out):
    a = len(out["look"]); plain_corners(part, cut, shift, out)
    seen["out"] = out
    seen.setdefault("tag", []).append(np.full(sum(len(v) for v in out["look"][a:]), ids["of"](part)))
kit.corners = corners

def gather(names_of, floor, reach=.8):
    """Bakes everything in kit.PARTS. names_of gives the group of each part."""
    seen.clear(); ids["of"] = names_of
    g = kit.gather(floor, reach, 1.0)
    P = np.concatenate(seen["out"]["p"]).astype(np.float32).reshape(-1, 3, 3)
    keep = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-9
    g["tag"] = np.concatenate(seen["tag"])[keep]
    return g

blob, head = bytearray(), {"groups": {}}
def write(name, g, sel, joint=(0, 0, 0)):
    """Adds one group, measured from its joint (Blender's axes)."""
    pieces = []
    for kind in np.unique(g["kind"][sel]):
        c = np.repeat(sel & (g["kind"] == kind), 3)
        flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        uv = g["uv"][c] / SURFACES[kind]["metres"]
        if not SURFACES[kind]["map"]: uv = uv * 0
        elif kind not in ("decal", "screen", "leaf"): uv = uv - np.floor(np.median(uv, 0))
        uv = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
        col = np.concatenate([np.sqrt(np.clip(g["rgb"][c], 0, 1)), np.ones((c.sum(), 1))], 1)
        lit = g["glow"][c] / 4 if kind in ("glow", "screen") else g["dust"][c]
        fx = np.round(np.clip(np.stack([g["ao"][c], lit, g["wear"][c], g["lit"][c]], 1), 0, 1) * 255).astype(np.uint8)
        f = [np.round(a, d).astype("<f4") + 0 for a, d in ((flip(g["p"][c] - np.array(joint, np.float32)), 5), (flip(g["n"][c]), 3), (uv, 4), (col, 3))]
        row = np.ascontiguousarray(np.concatenate([a.view(np.uint8).reshape(len(a), -1) for a in (*f, fx)], 1))
        _, first, inv = np.unique(row.view(np.dtype((np.void, row.shape[1]))).ravel(), return_index=True, return_inverse=True)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
        idx = rank[inv.ravel()].reshape(-1, 3)[:, ::-1]           # Godot's front faces turn the other way
        idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
        keep = first[order]
        for a in (*f, fx): blob.extend(a[keep].tobytes())
        blob.extend(idx.astype("<u4").tobytes())
        pieces.append([str(kind), len(keep), int(idx.size)])
    head["groups"][name] = pieces

IMPORT = """[remap]

importer="texture"
type="CompressedTexture2D"

[deps]

source_file="res://rover/surfaces/%s"

[params]

compress/mode=2
compress/high_quality=true
compress/normal_map=2
mipmaps/generate=true
detect_3d/compress_to=0
"""

def save(file):
    """Writes the file, and copies the pictures it needs."""
    kinds = sorted({p[0] for v in head["groups"].values() for p in v})
    head["surfaces"] = {k: SURFACES[k] for k in kinds}
    j = json.dumps(head).encode(); j += b" " * (-len(j) % 4)
    (ROOT / "rover/surfaces").mkdir(parents=True, exist_ok=True)
    (ROOT / file).parent.mkdir(exist_ok=True)
    (ROOT / file).write_bytes(struct.pack("<I", len(j)) + j + bytes(blob))

    maps = {SURFACES[k]["map"] for k in kinds} - {None}
    for f in [f"{m}-{t}.webp" for m in sorted(maps) for t in "cn"] + ["grunge.webp"]:
        src = FROM / "src/plan/models/surfaces" / f
        if src.exists():
            (ROOT / "rover/surfaces" / f).write_bytes(src.read_bytes())
            q = ROOT / "rover/surfaces" / (f + ".import")
            if not q.exists(): q.write_text(IMPORT % f)
    for k, v in head["groups"].items(): print("GROUP", k, sum(p[2] for p in v) // 3, [p[0] for p in v])
    print("KINDS", kinds, len(blob) // 1000, "KB")
