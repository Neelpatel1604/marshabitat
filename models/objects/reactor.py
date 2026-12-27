"""Reactor: 40 kW, 17.6 m tall with its radiator open. It follows the figures in a NASA design for the Moon.

From that paper: a narrow pallet with raised sides and a tube frame, the reactor and its shield at one end, four pairs of
Stirling engines between hot and cold plates, coolant pumps at the other end, screw legs, two outriggers, and a folding
radiator of 14 panels that opens upwards (133 m2 counting both faces). The masts, stays and fence are our own.
"""
from kit import *
from objects.works import band, beacon, beam, foot, nozzle, pump, sensor

VIEWS = [("whole", (0, 0, 8.4), (.55, 1, .14), 40), ("engines", (.2, 0, 1.5), (.35, 1, .3), 6.5), ("core", (-1.9, 0, 1.5), (-.8, 1, .3), 5.5), ("pumps", (2.0, 0, 1.4), (.9, .9, .4), 5.5), ("back", (0, 0, 1.6), (-.4, -1, .25), 10), ("folds", (1.6, 0, 9), (.7, 1, .1), 7), ("top", (0, 0, 16.8), (.5, 1, .25), 7)]
BUTTON = ("", (0, 0, 8.4), (.5, 1, .12), 42)
LOW, HIGH, N, WIDE, LEAN = 2.42, 17.42, 14, 4.62, .19
STEP = (HIGH - LOW) / N
G = .2          # the ground around it is levelled, this high


def skin(x, w, long, mat):
    """One flat plate. It is divided near the folds, where the soft shadow changes quickly."""
    if Q.level:
        return box("Radiator skin", (x, 0, 0), (w, .026, long), mat, 0)
    xs = [x + w * (i / 4 - .5) for i in range(5)]
    zs = [long * q for q in (-.5, -.44, -.34, -.18, 0, .18, .34, .44, .5)]
    n, v, f = len(zs), [], []
    for y in (-.013, .013):
        v += [(a, y, b) for a in xs for b in zs]
    for i in range(4):
        for j in range(n - 1):
            a, b = i * n + j, (i + 1) * n + j
            k = 5 * n
            f += [(a, b, b + 1, a + 1), (k + a, k + a + 1, k + b + 1, k + b)]
    mesh("Radiator skin", v, f, [mat], smooth=False)


def radiator():
    """Panels folded like a fan. Each has three skins over heat pipes, joined by hinges and bendy coolant hoses."""
    paints = [look("Radiator white", (.74, .735, .715), "shell"), look("Radiator white 2", (.70, .695, .675), "shell"), look("Radiator white 3", (.76, .75, .73), "shell")]
    rnd = random.Random(9)
    ang = math.atan2(2 * LEAN, STEP)
    long = math.hypot(2 * LEAN, STEP) - .07
    for k in range(N):
        s = -1 if k % 2 else 1
        with Group() as g:
            n = 3 if Q.level < 2 else 1
            for i in range(n):
                w = WIDE / n
                x = (i - (n - 1) / 2) * w
                skin(x, w - .012, long, rnd.choice(paints))
                m = (7, 3, 0)[Q.level]
                for j in range(m):          # heat pipes show as ridges on both faces
                    p = x + (j - (m - 1) / 2) * w / m
                    for f in (-1, 1):
                        q = long - .06
                        along((p, f * .012, -q / 2), (p, f * .012, q / 2), [(0, .013), (q * .12, .013), (q * .5, .013), (q * .88, .013), (q, .013)] if Q.level == 0 else [(0, .013), (q, .013)], [paints[0]], 6)
                if Q.level == 0:
                    for f in (-1, 1):
                        for z in (-1, 1):
                            bolt_row((x - w * .44, f * .013, z * (long / 2 - .045)), (x + w * .44, f * .013, z * (long / 2 - .045)), (0, f, 0), 4, .008)
            for f in (-1, 1):               # panel number near the edge
                if Q.level == 0:
                    number((-f * WIDE * .405, f * .026, -long * .28), (0, f, 0), f"{k + 1:02d}", .17)
            for e in (-1, 1):
                box("Radiator rim", (e * (WIDE / 2 + .008), 0, 0), (.03, .05, long), alu(), .004)
                tube("Radiator header", (-WIDE / 2, 0, e * (long / 2 - .005)), (WIDE / 2, 0, e * (long / 2 - .005)), .026, alu(), 10)
        place(g.objs, (0, 0, LOW + (k + .5) * STEP), 0, s * ang)
    for k in range(N + 1):
        z, y = LOW + k * STEP, (LEAN if k % 2 == 0 else -LEAN)
        tube("Fold rod", (-WIDE / 2 - .10, y, z), (WIDE / 2 + .10, y, z), .017, steel(), 8)
        if Q.level < 2:
            for i in range(6):
                x = (i - 2.5) * WIDE / 6
                tube("Hinge", (x - .06, y, z), (x + .06, y, z), .036, iron(), 12)
        for e in (-1, 1):                   # a link to the mast beside each fold
            x = e * (WIDE / 2 + .10)
            beam((x, y, z), (x + e * .04, 0, z), .03, .05, iron(), .003)
            if 0 < k < N and Q.level == 0:  # hoses that carry coolant past the fold
                b = (1 if y > 0 else -1)
                hose((e * (WIDE / 2 - .10), y * .75, z - .12), (e * (WIDE / 2 - .10), y * .75, z + .12), .014, look("Braided hose", (.45, .45, .46), "knit"), 0, 12, 6, out=(0, b, 0), into=(0, b, 0))


