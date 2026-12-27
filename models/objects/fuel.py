"""Fuel plant. Our own design: it takes in Mars air and water, and makes methane and oxygen.

The steps are real ones. Filters and fans take in thin air, compressors squeeze the carbon dioxide, stacks of cells split
water into hydrogen and oxygen, hot steel columns turn hydrogen and carbon dioxide into methane and water, driers and
coolers clean and chill the gases, and two small tanks hold the liquids. A pipe rack joins it all.
"""
from kit import *
from objects.shared import saddle
from objects.works import band, beacon, beam, bollard, cooler, exchanger, foot, girder, lagged, manway, motor, nozzle, post, pump, sensor, shoe, tray, lean, trim

VIEWS = [("whole", (0, 0, 2.6), (.35, 1, .42), 50), ("back", (0, 0, 2.6), (-.4, -1, .4), 48), ("columns", (1.5, -4.6, 4.5), (.5, 1, .25), 19), ("intake", (-9.2, -6, 2.4), (-.4, 1, .45), 14), ("cells", (11.6, -5, 1.6), (.35, 1, .45), 12),
         ("compressors", (-9.5, 8.9, 1.2), (.25, 1, .38), 11), ("coolers", (5, 5, 2), (.5, 1, .35), 15), ("store", (13, 4, 3), (.6, 1, .2), 14), ("rack", (-3, -2, 3.6), (-.6, .8, .35), 12)]
BUTTON = ("", (0, 0, 2.4), (.4, 1, .4), 56)
G = .25
CLAD = (.72, .72, .71)


def clad(): return look("Cladding", CLAD, "metal")
def orange(): return look("Orange cable", (.55, .16, .02), "rubber")
def bake(): return look("Heated steel", (.44, .37, .32), "metal")


