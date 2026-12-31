"""Builds the six-rotor scout helicopter for the game. Our own design, with sizes from docs/heli.md.

Run: blender --background --factory-startup --python-exit-code 1 --python tools/heli.py
Uses ../mars-habitat-simulator/models (read only) for shapes and surfaces. Writes heli/heli.bin with the groups
body, leg0 to leg3 (measured from the hip, so they can fold), rotor (turns left seen from above),
rotorb (its mirror image) and eye (the camera ball, measured from its own middle).
"""
import math, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import parts                                                  # noqa: E402  (finds the kit)
from kit import *                                            # noqa: E402,F403
from parts import gather, head, kit, save, write             # noqa: E402  (after the kit, which has its own gather)

R, OUT, ROTOR_Z, CHORD = .64, 1.36, 1.055, .125               # rotor radius, how far out, how high, widest blade
ARM_Z, EYE, HOOK = .90, (0, .335, .560), (0, 0, .430)
FEET = .92                                                    # how far out the feet stand

def carbon(): return look("Carbon", (.035, .036, .040), "gloss")
def orange(): return look("Orange mark", (.62, .17, .03))
def cells(): return look("Solar cells", (.018, .026, .070), "cell")
def polar(r, a, z): return Vector((r * math.cos(a), r * math.sin(a), z))

def blade():
    """One blade along +x, thin and wide, twisted so that the slow inner part bites as hard as the fast tip."""
    def chord(u): return CHORD * (.42 + .58 * min(1, u / .28) ** .8) * (1 if u < .82 else 1 - .55 * ((u - .82) / .18) ** 1.8)
    def at(u, v):
        x = .075 + (R - .075) * u; c = chord(u); q = (v - .30) * c
        t = math.radians(24 - 15 * u ** .7); camber = .055 * c * (1 - (2 * v - 1) ** 2)
        return Vector((x, q * math.cos(t) - camber * math.sin(t), -q * math.sin(t) + camber * math.cos(t) + .012 * u * u))
    sheet("Blade", at, 34, 12, carbon(), .0032, 70)
    sheet("Tip mark", lambda u, v: at(.90 + .055 * u, .06 + .88 * v) + Vector((0, 0, .0012)), 4, 8, orange(), 0, 70)
    sheet("Leading strip", lambda u, v: at(.12 + .86 * u, .93 + .07 * v) + Vector((0, .0004, .0012)), 24, 2, steel(), 0, 70)
    along((.028, 0, 0), (1, 0, 0), [(0, .014), (.022, .014), (.026, .011), (.050, .010), (.066, .006), (.066, 0)], [alu()], 18)   # root clamp
    for x in (.055, .078): bolt((x, 0, .010), (0, 0, 1), .0035, steel())

def rotor():
    for k in range(4):
        with Group() as g: blade()
        place(g.objs, (0, 0, 0), TAU * k / 4)
    along((0, 0, -.026), (0, 0, 1), [(0, 0), (0, .030), (.006, .034), (.040, .034), (.050, .026), (.056, .014), (.056, 0)], [alu()], 32)
    along((0, 0, .030), (0, 0, 1), [(0, .012), (.012, .010), (.016, .004), (.016, 0)], [iron()], 14)
    bolts((0, 0, .015), (0, 0, 1), .024, 8, .0026, .010, steel())

def motor(a):
    c = polar(OUT, a, 0); up = Vector((0, 0, 1))
    p = [(-.075, 0), (-.075, .030), (-.066, .040), (-.050, .043)]
    for k in range(5): p += [(-.042 + k * .013, .043), (-.041 + k * .013, .048), (-.034 + k * .013, .048), (-.033 + k * .013, .043)]
    p += [(.030, .042), (.036, .036), (.036, .016), (.120, .014), (.120, 0)]
    along(c + up * ARM_Z, c + up * (ARM_Z + 1), p, [iron(), alu()], 32, lambda k, i: 1 if k < 3 or k > len(p) - 6 else 0)
    bolts(c + up * (ARM_Z + .034), up, .028, 6, .003, .005)
    lamp_ = look("Side light green", (.10, 1.0, .25), glow=2.0) if math.cos(a) > .2 else look("Side light red", (1.0, .08, .04), glow=2.0) if math.cos(a) < -.2 else led()
    ball(c + polar(.052, a, ARM_Z - .02), .009, lamp_, 14)

