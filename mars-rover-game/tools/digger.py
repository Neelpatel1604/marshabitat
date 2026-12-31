"""Splits the planner's digging robot into moving parts for the game.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/digger.py
Reads ../mars-habitat-simulator/models without changing it. Writes digger/digger.bin. tools/parts.py says what is in it.
Groups: body, rockerL and rockerR (the beams that carry the wheels), armF and armB, drumF and drumB, and one wheel.
"""
import sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from parts import gather, head, kit, save, write
from kit import PARTS, Q                                     # noqa: E402
from objects import digger as D                              # noqa: E402

tags = {}
def tagged(f, name):
    def g(*a, **k):
        n = len(PARTS); f(*a, **k)
        for p in PARTS[n:]: tags.setdefault(id(p), name(*a))
    return g
end = {"now": ""}
plain_arm, plain_wheel = D.arm, D.wheel
def arm(f):
    end["now"] = "F" if f > 0 else "B"; n = len(PARTS); plain_arm(f)
    for p in PARTS[n:]:
        c = p.points().mean(0)                               # the cable glands belong to the body
        tags.setdefault(id(p), "body" if .54 < abs(c[0]) < .62 and abs(c[1]) < .72 and 1.20 < c[2] < 1.28 else "arm" + end["now"])
def wheel(*a):
    n = len(PARTS); plain_wheel(*a)
    for p in PARTS[n:]: p.name = "WHEEL"
D.drum = tagged(D.drum, lambda *_: "drum" + end["now"])
D.shoulder = tagged(D.shoulder, lambda *_: "body")
D.arm, D.wheel = arm, wheel

def group(p):
    if p.name == "WHEEL": return "none"                      # only there to shade what is round it
    if id(p) in tags: return tags[id(p)]
    P = p.points(); x = P[:, 0]
    if np.abs(x).min() >= .585 and x.min() * x.max() > 0 and (P[:, 2].min() + P[:, 2].max()) / 2 < .895: return "rockerR" if x[0] > 0 else "rockerL"
    return "body"

kit.reset(); Q.level, Q.size = 0, .18
D.digger()
S, O, A, W = D.SHOULDER, D.OUT, D.AXLE, D.WHEEL
joints = {"body": (0, 0, 0), "rockerL": (0, 0, .82), "rockerR": (0, 0, .82), "armF": (0, S.y, S.z), "armB": (0, -S.y, S.z), "drumF": (0, O, A), "drumB": (0, -O, A)}
g = gather(group, 0, .4)
for name, at in joints.items(): write(name, g, g["tag"] == name, at)
kit.reset(); Q.level, Q.size = 0, .18
plain_wheel(.5, .33, 30, 8, .06)
g = gather(lambda p: "wheel", None, .4)
write("wheel", g, np.ones(len(g["tag"]), bool))
head["joints"] = {k: [round(float(a), 4) for a in (v[0], v[2], -v[1])] for k, v in joints.items()}
head |= dict(wheel=[.905, .5, W], drum=D.DRUM, half=D.HALF)
save("digger/digger.bin")
