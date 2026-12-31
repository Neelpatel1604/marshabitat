"""Splits the planner's rover into moving parts for the game.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/rover.py
Reads ../mars-habitat-simulator/models without changing it. Writes rover/rover.bin and rover/surfaces/.
rover.bin: header length (uint32), header (JSON), then for each piece its points (float x 3), normals (float x 3),
picture places (float x 2), colours as square roots (float x 4), extras (4 bytes: open sky, dust or glow, wear, lamp light)
and triangles (uint32). Everything is in Godot's axes: x right, y up, -z forward, origin on the ground under the middle.
"""
import json, struct, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FROM = ROOT.parent / "mars-habitat-simulator"
sys.path.insert(0, str(FROM / "models"))
sys.dont_write_bytecode = True
import kit                                   # noqa: E402
from kit import PARTS, Q, SURFACES           # noqa: E402
from objects import rover as R               # noqa: E402

YS = (2.0, 0.0, -2.0)                        # front, middle, back
CORNER = {(s, y): i * 2 + (s > 0) for i, y in enumerate(YS) for s in (-1, 1)}      # FL FR ML MR RL RR
gear = []

def renamed(f, name):
    def g(*a, **k):
        n = len(PARTS); f(*a, **k)
        for p in PARTS[n:]: p.name = name
    return g

def running_gear(f=R.running_gear):
    n = len(PARTS); f(); gear.extend(PARTS[n:])

plain_wheel = R.wheel
R.wheel, R.spring, R.running_gear = renamed(R.wheel, "WHEEL"), renamed(R.spring, "SPRING"), running_gear

def group(p, ids):
    if id(p) not in ids: return "body"
    if p.name == "WHEEL": return "none"      # only there to shade what is round it
    P = p.points(); lo, hi = np.abs(P[:, 0]).min(), np.abs(P[:, 0]).max(); c = (P.min(0) + P.max(0)) / 2
    if P[:, 0].min() * P[:, 0].max() < 0: return "body"
    k = CORNER[(1 if c[0] > 0 else -1, min(YS, key=lambda y: abs(y - c[1])))]
    x, z = abs(c[0]), c[2]
    if p.name == "SPRING": return f"spring{k}"
    arm = f"{'lower' if z < .95 else 'upper'}{k}"
    if lo < .9 and 1.6 < hi < 1.8: return f"cable{k}" if p.mats[0].kind == "rubber" else arm if abs(z - .94) > .05 else f"rod{k}"
    for ax, az in ((.80, .80), (.86, 1.12), (1.12, .727), (1.18, 1.124)):      # bushes and cross tubes of the arms
        if abs(x - ax) < .015 and abs(z - az) < .015 and .05 < hi - lo < .13 and np.ptp(P[:, 1]) > .13: return arm
    if (lo > .97 and hi < 1.70 and hi - lo > .6 and .92 < z < .98) or (hi - lo < .08 and .90 < z < .99 and (abs(x - 1.66) < .02 or abs(x - 1.0) < .02) and abs(P[:, 1].max() - P[:, 1].min()) < .08): return f"rod{k}"
    return f"knuckle{k}" if lo >= 1.55 else "body"

plain_corners = kit.corners
seen, ids = {}, {}
def corners(part, cut, shift, out):
    a = len(out["look"]); plain_corners(part, cut, shift, out)
    seen["out"] = out
    seen.setdefault("tag", []).append(np.full(sum(len(v) for v in out["look"][a:]), ids["of"](part)))
kit.corners = corners

def gather(names_of, floor):
    seen.clear(); ids["of"] = names_of
    g = kit.gather(floor, .8, 1.0)
    P = np.concatenate(seen["out"]["p"]).astype(np.float32).reshape(-1, 3, 3)
    keep = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 1e-9
    g["tag"] = np.concatenate(seen["tag"])[keep]
    return g

blob, head = bytearray(), {"groups": {}}
def write(name, g, sel):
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
        f = [np.round(a, d).astype("<f4") + 0 for a, d in ((flip(g["p"][c]), 5), (flip(g["n"][c]), 3), (uv, 4), (col, 3))]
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

kit.reset(); Q.level, Q.size = 0, .35
R.rover()
mine = {id(p) for p in gear}
g = gather(lambda p: group(p, mine), 0)
for name in sorted(set(g["tag"]) - {"none"}): write(str(name), g, g["tag"] == name)
kit.reset(); Q.level, Q.size = 0, .35
plain_wheel()
g = gather(lambda p: "wheel", None)
write("wheel", g, np.ones(len(g["tag"]), bool))

# Joints on the right-hand side, as (x, y up, z from the wheel's own line). The left side is mirrored.
head |= dict(order=["FL", "FR", "ML", "MR", "RL", "RR"], wheel_z=[-2.0, 0.0, 2.0], wheel=[2.2, .85], radius=R.RAD, tread=.046, width=R.WIDE, kingpin=1.70,
             lower=[[.80, .80], [1.68, .60]], upper=[[.86, 1.12], [1.68, 1.13]],
             spring=[[1.42, .68, 0], [1.16, 1.40, 0]], rod=[[1.0, .94, -.16], [1.66, .96, -.15]], cable=[[.85, 1.215, .13], [1.66, 1.02, .11]])
kinds = sorted({p[0] for v in head["groups"].values() for p in v})
head["surfaces"] = {k: SURFACES[k] for k in kinds}
j = json.dumps(head).encode(); j += b" " * (-len(j) % 4)
(ROOT / "rover/surfaces").mkdir(parents=True, exist_ok=True)
(ROOT / "rover/rover.bin").write_bytes(struct.pack("<I", len(j)) + j + bytes(blob))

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
maps = {SURFACES[k]["map"] for k in kinds} - {None}
for f in [f"{m}-{t}.webp" for m in sorted(maps) for t in "cn"] + ["grunge.webp"]:
    src = FROM / "src/plan/models/surfaces" / f
    if src.exists():
        (ROOT / "rover/surfaces" / f).write_bytes(src.read_bytes())
        q = ROOT / "rover/surfaces" / (f + ".import")
        if not q.exists(): q.write_text(IMPORT % f)
for k, v in head["groups"].items(): print("GROUP", k, sum(p[2] for p in v) // 3, [p[0] for p in v])
once = sum(p[2] for v in head["groups"].values() for p in v) // 3
print("ROVER", once, "triangles in the file,", once + 5 * sum(p[2] for p in head["groups"]["wheel"]) // 3, "drawn,", len(blob) // 1000, "KB", kinds)