def intake(x, k):
    """An air intake: a cabin on legs, a wall of pleated filters behind slats, a dust drawer, and two big fans on top."""
    m = sand()
    y = -6.8
    for sx in (-1.3, 1.3):
        for sy in (-1.5, 1.5):
            beam((x + sx, y + sy, G), (x + sx, y + sy, .72), .14, .14, grey())
            foot(x + sx, y + sy, G, grey(), .32, False)
    box("Intake base", (x, y, .78), (3.0, 3.4, .14), grey(), .02)
    box("Intake", (x, y, 2.24), (2.86, 3.26, 2.80), m, .03)
    for s in (-1, 1):                       # corner posts and panel seams with screws
        for t in (-1, 1):
            box("Corner", (x + s * 1.43, y + t * 1.63, 2.24), (.12, .12, 2.88), pale(), .015)
        for q in (-.55, .55):
            box("Seam", (x + s * 1.435, y + q, 2.24), (.03, .06, 2.76), pale(), .004)
        for q in (-1.1, 0, 1.1):
            bolt_row((x + s * 1.432, y + q - .42, .95), (x + s * 1.432, y + q + .42, .95), (s, 0, 0), 4, .010)
            bolt_row((x + s * 1.432, y + q - .42, 3.52), (x + s * 1.432, y + q + .42, 3.52), (s, 0, 0), 4, .010)
    f = y + 1.64
    b = y - 1.63                            # the back: stiff ribs, a service door, a vent and a drain
    for q in (-.62, .62):
        box("Back rib", (x + q, b - .02, 2.24), (.07, .05, 2.76), pale(), .004)
    for z in (1.02, 2.62, 3.46):
        box("Back rib", (x, b - .015, z), (2.74, .04, .07), pale(), .004)
    box("Back door", (x + 1.01, b - .02, 1.80), (.64, .05, 1.40), pale(), .008)
    handle((x + .80, b - .045, 1.80), (0, -1, 0), .20, (0, 0, 1), steel(), .012, .05)
    for z in (1.3, 2.3):
        tube("Hinge", (x + 1.33, b - .05, z - .06), (x + 1.33, b - .05, z + .06), .018, iron(), 8)
    decal((x + 1.01, b - .046, 2.22), (0, -1, 0), "danger", .20)
    louvre((x, b - .01, 1.80), (1.02, 1.24), 9, (0, -1, 0), m)
    pipe([(x - 1.0, b + .02, 1.25), (x - 1.0, b - .12, 1.25), (x - 1.0, b - .12, .42)], .03, steel(), 8)
    # Filters: folded cloth in six frames, half hidden by slats.
    for i in range(3):
        for j in range(2):
            cx, cz = x + (i - 1) * .88, 1.66 + j * 1.20
            box("Filter frame", (cx, f + .02, cz), (.86, .08, 1.16), steel(), .01)
            n = 14 if Q.level == 0 else 0
            v, w = [], .74
            for q in range(2 * n + 1):
                v += [(cx - w / 2 + w * q / max(1, 2 * n), f + (.115 if q % 2 else .065), cz + t * .50) for t in (-1, 1)]
            if n:
                mesh("Pleats", v, [(2 * q, 2 * q + 1, 2 * q + 3, 2 * q + 2) for q in range(2 * n)], [look("Filter cloth", (.50, .40, .30), "cloth")], smooth=False)
            else:
                box("Pleats", (cx, f + .07, cz), (.74, .04, 1.0), look("Filter cloth", (.50, .40, .30), "cloth"), 0)
    for i in range((13, 7, 0)[Q.level]):    # slats
        z = 1.12 + i * 2.36 / ((13, 7, 1)[Q.level] - 1)
        o = box("Slat", (0, 0, 0), (2.66, .17, .012), pale(), 0)
        o.matrix_world = Matrix.Translation((x, f + .22, z)) @ Matrix.Rotation(-.62, 4, "X")
    for s in (-1, 0, 1):
        box("Slat post", (x + s * 1.34, f + .22, 2.28), (.05, .20, 2.56), pale(), .006)
    box("Dust drawer", (x, f + .05, .80), (2.3, .22, .22), iron(), .01)
    handle((x, f + .16, .80), (0, 1, 0), .4, (1, 0, 0), yellow(), .014, .05)
    decal((x + 1.0, f + .163, .80), (0, 1, 0), "code" + str(k + 1), .14)
    # Fans: a bell mouth, wide blades, guard, motor.
    for sy in (-.82, .82):
        lathe("Fan bell", [(.92, 3.62), (.80, 3.70), (.74, 3.84), (.74, 4.02), (.80, 4.05), (.80, 4.00)], [pale()], 44).location = (x, y + sy, 0)
        bolts((x, y + sy, 3.67), (0, 0, 1), .87, 16, .012, .02)
        fan((x, y + sy, 3.86), .70, blades=9, mat=pale())
        tube("Fan motor", (x, y + sy, 3.95), (x, y + sy, 4.12), .13, grey(), 18)
        beam((x - .78, y + sy, 4.04), (x + .78, y + sy, 4.04), .05, .04, steel())
    box("Fan switch", (x + 1.30, y, 3.78), (.16, .3, .26), white(), .012)
    decal((x + 1.383, y, 3.78), (1, 0, 0), "volts", .16)
    # Outlet duct down and up to the rack.
    cx = x + .9
    lagged([(cx, y - .9, .50), (cx, -4.0, .50), (cx, -2.8, .50)], .16, clad())
    lagged([(cx, -2.9, .50), (cx, -2.42, .50), (cx, -2.42, 3.72)], .16, clad())
    valve(cx, -3.75, .50, .13, blue(), (0, 1, 0))
    ladder((x - 1.60, y - 1.0, G + .05), 3.5, (-1, 0), yellow()) if k == 0 else None
    decal((x - 1.434, y + 1.1, 2.7), (-1, 0, 0), "danger", .3)
    decal((x + 1.434, y + 1.1, 2.7), (1, 0, 0), "danger", .3)
    number((x - 1.10, y - 1.632, 2.9), (0, -1, 0), str(k + 1), .6)