def masts():
    """Two telescopic masts that push the radiator up, with collars, drive cable and stays."""
    stages = 6
    for e in (-1, 1):
        x = e * (WIDE / 2 + .16)
        for i in range(stages):
            z0, z1 = (1.0 if i == 0 else LOW + (HIGH - LOW) * i / stages), LOW + (HIGH - LOW) * (i + 1) / stages
            r = .082 - i * .009
            tube("Mast", (x, 0, z0 - .1), (x, 0, z1 + (.06 if i == stages - 1 else 0)), r, alu() if i % 2 else pale(), 18)
            if i < stages - 1:
                along((x, 0, z1 - .14), (x, 0, z1 + .02), [(0, r), (.01, r + .018), (.13, r + .018), (.15, r + .008), (.16, r - .006)], [iron()], 18)
                bolts((x, 0, z1 - .07), (0, 0, 1), r + .012, 6, .008, .078)
                box("Stage lock", (x + e * (r + .04), 0, z1 - .06), (.07, .09, .11), iron(), .008)
                tube("Lock pin", (x + e * (r + .045), -.08, z1 - .06), (x + e * (r + .045), .08, z1 - .06), .013, yellow(), 8)
        if Q.level < 2:                     # cable for the lamp on top, clipped on at each stage
            sweep([(x + e * .13, .03, 1.0)] + [(x + e * (.105 + .02 * (i % 2)), .05, LOW + (HIGH - LOW) * i / 8) for i in range(1, 8)] + [(x + e * .03, .04, HIGH + .02)], .009, rubber(), 6)
        box("Mast foot", (x, 0, .93), (.26, .30, .10), iron(), .012)
        tube("Mast drive", (x, .10, 1.02), (x, .34, 1.02), .07, grey(), 16)
        c = Vector((x, 0, LOW + (HIGH - LOW) * 3 / stages))
        along(c - Vector((0, 0, .05)), c + Vector((0, 0, .05)), [(0, .06), (0, .115), (.03, .115), (.03, .06)], [steel()], 18)
        for f in (-1, 1):                   # stays to ground anchors
            a, b = c + Vector((e * .08, f * .08, 0)), Vector((e * 3.9, f * 3.5, .16))
            d = (b - a).normalized()
            tube("Stay", a, b, .009, steel(), 6, caps=False)
            along(b - d * .62, b - d * .18, [(0, .008), (.02, .022), (.14, .022), (.16, .012), (.28, .012), (.30, .022), (.42, .022), (.44, .008)], [iron()], 10)
            tube("Ground anchor", (b.x, b.y, -3), (b.x, b.y, .20), .045, steel(), 10)
            lathe("Anchor plate", [(.20, .0), (.20, .025), (.05, .04)], [grey()], 20).location = (b.x, b.y, 0)
            lathe("Anchor eye", [(.030, -.012), (.045, 0), (.030, .012), (.018, 0), (.030, -.012)], [steel()], 14).matrix_world = Matrix.Translation((b.x, b.y, .22)) @ Matrix.Rotation(math.pi / 2, 4, "X")


