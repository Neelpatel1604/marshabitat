"""Splits the planner's truck into moving parts for the game, and gives it a tub that tips in place of the cargo deck.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/truck.py
Reads ../mars-habitat-simulator/models without changing it. Writes truck/truck.bin (tools/parts.py says what is in it).
One right-hand corner is written. The game uses it six times, mirrored for the left. The origin is on the ground.
"""
import math, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import parts
from kit import *                                            # noqa: E402,F403
from objects import truck as T                               # noqa: E402
from parts import gather, head, kit, save, write             # after kit, which has a gather of its own  # noqa: E402
from objects.rover import wheel                              # noqa: E402

AXLE = T.AXLES[1]                                            # the corner that is written
HINGE = (0, -2.70, 1.44)                                     # the tub turns round this
GATE = (0, -2.84, 2.02)
FOOT, EYE = (.42, .35, 1.25), (.42, -.90, 1.40)              # ends of the right-hand lifting ram
FLOOR, RIM, IN, OUT, BACK, FRONT = 1.53, 1.80, 1.20, 1.42, -2.84, 1.62      # inside of the tub: heights, half widths, ends
tags = {}

def tagged(name, f, *a):
    n = len(PARTS); r = f(*a)
    for p in PARTS[n:]: tags[id(p)] = name
    return r

# ---- one corner, sorted by what each part does
depth, balls, ends = [0], [0], [0]
def sort(f, name_of):
    def g(*a, **k):
        n = len(PARTS); depth[0] += 1
        r = f(*a, **k); depth[0] -= 1
        if depth[0] == 0:
            name = name_of(*a)
            for p in PARTS[n:]: tags[id(p)] = name
        return r
    return g
def by_name(n, *a):
    if n in ("Arm", "Arm bush"): return "lower" if (a[0][2] < .75) else "upper"
    return {"Spring seat": "lower", "Upright": "knuckle", "Steering arm": "knuckle", "Motor plug": "knuckle", "Ram": "case", "Ram motor": "case", "Ram rod": "rod"}.get(n, "body")
def ball_of(*a): balls[0] += 1; return ("knuckle", "knuckle", "rod")[balls[0] - 1]
def sweep_of(*a): ends[0] += 1; return ("rod", "cable", "cable")[ends[0] - 1]
def corner():
    keep = {k: getattr(T, k) for k in ("side", "box", "tube", "ball", "along", "bolt_row", "bolts", "sweep", "spring")}
    names = dict(side=by_name, box=by_name, tube=by_name, ball=ball_of, along=lambda *a: "knuckle", bolt_row=lambda *a: "body", bolts=lambda *a: "knuckle", sweep=sweep_of, spring=lambda *a: "spring")
    for k, f in keep.items(): setattr(T, k, sort(f, names[k]))
    T.corner()
    for k, f in keep.items(): setattr(T, k, f)

# ---- what stands where the cargo deck was
def subframe():
    g, i_ = grey(), iron()
    for s in (-1, 1):
        for q in T.BEAMS[1:]:                                # arms out to the side boxes and the rests of the tub
            box("Side arm", (s * 1.07, q, 1.305), (.78, .09, .08), g, .01)
            prism("Arm web", [(.69, 1.02), (.69, 1.22), (1.10, 1.22)], q - .008, q + .008, g).matrix_world = Matrix.Scale(s, 4, Vector((1, 0, 0))) if s > 0 else Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Translation((0, -2 * q, 0))
            box("Rest pad", (s * 1.10, q, 1.422), (.12, .08, .155), rubber(), .008)
        box("Side rail", (s * 1.47, .02, 1.305), (.05, 3.15, .08), yellow(), .012)
        decal((s * 1.496, .02, 1.305), (s, 0, 0), "stripes2", .06, wide=2.9)
        for q in (-1.42, 1.465): box("Side lamp", (s * 1.500, q, 1.305), (.02, .10, .045), T.amber(), .006)
        # Hinge at the back, on the frame rails.
        for e in (-.075, .075):
            T.side("Hinge plate", [(-2.86, 1.17), (-2.54, 1.17), (-2.60, 1.44), (-2.66, 1.505), (-2.74, 1.505), (-2.80, 1.44)], s * .62 + e - .012, s * .62 + e + .012, i_, .004)
        tube("Hinge pin", (s * .62 - .12, HINGE[1], HINGE[2]), (s * .62 + .12, HINGE[1], HINGE[2]), .034, steel(), 18)
        box("Hinge foot", (s * .62, -2.70, 1.18), (.24, .36, .025), g, .004)
        for a in (-.13, .13): bolt((s * .72, -2.70 + a, 1.192), (0, 0, 1), .014)
        # Feet of the two lifting rams.
        for e in (-.085, .085): box("Ram foot", (s * FOOT[0] + e, FOOT[1], 1.21), (.022, .16, .16), g, .005)
        tube("Ram pin", (s * FOOT[0] - .11, FOOT[1], FOOT[2]), (s * FOOT[0] + .11, FOOT[1], FOOT[2]), .024, steel(), 14)
    box("Ram beam", (0, FOOT[1], 1.145), (1.24, .20, .06), g, .01)
    box("Pump unit", (0, 1.05, 1.245), (.46, .42, .13), pale(), .02)            # drives the rams
    louvre((0, .838, 1.245), (.26, .07), 3, (0, -1, 0))
    for s in (-1, 1): sweep(curve((s * .18, .84, 1.21), (s * .20, .62, 1.20), (s * .33, .60, 1.22), (s * .40, .42, 1.24), 12), .012, rubber(), 8)