def column(x, y, h, r, hot, name):
    """A tall pressure vessel on a skirt: clad courses, flanged joints, hatch, nozzles, instruments and an overhead pipe."""
    z0 = 1.15
    lathe("Skirt", [(r + .16, G), (r + .16, G + .05), (r + .05, G + .06), (r + .015, z0 + .15)], [grey()], 40).location = (x, y, 0)
    bolts((x, y, G + .05), (0, 0, 1), r + .11, 14, .02, .045)
    n = max(6, round(TAU * r / .45))
    for i in range(n if Q.level == 0 else 0):
        a = TAU * i / n
        u = Vector((math.cos(a), math.sin(a), 0))
        beam(Vector((x, y, G + .05)) + u * (r + .10), Vector((x, y, G + .40)) + u * (r + .05), .012, .09, grey(), 0)
    c = Vector((x, y, 0))
    box("Skirt door", (x, y + r + .035, .72), (.36, .05, .46), iron(), .03)
    vessel((x, y, z0 - .3), (x, y, h), r, [clad(), bake()], 44, [hot] if hot else [], .5, 0)
    lo, hi = z0 + .15, h - r * .5
    for z in np.arange(lo + .3, hi, .62):
        band((x, y, z), (0, 0, 1), r, .035, .007, steel(), 44)
    if Q.level == 0:                        # lapped seam of the cladding
        for i, z in enumerate(np.arange(lo + .3, hi - .62, .62)):
            a = 2.2 + i * .9
            u = Vector((math.cos(a), math.sin(a), 0))
            beam(c + u * r + Vector((0, 0, z)), c + u * r + Vector((0, 0, z + .62)), .03, .008, steel(), 0)
    if hot:                                 # bare hot part with heating coils
        a, b = (z0 - .3 + r * .5 + (h - z0 + .3 - r) * q for q in hot)
        k = int((b - a) / .13)
        pts = [(x + (r + .02) * math.cos(TAU * i / 20), y + (r + .02) * math.sin(TAU * i / 20), a + .05 + (b - a - .1) * i / (20 * k)) for i in range(20 * k + 1)] if Q.level == 0 else []
        if pts:
            sweep(pts, .018, look("Copper", (.62, .32, .18), "metal"), 6)
        for z in (a - .04, b + .04):
            along((x, y, z - .08), (x, y, z + .08), [(0, r), (0, r + .11), (.07, r + .11), (.075, r + .10), (.085, r + .10), (.09, r + .11), (.16, r + .11), (.16, r)], [steel()], 44)
            bolts((x, y, z), (0, 0, 1), r + .065, 24, .016, .105, iron())
        decal_round((x, y, 0), r + .04, math.radians(75), (a + b) / 2, "hot", .34)
    manway((x + r * math.cos(.5), y + r * math.sin(.5), 1.9), (math.cos(.5), math.sin(.5), 0), .24)
    for i, (a, z) in enumerate(((1.1, 2.75), (2.0, 4.3), (1.2, 5.6), (2.1, 6.6))):
        if z < h - .8:
            u = Vector((math.cos(a), math.sin(a), 0))
            p = c + u * r + Vector((0, 0, z))
            sensor(p, u, .20, cable=p + u * .05 + Vector((.25, 0, -.5)))
            if i % 2:
                gauge(p + u * .12 + Vector((-.3, 0, .1)), (0, 1, 0), .065)
    along((x, y, h - .02), (x, y, h + .3), [(0, .12), (.18, .12), (.18, .21), (.26, .21), (.26, .1)], [steel()], 20)
    bolts((x, y, h + .2), (0, 0, 1), .165, 8, .014, .06, iron())
    lagged([(x, y, h + .2), (x, y, h + .48), (x, -2.62, h + .48), (x, -2.62, 4.0)], .10, clad(), .3)
    decal_round((x, y, 0), r, math.radians(82), z0 + 1.2, name, .3)


def tower():
    """The steel frame round the columns, with grating floors, rails, a stair and a caged ladder."""
    y, xs, ys = yellow(), (-2.9, 1.5, 5.9), (-7.2, -3.3)
    levels = (3.2, 6.2, 7.6)
    for x in xs:
        for k in ys:
            post(x, k, G, 7.7, .20, y)
    for z in levels:
        for k in ys:
            girder((-2.9, k, z - .12), (5.9, k, z - .12), .14, .20, y)
        for x in xs:
            girder((x, ys[0], z - .12), (x, ys[1], z - .12), .14, .20, y)
            for k in ys:                    # corner plates with bolts
                box("Joint plate", (x + (.16 if x < 2 else -.16), k + (.075 if k > -5 else -.075), z - .12), (.30, .014, .30), iron(), .003)
                for a in (-.09, .09):
                    for b in (-.09, .09):
                        bolt((x + (.16 if x < 2 else -.16) + a, k + (.084 if k > -5 else -.084), z - .12 + b), (0, 1 if k > -5 else -1, 0), .015)
    for a, b in ((-2.9, 1.5), (1.5, 5.9)):
        for z0, z1 in ((.5, 3.0), (3.3, 6.0)):
            beam((a, ys[0], z0), (b, ys[0], z1), .07, .07, y, .004)
            beam((b, ys[0], z0), (a, ys[0], z1), .07, .07, y, .004)
    for x in (xs[0], xs[2]):
        beam((x, ys[0], .5), (x, ys[1], 3.0), .07, .07, y, .004)
        beam((x, ys[0], 6.0), (x, ys[1], 3.3), .07, .07, y, .004)
    for z in levels[:2]:
        walkway((1.5, -3.95, z), (8.7, 1.15), 0, "nw", y)
        walkway((1.5, -7.75, z), (8.7, .95), 0, "sew", y)
        for x in xs:                        # brackets under the outer floor
            beam((x, -7.2, z - .75), (x, -8.15, z - .10), .06, .06, y, .004)
        decal((0, -3.33, z - .04), (0, 1, 0), "stripes2", .09, wide=1.8, lift=.012)
    ladder((6.20, -4.0, G + .05), 6.9, (1, 0), cage=True)
    for x in (-2.0, 3.0, 5.4):
        box("Floor lamp", (x, -3.42, 6.0), (.5, .10, .08), lamp(), .01)
        box("Floor lamp", (x, -3.42, 3.0), (.5, .10, .08), lamp(), .01)
    beacon((5.9, -3.3, 7.72))
    beacon((-2.9, -3.3, 7.72))


