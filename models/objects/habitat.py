"""Habitat for four people. Our own design.

A hard two-floor core made of bolted panels under a blanketed dome, with a fabric module on each side. Those follow
photos of real test modules: a woven shell held by a net of wide straps. Loose soil is
piled over their backs, held in front by bags, and runs down to the ground at the slope it takes by itself.
"""
from kit import *
from objects.shared import airlock, bag, bottles, inflated, saddle

VIEWS = [("whole", (0, 0, 3), (.45, 1, .35), 42), ("door", (0, 6, 2), (.45, 1, .18), 11), ("module", (8, 1, 2.8), (.35, 1, .25), 13), ("roof", (0, 0, 8.5), (.6, 1, .7), 14), ("back", (0, 0, 3), (-.5, -1, .4), 40), ("plant", (-9.6, 4.7, 1.2), (-.2, 1, .35), 8)]
BUTTON = ("", (0, 0, 3), (.45, 1, .34), 46)
R, Z = 4.0, 2.75


def panels():
    """Curved wall panels with seams, screws and stripes."""
    w = white()
    rnd = random.Random(4)
    tones = [w, look("White 2", (.66, .65, .62)), look("White 3", (.73, .72, .70))]
    rows = [(.62, 1.62), (1.66, 3.18), (3.86, 5.0), (5.04, 6.52)]
    n = 16
    for z0, z1 in rows:
        for i in range(n):
            a0, a1 = TAU * i / n + .008, TAU * (i + 1) / n - .008
            sheet("Panel", lambda u, v: (R * math.cos(a0 + (a1 - a0) * u), R * math.sin(a0 + (a1 - a0) * u), z0 + (z1 - z0) * v), 5, 2, rnd.choice(tones), .05, 40, False)
            if Q.level == 0:
                for u in (.06, .5, .94):
                    for z in (z0 + .06, z1 - .06):
                        a = a0 + (a1 - a0) * u
                        bolt((R * math.cos(a), R * math.sin(a), z), (math.cos(a), math.sin(a), 0), .011)
    lathe("Core wall", [(R - .045, .5), (R - .045, 6.6)], [look("Seam", (.10, .10, .10))], 48)
    lathe("Belt", [(R - .02, 3.20), (R + .07, 3.24), (R + .07, 3.78), (R - .02, 3.82)], [rust()], 64)
    lathe("Belt edge", [(R + .06, 3.26), (R + .10, 3.28), (R + .10, 3.32), (R + .06, 3.34)], [pale()], 64)
    lathe("Belt edge", [(R + .06, 3.68), (R + .10, 3.70), (R + .10, 3.74), (R + .06, 3.76)], [pale()], 64)
    lathe("Base ring", [(4.28, .1), (4.28, .42), (4.12, .58), (4.0, .60)], [grey()], 64)
    lathe("Eaves", [(R - .02, 6.50), (R + .09, 6.54), (R + .09, 6.66), (R - .04, 6.72)], [pale()], 64)
    bolts((0, 0, .43), (0, 0, 1), 4.2, 32, .035, .05)


