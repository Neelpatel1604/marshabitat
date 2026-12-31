"""Splits the planner's Starship into moving parts for the game: flaps, middle engines, legs and the cargo door.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/starship.py
Reads ../mars-habitat-simulator/models without changing it. Writes starship/starship.bin. Origin: on the ground, in the middle.
"""
import math, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from parts import gather, head, kit, save, write
from kit import PARTS, Q                     # noqa: E402
from objects import starship as S            # noqa: E402

tags, joint, axis, count = {}, {}, {}, dict(flap=0, engine=0, leg=0)
godot = lambda v: [round(float(a), 4) for a in (v[0], v[2], -v[1])]

def tag(parts, name):
    for p in parts: tags[id(p)] = name

plain_flap, plain_cover, plain_engine, plain_leg, plain_door, plain_crane = S.flap, S.hinge_cover, S.engine, S.leg, S.door, S.crane
cover_at = []
def cover(*a): cover_at.append(len(PARTS)); plain_cover(*a)
def flap(s, pts, root, hinge, thick):
    n = len(PARTS); plain_flap(s, pts, root, hinge, thick)
    k = count["flap"]; count["flap"] += 1; name = f"flap{k}"; tag(PARTS[n:cover_at[-1]], name)
    t = math.radians(20 * s) if k % 2 else 0.0                       # the front pair is turned towards the bare side
    turn = lambda x, z: np.array([s * x * math.cos(t) + .02 * math.sin(t), s * x * math.sin(t) - .02 * math.cos(t), z])
    a, b = turn(*hinge[0]), turn(*hinge[1]); joint[name] = a; axis[name] = (b - a) / np.linalg.norm(b - a)
def engine(x, y, bell, long, vac):
    n = len(PARTS); plain_engine(x, y, bell, long, vac)
    if not vac: name = f"engine{count['engine']}"; count["engine"] += 1; tag(PARTS[n:], name); joint[name] = (x, y, S.BASE + 2.7)
plain_place, placed = S.place, []
def put(objs, *a, **k): placed.append((objs, len(PARTS))); plain_place(objs, *a, **k)
S.place = put
def leg(t, tight=0):
    placed.clear(); plain_leg(t, tight); name = f"leg{count['leg']}"; count["leg"] += 1      # the housing is placed first and stays
    tag(PARTS[placed[0][1]:], name); joint[name] = ((S.R + .25) * math.cos(t), (S.R + .25) * math.sin(t), S.BASE + 1.9); axis[name] = (-math.sin(t), math.cos(t), 0)
    for p in PARTS[placed[0][1]:]:
        if p.points()[:, 2].min() < -1: tags[id(p)] = "none"                                   # a post under the ground
def door():
    n = len(PARTS); placed.clear(); plain_door(); leaf, after = placed[-1]; tag(leaf, "door")
    for p in PARTS[after:]:                                                                    # the rams only show with an open door
        P = p.points()
        if np.ptp(P, 0).max() > .9 or P[:, 1].mean() > S.R + 1: tags[id(p)] = "crane"
    for p in PARTS[n:after]:
        if p.name.startswith(("Sill plate", "Sill grip")): tags[id(p)] = "crane"
    joint["door"] = (0, S.R + .22, S.HIGH + .9); axis["door"] = (1, 0, 0)
def crane():
    n = len(PARTS); plain_crane(); tag(PARTS[n:], "crane")
S.flap, S.hinge_cover, S.engine, S.leg, S.door, S.crane = flap, cover, engine, leg, door, crane

kit.reset(); Q.level, Q.size = 0, 1.2
S.starship()
g = gather(lambda p: tags.get(id(p), "body"), 0, 1.6)
for name in sorted(set(g["tag"]) - {"none"}): write(str(name), g, g["tag"] == name, joint.get(name, (0, 0, 0)))
head |= dict(joints={k: godot(v) for k, v in joint.items()}, axes={k: godot(v) for k, v in axis.items()}, door_open=100, feet=S.FEET, base=S.BASE, top=S.TOP)
save("starship/starship.bin")
print("STARSHIP", {k: sum(p[2] for p in v) // 3 for k, v in head["groups"].items()})