def splitter(x, k):
    """A water splitter: many thin cells squeezed between thick end plates, copper bars, hoses and two gas separators."""
    box("Skid", (x, -5.4, G + .08), (2.2, 5.6, .16), grey(), .015)
    for s in (-1, 1):
        beam((x + s * .75, -8.1, G + .28), (x + s * .75, -3.3, G + .28), .12, .24, grey())
    y0, y1 = -7.75, -4.45
    n = (46, 16, 1)[Q.level]
    dy = (y1 - y0 - .3) / n
    ice = look("Cell frame", (.05, .16, .30))
    for i in range(n):
        y = y0 + .15 + (i + .5) * dy
        big = i % 2 == 0
        prism("Cell", [(x + a * (.70 if big else .66), 1.50 + b * (.70 if big else .66)) for a, b in ((-1, -.72), (-.72, -1), (.72, -1), (1, -.72), (1, .72), (.72, 1), (-.72, 1), (-1, .72))], y - dy * .44, y + dy * .44, (ice if big else alu()) if n > 1 else ice, 0)
    for y in (y0, y1):
        prism("End plate", [(x + a * .84, 1.50 + b * .84) for a, b in ((-1, -.75), (-.75, -1), (.75, -1), (1, -.75), (1, .75), (.75, 1), (-.75, 1), (-1, .75))], y - .09, y + .09, steel(), .015)
        s = -1 if y == y0 else 1
        for a in range(8):
            t = TAU * (a + .5) / 8
            p = Vector((x + .775 * math.cos(t), y + s * .09, 1.50 + .775 * math.sin(t)))
            along(p, p + Vector((0, s, 0)), [(0, .075), (.02, .075), (.02, .056), (.10, .056), (.10, .030), (.17, .030), (.17, 0)], [iron()], 12, angle=25)
        for a, b in ((-.3, .3), (.3, .3), (-.3, -.3), (.3, -.3)):
            nozzle((x + a, y + s * .07, 1.50 + b), (0, s, 0), .055, .16)
    for a in range(8):
        t = TAU * (a + .5) / 8
        tube("Tie rod", (x + .775 * math.cos(t), y0, 1.50 + .775 * math.sin(t)), (x + .775 * math.cos(t), y1, 1.50 + .775 * math.sin(t)), .028, steel(), 10)
    copper = look("Copper", (.62, .32, .18), "metal")
    for s in (-1, 1):                       # copper bars and a clear guard
        y = y0 if s < 0 else y1
        box("Bus bar", (x + s * .45, y - s * .16, 2.42), (.16, .03, .50), copper, .004)
        beam((x + s * .45, y - s * .16, 2.66), (x + s * .45, -3.25, 2.66), .16, .03, copper, .004)
    box("Bar guard", (x, -5.6, 2.84), (1.3, 3.6, .02), look("Clear guard", (.30, .33, .35), "glass"), 0)
    for s in (-.6, .6):
        for y in (-7.3, -5.6, -3.9):
            tube("Guard post", (x + s, y, 2.2), (x + s, y, 2.84), .015, steel(), 6)
    for s, m, sign in ((-.5, blue(), "oxygen"), (.5, red(), "gas")):    # separators with sight glasses
        c = Vector((x + s, -3.62, 0))
        vessel(c + Vector((0, 0, .9)), c + Vector((0, 0, 2.55)), .27, [white(), m], 28, [(.80, .92)], .6)
        for a in range(3):
            t = TAU * a / 3 + .4
            beam(c + Vector((.22 * math.cos(t), .22 * math.sin(t), G + .16)), c + Vector((.22 * math.cos(t), .22 * math.sin(t), 1.15)), .05, .05, grey(), .004)
        decal_round(c, .27, math.pi / 2, 1.72, sign, .24)
        tube("Sight glass", c + Vector((.18, .27, 1.25)), c + Vector((.18, .27, 2.05)), .018, pane(), 8)
        for z in (1.25, 2.05):
            tube("Glass cock", c + Vector((.12, .18, z)), c + Vector((.18, .30, z)), .02, brass(), 8)
        pipe([(x + s * .6, -4.2, 1.80), (x + s * .6, -4.0, 1.80), (x + s, -4.0, 1.80), (x + s, -3.85, 1.80)], .045, steel(), 12, .09)
        pipe([c + Vector((0, 0, 2.5)), c + Vector((0, 0, 3.35)), (x + s, -2.0 + s * .5, 3.35), (x + s, -2.0 + s * .5, 3.78)], .055, steel(), 14, .16)
        valve(x + s, -3.0, 3.35, .045, m, (0, 1, 0))
        gauge(c + Vector((0, .02, 2.78)), (0, 1, 0), .06, False)
    pipe([(x - .3, -8.0, 1.2), (x - .3, -8.35, 1.2), (x + .3, -8.35, 1.2), (x + .3, -8.0, 1.2)], .045, steel(), 12, .1)
    for i in range(5 if Q.level == 0 else 2):
        hose((x + .70, y0 + .5 + i * .6, 1.9), (x + 1.02, y0 + .7 + i * .55, .52), .012, orange(), .1, 10, 5, out=(1, 0, 0), into=(0, 0, 1))
    decal((x + .0, -4.355, 1.5), (0, 1, 0), "volts", .34)
    decal((x - 1.103, -4.0, G + .08), (-1, 0, 0), "plate1", .10)