def dome():
    """A dome of padded blankets sewn in wedges, held by ribs, with the roof hatch, rail and instruments."""
    q = quilt()
    n, k = 16, 8
    top = lambda t: (R * math.cos(t), 6.66 + 1.95 * math.sin(t))
    for i in range(n):
        a0, a1 = TAU * i / n, TAU * (i + 1) / n

        def patch(u, v):
            r, z = top(v * 1.24)
            puff = .06 * (math.sin(math.pi * u) ** .5) * math.sin(math.pi * min(1, v * 1.05 + .02)) ** .4
            a = a0 + (a1 - a0) * u
            return ((r + puff) * math.cos(a), (r + puff) * math.sin(a), z + puff)
        sheet("Dome blanket", patch, 6, 9, q)
        if Q.level < 2:
            sweep([Vector((top(j / 10 * 1.24)[0] * math.cos(a0), top(j / 10 * 1.24)[0] * math.sin(a0), top(j / 10 * 1.24)[1])) for j in range(11)], .035, pale(), 6)
    lathe("Roof deck", [(1.45, 8.42), (1.45, 8.62), (1.36, 8.66), (.01, 8.66)], [pale()], 32)
    lathe("Hatch rim", [(.55, 8.66), (.55, 8.80), (.50, 8.84), (.01, 8.84)], [white()], 28)
    lathe("Hatch lid", [(.46, 8.84), (.46, 8.88), (.36, 8.94), (.01, 8.96)], [pale()], 28)
    handle((0, .1, 8.95), (0, 0, 1), .3, (1, 0, 0), yellow())
    bolts((0, 0, 8.82), (0, 0, 1), .51, 16, .012, .03)
    railing([(1.35 * math.cos(TAU * i / 10), 1.35 * math.sin(TAU * i / 10), 8.64) for i in range(11)], .95)
    # Mast with dish, aerials, weather sensors and beacon.
    b = Vector((2.0, -1.9, 7.75))
    tube("Mast", b, b + Vector((0, 0, 4.2)), .06, pale(), 14, .035)
    for a in (0, 2.1, 4.2):
        tube("Mast stay", b + Vector((0, 0, 2.4)), b + Vector((.9 * math.cos(a), .9 * math.sin(a), .1 - .25 * (math.sin(a) < 0) - .15 * (math.cos(a) > 0))), .008, steel(), 5, caps=False)
    for z in (2.1, 3.1):
        tube("Mast arm", b + Vector((-.6, 0, z)), b + Vector((.6, 0, z)), .022, pale(), 8)
    for x in (-.55, -.3, .3, .55):
        antenna(b + Vector((x, 0, 3.1)), .6)
    for i in range(3):                  # wind cups
        a = TAU * i / 3
        tube("Cup arm", b + Vector((-.6, 0, 2.32)), b + Vector((-.6 + .14 * math.cos(a), .14 * math.sin(a), 2.32)), .006, dark(), 5)
        ball(b + Vector((-.6 + .15 * math.cos(a), .15 * math.sin(a), 2.32)), .03, dark(), 8)
    tube("Cup post", b + Vector((-.6, 0, 2.1)), b + Vector((-.6, 0, 2.34)), .010, dark(), 6)
    dish(b + Vector((0, .16, 1.35)), .62, .5)
    tube("Beacon", b + Vector((0, 0, 4.2)), b + Vector((0, 0, 4.36)), .07, redlamp(), 14)
    camera(b + Vector((.0, .12, 2.72)), 0, -.2, .9)
    cable_run([b + Vector((-.07, .05, 3.6)), b + Vector((-.07, .05, .2))], 2, .012)


CREST, EDGE = 5.72, .55         # height of the soil over the modules, and the line where it stops in front


def lerp(a, b, t):
    return a + (b - a) * t