def tub():
    """An open tub with sloping sides, a thick rim and pressed ribs. The back is open: the gate hangs there."""
    w, g, i_, st = T.cream(), grey(), iron(), look("Worn liner", (.20, .165, .14), "paint")
    t = .03
    # Inside and outside of the floor and sides as one bent sheet.
    prism("Tub", [(-OUT - t, RIM), (-OUT, RIM), (-IN, FLOOR), (IN, FLOOR), (OUT, RIM), (OUT + t, RIM), (IN + t, FLOOR - t), (-IN - t, FLOOR - t)], BACK, FRONT + .02, w, .004)
    prism("Liner", [(-OUT + .002, RIM - .01), (-IN - .002, FLOOR + .004), (IN + .002, FLOOR + .004), (OUT - .002, RIM - .01), (OUT - .010, RIM - .01), (IN - .004, FLOOR + .010), (-IN + .004, FLOOR + .010), (-OUT + .010, RIM - .01)], BACK + .01, FRONT, st)
    prism("Front wall", [(-IN, FLOOR), (IN, FLOOR), (OUT, RIM + .10), (-OUT, RIM + .10)], FRONT, FRONT + .035, w, .006)
    prism("Front liner", [(-IN, FLOOR), (IN, FLOOR), (OUT - .03, RIM + .06), (-OUT + .03, RIM + .06)], FRONT - .008, FRONT, st)
    tube("Front rim", (-OUT - .02, FRONT + .02, RIM + .10), (OUT + .02, FRONT + .02, RIM + .10), .032, yellow(), 14)
    for x in (-.9, -.3, .3, .9): box("Front rib", (x, FRONT + .055, 1.80), (.06, .05, .54), g, .010)
    for s in (-1, 1):
        box("Tub rim", (s * (OUT + .02), (BACK + FRONT) / 2, RIM + .005), (.085, FRONT - BACK + .06, .06), yellow(), .015)
        for i, q in enumerate(np.linspace(BACK + .10, FRONT - .08, 8)):         # ribs down the outside
            prism("Tub rib", [(s * (IN + t), FLOOR - t), (s * (IN + t + .07), FLOOR - t), (s * (OUT + t + .055), RIM - .03), (s * (OUT + t - .01), RIM - .03)][::s], q - .025, q + .025, g, .004)
        # A label on a flat plate between two ribs.
        a = math.atan2(OUT - IN, RIM - FLOOR); out = Vector((s * math.cos(a), 0, -math.sin(a)))
        c = Vector((s * ((IN + OUT) / 2 + t + .02), -.52, (FLOOR + RIM) / 2))
        o = box("Name plate", (0, 0, 0), (.012, .46, .26), pale(), .004)
        o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(s * a, 4, "Y")
        number(c + out * .008, out, "07", .17)
        # Beams under the floor, and the eye of the hinge.
        box("Tub beam", (s * .62, (BACK + FRONT) / 2 + .02, 1.465), (.10, FRONT - BACK - .06, .07), g, .008)
        tube("Hinge eye", (s * .62 - .055, HINGE[1], HINGE[2]), (s * .62 + .055, HINGE[1], HINGE[2]), .055, i_, 20)
        for e in (-.07, .07): box("Ram lug", (s * EYE[0] + e, EYE[1], 1.44), (.020, .13, .12), g, .005)
        tube("Ram eye pin", (s * EYE[0] - .09, EYE[1], EYE[2]), (s * EYE[0] + .09, EYE[1], EYE[2]), .022, steel(), 14)
        box("Gate post", (s * (OUT + .035), BACK + .02, RIM + .035), (.06, .09, .11), i_, .010)
        box("Rim lamp", (s * (OUT + .066), FRONT - .10, RIM + .005), (.012, .10, .035), T.amber(), .004)
    for q in np.linspace(BACK + .30, FRONT - .15, 7): box("Floor beam", (0, q, 1.478), (2.34, .06, .045), g, .006)
    prism("Pour lip", [(-IN, FLOOR - t), (IN, FLOOR - t), (IN, FLOOR + .004), (-IN, FLOOR + .004)], BACK - .09, BACK, st, .003)