def rack():
    """The pipe rack: steel portals, seven pipes on shoes, a cable tray above, and an expansion loop."""
    m = grey()
    for x in range(-14, 16, 4):
        for y in (-3.1, -.9):
            post(x, y, G, 3.72, .16, m)
        girder((x, -3.3, 3.72), (x, -.7, 3.72), .14, .18, m)
        beam((x, -3.05, 3.05), (x, -2.55, 3.62), .06, .06, m, .003)
        beam((x, -.95, 3.05), (x, -1.45, 3.62), .06, .06, m, .003)
        for y in (-3.1, -.9):
            beam((x, y, 3.8), (x, y, 4.75), .10, .10, m)
        beam((x, -3.2, 4.75), (x, -.8, 4.75), .09, .10, m)
    for y in (-3.1, -.9):
        girder((-14, y, 3.52), (14, y, 3.52), .10, .16, m)
    for x in (-14, 10):
        beam((x, -.9, .5), (x + 4, -.9, 3.4), .05, .05, m, .003)
        beam((x + 4, -.9, .5), (x, -.9, 3.4), .05, .05, m, .003)
    z = 3.82
    runs = [(-2.75, .13, clad(), True), (-2.40, .085, steel(), False), (-2.12, .105, clad(), True), (-1.84, .06, blue(), False), (-1.62, .075, red(), False), (-1.36, .11, clad(), True), (-1.08, .055, look("Green pipe", (.05, .20, .09)), False)]
    for i, (y, r, mat, wrap) in enumerate(runs):
        a, b = -14.5 + (i % 3) * .25, 14.7 - (i % 2) * .3
        h = z + r
        if i in (0, 2):                     # loops let the pipe grow and shrink
            q = 8.2 + i * .28
            w = .55 + i * .0
            p = [(a, y, h), (q - .9 + i * .3, y, h), (q - .9 + i * .3, y, h + .62 - i * .12), (q + .9 - i * .3, y, h + .62 - i * .12), (q + .9 - i * .3, y, h), (b, y, h)]
        else:
            p = [(a, y, h), (b, y, h)]
        lagged(p, r, mat, None, 1.3) if wrap else pipe(p, r, mat, 14, flanges=False)
        for e, s in ((a, -1), (b, 1)):
            along((e, y, h), (e + s * .06, y, h), [(0, r * 1.7), (.05, r * 1.7), (.06, 0)], [steel()], 18)
            bolts((e + s * .03, y, h), (1, 0, 0), r * 1.4, 8, max(.009, r * .12), .05, iron())
        for x in range(-14, 16, 4):
            box("Pipe shoe", (x, y, z), (.22, r * 1.5, .05), iron(), 0)
            if Q.level == 0 and not wrap:
                sweep([(x, y + (r + .01) * math.cos(t), h + (r + .01) * math.sin(t)) for t in np.linspace(-.3, math.pi + .3, 9)], .008, steel(), 5)
        if not wrap:
            for x in range(-12, 14, 4):
                flange((x + i * .2, y, h), (1, 0, 0), r)
    tray((-14.4, -1.55, 4.88), (14.4, -1.55, 4.88), .5, 9, 21)
    tray((-14.4, -2.5, 4.88), (14.4, -2.5, 4.88), .34, 5, 22)
    for x in (-11, -3, 5, 13):
        box("Rack lamp", (x, -.86, 3.41), (.6, .09, .08), lamp(), .01)