def ground_shape():
    """Two heights for a spot: the levelled yard with its slopes, and the soil piled over the back of the modules."""
    hill = bumps(12)
    tracks = [(-2.2, 10.5, -1.6, 7.9), (-1.6, 7.9, 6.0, 6.9)]

    def boxed(x, y, x0, x1, y0, y1, r):
        """Distance to a box with round corners. Below zero inside."""
        dx, dy = abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r
        return math.hypot(max(dx, 0), max(dy, 0)) + min(max(dx, dy), 0) - r

    def yard(x, y):
        # Only as much level ground as the equipment and the door need.
        d1, d2 = boxed(x, y, -13.2, 13.2, -4.5, 6.6, 4.0), boxed(x, y, -5.4, 5.4, 0, 9.2, 3.2)
        k = 3.0                                 # joins the two shapes with a soft curve
        h = max(k - abs(d1 - d2), 0) / k
        d = min(d1, d2) - h * h * k / 4 + hill(x * .55, y * .55) * .55 + hill(x * 1.6 + 9, y * 1.6) * .16
        z = .25 + hill(x * 1.2, y * 1.2) * .03
        for x0, y0, x1, y1 in tracks:
            t = max(0, min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2)))
            q = math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0))
            z -= .035 * math.exp(-((q - .8) / .28) ** 2)
        if d > 0:                               # a round shoulder, then as steep as loose soil stays
            z -= (math.sqrt(d * d + 1.2) - math.sqrt(1.2)) * .64
            z += (hill(x * 1.1 + 5, y * 1.1) * .16 + hill(x * 3, y * 3 + 4) * .04) * min(1, d / 1.5)
        return z

    def pile(x, y):
        a = abs(x)
        up = 1.35 + max(0, a - 2.7) * .84       # rises from the core at the slope of loose soil, then rounds off
        crest = min(up, CREST) - max(1.1 - abs(up - CREST), 0) ** 2 / 4.4 + hill(x * .7 + 20, y * .5) * .24
        z = crest - max(0, -1.35 - y) * .80     # down the back
        z = min(z, CREST + .1 - .95 * max(0, math.hypot(max(0, a - 10.7), max(0, y + 1.0) * smoothstep(10.2, 12.4, a)) - .4))   # round the outer end
        if y > EDGE:
            z -= (1 - smoothstep(10.6, 12.9, a)) * (7 + (y - EDGE) * .8)   # keeps falling, or it shows where the ground drops
        big = min(1, max(0, z + .6))
        return z + (hill(x * 1.3, y * 1.3) * .22 + hill(x * 4 + 3, y * 4) * .05) * big

    def height(x, y):
        a, b = yard(x, y), pile(x, y)
        h = max(.9 - abs(a - b), 0) / .9        # soil that slid down fills the corner at the foot
        return max(a, b) + h * h * .9 / 4
    return yard, height


def regolith():
    """All the soil in one piece: the yard, its slopes down to the real ground, and the piles that shield the modules."""
    yard, height = ground_shape()
    step = (.52, 1.15, 2.4)[Q.level]
    sheets = []
    wide, back, front = 26.0, -21.5, 22.0
    nx = round(2 * wide / step)
    v, f, tops = [], [], []
    eps = 1e-3
    for y0, y1 in ((back, EDGE - eps), (EDGE + eps, front)):
        ny, s = round((y1 - y0) / step), len(v)
        for i in range(nx + 1):
            for j in range(ny + 1):
                x, y = -wide + 2 * wide * i / nx, y0 + (y1 - y0) * j / ny
                v.append((x, y, max(-9, height(x, y))))
        sheets.append((y0, y1, ny, s))
        for i in range(nx):
            for j in range(ny):
                q = s + i * (ny + 1) + j
                q = (q, q + ny + 1, q + ny + 2, q + 1)
                if min(v[k][2] for k in q) > -8.9:
                    f.append(q)
    mesh("Regolith", v, f, [soil(), soil2()], lambda i, c: 1 if c.z < .3 and c.z > .12 and yard(c.x, c.y) > .16 else 0, angle=80, uv=[[(v[k][0], v[k][1]) for k in q] for q in f])
    def lies(x, y):
        """Height of the soil as it was built, a little lower between its corners than the real shape."""
        y0, y1, ny, s = sheets[y > EDGE]
        a, b = (x + wide) / (2 * wide) * nx, (y - y0) / (y1 - y0) * ny
        i, j = min(nx - 1, int(a)), min(ny - 1, max(0, int(b)))
        z = lambda p, q: v[s + (i + p) * (ny + 1) + j + q][2]
        return min(z(0, 0), z(1, 0), z(0, 1), z(1, 1)) * .4 + .6 * lerp(lerp(z(0, 0), z(1, 0), a - i), lerp(z(0, 1), z(1, 1), a - i), b - j)

    # The cut face above each module, where the bags hold the soil back.
    n = nx * 2
    e = [(-wide + 2 * wide * i / n, EDGE) for i in range(n + 1)]
    hi, lo = [height(x, EDGE - eps) for x, _ in e], [height(x, EDGE + eps) for x, _ in e]
    w = [(x, y, z + .01) for (x, y), z in zip(e, hi)] + [(x, y + .12, max(b - .05, z - 1.3)) for (x, y), z, b in zip(e, hi, lo)]
    q = [(i + 1, i, n + 1 + i, n + 2 + i) for i in range(n) if max(hi[i] - lo[i], hi[i + 1] - lo[i + 1]) > .05]
    mesh("Soil lip", w, q, [soil2()], smooth=False)
    rnd = random.Random(9)
    if Q.level < 2:
        for s in (-1, 1):
            top = lambda x: height(s * x, EDGE - .05)
            x = 5.0
            while x < 13.4:                     # two rows of bags, laid like bricks along the cut
                z = top(x)
                if z > lerp(5.1, 2.4, smoothstep(12.2, 13.2, x)):
                    tilt = math.atan2(top(x + .3) - top(x - .3), .6)
                    for r, dy in ((0, .14), (1, -.26)):
                        k = len(PARTS)
                        bag((0, 0, 0), (.95, .55, .34), rnd.uniform(-.1, .1), int(x * 100) + r + (s > 0) * 7)
                        move(PARTS[k:], Matrix.Translation((s * (x + r * .4), EDGE + dy, top(x + r * .4) + .04 + r * .17)) @ Matrix.Rotation(-tilt * s, 4, "Y"))
                x += .9 * max(.4, math.cos(math.atan2(top(x + .3) - top(x - .3), .6)))
    for i in range((230, 46, 0)[Q.level]):      # stones left on the slopes, more towards the foot
        x, y = rnd.uniform(-19, 19), rnd.uniform(-13, 14)
        z = lies(x, y)
        if yard(x, y) > .1 and z < .6 or (abs(x) < 5 and abs(y) < 5) or (abs(x) < 13.4 and EDGE - .3 < y < 5):
            continue
        rock((x, y, z - .04), rnd.choice((.05, .06, .08, .10, .13, .18, .27)), 900 + i)