def arm(a):
    p, q = polar(.20, a, ARM_Z), polar(OUT - .03, a, ARM_Z)
    d = (q - p).normalized(); n = (q - p).length
    along(p, q, [(0, .026), (n * .5, .022), (n, .019)], [carbon()], 20)
    for s, r in ((.0, .034), (.13, .030), (.56, .026), (n - .045, .026)):         # clamps, one is the folding joint
        along(p + d * s, q, [(0, r - .004), (.003, r), (.035, r), (.038, r - .004)], [alu()], 24)
    h = p + d * .15; side = Vector((0, 0, 1)).cross(d)
    tube("Hinge", h - side * .036, h + side * .036, .010, steel(), 14)
    box_ = [h + side * s * .034 for s in (-1, 1)]
    for b in box_: bolt(b, b - h, .006, iron())
    tube("Brace", polar(.21, a, .72), p + d * .56 + Vector((0, 0, -.02)), .0095, carbon(), 12)
    ball(p + d * .575 + Vector((0, 0, -.022)), .015, alu(), 14)
    for k, m in enumerate((look("Orange cable", (.55, .16, .02), "rubber"), rubber(), rubber())):
        o = side * (k - 1) * .010 + Vector((0, 0, .028))
        sweep([polar(.17, a, .80) + side * (k - 1) * .012, p + d * .03 + o * 1.25, p + d * .3 + o, p + d * .7 + o * .95, q - d * .05 + o, q + Vector((0, 0, .035)) + side * (k - 1) * .01 - d * .02], .0038, m, 7)
    for s in (.22, .42, .72, .92): along(p + d * s, q, [(0, .0255), (.0005, .0325), (.007, .0325), (.0075, .0255)], [dark()], 18)
    decal(p + d * .78 + side * -.0225, side * -1, "stripes2", .016, wide=.13, lift=.001)

def leg(a):
    hip, knee, foot = polar(.20, a, .70), polar(.60, a, .60), polar(FEET, a, .022)
    d = (foot - knee).normalized()
    along(hip, knee, [(0, .017), ((knee - hip).length, .014)], [carbon()], 16)
    along(knee, foot, [(0, .013), ((foot - knee).length, .008)], [carbon()], 16)
    tube("Knee", knee + Vector((0, 0, 1)).cross(d).normalized() * -.024, knee + Vector((0, 0, 1)).cross(d).normalized() * .024, .020, alu(), 20)
    tube("Strut", polar(.20, a, .54), knee - (knee - hip).normalized() * .05 + Vector((0, 0, -.004)), .007, carbon(), 10)
    m = knee + d * .10; s, t = frame(d)
    sweep([m + d * (.16 * i / 60) + (s * math.cos(TAU * i / 10) + t * math.sin(TAU * i / 10)) * .021 for i in range(61)], .0032, steel(), 6)     # soft landing spring
    for q in (m, m + d * .16): along(q - d * .006, q + d, [(0, .010), (0, .026), (.012, .026), (.012, .010)], [alu()], 20)
    along(foot + Vector((0, 0, -.022)), foot + Vector((0, 0, 1)), [(0, 0), (0, .046), (.005, .056), (.012, .058), (.018, .045), (.026, .018), (.036, .012), (.036, 0)], [rubber(), alu()], 28, lambda k, i: 0 if k < 3 else 1)
    ball(foot + Vector((0, 0, .014)), .014, steel(), 14)

