"""Makes the repeated parts of cables, pipes and roads, at real size in metres.

Run: blender --background --factory-startup --python-exit-code 1 --python models/build_lines.py -- src/plan/lines <picture folder or -> [names]
Add "quick" as a name to make only the pictures, without writing files for the app.
Every line runs along +Y. A file holds several parts:
  span    one length of line, from y = 0 to y = LENGTH, with the line itself at z = 0
  stand   holds the line HIGH metres above the ground at z = 0
  bend    covers a corner, around the line at z = 0
  dive    takes the line underground towards +Y, before a road
  end     the cabinet where a line meets a building, which is towards +Y
span_lo, stand_lo and post_lo are the same things with less detail, for further away.
From photos of real pipelines and cable runs: jackets in lapped sections with steel straps, pipe shoes that slide on
their beam, bolted flanges, feet on ground screws, and cable grips at both ends.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector  # noqa: F401

sys.path.insert(0, str(Path(__file__).parent))
sys.dont_write_bytecode = True
from kit import *  # noqa: E402,F403
import kit  # noqa: E402
from objects.works import trim  # noqa: E402

LENGTH = {"cable": 8.0, "water": 6.0, "gas": 6.0}
HIGH = {"cable": 1.7, "water": 0.95, "gas": 0.95}


def jacket(): return look("Jacket", (.60, .605, .61), "metal")
def seam(): return look("Seam", (.40, .405, .41), "metal")
def sinter(): return look("Fired soil", (.36, .17, .115), "sinter")
def reflect(): return look("Reflector", (1.0, .62, .16), glow=.9)
def orange(): return look("Orange cable", (.55, .16, .02), "rubber")


def drift(x, y, r, seed, high=.10, block=None):
    """Soil that was pushed back round a foot, with a few stones. Round a block (half sizes) it starts at the edge of it."""
    hill, rnd = kit.bumps(seed), random.Random(seed)
    n = 24 if Q.level == 0 else 8
    rows = [(.0, high), (.45, high), (.70, high * .72), (.90, high * .22), (1.12, -.05), (2.5, -.62)]
    v = [(x + r * q * (1 + .16 * hill(math.cos(TAU * i / n) * 3, math.sin(TAU * i / n) * 3)) * math.cos(TAU * i / n), y + r * q * (1 + .16 * hill(math.cos(TAU * i / n) * 3, math.sin(TAU * i / n) * 3)) * math.sin(TAU * i / n), z + hill(i * 2.3, k * 5) * .012 * (k > 0)) for k, (q, z) in enumerate(rows) for i in range(n)]
    if block:
        v = []
        for k, (q, z) in enumerate([(0, high), (.05, high), (.30, high * .75), (.60, high * .2), (1.0, -.06), (2.3, -.85)]):
            for i in range(n):
                c, s = math.cos(TAU * i / n), math.sin(TAU * i / n)
                e, b = max(abs(c), abs(s)), 1 + .3 * hill(c * 3, s * 3)
                o = (.55 * r * b * q + .01) if k else -.02
                v.append((x + block[0] * c / e + o * c, y + block[1] * s / e + o * s, z + hill(i * 2.3, k * 5) * .012 * (k > 1)))
    mesh("Soil", v, [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(0 if block else 1, len(v) // n - 1) for i in range(n)], [soil()], angle=80)
    for i in range(5 if Q.level == 0 else 0):
        a = rnd.uniform(0, TAU)
        rock((x + r * rnd.uniform(.75, 1.15) * math.cos(a), y + r * rnd.uniform(.75, 1.15) * math.sin(a), .0), rnd.uniform(.015, .045), seed * 10 + i)


def foot(x, y, w=.5, d=.5, pile=True):
    """A block of fired soil on a ground screw."""
    box("Foot block", (x, y, .02), (w, d, .22), sinter(), .03)
    drift(x, y, max(w, d) * .82, int(abs(x) * 100) + 3 + (x > 0), .055, (w / 2, d / 2))
    box("Foot plate", (x, y, .145), (w * .62, d * .62, .03), steel(), .006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube("Anchor", (x + sx * w * .24, y + sy * d * .24, .15), (x + sx * w * .24, y + sy * d * .24, .20), .016, iron(), 6)
            tube("Anchor nut", (x + sx * w * .24, y + sy * d * .24, .16), (x + sx * w * .24, y + sy * d * .24, .182), .028, steel(), 6)
    if pile:
        tube("Ground screw", (x, y, -1.6), (x, y, 0), .05, iron(), 8)


def screw_post(x, y, z0, z1, r=.04):
    """A post whose height can be adjusted, with its thread showing."""
    m = z0 + (z1 - z0) * .55
    tube("Post", (x, y, z0), (x, y, m), r, grey(), 12)
    along((x, y, m - .05), (x, y, m + .05), [(0, r), (.01, r * 1.6), (.09, r * 1.6), (.1, r)], [iron()], 12)
    n = 9
    prof = [(0, r * .6)]
    for i in range(n):
        q = (z1 - m) * (i + .5) / n
        prof += [(q - (z1 - m) * .2 / n, r * .6), (q, r * .78), (q + (z1 - m) * .2 / n, r * .6)]
    along((x, y, m), (x, y, z1), prof + [(z1 - m, r * .6)], [steel()], 10)


def tag(c, out, mat, w=.2, h=.12):
    """A label plate with a code that robots can read, and a sign for people."""
    c, out = Vector(c), Vector(out).normalized()
    sign = {"Yellow": "volts", "Blue": "WATER", "Red": "gas"}.get(mat.name, "robot")
    with Group() as g:
        box("Plate", (0, 0, 0), (w, .010, h), white(), .003)
        box("Stripe", (0, .0045, h * .40), (w * .96, .004, h * .14), mat, .001)
        decal((-w * .25, .0055, -h * .10), (0, 1, 0), f"code{1 + int(abs(c.x) * 50 + c.z * 9) % 4}", h * .66)
        decal((w * .22, .0055, -h * .10), (0, 1, 0), sign, h * (.26 if sign == "WATER" else .62))
        for sx in (-1, 1):
            bolt((sx * w * .46, .005, -h * .42), (0, 1, 0), .004)
    place(g.objs, c, math.atan2(-out.x, out.y))


def reflector(c, out, r=.035):
    c, out = Vector(c), Vector(out).normalized()
    along(c, c + out * .02, [(0, 0), (0, r * 1.25), (.012, r * 1.25), (.014, r)], [dark()], 16)
    along(c, c + out * .02, [(.014, r), (.02, r * .6), (.022, 0)], [reflect()], 16)


def clamp_ring(y, x, z, r, mat, w=.05, ears=True):
    """A two-part clamp around a line that runs along y."""
    along((x, y - w / 2, z), (x, y + w / 2, z), [(0, r), (0, r + .018), (.008, r + .026), (w - .008, r + .026), (w, r + .018), (w, r)], [mat], 24)
    if ears:
        for s in (-1, 1):
            box("Clamp ear", (x + s * (r + .05), y, z), (.07, w * .9, .05), mat, .006)
            tube("Clamp bolt", (x + s * (r + .055), y, z - .06), (x + s * (r + .055), y, z + .06), .011, steel(), 6)
            tube("Clamp nut", (x + s * (r + .055), y, z + .028), (x + s * (r + .055), y, z + .046), .02, iron(), 6)


# ------------------------------------------------------------------ Cable
CX = .17        # the two power cables hang this far either side of the middle


def sag(t): return -.24 * 4 * t * (1 - t)


def cable_span():
    h, n, L = HIGH["cable"], 26, LENGTH["cable"]
    for s in (-1, 1):
        sweep([(s * CX, L * i / n, h + sag(i / n)) for i in range(n + 1)], .038, rubber(), 14, False)
        for k in range(5):          # orange bands show that it is live
            t = (k + .5) / 5
            z = h + sag(t)
            along((s * CX, L * t - .05, z), (s * CX, L * t + .05, z), [(0, .0375), (.003, .0405), (.097, .0405), (.1, .0375)], [yellow()], 14)
    sweep([(0, L * i / n, h + .11 + sag(i / n) * .8) for i in range(n + 1)], .012, steel(), 6, False)      # carrying wire
    sweep([(0, L * i / n, h - .02 + sag(i / n)) for i in range(n + 1)], .016, blue(), 6, False)             # data line
    for t in (.2, .4, .6, .8):      # spacers hold them apart
        y, z = L * t, h + sag(t)
        box("Spacer", (0, y, z), (CX * 2 - .06, .045, .035), alu(), .006)
        tube("Hanger", (0, y, z), (0, y, h + .11 + sag(t) * .8), .012, alu(), 6)
        for s in (-1, 1):
            along((s * CX, y - .035, z), (s * CX, y + .035, z), [(0, .038), (0, .056), (.07, .056), (.07, .038)], [alu()], 12)
        along((0, y - .02, h + .11 + sag(t) * .8), (0, y + .02, h + .11 + sag(t) * .8), [(0, .012), (0, .026), (.04, .026), (.04, .012)], [iron()], 8)


def insulator(x, y, z, up=.14):
    prof = [(0, .022)]
    for i in range(4):
        q = .02 + i * (up - .03) / 4
        prof += [(q, .024), (q + .006, .05), (q + .014, .046), (q + .02, .024)]
    along((x, y, z), (x, y, z + up), prof + [(up, .022)], [look("Ceramic", (.30, .075, .04), "gloss")], 20)


def cable_stand():
    h = HIGH["cable"]
    top = h - .20
    for sx in (-1, 1):
        for sy in (-1, 1):
            a, b = (sx * .42, sy * .36, .06), (sx * .10, sy * .05, top - .02)
            tube("Leg", a, b, .024, alu(), 10, .02)
            q = Vector(a).lerp(Vector(b), .42)
            tube("Leg joint", q - Vector((0, 0, .035)), q + Vector((0, 0, .035)), .036, iron(), 10)
            lathe("Pad", [(.11, -.02), (.115, .02), (.09, .04), (.035, .055), (.03, .08)], [dark()], 16).location = (sx * .42, sy * .36, 0)
            drift(sx * .42, sy * .36, .19, 20 + sx + 2 * sy, .035)
            along((sx * .42, sy * .36, .06), b, [(0, .024), (.0, .034), (.05, .034), (.055, .024)], [iron()], 14)
            tube("Spike", (sx * .42, sy * .36, -.6), (sx * .42, sy * .36, 0), .018, iron(), 6)
        for q in (.18, .45, .7):
            a, b = Vector((sx * .42, -.36, .06)), Vector((sx * .10, -.05, top))
            c, d = Vector((sx * .42, .36, .06)), Vector((sx * .10, .05, top))
            tube("Brace", a.lerp(b, q), c.lerp(d, q), .011, steel(), 6)
    for sy in (-1, 1):
        a, b = Vector((-.42, sy * .36, .06)), Vector((-.10, sy * .05, top))
        c, d = Vector((.42, sy * .36, .06)), Vector((.10, sy * .05, top))
        tube("Brace", a.lerp(b, .22), c.lerp(d, .55), .011, steel(), 6)
        tube("Brace", a.lerp(b, .55), c.lerp(d, .22), .011, steel(), 6)
    box("Head", (0, 0, top), (.30, .16, .05), grey(), .01)
    bolts((0, 0, top), (0, 0, 1), .06, 4, .012, .035)
    box("Cross arm", (0, 0, top + .045), (.56, .07, .05), alu(), .008)
    for s in (-1, 1):
        insulator(s * CX, 0, top + .065, .10)
        box("Cable shoe", (s * CX, 0, h - .045), (.10, .19, .03), iron(), .008)
        clamp_ring(0, s * CX, h, .038, alu(), .07, False)
        for q in (-.06, .06):
            tube("Shoe bolt", (s * CX + q * .72, 0, h - .06), (s * CX + q * .72, 0, h + .05), .008, steel(), 6)
        reflector((s * .285, 0, top + .045), (s, 0, 0), .024)
    tube("Wire post", (0, 0, top + .06), (0, 0, h + .13), .016, grey(), 8)
    box("Wire clip", (0, 0, h + .115), (.05, .09, .04), iron(), .006)
    tag((0, -.093, top - .02), (0, -1, 0), yellow(), .17, .10)
    tag((0, .093, top - .02), (0, 1, 0), yellow(), .17, .10)
    sweep(curve((.05, .02, top - .03), (.1, .1, top - .3), (.2, .3, .3), (.26, .34, -.05), 14), .007, look("Earth wire", (.08, .26, .06), "rubber"), 5)


def cable_bend():
    """A joint box on the line, with the cables going in through glands."""
    h = HIGH["cable"]
    lathe("Joint box", [(.001, h - .16), (.25, h - .16), (.29, h - .145), (.31, h - .12), (.31, h + .09), (.295, h + .125), (.26, h + .15), (.10, h + .19), (.001, h + .19)], [sand()], 40)
    for i in range(16 if Q.level == 0 else 0):      # fins that carry off heat
        a = TAU * i / 16
        box("Joint fin", (0, 0, 0), (.006, .13, .035), sand(), 0).matrix_world = Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0, .19, h + .175))
    decal_round((0, 0, 0), .31, -math.pi / 2, h - .06, "volts", .10)
    decal_round((0, 0, 0), .31, math.pi / 2, h - .06, "volts", .10)
    lathe("Lid seam", [(.312, h + .015), (.325, h + .02), (.325, h + .045), (.312, h + .05)], [grey()], 32)
    for i in range(8):
        a = TAU * i / 8
        x, y = math.cos(a), math.sin(a)
        box("Latch", (0, 0, 0), (.05, .02, .09), steel(), .004).matrix_world = Matrix.Translation((x * .325, y * .325, h + .03)) @ Matrix.Rotation(a - math.pi / 2, 4, "Z")
    lathe("Lifting ring", [(.05, h + .19), (.05, h + .23), (.03, h + .23), (.03, h + .19)], [steel()], 16)
    for i in range(3):
        a = TAU * i / 3 + .5
        reflector((.31 * math.cos(a), .31 * math.sin(a), h - .07), (math.cos(a), math.sin(a), 0), .028)
    lathe("Status ring", [(.12, h + .182), (.12, h + .194), (.10, h + .196), (.10, h + .186)], [led()], 24)


def cable_dive():
    h = HIGH["cable"]
    for s in (-1, 1):
        sweep(curve((s * CX, 0, h), (s * CX, .55, h), (s * CX, .75, .95), (s * CX, .8, -1.1), 20), .038, rubber(), 10)
        sweep([(s * CX, .796, z / 30) for z in range(-12, 13)], .062, grey(), 12, True, .007)
        clamp_ring(0, s * CX, h, .038, alu(), .07, False)
    sweep(curve((0, 0, h - .02), (0, .5, h - .02), (0, .74, .9), (0, .8, -1.1), 16), .016, blue(), 6)
    collar(.8, .36, .26, yellow())
    # The frame that takes the pull of the hanging cable.
    for s in (-1, 1):
        tube("Pull post", (s * .33, 0, -.9), (s * .33, 0, h + .08), .034, grey(), 12)
        drift(s * .33, 0, .30, 9 + s, .06)
        tube("Pull brace", (s * .33, .03, h - .1), (s * .33, .72, .1), .02, steel(), 8)
        foot(s * .33, 0, .34, .34, False)
        box("Post cap", (s * .33, 0, h + .09), (.09, .09, .03), dark(), .008)
    box("Pull beam", (0, 0, h - .1), (.72, .07, .07), alu(), .01)
    box("Pull beam", (0, 0, h + .1), (.72, .05, .05), alu(), .01)
    for s in (-1, 1):
        insulator(s * CX, 0, h - .07, .05)
    marker(.62, .8, yellow())


def collar(y, w, d, mat):
    """A block that guides a line into the ground, with a painted edge."""
    box("Collar", (0, y, -.35), (w * 2, d * 2, 1.0), sinter(), .035)
    drift(0, y, min(w, d) * 2, 5, .10, (w, d))
    box("Collar plate", (0, y, .155), (w * 1.7, d * 1.6, .025), steel(), .006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube("Collar bolt", (sx * w * .74, y + sy * d * .66, .15), (sx * w * .74, y + sy * d * .66, .20), .02, iron(), 6)
        decal((sx * w * .925, y, .151), (0, 0, 1), "stripes2", .07, (1, 0, 0), wide=d * 1.8)


def marker(x, y, mat):
    """A post that warns drivers and robots of a buried line."""
    lathe("Marker base", [(.10, -.02), (.10, .04), (.05, .07), (.03, .07)], [dark()], 14).location = (x, y, 0)
    tube("Marker post", (x, y, -.5), (x, y, 1.45), .026, white(), 12)
    for z in (.55, .95, 1.3):
        along((x, y, z), (x, y, z + .1), [(0, .026), (.004, .03), (.096, .03), (.1, .026)], [mat], 12)
    along((x, y, 1.45), (x, y, 1.6), [(0, .026), (.01, .045), (.08, .045), (.1, .03), (.1, 0)], [dark()], 14)
    along((x, y, 1.47), (x, y, 1.6), [(0, .0465), (.045, .0465)], [reflect()], 14)
    drift(x, y, .17, 12, .05)
    tag((x, y - .034, 1.14), (0, -1, 0), mat, .17, .15)
    tag((x, y + .034, 1.14), (0, 1, 0), mat, .17, .15)


def cabinet(y, w, d, h, mat, name="Cabinet"):
    """A closed cabinet with doors on the outer side, vents, handles and a small roof."""
    box(name + " plinth", (0, y, -.45), (w + .22, d + .22, 1.24), sinter(), .035)
    box(name + " base", (0, y, .2), (w + .04, d + .04, .08), grey(), .01)
    box(name, (0, y, .24 + h / 2), (w, d, h), mat, .025)
    box(name + " roof", (0, y, .27 + h), (w + .14, d + .16, .05), grey(), .012)
    box(name + " radiator", (0, y, .335 + h), (w * .9, d * .8, .012), alu())
    for i in range((int(w * 26) if Q.level == 0 else 6)):
        box("Fin", (-w * .43 + i * w * .86 / max(1, (int(w * 26) if Q.level == 0 else 6) - 1), y, .37 + h), (.008, d * .78, .06), alu())
    f = y - d / 2
    for s in (-1, 1):
        box("Door", (s * w * .245, f - .008, .25 + h * .5), (w * .46, .024, h * .9), mat, .008)
        for q in (.2, .5, .8):
            tube("Hinge", (s * w * .478, f - .024, .24 + h * q - .05), (s * w * .478, f - .024, .24 + h * q + .05), .012, steel(), 8)
        louvre((s * w * .245, f - .022, .24 + h * .17), (w * .32, h * .16), 7, (0, -1, 0), mat)
        for q in (.35, .93):
            for e in (-.2, .2):
                bolt((s * w * (.245 + e), f - .020, .24 + h * q), (0, -1, 0), .007)
        tube("Handle", (s * w * .05, f - .045, .24 + h * .42), (s * w * .05, f - .045, .24 + h * .58), .011, steel(), 8)
        for q in (.42, .58):
            tube("Handle end", (s * w * .05, f - .01, .24 + h * q), (s * w * .05, f - .045, .24 + h * q), .011, steel(), 6)
        for sy in (-1, 1):
            box("Corner post", (s * (w / 2 - .01), y + sy * (d / 2 - .01), .24 + h / 2), (.05, .05, h), grey(), .008)
            lathe("Eye", [(.03, 0), (.03, .04), (.015, .04), (.015, 0)], [steel()], 10).location = (s * w * .4, y + sy * d * .34, .295 + h)
        louvre((s * (w / 2 + .004), y, .24 + h * .70), (d * .6, h * .26), 9, (s, 0, 0), mat)
    box("Screen frame", (w * .24, f - .024, .24 + h * .76), (.22, .02, .15), dark(), .006)
    decal((w * .24, f - .034, .24 + h * .76), (0, -1, 0), "screen1", .125, mat=screen())
    decal((w * .24, f - .020, .24 + h * .55), (0, -1, 0), "plate1", .08)
    drift(0, y, d, 7, .10, (w / 2 + .11, d / 2 + .11))
    box("Door lamp", (0, f - .062, .262 + h), (w * .3, .03, .02), lamp(), .004)


def cable_end():
    h = HIGH["cable"]
    cabinet(1.0, 1.25, .6, 1.95, sand(), "Switch cabinet")
    f = .7
    box("Gland plate", (0, f - .02, h), (.62, .05, .24), steel(), .008)
    bolts((0, f - .03, h), (0, 1, 0), .14, 8, .01, .03)
    for s in (-1, 1):
        sweep(curve((s * CX, 0, h), (s * CX, .22, h - .02), (s * CX, .4, h), (s * CX, f, h), 10), .038, rubber(), 10)
        along((s * CX, f - .16, h), (s * CX, f, h), [(0, .04), (.01, .055), (.05, .055), (.055, .072), (.12, .072), (.125, .09), (.16, .09)], [iron()], 8)
        clamp_ring(0, s * CX, h, .038, alu(), .07, False)
        tube("End post", (s * .3, 0, -.9), (s * .3, 0, h + .06), .03, grey(), 12)
        foot(s * .3, 0, .3, .3, False)
    sweep(curve((0, 0, h - .02), (0, .3, h - .08), (0, .4, h - .02), (0, f, h - .02), 8), .016, blue(), 6)
    box("End beam", (0, 0, h - .08), (.66, .06, .06), alu(), .01)
    for s in (-1, 1):
        insulator(s * CX, 0, h - .055, .035)
    tag((-.3, f - .022, .24 + 1.95 * .5), (0, -1, 0), yellow(), .26, .2)
    for i in range(3):              # to the building, underground
        x = -.3 + i * .3
        sweep(curve((x, 1.3, .62), (x, 1.62, .62), (x, 1.72, .3), (x, 1.74, -1.3), 14), .05, grey(), 10, True, .006)
    tube("Aerial", (.5, 1.2, 2.2), (.5, 1.2, 2.75), .01, dark(), 6)
    lathe("Beacon", [(.05, 0), (.05, .05), (.04, .10), (.01, .115)], [reflect()], 14).location = (-.48, 1.14, 2.26)


# ------------------------------------------------------------------ Pipes
def label_round(x, y, h, r, a, spot, high, right):
    """A printed name on the side of a pipe that runs along y. a is the angle up from level."""
    X, Y, W, H = kit.SPOTS[spot]
    wide, n = high * W / H, 5
    if kit.small(wide * .5):
        return
    v, f, uv = [], [], []
    for i in range(n + 1):
        t = a + (i / n - .5) * high / r * (1 if right else -1)
        for e in (-1, 1):
            v.append((x + (r + .003) * math.cos(t), y + e * wide / 2 * (1 if right else -1), h + (r + .003) * math.sin(t)))
    u0, u1, v0, v1 = X / kit.SIZE, (X + W) / kit.SIZE, 1 - (Y + H) / kit.SIZE, 1 - Y / kit.SIZE
    for i in range(n):
        f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        a0, a1 = v0 + (v1 - v0) * i / n, v0 + (v1 - v0) * (i + 1) / n
        uv.append([(u0, a0), (u1, a0), (u1, a1), (u0, a1)])
    add(Part("Label", v, f, [label()], uv=uv), True)


def lagged(x, L, h, r, band, heat=True):
    """An insulated pipe: metal jacket in sections, straps, flanges at the ends and a heating wire below."""
    sections = 4
    a = .19
    step = (L - 2 * a) / sections
    prof = [(0, r * .52), (.012, r * .52)]
    for s in range(2):
        y0 = 0 if s == 0 else L
        d = 1 if s == 0 else -1
        along((x, y0, h), (x, y0 + d * .05, h), [(0, 0), (0, r * 1.02), (.008, r * 1.08), (.042, r * 1.08), (.05, r * 1.02), (.05, r * .5)], [steel()], 28)
        bolts((x, y0 + d * .03, h), (0, 1, 0), r * .84, 10, .013, .045, iron())
        along((x, y0 + d * .05, h), (x, y0 + d * a, h), [(0, r * .55), (.05, r * .55), (.07, r * .7), (a - .05, r * .97)], [rubber()], 24)
    for k in range(sections):
        y0, y1 = a + step * k, a + step * (k + 1)
        along((x, y0, h), (x, y1, h), [(0, r * .8), (.004, r), (step - .004, r), (step, r * .8)], [jacket()], 28)
        for q in (.03, step - .03):
            along((x, y0 + q - .012, h), (x, y0 + q + .012, h), [(0, r), (.002, r + .006), (.022, r + .006), (.024, r)], [seam()], 28)
            box("Buckle", (x + r * .72, y0 + q, h + r * .74), (.04, .03, .03), steel(), .004)
        box("Jacket seam", (x - r * .99, (y0 + y1) / 2, h - r * .1), (.010, step * .98, .026), seam(), .002)
        for i in range(8 if Q.level == 0 else 0):
            bolt((x - r * .99 - .006, y0 + step * (i + .5) / 8, h - r * .1), (-1, 0, 0), .006)
        if Q.level == 0:                # one section laps over the next, with a rolled bead
            along((x, y0 + .075, h), (x, y1, h), [(0, r), (.006, r + .0045), (.012, r)], [jacket()], 32)
        if k in (0, 2):
            y = y0 + step * .5
            along((x, y - .11, h), (x, y + .11, h), [(0, r), (.002, r + .004), (.218, r + .004), (.22, r)], [band], 28)
            for s in (-1, 1):       # arrow for the direction of flow, and what is inside
                decal((x + s * (r + .005), y, h), (s, 0, 0), "arrow" if s > 0 else "code3", .12)
            if band.name == "Blue" and heat:
                for e in (0, math.pi):
                    label_round(x, y + .32, h, r, e + (.5 if e == 0 else -.5), "WATER", .09, e == 0)
    if heat:
        for s in (-1, 1):
            tube("Heating wire", (x + s * .035, .1, h - r - .022), (x + s * .035, L - .1, h - r - .022), .011, orange() if s > 0 else rubber(), 8)
        for k in range(8):
            y = .4 + k * (L - .8) / 7
            box("Wire clip", (x, y, h - r - .015), (.11, .03, .03), seam(), .004)
    return prof


def sensor(x, y, z):
    """A small box that listens for leaks and measures heat."""
    box("Sensor", (x, y, z + .05), (.12, .2, .09), white(), .012)
    box("Sensor lid", (x, y, z + .1), (.1, .17, .015), grey(), .004)
    box("Sensor light", (x, y + .06, z + .11), (.02, .02, .008), led(), .002)
    decal((x, y - .01, z + .1085), (0, 0, 1), "code2", .06, (0, 1, 0))
    tube("Sensor aerial", (x, y - .07, z + .1), (x, y - .07, z + .27), .005, dark(), 5)
    for s in (-1, 1):
        box("Sensor strap", (x, y + s * .07, z + .02), (.16, .02, .05), seam())


def saddle(x, h, r):
    """Holds a pipe but lets it slide as it warms and cools."""
    n = 14 if Q.level == 0 else 4
    arc = [(x + (r + .01) * math.cos(math.pi * (1 + i / n)), h + (r + .01) * math.sin(math.pi * (1 + i / n))) for i in range(n + 1)]
    out = [(x + (r + .035) * math.cos(math.pi * (1 + i / n)), h + (r + .035) * math.sin(math.pi * (1 + i / n))) for i in range(n + 1)]
    for i in range(n):
        prism("Cradle", [arc[i], arc[i + 1], out[i + 1], out[i]], -.12, .12, grey())
    box("Slide shoe", (x, 0, h - r - .055), (r * 1.3, .26, .05), steel(), .008)
    box("Slide pad", (x, 0, h - r - .088), (r * 1.5, .32, .02), look("Slide pad", (.62, .60, .55), "gloss"), .003)
    for y in (-.085, .085):
        n2 = 12
        sweep([(x + (r + .012) * math.cos(math.pi * i / n2), y, h + (r + .012) * math.sin(math.pi * i / n2)) for i in range(n2 + 1)], .011, steel(), 6, False)
        for s in (-1, 1):
            tube("Strap end", (x + s * (r + .012), y, h - .10), (x + s * (r + .012), y, h), .011, steel(), 6)
            tube("Strap nut", (x + s * (r + .012), y, h - .055), (x + s * (r + .012), y, h - .03), .021, iron(), 6)
            box("Strap ear", (x + s * (r + .02), y, h - .018), (.06, .045, .016), grey(), .003)


def pipe_stand(xs, h, r, wide, mat):
    beam = h - r - .14
    for s in (-1, 1):
        foot(s * wide, 0, .44, .52)
        screw_post(s * wide, 0, .16, beam - .02)
        box("Gusset", (s * wide, 0, .24), (.02, .22, .16), grey(), .004)
        box("Gusset", (s * wide, 0, .24), (.2, .02, .16), grey(), .004)
        box("Head plate", (s * wide, 0, beam - .015), (.15, .17, .02), steel(), .004)
        bolts((s * wide, 0, beam - .015), (0, 0, 1), .068, 4, .011, .03, iron())
        reflector((s * (wide + .125), 0, beam + .025), (s, 0, 0), .026)
        a = Vector((s * wide, 0, .28))
        tube("Cross brace", a, (-s * wide, .02 * s, beam - .08), .013, steel(), 6)
    # An I-shaped beam
    box("Beam top", (0, 0, beam + .05), (wide * 2 + .24, .13, .014), alu(), .003)
    box("Beam foot", (0, 0, beam), (wide * 2 + .24, .13, .014), alu(), .003)
    box("Beam web", (0, 0, beam + .025), (wide * 2 + .24, .016, .05), alu())
    for x in xs:
        saddle(x, h, r)
        for s in (-1, 1):
            box("Slide stop", (x + s * (r * .82 + .02), 0, h - r - .06), (.018, .3, .08), iron(), .003)
    tag((0, -.075, beam + .0), (0, -1, 0), mat, .2, .12)
    tag((0, .075, beam + .0), (0, 1, 0), mat, .2, .12)


WR, FR, FX = .185, .15, .23


def water_span():
    lagged(0, LENGTH["water"], HIGH["water"], WR, blue())
    sensor(0, 3.0, HIGH["water"] + WR)


def water_stand(): pipe_stand([0], HIGH["water"], WR, .34, blue())


def fuel_span():
    lagged(-FX, LENGTH["gas"], HIGH["gas"], FR, blue(), False)
    lagged(FX, LENGTH["gas"], HIGH["gas"], FR, red(), False)
    h = HIGH["gas"]
    sweep([(0, i * LENGTH["gas"] / 12, h - .1) for i in range(13)], .022, gold(), 8)
    for y in (.6, 2.2, 3.8, 5.4):
        box("Tie bar", (0, y, h - .1), (FX * 2 - .1, .04, .05), grey(), .006)
        for s in (-1, 1):
            clamp_ring(y, s * FX, h, FR, grey(), .045, False)
    sensor(FX, 3.0, h + FR)


def fuel_stand(): pipe_stand([-FX, FX], HIGH["gas"], FR, .56, red())


def bend_cover(r, h, band):
    """A round insulated cover over a flexible joint."""
    half = r * .74
    lathe("Bend cover", [(.001, h - half), (r * .78, h - half), (r * .92, h - half * .92), (r, h - half * .74), (r, h + half * .74), (r * .92, h + half * .92), (r * .78, h + half), (.001, h + half * 1.08)], [jacket()], 48)
    for i in range(8 if Q.level == 0 else 0):       # upright laps with rivets
        a = TAU * (i + .5) / 8
        c, d = math.cos(a), math.sin(a)
        tube("Cover lap", (c * r, d * r, h - half * .72), (c * r, d * r, h + half * .72), .008, seam(), 6)
        for k in range(5):
            bolt((c * (r + .006), d * (r + .006), h + half * (-.6 + k * .3)), (c, d, 0), .006)
    for z in (-half * .5, half * .5):
        lathe("Bend strap", [(r, h + z - .014), (r + .007, h + z - .012), (r + .007, h + z + .012), (r, h + z + .014)], [seam()], 40)
    lathe("Bend band", [(r, h - .035), (r + .005, h - .034), (r + .005, h + .034), (r, h + .035)], [band], 40)
    for i in range(12):
        a = TAU * i / 12
        tube("Cover bolt", (r * .72 * math.cos(a), r * .72 * math.sin(a), h + half * .98), (r * .72 * math.cos(a), r * .72 * math.sin(a), h + half * 1.1), .014, steel(), 6)
    lathe("Service cap", [(r * .3, h + half), (r * .3, h + half * 1.25), (r * .26, h + half * 1.32), (.01, h + half * 1.32)], [grey()], 24)
    for s in (-1, 1):
        tube("Lift handle", (s * r * .45, -.06, h + half * 1.24), (s * r * .45, .06, h + half * 1.24), .012, steel(), 6)
        for q in (-.06, .06):
            tube("Lift handle", (s * r * .45, q, h + half * 1.24), (s * r * .45, q, h + half), .012, steel(), 6)


def water_bend(): bend_cover(.36, HIGH["water"], blue())
def fuel_bend(): bend_cover(.56, HIGH["gas"], red())


def pipe_dive(xs, h, r, bands, wide):
    for x, band in zip(xs, bands):
        pts = curve((x, 0, h), (x, .62, h), (x, .82, .8), (x, .86, -1.3), 24)
        sweep(pts, r, jacket(), 26)
        for i in (4, 8, 12, 15):     # straps where the jacket sections meet
            d = (pts[i + 1] - pts[i - 1]).normalized()
            along(pts[i] - d * .015, pts[i] + d * .015, [(0, r), (.003, r + .008), (.027, r + .008), (.03, r)], [seam()], 26)
        d = (pts[7] - pts[5]).normalized()
        along(pts[6] - d * .05, pts[6] + d * .05, [(0, r), (.003, r + .006), (.097, r + .006), (.1, r)], [band], 26)
        along((x, 0, h), (x, .06, h), [(0, 0), (0, r * 1.08), (.05, r * 1.08), (.06, r)], [steel()], 28)
        bolts((x, .03, h), (0, 1, 0), r * .92, 10, .013, .045, iron())
        along((x, .86, .1), (x, .86, .26), [(0, r + .05), (.09, r + .05), (.12, r + .02), (.16, r)], [rubber()], 26)
    collar(.86, wide, r + .16, bands[-1])
    with Group() as g:
        pipe_stand(xs, h, r, wide * .9, bands[-1])
    marker(wide + .3, .86, bands[-1])
    return g


def water_dive(): pipe_dive([0], HIGH["water"], WR, [blue()], .38)
def fuel_dive(): pipe_dive([-FX, FX], HIGH["gas"], FR, [blue(), red()], .62)


def valve(x, y, h, r, mat, turn=0):
    """A shut-off valve with a hand wheel and a motor that robots can run."""
    along((x, y - .2, h), (x, y + .2, h), [(0, 0), (0, r * 1.15), (.045, r * 1.15), (.05, r * .7), (.12, r * .95), (.2, r * 1.12), (.28, r * .95), (.35, r * .7), (.355, r * 1.15), (.4, r * 1.15), (.4, 0)], [mat], 28)
    for q in (-.178, .178):
        bolts((x, y + q, h), (0, 1, 0), r * .98, 10, .013, .04, iron())
    tube("Bonnet", (x, y, h + r * .8), (x, y, h + r + .12), r * .5, mat, 18)
    along((x, y, h + r + .1), (x, y, h + r + .15), [(0, r * .7), (.05, r * .7)], [steel()], 20)
    along((x, y, h + r + .1), (x, y, h + r + .15), [(.05, r * .7), (.05, 0)], [steel()], 20)
    box("Actuator", (x, y, h + r + .25), (.17, .2, .2), grey(), .02)
    box("Actuator lid", (x, y, h + r + .36), (.15, .18, .02), dark(), .005)
    tube("Actuator motor", (x, y + .08, h + r + .25), (x, y + .27, h + r + .25), .055, dark(), 16)
    for i in range(5):
        along((x, y + .12 + i * .03, h + r + .25), (x, y + .13 + i * .03, h + r + .25), [(0, .055), (0, .064), (.01, .064), (.01, .055)], [grey()], 16)
    tube("Wheel stem", (x, y - .1, h + r + .25), (x, y - .2, h + r + .25), .014, steel(), 8)
    n = 20
    sweep([(x + .11 * math.cos(TAU * i / n), y - .2, h + r + .25 + .11 * math.sin(TAU * i / n)) for i in range(n + 1)], .012, yellow(), 6, False)
    for i in range(3):
        a = TAU * i / 3
        tube("Wheel spoke", (x, y - .2, h + r + .25), (x + .11 * math.cos(a), y - .2, h + r + .25 + .11 * math.sin(a)), .009, yellow(), 6)
    box("Valve light", (x + .055, y - .102, h + r + .31), (.025, .008, .012), led(), .002)
    decal((x - .02, y - .101, h + r + .18), (0, -1, 0), "code4", .045)


def pipe_end(xs, h, r, bands, wide, cab):
    for x, band in zip(xs, bands):
        along((x, 0, h), (x, .25, h), [(0, 0), (0, r * 1.08), (.05, r * 1.08), (.05, r), (.25, r)], [jacket()], 28)
        bolts((x, .03, h), (0, 1, 0), r * .92, 10, .013, .045, iron())
        valve(x, .45, h, r * .78, band)
        pts = curve((x, .65, h), (x, 1.12, h), (x, 1.3, .8), (x, 1.32, -1.3), 20)
        sweep(pts, r, jacket(), 26)
        for i in (3, 8, 12):
            d = (pts[i + 1] - pts[i - 1]).normalized()
            along(pts[i] - d * .015, pts[i] + d * .015, [(0, r), (.003, r + .008), (.027, r + .008), (.03, r)], [seam()], 26)
        along((x, 1.32, .1), (x, 1.32, .26), [(0, r + .05), (.09, r + .05), (.12, r + .02), (.16, r)], [rubber()], 26)
        gauge((x, .84, h + r * .92 + .15), (0, -1, 0), .062)
    collar(1.32, wide, r + .16, bands[-1])
    pipe_stand(xs, h, r, wide * .9, bands[-1])
    # Control box beside the valves, with its wiring.
    bx = wide + .52
    box("Control plinth", (bx, .62, -.35), (.62, .5, 1.0), sinter(), .03)
    for s in (-1, 1):
        tube("Control leg", (bx + s * .2, .62, .1), (bx + s * .2, .62, .62), .022, grey(), 10)
    box("Control box", (bx, .62, .98), (.56, .3, .74), cab, .02)
    box("Control door", (bx, .462, .98), (.5, .02, .68), cab, .008)
    box("Control roof", (bx, .6, 1.375), (.66, .42, .035), grey(), .01)
    box("Screen frame", (bx, .448, 1.13), (.26, .014, .17), dark(), .005)
    decal((bx, .440, 1.13), (0, -1, 0), "screen2", .135, mat=screen())
    tube("Door handle", (bx + .2, .43, .85), (bx + .2, .43, .98), .009, steel(), 8)
    for z in (.72, 1.24):
        tube("Hinge", (bx - .25, .448, z - .04), (bx - .25, .448, z + .04), .011, steel(), 8)
    louvre((bx - .04, .450, .745), (.28, .12), 5, (0, -1, 0), cab)
    drift(bx, .62, .50, 15, .10, (.31, .25))
    tag((bx - .1, .448, .92), (0, -1, 0), bands[-1], .18, .12)
    lathe("Beacon", [(.04, 0), (.04, .04), (.03, .08), (.01, .09)], [reflect()], 14).location = (bx + .2, .6, 1.39)
    for x in xs:
        z = h + r * .78 + .25
        sweep(curve((x + .08, .5, z), (x + .3, .56, z + .1), (bx - .3, .66, 1.3), (bx - .2, .66, 1.2), 12), .012, rubber(), 6)


def water_end(): pipe_end([0], HIGH["water"], WR, [blue()], .38, sand())
def fuel_end(): pipe_end([-FX, FX], HIGH["gas"], FR, [blue(), red()], .62, sand())


# ------------------------------------------------------------------- Road
def road_post():
    """A guide post for the edge of a road, with a lamp charged by its own small solar panel."""
    foot(0, 0, .34, .34)
    prism("Post", [(-.045, .16), (.045, .16), (.035, 1.25), (-.035, 1.25)], -.045, .045, white(), .01)
    for z in (.62, .98):
        prism("Band", [(-.048, z), (.048, z), (.046, z + .16), (-.046, z + .16)], -.05, .05, rust(), .006)
    for s in (-1, 1):
        reflector((0, s * .05, .87), (0, s, 0), .03)
        tag((0, s * .052, .42), (0, s, 0), yellow(), .085, .11)
    box("Lamp housing", (0, 0, 1.29), (.12, .12, .08), dark(), .012)
    lathe("Lamp", [(.045, 1.33), (.05, 1.35), (.05, 1.40), (.04, 1.42)], [reflect()], 16)
    lathe("Lamp cap", [(.06, 1.415), (.065, 1.425), (.06, 1.44), (.01, 1.45)], [dark()], 16)
    with Group() as g:
        box("Panel", (0, 0, 0), (.24, .2, .014), dark(), .003)
        mesh("Cells", [(-.112, -.092, .0085), (.112, -.092, .0085), (.112, .092, .0085), (-.112, .092, .0085)], [(0, 1, 2, 3)], [look("Solar cell", (.5, .5, .5), "cell")], uv=[[(0, 0), (1.0, 0), (1.0, .82), (0, .82)]])
        box("Panel frame", (0, 0, -.008), (.26, .22, .012), alu(), .003)
    place(g.objs, (0, 0, 1.52), 0, .45)
    tube("Panel arm", (0, 0, 1.44), (0, .0, 1.51), .012, grey(), 8)


def road_rocks():
    """Stones pushed aside by the grader."""
    rnd = random.Random(5)
    for i in range(26 if Q.level == 0 else 9):
        r = rnd.choice((.03, .04, .05, .07, .09, .13, .19) if i > 3 else (.13, .17, .22))
        rock((rnd.uniform(-.40, .40), rnd.uniform(-1.7, 1.7), -r * .12), r, i + 3)


FILES = {
    "cable": {"span": cable_span, "span_lo": cable_span, "stand": cable_stand, "stand_lo": cable_stand, "bend": cable_bend, "dive": cable_dive, "end": cable_end},
    "water": {"span": water_span, "span_lo": water_span, "stand": water_stand, "stand_lo": water_stand, "bend": water_bend, "dive": water_dive, "end": water_end},
    "gas": {"span": fuel_span, "span_lo": fuel_span, "stand": fuel_stand, "stand_lo": fuel_stand, "bend": fuel_bend, "dive": fuel_dive, "end": fuel_end},
    "road": {"post": road_post, "post_lo": road_post, "rocks": road_rocks},
}


def part(name, tag_, make):
    """One part as finished corners. Spans and bends hang at the height of the line, so they are moved down to z = 0."""
    del kit.PARTS[:]
    Q.level, Q.size = 2 if tag_.endswith("_lo") else 0, .30
    Q.off = .0013 if Q.level == 0 else .012    # these repeat many times along a line, so every triangle counts
    make()
    trim(.06)
    n = len(kit.PARTS)
    g = kit.gather(0, .7, .8)
    if tag_.startswith(("span", "bend")):
        g["p"][:, 2] -= HIGH[name]
    print(f"MODEL {name} {tag_}: {len(g['p']) // 3} triangles, {n} parts", flush=True)
    return g


def plain(g):
    """Drops the textures of a simple part, as kit.write does for whole objects that are far away."""
    k = g["kind"]
    g["kind"] = np.array([q if q in ("glow", "film") else "farmetal" if q in kit.FAR_KIND else "far" for q in k])
    g["rgb"][np.repeat(k == "cell", 3)] = (.016, .034, .09)
    keep = k != "decal"                 # labels cannot be read from there
    for key, v in g.items():
        g[key] = v[keep if len(v) == len(k) else np.repeat(keep, 3)]


def pictures(name, parts):
    """A short piece of the line, for checking and for the Build menu."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    at = lambda x, y, z=0, a=0: Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, "Z")
    if name == "road":
        for s in (-1, 1):
            for y in (-6, 0, 6):
                kit.show("post", parts["post"], at(s * 5.9, y))
            for y in (-7.4, -3, 2.6):
                kit.show("rocks", parts["rocks"], at(s * 4.6, y, .2, s))
        views = [("whole", (0, 0, .3), (-.62, -1, .62), 20), ("post", (-5.9, 0, .8), (-.6, -1, .3), 3.4), ("rocks", (-4.6, -3, .2), (-.4, -1, .7), 5)]
        # The app draws the road itself. This copy is only for the picture.
        rnd = random.Random(1)
        across = [-5.5, -5, -4.6, -4.2, -3.6, -2.4, -2.1, -1.5, -1.2, 0, 1.2, 1.5, 2.1, 2.4, 3.6, 4.2, 4.6, 5, 5.5]
        high = [0, .16, .3, .17, .1, .1, .07, .07, .1, .1, .1, .07, .07, .1, .1, .17, .3, .16, 0]
        m = len(across)
        del kit.PARTS[:]
        Q.level = 0
        mesh("Road", [(x, -9 + k * .3, z + rnd.uniform(-.012, .012)) for k in range(61) for x, z in zip(across, high)], [(k * m + i, k * m + i + 1, (k + 1) * m + i + 1, (k + 1) * m + i) for k in range(60) for i in range(m - 1)],
             [soil2(), look("Track", (.20, .092, .052), "soil"), soil()], lambda i, c: 1 if 1.35 < abs(c.x) < 2.2 else 2 if abs(c.x) > 3.7 else 0, angle=80)
        kit.show("road", kit.gather(None, .5, 0))
    else:
        L, h = LENGTH[name], HIGH[name]
        kit.show("end", parts["end"], at(0, L * 2))
        for k in (0, 1):
            kit.show("span", parts["span"], at(0, L * k, h))
        kit.show("stand", parts["stand"], at(0, L))
        kit.show("bend", parts["bend"], at(0, 0, h)); kit.show("stand", parts["stand"], at(0, 0))
        kit.show("dive", parts["dive"], at(0, 0) @ Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Translation((0, 4, 0)))
        views = [("whole", (.1, L * 2 - 2.2, .75), (-1, -.8, .5), 8.5), ("end", (0, L * 2 + .7, .95), (-.55, -1, .3), 5), ("stand", (0, L, h * .7), (-1, -.7, .25), 2.9), ("span", (0, L + 3, h), (-1, -.5, .35), 4), ("bend", (0, 0, h * .8), (-1, -.8, .5), 3.6), ("dive", (0, -4.5, .6), (-1, .5, .4), 4.6)]
    kit.studio()
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0))
    ground = bpy.context.object
    ground.data.materials.append(kit.surface("soil"))
    for key, val in (("tint", (*kit.SOIL, 1)), ("fx", (1, 0, 0, 1))):
        ground.data.color_attributes.new(key, "FLOAT_COLOR", "CORNER").data.foreach_set("color", list(val) * 4)
    for q in ground.data.uv_layers[0].data:
        q.uv *= 75
    for tag_, aim, back, far in views:
        kit.shoot(PICTURES / f"line-{name}-{tag_}.png", aim, back, far)
    ground.is_shadow_catcher = True         # hides what is under the ground
    _, aim, back, far = views[0]
    kit.shoot(PICTURES / f"button-line-{name}.png", aim, back, far * 1.12, (576, 420))


args = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(args[0]).resolve()
PICTURES = Path(args[1]).resolve() if len(args) > 1 and args[1] != "-" else None
OUT.mkdir(parents=True, exist_ok=True)
for name in [n for n in args[2:] if n != "quick"] or FILES:
    kit.reset()
    parts = {t: part(name, t, make) for t, make in FILES[name].items() if "quick" not in args or not t.endswith("_lo")}
    if "quick" not in args:
        p = OUT / f"{name}.bin"
        for t, g in parts.items():
            if t.endswith("_lo"):       # simple parts use the plain surfaces for far away
                plain(g)
        Q.level = 0
        tris = kit.write(p, list(parts.items()))[0]
        print(f"MODEL {name}: {tris} triangles, {p.stat().st_size / 1000:.0f} KB", flush=True)
    if PICTURES:
        PICTURES.mkdir(parents=True, exist_ok=True)
        pictures(name, parts)