def life_support():
    """Air, heat and power equipment beside the entrance, with everything piped to the core."""
    x, y = -9.6, 4.9
    box("Skid", (x, y, .34), (3.2, 1.6, .14), grey(), .02)
    box("Heat unit", (x - .3, y, 1.05), (2.2, 1.25, 1.25), sand(), .04)
    louvre((x - .75, y + .63, 1.05), (.85, .75), 12, (0, 1, 0), sand())
    box("Unit door", (x + .3, y + .635, 1.05), (.9, .03, .95), sand(), .01)
    handle((x + .65, y + .65, 1.05), (0, 1, 0), .16, (0, 0, 1), steel(), .010, .05)
    decal((x + .2, y + .652, 1.25), (0, 1, 0), "hot", .24)
    decal((x + .2, y + .652, .95), (0, 1, 0), "plate1", .13)
    for q in (-.85, .25):
        fan((x + q, y, 1.69), .42)
    cabinet((x + 1.25, y, .40), (.6, .7, 1.35), white())
    for k, m in enumerate((steel(), look("Lagged pipe", (.55, .54, .50), "foil"))):
        pipe([(x + 1.2 + k * .22, y - .5, .85 + k * .2), (x + 1.2 + k * .22, y - 1.05, .85 + k * .2), (-4.6 + k * .2, y - 1.05, .85 + k * .2), (-4.0 + k * .2, 3.0 - k * .2, .85 + k * .2)], .06, m, 12, flanges=True)
    for q in (-7.4, -5.8):
        box("Pipe stand", (q, y - 1.05, .5), (.10, .5, .62), grey(), .01)
    bottles((-6.4, 5.35, .26), 5, 0, alu(), "oxygen")
    bottles((-4.9, 5.55, .26), 3, 0, blue(), "gas")


