"""Splits the planner's rover into moving parts for the game.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/rover.py
Reads ../mars-habitat-simulator/models without changing it. Writes rover/rover.bin and rover/surfaces/.
The origin is on the ground under the middle. tools/parts.py says what is in the file.
"""
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from parts import gather, head, blob, kit, save, write
from kit import PARTS, Q           # noqa: E402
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
save("rover/rover.bin")
once = sum(p[2] for v in head["groups"].values() for p in v) // 3
print("ROVER", once, "triangles in the file,", once + 5 * sum(p[2] for p in head["groups"]["wheel"]) // 3, "drawn,", len(blob) // 1000, "KB")
