"""Splits the planner's humanoid robot into limbs for the game, and makes a tool box for it to carry.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/robot.py
Reads ../mars-habitat-simulator/models without changing it. Writes robot/robot.bin. Each limb is measured from its own joint.
"""
import math, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from parts import gather, head, kit, save, write
from kit import PARTS, Q, Group, place, crate, sand          # noqa: E402
from objects import robot as R                               # noqa: E402

LIFT = .002                                                  # the soles then stand on 0
SHOULDER, WAIST, NECK = 1.368, .945, 1.490
tags, joint = {}, {}

def limb(name, at, build):
    with Group() as g: build()
    place(g.objs, at); joint[name] = at
    for p in g.objs: tags[id(p)] = name

kit.reset(); Q.level, Q.size, Q.off = 0, .12, .00065
with Group() as g: R.torso("7", 0)
place(g.objs, (0, 0, LIFT)); joint["pelvis"] = (0, 0, R.HIP + LIFT); joint["chest"] = (0, 0, WAIST + LIFT)
for p in g.objs:
    P = p.points(); tags[id(p)] = "pelvis" if (P[:, 2].min() + P[:, 2].max()) / 2 < .957 + LIFT else "chest"
limb("head", (0, 0, 0), lambda: R.head(0, 0)); place([p for p in PARTS if tags[id(p)] == "head"], (0, 0, LIFT)); joint["head"] = (0, 0, NECK + LIFT)
for s, k in ((-1, "L"), (1, "R")):
    x, y = s * .098, s * .205
    limb("thigh" + k, (x, 0, R.HIP + LIFT), lambda: R.thigh(s))
    limb("shin" + k, (x, 0, R.HIP - R.THIGH + LIFT), lambda: R.shin(0.0, math.radians(18)))
    limb("foot" + k, (x, 0, R.HIP - R.THIGH - R.SHIN + LIFT), R.foot)
    limb("upper" + k, (y, -.004, SHOULDER + LIFT), lambda: R.upper(s))
    limb("fore" + k, (y, -.004, SHOULDER - R.UPPER + LIFT), lambda: R.forearm(s, math.radians(25)))
    limb("hand" + k, (y, -.004, SHOULDER - R.UPPER - R.FORE - .006 + LIFT), lambda: R.hand(s, math.radians(20)))
g = gather(lambda p: tags[id(p)], 0, .16)
for name in joint: write(name, g, g["tag"] == name, joint[name])
kit.reset(); Q.level, Q.size, Q.off = 0, .3, 0.0
crate((0, 0, 0), (.355, .30, .27), sand(), 0, "TOOLS")
g = gather(lambda p: "box", None, .3)
write("box", g, np.ones(len(g["tag"]), bool))
P = g["p"]; print("box from", P.min(0), "to", P.max(0))
head["joints"] = {k: [round(a, 4) for a in (v[0], v[2], -v[1])] for k, v in joint.items()}
head |= dict(thigh=R.THIGH, shin=R.SHIN, sole=.087, upper=R.UPPER, fore=R.FORE)
save("robot/robot.bin")