def habitat():
    regolith()
    panels()
    dome()
    for z, off in ((2.45, 0), (5.45, .5)):
        for i in range(12):
            t = TAU * (i + off) / 12
            x, y = math.cos(t), math.sin(t)
            if z < 3 and (abs(y) < .6 or y > .9):
                continue
            porthole((R * x, R * y, z), (x, y, 0), .40)
    number_round((0, 0, 0), R + .01, math.radians(62), 4.45, "1", .62)
    decal_round((0, 0, 0), R + .07, math.radians(90), 3.51, "HABITAT", .34)
    decal_round((0, 0, 0), R + .07, math.radians(118), 3.51, "suit", .3)
    ladder((2.52, 3.55, .3), 8.0, (.58, .81), cage=True)
    cable_run([(R * math.cos(2.35) * 1.03, R * math.sin(2.35) * 1.03, 6.5), (R * math.cos(2.35) * 1.03, R * math.sin(2.35) * 1.03, .5)], 4, .022)
    pipe([(R * math.cos(2.2) * 1.05, R * math.sin(2.2) * 1.05, .5), (R * math.cos(2.2) * 1.05, R * math.sin(2.2) * 1.05, 6.9)], .06, steel(), 12, flanges=True)
    # Radiators on the shaded back of the core.
    for i in range(5):
        t = math.radians(270 + (i - 2) * 17)
        with Group() as g:
            box("Radiator", (0, 0, 0), (1.02, .035, 2.3), white(), .006)
            for q in range(6 if Q.level < 2 else 0):
                tube("Radiator tube", (-.42 + q * .168, .03, -1.1), (-.42 + q * .168, .03, 1.1), .016, alu(), 6)
            for z in (-1.12, 1.12):
                tube("Radiator header", (-.5, .03, z), (.5, .03, z), .032, steel(), 8)
        place(g.objs, ((R + .22) * math.cos(t), (R + .22) * math.sin(t), 5.2), t - math.pi / 2)
    for s in (-1, 1):
        along((s * 3.6, 0, Z), (s * 4.75, 0, Z), [(0, 2.45), (.45, 2.45), (.5, 2.58), (.62, 2.58), (.66, 2.36), (.82, 2.36), (.86, 2.58), (.98, 2.58), (1.03, 2.3), (1.03, 2.05)], [pale()], 48)
        bolts((s * 4.32, 0, Z), (1, 0, 0), 2.50, 36, .028, .15)
        inflated(s * 4.6, s * 13.2, 2.45, Z, 5)
        for x in (6.0, 7.7, 9.9):       # windows sit in stiff plates sewn into the cloth
            out = Vector((0, 1, .27)).normalized()
            c = Vector((s * x, out.y * 2.52, Z + out.z * 2.52))
            along(c - out * .06, c + out, [(0, .70), (.09, .70), (.11, .67), (.11, .4)], [pale()], 32)
            bolts(c + out * .05, out, .63, 16, .014, .012)
            porthole(c + out * .05, out, .36)
        for x in (5.9, 8.6, 11.3):
            saddle(s * x, 0, 1.75, Z, 2.45)
        # Service pipes along the foot of the module.
        pipe([(s * 4.5, 3.0, .55), (s * 9.4, 3.0, .55), (s * 9.4, 2.35, .75), (s * 9.4, 2.05, 1.5)], .075, steel(), 12, flanges=True)
        pipe([(s * 4.5, 3.25, .45), (s * 11.2, 3.25, .45), (s * 11.2, 2.3, .8), (s * 11.2, 2.1, 1.4)], .055, look("Lagged pipe", (.55, .54, .50), "foil"), 12)
        for x in (5.6, 7.4, 9.0, 10.6):
            box("Pipe stand", (s * x, 3.1, .36), (.08, .5, .26), grey(), .008)
        cable_run([(s * 4.4, 3.5, .30), (s * 7.4, 3.6, .30), (s * 12.2, 3.5, .30)], 3, .025)
    airlock((0, 6.42, .32))
    prism("Lock tunnel", [(-1.3, .3), (1.3, .3), (1.3, 2.6), (.9, 3.0), (-.9, 3.0), (-1.3, 2.6)], 3.6, 4.0, pale(), .03)
    for x, y, t, m, tag in ((6.6, 5.0, .2, sand(), "PARTS"), (8.0, 5.3, -.12, blue(), "FOOD"), (6.75, 5.02, .1, white(), "MEDICAL")):
        crate((x, y, .27 if tag != "MEDICAL" else 1.13), (1.2, .9, .85) if tag != "MEDICAL" else (.8, .6, .45), m, t, tag)
    life_support()
    light_mast((-3.4, 8.0, .24), 4.4, (.2, 1))
    light_mast((4.2, 8.0, .24), 4.4, (-.2, 1))