def compressor(x, y, k):
    """A two-stage compressor on a skid: big motor, guard, two screw casings, coolers above, oil tank and a panel."""
    n = len(PARTS)
    box("Skid", (0, 0, .10), (4.4, 1.7, .20), grey(), .015)
    for s in (-1, 1):
        beam((-2.2, s * .80, .12), (2.2, s * .80, .12), .10, .24, grey())
        for q in (-1.7, 1.7):
            lathe("Lifting eye", [(.03, -.01), (.05, 0), (.03, .01), (.018, 0), (.03, -.01)], [steel()], 8).matrix_world = Matrix.Translation((q, s * .86, .27)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    motor((-.75, 0, .80), (-2.05, 0, .80), .40, look("Motor blue", (.05, .12, .20)))
    for q in (-1.05, -1.75):
        box("Motor foot", (q, 0, .30), (.18, .7, .22), grey(), .01)
    o = lathe("Coupling guard", [(.20, 0), (.20, .42)], [yellow()], 24)
    o.matrix_world = Matrix.Translation((-.76, 0, .80)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    cast = look("Cast green", (.10, .22, .19))
    for i, (a, b, r) in enumerate(((-.32, .52, .34), (.72, 1.38, .26))):
        along((a, 0, .80), (b, 0, .80), [(0, 0), (0, r * .7), (.06, r * .95), (.10, r * 1.15), (.16, r * 1.15), (.17, r), (b - a - .17, r), (b - a - .16, r * 1.15), (b - a - .10, r * 1.15), (b - a - .06, r * .9), (b - a, r * .6), (b - a, 0)], [cast], 32)
        for q in (a + .13, b - .13):
            bolts((q, 0, .80), (1, 0, 0), r * 1.07, 14, .013, .05, steel())
        for q in (a + .25, b - .25):
            box("Casing foot", (q, 0, .34), (.10, r * 1.9, .30), cast, .01)
        for q in np.linspace(a + .24, b - .24, 4):
            band((q, 0, .80), (1, 0, 0), r, .03, .03, cast, 32)
        nozzle(((a + b) / 2, 0, .80 + r * .9), (0, 0, 1), .10 - i * .02, .26, cast)
        sensor(((a + b) / 2 + .2, .12, .80 + r * .85), (0, .3, 1), .16)
    tube("Shaft cover", (.50, 0, .80), (.75, 0, .80), .10, yellow(), 16)
    # Cooler between the stages, held above on a frame.
    along((-.6, -.38, 1.86), (1.6, -.38, 1.86), [(0, 0), (.0, .14), (.10, .21), (.14, .21), (.14, .27), (.22, .27), (.22, .21), (1.98, .21), (1.98, .27), (2.06, .27), (2.06, .21), (2.10, .21), (2.2, .14), (2.2, 0)], [clad()], 28)
    for q in (-.42, 1.42):
        bolts((q, -.38, 1.86), (1, 0, 0), .24, 12, .012, .06, iron())
    for q in (-.15, 1.15):
        for s in (-.62, -.14):
            beam((q, s, .2), (q, s, 1.70), .07, .07, grey())
        beam((q, -.66, 1.64), (q, -.10, 1.64), .08, .07, grey())
    pipe([(.10, 0, 1.32), (.10, 0, 1.58), (.10, -.38, 1.58), (.10, -.38, 1.70)], .085, steel(), 14, .12)
    pipe([(1.05, -.38, 1.70), (1.05, -.38, 1.52), (1.05, 0, 1.52), (1.05, 0, 1.26)], .07, steel(), 14, .1)
    # Oil tank, filter pair, gauge board.
    vessel((1.72, -.45, .55), (1.72, .5, .55), .24, [white()], 24, dome=.5)
    tube("Oil filler", (1.72, .2, .78), (1.72, .2, .92), .05, red(), 12)
    for s in (0, .28):
        lathe("Oil filter", [(.06, .28), (.085, .30), (.085, .62), (.06, .64), (.10, .65), (.10, .72), (.001, .74)], [yellow()], 16).location = (.45 + s, .62, 0)
    pipe([(1.72, .42, .78), (1.72, .68, .92), (.73, .68, .92), (.73, .62, .74)], .022, steel(), 8)
    box("Panel", (-.35, .72, 1.25), (.80, .16, .62), white(), .015)
    beam((-.65, .72, .2), (-.65, .72, .96), .05, .05, grey())
    beam((-.05, .72, .2), (-.05, .72, .96), .05, .05, grey())
    decal((-.52, .803, 1.33), (0, 1, 0), "screen1", .24, mat=screen())
    for i in range(3):
        gauge((-.22 + i * .13, .815, 1.40), (0, 1, 0), .05, False)
        tube("Button", (-.22 + i * .13, .80, 1.18), (-.22 + i * .13, .825, 1.18), .022, (green(), yellow(), red())[i], 12)
    hose((-.35, .72, .94), (-1.4, .22, 1.18), .02, rubber(), .2, 12, 6, out=(0, 0, -1), into=(.2, 0, 1))
    decal((-1.4, .853, .12), (0, 1, 0), "code" + str(k + 2), .16)
    decal((1.0, .853, .12), (0, 1, 0), "stripes2", .07, wide=1.0)
    place(PARTS[n:], (x, y, G))
    lagged([(x + .08, y - .60, G + 1.86), (x + .08, y - 1.15, G + 1.86), (x + .08, y - 1.15, 3.35), (x + .08, 1.5, 3.35), (x + .08, -.9, 3.35), (x + .08, -1.36, 3.35), (x + .08, -1.36, 3.82)], .09, clad(), .2)


def chillers():
    """Two boxes that dry and chill the gases, with fan units on top and control cabinets in front."""
    for i, (x, m, tag) in enumerate(((-11.6, sand(), None), (-5.0, white(), None))):
        container((x, 4.4, G + .02), (2.6, 6.1, 2.7), m, math.pi / 2, rust(), tag, "plate2")
        for q in (-1.9, 0, 1.9):
            box("Fan box", (x + q, 4.4, 3.22), (1.6, 1.9, .42), pale(), .02)
            fan((x + q, 4.4, 3.44), .62, blades=7)
            louvre((x + q, 5.36, 3.22), (1.3, .26), 5, (0, 1, 0), pale())
        louvre((x - 1.7, 5.72, 1.6), (1.3, 1.0), 12, (0, 1, 0), m)
        box("Side door", (x + 1.6, 5.72, 1.36), (1.0, .05, 2.0), pale(), .01)
        handle((x + 1.95, 5.75, 1.36), (0, 1, 0), .22, (0, 0, 1), steel(), .012, .05)
        decal((x + 1.5, 5.747, 1.85), (0, 1, 0), "cold", .3)
        decal((x + 1.5, 5.747, 1.45), (0, 1, 0), "danger", .16)
        for k, s in enumerate((-.9, .9)):
            lagged([(x + s, 3.1, 1.9), (x + s, 2.4, 1.9), (x + s, 2.4, 3.2 - k * .3), (x + s, -.6, 3.2 - k * .3), (x + s, -1.36 - k * .76, 3.2 - k * .3), (x + s, -1.36 - k * .76, 3.80)], .10, clad() if k else silver(), .22)
            nozzle((x + s, 3.0, 1.9), (0, -1, 0), .09, .14)
        for q in (.4, 1.6):
            beam((x - 1.1, q, 2.72), (x + 1.1, q, 2.72), .08, .08, grey())
            for s in (-1, 1):
                beam((x + s * 1.1, q, G), (x + s * 1.1, q, 2.70), .08, .08, grey())
                foot(x + s * 1.1, q, G, grey(), .22, False)


def store():
    """Two small tanks for finished oxygen and methane, side by side, with a ladder and a joined platform."""
    for y, m, tag, sign in ((2.0, blue(), "LO2", "oxygen"), (6.0, red(), "LCH4", "fire")):
        r = 1.25
        c = Vector((13.0, y, 0))
        for i in range(4):
            t = TAU * (i + .5) / 4
            p = c + Vector((1.02 * math.cos(t), 1.02 * math.sin(t), 0))
            beam((p.x, p.y, G), (p.x, p.y, 1.55), .16, .16, grey())
            foot(p.x, p.y, G, grey(), .40)
        vessel((13.0, y, .85), (13.0, y, 5.4), r, [white(), m], 52, [(.60, .74)], .5)
        for z in (1.62, 2.5, 3.1, 4.45):
            band((13.0, y, z), (0, 0, 1), r, .05, .010, steel(), 52)
        for a in (math.pi / 2, 0, -math.pi / 2):
            decal_round(c, r, a, 2.80 if a else 2.8, tag, .50)
        decal_round(c, r, math.radians(48), 2.05, sign, .34)
        manway((13.0 + r * math.cos(2.5), y + r * math.sin(2.5), 2.0), (math.cos(2.5), math.sin(2.5), 0), .26)
        lathe("Top ring", [(.62, 5.24), (.62, 5.42), (.56, 5.44)], [steel()], 32).location = (13.0, y, 0)
        for a, h in ((.6, .42), (2.6, .30), (4.4, .36)):
            nozzle((13.0 + .36 * math.cos(a), y + .36 * math.sin(a), 5.30), (0, 0, 1), .06, h)
        lathe("Relief valve", [(.05, 5.70), (.09, 5.72), (.09, 5.86), (.05, 5.92), (.05, 6.10), (.11, 6.12), (.11, 6.17), (.001, 6.24)], [red()], 18).location = (13.0 + .36 * math.cos(.6), y + .36 * math.sin(.6), 0)
        lagged([(13.0, y, 1.0), (13.0, y, .62), (11.4, y, .62), (11.4, y, 1.0)], .09, silver())
        valve(12.0, y, .62, .08, m, (1, 0, 0))
        lagged([(11.4, y, 1.0), (11.4, y, 2.9), (11.4, .6, 2.9), (11.4 , -1.08 if y < 4 else -1.62, 2.9), (11.4, -1.08 if y < 4 else -1.62, 3.75)] if y < 4 else [(11.4, y, 1.0), (11.4, y, 3.2), (11.05, y, 3.2), (11.05, -1.62, 3.2), (11.05, -1.62, 3.75)], .075, silver(), .18)
    walkway((14.74, 4.0, 4.55), (.85, 6.2), 0, "ewns", yellow())
    for y in (1.4, 4.0, 6.6):
        beam((14.74, y, G), (14.74, y, 4.45), .12, .12, yellow())
        foot(14.74, y, G, yellow(), .3)
    for a, b in ((1.4, 4.0), (4.0, 6.6)):
        beam((14.74, a, .5), (14.74, b, 4.3), .05, .05, yellow(), .003)
    ladder((14.74, 7.30, G + .05), 4.3, (0, 1), cage=True)


def vent():
    """A guyed vent stack that lets waste gas out high above the ground."""
    x, y = -15.4, -9.2
    foot(x, y, G, grey(), .7)
    tube("Vent stack", (x, y, .3), (x, y, 9.6), .13, steel(), 20, .10)
    for z in (2.4, 4.8, 7.2):
        flange((x, y, z), (0, 0, 1), .125)
    lathe("Vent tip", [(.10, 9.6), (.20, 9.62), (.22, 10.0), (.18, 10.05), (.18, 9.7)], [bake()], 24).location = (x, y, 0)
    for i in range(3):
        a = TAU * i / 3 + .3
        b = Vector((x + 2.0 * math.cos(a), y + 2.0 * math.sin(a), G))
        tube("Stay", (x, y, 7.3), b + Vector((0, 0, .12)), .010, steel(), 6, caps=False)
        foot(b.x, b.y, G, iron(), .3)
    lagged([(x, y, .85), (x, -4.0, .85), (x, -2.12, .85), (x, -2.12, 3.92), (-14.0, -2.12, 3.92)], .08, clad(), .2)
    for q in (-7.6, -5.4):
        shoe(x, q, .85, .09)
    band((x, y, 9.0), (0, 0, 1), .11, .5, .004, red(), 20)


def fuel():
    lean(.007)
    mound(34, 24, .25, 14, tracks=[(-3.0, 11.5, -2.2, 1.5), (-3, 9.8, 9.6, 10)])
    for k in range(3):
        intake(-12.6 + k * 3.4, k)
    for a in ((-1.2, -5.6, 9.0, .72, (.28, .52), "fire"), (1.5, -5.6, 7.6, .92, (.30, .58), "hot"), (4.3, -5.6, 10.2, .58, None, "gas")):
        column(*a)
    tower()
    for k in range(3):
        splitter(9.1 + k * 2.75, k)
    rack()
    chillers()
    store()
    for k, x in enumerate((-12.4, -7.2)):
        compressor(x, 8.7, k)
    cooler((4.75, 5.0, 1.02), (7.5, 5.0, 3.1), 7)
    for x in (.9, 8.6):
        for y in (3.5, 6.5):
            beam((x, y, G), (x, y, .96), .12, .12, grey())
            foot(x, y, G, grey(), .3)
    lagged([(.75, 2.8, .66), (.15, 2.8, .66), (.15, 1.2, .66), (.15, 1.2, 3.3), (.15, -1.84, 3.3), (.15, -1.84, 3.8)], .085, clad(), .2)
    lagged([(.75, 7.2, .66), (-.15, 7.2, .66), (-.15, 1.6, .66), (-.15, 1.6, 2.9), (-.15, -2.4, 2.9), (-.15, -2.4, 3.8)], .085, clad(), .2)
    for k, x in enumerate((1.6, 3.4)):
        pump((x, 9.2, G), 0, 1.1)
        pipe([(x + .22, 8.63, 1.25), (x + .22, 8.63, 1.6), (x + .22, 8.05, 1.6), (x + .22, 8.05, .70), (x + .22, 7.2, .66)], .06, steel(), 12)
    exchanger((5.4, 9.1, 1.0), (8.6, 9.1, 1.0), .34, white())
    for x in (6.1, 7.9):
        nozzle((x, 9.1, 1.3), (0, 0, 1), .06, .2)
        pipe([(x, 9.1, 1.5), (x, 9.1, 1.8), (x, 7.9, 1.8), (x, 7.9, .9), (x, 7.25, .68)], .055, steel(), 12)
    decal((7.0, 9.445, 1.05), (0, 1, 0), "cold", .26, lift=.01)
    cabinet((10.6, 8.9, G), (1.1, .6, 1.7), white(), 0, "volts")
    cabinet((11.9, 8.9, G), (1.1, .6, 1.7), white(), 0, "gas")
    cable_run([(11.2, 8.5, .32), (10.2, 7.6, .32), (10.2, .2, .32)], 4, .024)
    vent()
    for x, y in ((-4.2, 10.4), (-1.6, 10.4), (9.6, 10.6), (15.9, 8.4), (-15.6, 6.6)):
        bollard(x, y, G)
    crate((-3.6, 1.2, G), (1.2, .9, .8), look("Tool box", (.40, .06, .03)), .1, "TOOLS")
    light_mast((-15.6, 10.4, G), 7, (.6, -.8))
    light_mast((13.6, 10.6, G), 7, (-.3, -1))
    trim()