def pallet():
    """The carrier: a trough with raised sides, a welded tube frame, screw legs, and an outrigger on each side."""
    m = look("Frame grey", (.44, .45, .46))
    L, W = 2.75, .82
    box("Deck", (0, 0, .74), (L * 2, W * 2, .07), m, .008)
    for s in (-1, 1):
        o = box("Side sheet", (0, 0, 0), (L * 2, .025, .52), m, .004)
        o.matrix_world = Matrix.Translation((0, s * (W + .16), .93)) @ Matrix.Rotation(-s * math.radians(38), 4, "X")
        for i in range(12 if Q.level < 2 else 0):   # stiffeners on the outside
            o = box("Stiffener", (0, 0, 0), (.03, .05, .48), m, .004)
            o.matrix_world = Matrix.Translation((-L + .15 + i * (2 * L - .3) / 11, s * (W + .19), .905)) @ Matrix.Rotation(-s * math.radians(38), 4, "X")
        beam((-L, s * (W + .32), 1.135), (L, s * (W + .32), 1.135), .05, .05, m)
    for y in (-.6, 0, .6):
        beam((-L, y, .66), (L, y, .66), .08, .12, m)
    for i in range(6):
        beam((-L + .2 + i * (2 * L - .4) / 5, -W, .67), (-L + .2 + i * (2 * L - .4) / 5, W, .67), .07, .10, m)
    # Frame of tubes: uprights, rails and crossing braces.
    xs = [-2.62, -1.55, -.95, 0, .95, 1.75, 2.62]
    top = 2.27
    for s in (-1, 1):
        lo = lambda x: Vector((x, s * .80, .80))
        hi = lambda x: Vector((x, s * .70, top))
        tube("Top rail", hi(-2.7), hi(2.7), .042, m, 14)
        tube("Low rail", lo(-2.7), lo(2.7), .042, m, 14)
        for i, x in enumerate(xs):
            tube("Upright", lo(x), hi(x), .034, m, 12)
            for p in (lo(x), hi(x)):
                ball(p, .056, m, 12)
            if i < len(xs) - 1 and i not in (2, 3):
                a, b = (lo(x), hi(xs[i + 1])) if i % 2 else (hi(x), lo(xs[i + 1]))
                tube("Frame brace", a, b, .024, m, 10)
    for x in xs:
        tube("Top cross bar", (x, -.70, top), (x, .70, top), .034, m, 12)
    for e in (-1, 1):
        beam((e * 2.36, -.74, top), (e * 2.36, .74, top), .10, .08, m)
        tube("Mast stay bar", (e * 2.47, -.6, top - .02), (e * 2.47, .6, top - .02), .03, m, 10)
    box("Radiator tray", (0, 0, top + .06), (4.75, 1.02, .05), m, .008)
    for x in np.linspace(-2.2, 2.2, 9):
        for s in (-1, 1):
            bolt((x, s * .46, top + .085), (0, 0, 1), .013)
    for s in (-1, 1):
        bolt_row((-L + .06, s * (W - .05), .775), (L - .06, s * (W - .05), .775), (0, 0, 1), 20, .011)
        decal((0, s * .512, top + .06), (0, s, 0), "stripes2", .045, wide=4.4)
        for x in (-2.62, 2.62):             # eyes for lifting it off the lander
            o = lathe("Lifting eye", [(.030, -.014), (.052, 0), (.030, .014), (.018, 0), (.030, -.014)], [yellow()], 16)
            o.matrix_world = Matrix.Translation((x, s * .70, top + .10)) @ Matrix.Rotation(math.pi / 2, 4, "X")
            tube("Eye stem", (x, s * .70, top + .03), (x, s * .70, top + .06), .022, yellow(), 10)
        cable_run([(2.34, s * .70, .80), (.7, s * .70, .80), (-1.4, s * .70, .80)], 3, .012)
    # Screw legs.
    for x in (-2.9, 2.9):
        for y in (-.74, .74):
            tube("Leg sleeve", (x, y, .48), (x, y, 1.72), .075, m, 18)
            for z in (.74, 1.14):
                beam((x, y, z), (x - math.copysign(.24, x), y, z), .10, .08, m)
            tube("Leg screw", (x, y, .05), (x, y, .52), .044, steel(), 12)
            if Q.level == 0:
                sweep([(x + .046 * math.cos(TAU * i / 8), y + .046 * math.sin(TAU * i / 8), .10 + i * .0045) for i in range(86)], .007, steel(), 4)
            tube("Leg drive", (x, y, 1.72), (x, y, 1.90), .06, grey(), 16)
            band((x, y, 1.72), (0, 0, 1), .075, .04, .015, iron(), 18)
            lathe("Foot", [(.24, -.02), (.25, .015), (.23, .035), (.09, .075), (.07, .12), (.001, .12)], [m], 28).location = (x, y, 0)
            tube("Leg pile", (x, y, -4), (x, y, .0), .06, m, 10)
    for s in (-1, 1):                       # outriggers, as in the drawings: a V of struts to one wide pad
        c = Vector((0, s * 1.62, .13))
        for x in (-.95, .95):
            a = Vector((x, s * .78, 1.5))
            tube("Outrigger", a, c, .04, m, 12)
            ball(a, .065, iron(), 12)
        a, e = Vector((0, s * .80, .80)), c
        tube("Outrigger ram", a, a.lerp(e, .55), .045, grey(), 14)
        tube("Outrigger rod", a.lerp(e, .5), e, .026, steel(), 12)
        ball(c, .075, iron(), 14)
        lathe("Outrigger foot", [(.30, -.02), (.31, .015), (.28, .04), (.10, .10), (.001, .12)], [m], 28).location = (c.x, c.y, 0)
        tube("Outrigger pile", (c.x, c.y, -4), (c.x, c.y, 0), .06, m, 10)