def body():
    hull = [(.520, .115, .135, 0, 0), (.545, .150, .180, 0, 0), (.60, .180, .222, 0, 0), (.70, .192, .240, 0, 0), (.785, .186, .230, 0, 0), (.825, .160, .195, 0, 0), (.840, .130, .160, 0, 0)]
    loft(hull, [dark()], 44, .62, fine=3)
    at = skin_of(hull, .62)
    for a0, a1 in ((8, 82), (98, 172), (188, 262), (278, 352)): cover(at, a0, a1, .592, .775, silver(), .005, .004, 26, 14, .003)      # foil keeps it warm at night
    cover(at, 0, 360, .782, .822, shell(), .004, .004, 64, 5, .002)
    cover(at, 0, 360, .545, .585, shell(), .004, .004, 64, 5, .002)
    for a in range(0, 360, 30): bolt(at(math.radians(a + 15), .802, .005), (math.cos(math.radians(a + 15)), math.sin(math.radians(a + 15)), 0), .0035)
    decal(at(math.radians(-90), .69, .011), (0, -1, 0), "volts", .055, lift=.002)
    for s in (-1, 1):
        n = 0 if s > 0 else 180
        decal(at(math.radians(n), .70, .011), (s, 0, 0), "3", .085, lift=.002)
        decal(at(math.radians(n), .802, .005), (s, 0, 0), "stripes2", .020, wide=.16, lift=.002)
    # The hub that holds the arms, with a socket for each.
    along((0, 0, .835), (0, 0, 1), [(0, .13), (.01, .175), (.020, .195), (.110, .195), (.120, .185), (.125, .06), (.125, 0)], [alu()], 48)
    bolts((0, 0, .955), (0, 0, 1), .165, 18, .0045, .009, iron()); bolts((0, 0, .845), (0, 0, 1), .182, 12, .004, .008, iron())
    for k in range(6): arm(TAU * k / 6); motor(TAU * k / 6)
    along((0, 0, .60), (0, 0, 1), [(0, .19), (.004, .205), (.022, .205), (.026, .19)], [alu()], 40)           # ring that the legs hang on
    along((0, 0, .69), (0, 0, 1), [(0, .20), (.004, .222), (.022, .222), (.026, .20)], [alu()], 40)
    # Mast, solar panel and aerial.
    tube("Mast", (0, 0, .955), (0, 0, 1.165), .022, carbon(), 20)
    for a in range(3): tube("Mast stay", polar(.13, a * TAU / 3 + .5, .957), polar(.30, a * TAU / 3 + .5, 1.160), .006, carbon(), 10)
    N = 12; rim = [(.60 * math.cos(TAU * k / N + TAU / 24), .60 * math.sin(TAU * k / N + TAU / 24)) for k in range(N)]
    plate = lambda r, z0, z1, m, b: prism("Panel", [(x * r, y * r) for x, y in rim], z0, z1, m, b)
    for args in ((1.0, 0, .012, alu(), .003), (.975, .012, .0145, dark(), 0)):
        with Group() as g: plate(*args)
        for o in g.objs: o.matrix_world = Matrix.Translation((0, 0, 1.165)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Scale(-1, 4, (0, 0, 1)) @ o.matrix_world; o.flip = not o.flip
    s = .105
    for i in range(-6, 7):
        for j in range(-6, 7):
            x, y = i * s, j * s
            if max(math.hypot(x + a * s / 2, y + b * s / 2) for a in (-1, 1) for b in (-1, 1)) < .575 and math.hypot(x, y) > .07: box("Cell", (x, y, 1.1805), (s - .006, s - .006, .0014), cells(), 0)
    for x in (-.0525, .0525): tube("Bus", (x, -.50, 1.1818), (x, .50, 1.1818), .0014, steel(), 6)
    along((0, 0, 1.178), (0, 0, 2), [(0, .040), (.010, .040), (.014, .034), (.030, .020), (.034, .008), (.20, .004), (.205, 0)], [dark()], 20)
    ball((0, 0, 1.385), .007, orange(), 12)
    # Front: arm of the camera ball, landing lamp, radar that measures the height.
    x, y, z = EYE
    box("Camera bracket", (0, .245, .600), (.050, .10, .030), alu(), .004)
    for q in (-1, 1):
        sweep(rounded([(q * .012, .275, .600), (q * .062, .300, .600), (q * .070, y, .585), (q * .070, y, z)], .02), .0075, iron(), 10)
        along((q * .050, y, z), (q, y, z), [(0, 0), (0, .018), (.026, .018), (.030, .013), (.030, 0)], [iron()], 20)
        box("Lamp case", (q * .115, .228, .700), (.055, .035, .040), dark(), .005); box("Lamp", (q * .115, .2465, .700), (.043, .003, .028), lamp(), 0)
    box("Radar", (0, -.10, .512), (.11, .08, .016), pale(), .003); decal((0, -.10, .504), (0, 0, -1), "fibre", .06, (0, 1, 0), lift=.001)
    # Gripper: a short winch post with three claws.
    hx, hy, hz = HOOK
    along((0, 0, .525), (0, 0, hz), [(0, .030), (.018, .030), (.022, .017), (.070, .017), (.074, .034), (.095, .034), (.095, 0)], [iron()], 24)
    for k in range(3):
        a = TAU * k / 3 + math.pi / 6; q = polar(1, a, 0)
        tube("Claw pin", Vector((0, 0, hz + .008)) + q * .032 + q.cross(Vector((0, 0, 1))) * .012, Vector((0, 0, hz + .008)) + q * .032 - q.cross(Vector((0, 0, 1))) * .012, .005, steel(), 10)
        sweep(rounded([Vector((0, 0, hz + .006)) + q * .032, Vector((0, 0, hz - .02)) + q * .062, Vector((0, 0, hz - .060)) + q * .052, Vector((0, 0, hz - .075)) + q * .030], .015), .0055, orange(), 8)

def eye():
    """Two eyes in a ball: one for colour pictures, a small one for finding the way."""
    ball((0, 0, 0), .048, shell(), 40)
    along((0, -.004, 0), (0, 1, 0), [(0, .0483), (.003, .0492), (.012, .0486), (.014, .0465)], [iron()], 40)
    for x, z, r in ((-.012, .004, .022), (.024, -.010, .010)):
        y = math.sqrt(max(.0, .048 ** 2 - x * x - z * z)) - .006
        along((x, y, z), (x, y + 1, z), [(0, r), (.012, r), (.014, r * .92), (.010, r * .80), (.006, r * .72), (.007, 0)], [iron(), glass()], 28, lambda k, i: 1 if k >= 4 else 0)

kit.reset(); Q.level, Q.size, Q.off = 0, .10, .0005
body()
legs = {}
for k in range(4):
    with Group() as g: leg(math.radians(45 + 90 * k))
    legs |= {id(p): f'leg{k}' for p in g.objs}
with Group() as g: eye()
place(g.objs, EYE); eyes = {id(p) for p in g.objs}
g = gather(lambda p: "eye" if id(p) in eyes else legs.get(id(p), "body"), 0, .22)
g["dust"] = g["dust"] * np.repeat(np.where(g["kind"] == "cell", .3, .6), 3)      # wind from the rotors keeps it fairly clean
write("body", g, g["tag"] == "body"); write("eye", g, g["tag"] == "eye", EYE)
for k in range(4): write(f"leg{k}", g, g["tag"] == f"leg{k}", polar(.20, math.radians(45 + 90 * k), .70))
for name, flip in (("rotor", False), ("rotorb", True)):
    kit.reset(); Q.level, Q.size, Q.off = 0, .10, .0005
    rotor()
    if flip:
        for o in PARTS: o.matrix_world = Matrix.Scale(-1, 4, (1, 0, 0)) @ o.matrix_world; o.flip = not o.flip
    g = gather(lambda p: "r", None, .1); g["dust"] = g["dust"] * .12; write(name, g, np.ones(len(g["tag"]), bool))
to = lambda a: [a[0], a[2], -a[1]]
head |= dict(rotors=[to(polar(OUT, TAU * k / 6, ROTOR_Z)) for k in range(6)], radius=R, hips=[[round(float(v), 4) for v in to(polar(.20, math.radians(45 + 90 * k), .70))] for k in range(4)], eye=to(EYE), hook=to(HOOK), feet=[to(polar(FEET, math.radians(45 + 90 * k), 0)) for k in range(4)])
head["rotors"] = [[round(float(v), 4) for v in p] for p in head["rotors"]]; head["feet"] = [[round(float(v), 4) for v in p] for p in head["feet"]]
save("heli/heli.bin")