def gate():
    """Hangs from its top edge and swings open by itself when the tub tips."""
    w, g, i_ = T.cream(), grey(), iron()
    k = .02
    prism("Gate", [(-IN + k, FLOOR + .01), (IN - k, FLOOR + .01), (OUT - k, RIM - .02), (-OUT + k, RIM - .02)], BACK - .035, BACK, w, .008)
    tube("Gate bar", (-OUT - .06, GATE[1], GATE[2] + .02), (OUT + .06, GATE[1], GATE[2] + .02), .028, i_, 16)
    for x in (-1.0, -.34, .34, 1.0): box("Gate rib", (x, BACK - .055, 1.77), (.06, .045, .42), g, .008)
    box("Gate band", (0, BACK - .052, 1.62), (2.3, .04, .07), g, .008)
    decal((0, BACK - .074, 1.62), (0, -1, 0), "stripes2", .055, wide=2.1)
    decal((.67, BACK - .037, 1.81), (0, -1, 0), "danger", .20)
    number((-.67, BACK - .037, 1.81), (0, -1, 0), "07", .19)

def lift_case():
    a, b = Vector(FOOT), Vector(EYE); d = (b - a).normalized()
    along(a - d * .045, a + d * 1.10, [(0, 0), (0, .045), (.02, .055), (.09, .060), (.10, .072), (1.02, .072), (1.03, .082), (1.10, .082), (1.115, .060), (1.115, 0)], [alu()], 24)
    tube("Lift eye", a - Vector((.06, 0, 0)), a + Vector((.06, 0, 0)), .048, iron(), 18)
    tube("Lift band", a + d * .30, a + d * .34, .078, iron(), 20)

def lift_rod():
    a, b = Vector(FOOT), Vector(EYE); d = (b - a).normalized()
    tube("Lift rod", a + d * .06, b, .046, steel(), 20)
    tube("Lift eye", b - Vector((.055, 0, 0)), b + Vector((.055, 0, 0)), .046, iron(), 18)

kit.reset(); Q.level, Q.size, Q.off = 0, .4, 0.0
for f in (T.chassis, T.nose, T.tail, subframe): tagged("body", f)
n = len(PARTS); T.between(); mirror(PARTS[n:])
for s in (-1, 1):
    decal((s * 1.418, -1.15, 1.01), (s, 0, 0), "TOOLS", .13); decal((s * 1.40, .85 + s * .20, .835), (s, 0, 0), "volts", .055)
for p in PARTS[n:]: tags[id(p)] = "body"
n = len(PARTS); corner(); mine = PARTS[n:]
wheels = len(PARTS); wheel(T.R_, T.W_, 34, 9); w = PARTS[wheels:]
move(w, Matrix.Translation((1.54, 0, T.R_)))
for p in w: tags[id(p)] = "none"                             # only there to shade what is round it
whole = mine + w
copies(whole, [Matrix.Translation((0, q, 0)) for q in (T.AXLES[0], T.AXLES[2])]); move(whole, Matrix.Translation((0, AXLE, 0)))
mirror(PARTS[n:])
for i, p in enumerate(PARTS[n:]):
    k = i % len(whole); t = tags[id(whole[k])]
    tags[id(p)] = t if i < len(whole) or t in ("body", "none") else "none"
tagged("tub", tub); tagged("gate", gate); tagged("lift", lift_case); tagged("push", lift_rod)
g = gather(lambda p: tags[id(p)], 0, .9)
joint = dict(tub=HINGE, gate=GATE)
for name in sorted(set(g["tag"]) - {"none"}): write(str(name), g, g["tag"] == name, joint.get(name, (0, 0, 0) if name in ("body", "lift", "push") else (0, AXLE, 0)))
kit.reset(); Q.level, Q.size = 0, .4
wheel(T.R_, T.W_, 34, 9)
g = gather(lambda p: "wheel", None)
write("wheel", g, np.ones(len(g["tag"]), bool))
flip = lambda p: [p[0], p[2], -p[1]]
# Joints as x, y up and z. Those of a corner are for the right side, with z from the axle.
head |= dict(wheel=[1.54, T.R_], post=1.27, axles=[-a for a in T.AXLES[::-1]], hinge=flip(HINGE), gate=flip(GATE), foot=flip(FOOT), eye=flip(EYE),
             lower=[[.755, .58], [1.27, .36]], upper=[[.755, .98], [1.27, .80]], spring=[[.98, .49, 0], [.785, 1.15, 0]],
             steer=[[.73, .77, -.375], [1.275, .56, -.235]], cable=[[.74, 1.04, .39], [1.14, .69, .06]],
             tub=dict(floor=FLOOR, rim=RIM, inside=IN, outside=OUT, front=-FRONT, back=-BACK))
save("truck/truck.bin")