def core():
    """The reactor: fuel vessel in crinkled foil, reflector, eight control rods with drives, and a thick shield."""
    z = 1.50
    f = silver()
    along((-2.52, 0, z), (-1.52, 0, z), [(0, 0), (.01, .30), (.06, .44), (.14, .50), (.84, .50), (.92, .47), (1.0, .42), (1.0, 0)], [f], 40)
    for x in (-2.32, -2.0, -1.72):
        band((x, 0, z), (1, 0, 0), .50, .045, .012, steel(), 40)
    for i in range(8):
        t = TAU * (i + .5) / 8
        y, h = .335 * math.cos(t), z + .335 * math.sin(t)
        tube("Rod drive", (-2.80, y, h), (-2.48, y, h), .062, iron(), 16)
        tube("Rod drive cap", (-2.86, y, h), (-2.80, y, h), .042, steel(), 14)
        hose((-2.84, y, h), (-2.62, .60, 2.12 - i * .02), .008, look("Orange cable", (.55, .16, .02), "rubber"), .1, 12, 5, out=(-1, 0, 0), into=(-.3, .4, -.6))
    along((-2.66, 0, z), (-2.60, 0, z), [(0, 0), (0, .12), (.06, .12), (.06, 0)], [iron()], 20)
    # Shield: heavy metal and lithium hydride layers clamped by long bolts.
    x = -1.50
    for i, (t, r, m) in enumerate(((.09, .60, iron()), (.13, .625, pale()), (.05, .635, iron()), (.15, .65, pale()), (.06, .665, iron()))):
        along((x, 0, z), (x + t, 0, z), [(0, 0), (0, r - .01), (.01, r), (t - .01, r), (t, r - .01), (t, 0)], [m], 44)
        x += t + .004
    bolts((-1.255, 0, z), (1, 0, 0), .57, 16, .014, .275, steel())
    for s in (-1, 1):
        for x in (-2.2, -1.26):
            prism("Cradle", [(-.10, .78), (.10, .78), (.06, 1.2), (-.06, 1.2)], -.03, .03, grey(), .004).matrix_world = Matrix.Translation((x, s * .42, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
            beam((x, 0, .80), (x, s * .44, 1.14), .07, .05, grey())
    decal((-1.92, .506, z + .02), (0, 1, 0), "nuclear", .30)
    decal((-1.92, -.506, z + .02), (0, -1, 0), "nuclear", .30)


def engines():
    """Four pairs of Stirling engines, nose to nose, on a hot plate with a cold plate on each side."""
    z = 1.50
    hot = look("Hot metal", (.30, .235, .20), "metal")
    copper = look("Copper", (.62, .32, .18), "metal")
    box("Hot plate", (0, 0, z), (.13, 1.12, 1.10), hot, .015)
    box("Hot plate blanket", (0, 0, z), (.30, 1.02, 1.00), gold(), .05)
    for e in (-1, 1):
        box("Cold plate", (e * .42, 0, z), (.07, 1.12, 1.10), alu(), .01)
        for y in (-.56, .56):
            tube("Cold header", (e * .42, y, z - .56), (e * .42, y, z + .56), .032, steel(), 12)
        for y in (-.275, .275):
            for h in (-.27, .27):
                c = Vector((0, y, z + h))
                u = Vector((e, 0, 0))
                along(c + u * .15, c + u, [(0, .10), (.23, .10), (.23, .13), (.31, .13), (.31, .205), (.345, .205), (.35, .198), (.355, .205), (.39, .205), (.39, .165), (.68, .165), (.68, .205), (.72, .205), (.73, .165), (.79, .13), (.82, .07), (.82, 0)], [brass()], 28)
                bolts(c + u * .505, u, .186, 12, .010, .05, steel())
                for k in range(5 if Q.level == 0 else 0):
                    band(c + u * (.60 + k * .045), u, .165, .012, .010, steel(), 24)
                tube("Power plug", c + u * .95, c + u * 1.03, .036, dark(), 12)
                hose(c + u * 1.03, (e * 1.02, .69, 2.18), .015, look("Orange cable", (.55, .16, .02), "rubber"), .1, 14, 6, out=(e, 0, 0), into=(e * .2, -.2, -1))
                pipe([c + u * .30 + Vector((0, .13 * math.copysign(1, y), 0)), c + u * .30 + Vector((0, .235 * math.copysign(1, y), 0)), Vector((e * .30, y * 1.9, z + h * 1.35)), Vector((e * .42, y * 2.04, z + h * 1.35))], .014, copper, 8, .04)
        for y in (-.5, .5):
            beam((e * .42, y, .78), (e * .42, y, 1.0), .09, .08, grey())
    # Sodium pipes from the reactor through the shield edge to the hot plate, wrapped in foil.
    for y, h in ((.40, .43), (-.40, .43), (.40, -.43), (-.40, -.43)):
        o = math.copysign
        pipe([(-1.62, y * .8, z + h * .8), (-1.62, y * 1.78, z + h * 1.0), (-.72, y * 1.78, z + h * 1.0), (-.72, y * 1.1, z + h * .9), (-.05, y * 1.1, z + h * .9)], .038, gold(), 12, .10)
        for x in (-1.42, -1.17, -.92):
            band((x, y * 1.78, z + h), (1, 0, 0), .038, .022, .007, steel(), 12)
    tube("Cable bar", (-1.4, .70, 2.19), (1.9, .70, 2.19), .032, rubber(), 10)


def coolant():
    """Two coolant pumps, an expansion tank, valves, the pipes to the radiator, and the electronics."""
    for s in (-1, 1):
        n = len(PARTS)
        pump((0, 0, 0), 0, .74, look("Pump steel", (.42, .43, .44)))
        place(PARTS[n:], (1.70, s * .40, .78), math.radians(-90))
        pipe([(1.05, s * .40, 1.10), (.92, s * .40, 1.10), (.92, s * .56, 1.10), (.42, s * .56, 1.10)], .038, steel(), 12, .06)
        y = s * .40 - .148
        pipe([(1.31, y, 1.32), (1.31, y, 1.98), (2.24, y * .8, 1.98), (2.24, y * .8, 2.42)], .038, steel(), 12, .09)
        valve(1.74, y * .895, 1.98, .032, steel(), (1, 0, 0), False)
        for e in (-1, 1):
            hose((e * 2.24, s * .2, 2.34), (e * (WIDE / 2 - .14), s * .05, LOW + .16), .026, look("Braided hose", (.45, .45, .46), "knit"), 0, 12, 8, out=(0, s, .4), into=(0, s, -.3))
        pipe([(-.42, s * .56, 2.02), (-.42, s * .56, 2.14), (-2.24, s * .34, 2.14), (-2.24, s * .2, 2.36)], .036, steel(), 12, .08)
    vessel((1.36, 0, 1.72), (2.10, 0, 1.72), .15, [silver()], 24, dome=.7)
    for x in (1.52, 1.94):
        band((x, 0, 1.72), (1, 0, 0), .15, .03, .006)
        beam((x, 0, 1.56), (x, 0, .80), .04, .04, grey())
    nozzle((1.73, 0, 1.86), (0, 0, 1), .022, .10)
    sensor((1.60, 0, 1.86), (0, 0, 1), .14)
    # Electronics boxes with fins at the end of the pallet.
    for s in (-1, 1):
        box("Electronics", (2.52, s * .38, 1.12), (.30, .62, .62), white(), .015)
        for i in range(12 if Q.level == 0 else 0):
            box("Fin", (2.69, s * .38 - .26 + i * .047, 1.12), (.05, .006, .54), white(), 0)
        decal((2.52, s * .692, 1.18), (0, s, 0), "volts", .2)
        for i in range(4):
            tube("Plug", (2.44 + i * .055, s * .38, 1.43), (2.44 + i * .055, s * .38, 1.49), .020, steel(), 10)
            hose((2.44 + i * .055, s * .38, 1.49), (1.88, .70, 2.17), .010, (rubber(), rubber(), look("Orange cable", (.55, .16, .02), "rubber"), rubber())[i], .1, 14, 5, out=(0, 0, 1), into=(1, 0, -.4))
    box("Status light", (2.52, .30, 1.45), (.05, .05, .03), led(), .004)


def fence():
    """The warning ring: ten posts with lamps, signs and a rope, and a gap on the north side for the rover."""
    n = 10
    p = [Vector((6.0 * math.cos(TAU * (i + .5) / n), 6.0 * math.sin(TAU * (i + .5) / n), 0)) for i in range(n)]
    rope = look("Warning rope", (.70, .42, .02), "cloth")
    for i, q in enumerate(p):
        o = q.normalized()
        a = math.atan2(o.y, o.x)
        tube("Warning post", q - Vector((0, 0, 3)), q + Vector((0, 0, 1.12)), .038, yellow(), 14)
        for z in (.45, .80):
            band(q + Vector((0, 0, z)), (0, 0, 1), .038, .12, .002, dark(), 14)
        lathe("Post foot", [(.17, .0), (.17, .02), (.05, .035)], [iron()], 18).location = q
        bolts(q + Vector((0, 0, .02)), (0, 0, 1), .13, 4, .011, .02)
        beacon(q + Vector((0, 0, 1.10)), lamp())
        if i % 2 == 0:
            with Group() as g:
                box("Sign", (0, .05, .84), (.42, .012, .42), white(), .003)
                decal((0, .057, .86), (0, 1, 0), "nuclear", .34)
            place(g.objs, q, a - math.pi / 2)
        r = p[(i + 1) % n]
        if i != 2:
            for z in (.98, .60):
                d = r - q
                sweep([q + d * t + Vector((0, 0, z - .38 * t * (1 - t))) for t in np.linspace(0, 1, 9)], .009, rope, 5)


def cable():
    """The power cable leaves over a guide roller and lies on the ground in loose bends."""
    box("Cable stand", (2.2, 1.42, .30), (.42, .20, .56), grey(), .02)
    tube("Cable roller", (2.02, 1.42, .62), (2.38, 1.42, .62), .06, steel(), 16)
    for i, m in enumerate((rubber(), look("Orange cable", (.55, .16, .02), "rubber"), rubber())):
        x = 2.1 + i * .10
        pts = curve((2.45, .55, .92), (x, 1.0, 1.0), (x, 1.25, .72), (x, 1.42, .70), 8) + curve((x, 1.42, .70), (x, 1.7, .66), (x - .1, 1.8, .03), (x - .15, 2.3, .03), 9)[1:]
        pts += curve((x - .15, 2.3, .03), (x - .4, 3.3, .03), (.2 + i * .06, 3.3, .03), (.90 + i * .10, 4.4, .03), 14)[1:]
        pts += [Vector((.92 + i * .09, 4.75, .04)), Vector((.93 + i * .08, 4.95, .10))]
        sweep(pts, .028, m, 8)
    for x, y, t in ((1.18, 3.42, .9), (1.0, 4.45, 0)):
        o = box("Cable weight", (0, 0, 0), (.46, .11, .07), iron(), .012)
        o.matrix_world = Matrix.Translation((x, y, .055)) @ Matrix.Rotation(t, 4, "Z")
    # The box where the power line of the base is plugged in. Its doors face out.
    cabinet((1.0, 5.12, 0), (.86, .36, 1.0), white(), 0, "volts")
    lathe("Socket", [(.075, 0), (.075, .05), (.055, .07), (.055, .02), (.001, .02)], [iron()], 18).matrix_world = Matrix.Translation((1.46, 5.12, .62)) @ Matrix.Rotation(math.pi / 2, 4, "Y")


def reactor():
    mound(12.6, 12.6, .03, 23, corner=6.3, tracks=[(-1.9, 7.5, -1.6, 2.6)], stones=22)
    pallet()
    core()
    engines()
    coolant()
    radiator()
    masts()
    fence()
    cable()
    for e in (-1, 1):
        beacon((e * 2.47, 0, HIGH + .02))
    camera((2.62, .72, 2.44), math.radians(-60), -.3, .7)
    antenna((-2.62, .72, 2.28), .8)
    place(PARTS[:], (0, 0, G))
