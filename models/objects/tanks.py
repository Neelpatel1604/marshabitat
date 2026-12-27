"""Fuel tanks. Our own design: two oxygen tanks (blue) and two methane tanks (red), after real cold-liquid tank farms.

Each tank is a steel shell with welded rings and an outer jacket, on a ventilated skirt. It has a hatch, level gauge,
relief valves, a cooling coil near the top, a caged ladder and a railed platform. Lagged pipes with bendy joints lead
to a manifold, pumps and coolers in the middle, and filling hoses end on a stand at the north side.
"""
from kit import *
from objects.works import band, beacon, beam, bollard, cooler, exchanger, foot, lagged, manway, motor, nozzle, pump, sensor, shoe, tray, lean, trim

VIEWS = [("whole", (0, 0, 5), (.4, 1, .32), 42), ("top", (6, 4.4, 12), (-.5, 1, .45), 13), ("foot", (6, 4.4, 1.6), (-.6, 1, .25), 12), ("middle", (0, -1, 1.4), (.0, 1, .5), 14), ("fill", (0, 8.4, 1.2), (.5, 1, .35), 8), ("back", (0, 0, 5), (-.4, -1, .3), 42), ("between", (0, -3.6, 1.6), (.5, -1, .5), 11)]
BUTTON = ("", (0, 0, 5.2), (.4, 1, .3), 46)
G, R, LOW, TOP = .25, 2.7, 1.15, 12.15


def clad(): return look("Cladding", (.72, .72, .71), "metal")
def cold(): return look("Cold jacket", (.80, .80, .80), "metal")


def tank(x, y, m, tag, sign, number_):
    """One tank. Its ladder and signs face away from the middle."""
    f = 1 if y > 0 else -1
    side = -1 if x > 0 else 1               # towards the pipes in the middle
    white2 = look("Tank white", (.735, .725, .70), "shell")
    with Group() as g:
        c = Vector((0, 0, 0))
        dome = .5
        e = R * dome
        vessel((0, 0, LOW), (0, 0, TOP), R, [white2, m], 60, [(.62, .74)], dome)
        lo, hi = LOW + e, TOP - e
        for i, z in enumerate(np.arange(lo + 1.05, hi - .2, 1.05)):     # welded courses
            band((0, 0, z), (0, 0, 1), R, .05, .008, white2 if not lo + (hi - lo) * .6 < z < lo + (hi - lo) * .76 else m, 48)
            if Q.level == 0:
                for k in range(4):
                    a = TAU * k / 4 + (i % 2) * .7 + .2
                    u = Vector((math.cos(a), math.sin(a), 0))
                    z1 = min(z + 1.05, hi)
                    q = (z + z1) / 2 - lo
                    beam(u * R + Vector((0, 0, z)), u * R + Vector((0, 0, z1)), .04, .012, m if .62 < q / (hi - lo) < .74 else white2, 0)
        # Skirt with vents, anchor chairs and an access door.
        lathe("Skirt", [(R + .06, G + .05), (R + .06, G + .10), (R - .06, G + .11), (R - .10, lo - .5), (R - .02, lo + .02)], [grey()], 72)
        lathe("Base ring", [(R + .30, G - .3), (R + .30, G + .04), (R - .12, G + .05)], [pale()], 72)
        n = 18
        for i in range(n if Q.level == 0 else 12 if Q.level == 1 else 0):
            a = TAU * i / n * (1 if Q.level == 0 else 2)
            with Group() as h:
                box("Anchor chair", (0, .09, .22), (.20, .22, .025), grey(), .003)
                for s in (-1, 1):
                    box("Chair rib", (s * .085, .08, .11), (.014, .20, .22), grey(), 0)
                along((0, .11, .05), (0, .11, .36), [(0, .018), (.185, .018), (.186, .036), (.225, .036), (.226, .018), (.30, .018), (.30, 0)], [steel()], 6, angle=20)
            place(h.objs, (R * math.cos(a), R * math.sin(a), G + .02), a - math.pi / 2)
        for i in range(12):
            a = TAU * (i + .5) / 12
            u = Vector((math.cos(a), math.sin(a), 0))
            along(u * (R - .10) + Vector((0, 0, 1.55)), u * (R + .02) + Vector((0, 0, 1.55)), [(0, .13), (.10, .13), (.10, .095), (.03, .09), (.03, 0)], [iron(), dark()], 18, lambda k, j: 1 if k == 3 else 0)
        # Hatch, level gauge and field instruments on the outer side.
        a = f * math.radians(60 if side > 0 else 120)
        u = Vector((math.cos(a), math.sin(a), 0))
        manway(u * R + Vector((0, 0, 3.15)), u, .36)
        a = f * math.radians(118 if side > 0 else 62)
        u = Vector((math.cos(a), math.sin(a), 0))
        p = u * (R + .17)
        for z in (3.0, 5.6, 8.2, 10.6):
            nozzle(u * R + Vector((0, 0, z)), u, .03, .17)
        tube("Level gauge", p + Vector((0, 0, 2.9)), p + Vector((0, 0, 10.7)), .038, steel(), 14)
        for i in range(24):                 # flags that turn as the level rises
            z = 3.1 + i * .31
            beam(p + u * .042 + Vector((0, 0, z)), p + u * .042 + Vector((0, 0, z + .28)), .05, .012, m if i < 15 else white(), 0)
        sensor(p + Vector((0, 0, 10.7)), (0, 0, 1), .16)
        for i, z in enumerate((2.75, 4.4, 9.6)):
            q = f * math.radians(100)
            w = Vector((math.cos(q), math.sin(q), 0))
            sensor(w * R + Vector((0, 0, z)), w, .20)
        cable_run([p * 1.01 + Vector((-u.y * .2, u.x * .2, 10.6)), p * 1.01 + Vector((-u.y * .2, u.x * .2, .4))], 3, .013)
        # Cooling coil: pipe wound round the upper shell, fed by a small cooler on a bracket.
        k, pts = 4, []
        for i in range(36 * k + 1 if Q.level == 0 else 0):
            t = TAU * i / (36 if Q.level == 0 else 16)
            pts.append((( R + .035) * math.cos(t), (R + .035) * math.sin(t), 9.62 + .62 * i / (36 * k if Q.level == 0 else 16 * k)))
        if pts:
            sweep(pts, .028, look("Copper", (.62, .32, .18), "metal"), 5)
        # Big signs.
        for a in (f * 90, 90 - 90 * side):
            decal_round(c, R + .004, math.radians(a), 6.35, tag, 1.15)
        decal_round(c, R + .004, f * math.radians(90), 5.15, sign, .62)
        decal_round(c, R + .004, f * math.radians(76), 5.15, "cold", .52)
        number_round(c, R + .004, f * math.radians(90), 8.62, number_, .8)
        # Crown: rail, grating, nozzles, relief valves, vent and lamp.
        r = 2.02
        z = TOP - .20
        lathe("Platform", [(1.02, z), (r, z)][::-1], [grate()], 48) if Q.level < 2 else lathe("Platform", [(r, z - .1), (r, z), (.8, z)], [grey()], 24)
        lathe("Platform edge", [(r - .03, z - .13), (r + .02, z - .13), (r + .02, z + .02), (r - .03, z + .02)], [yellow()], 48)
        for i in range(12 if Q.level < 2 else 0):
            t = TAU * i / 12
            w = Vector((math.cos(t), math.sin(t), 0))
            beam(w * .9 + Vector((0, 0, z - .06)), w * r + Vector((0, 0, z - .06)), .05, .09, grey(), 0)
            beam(w * (r - .1) + Vector((0, 0, z - .1)), w * (r - .1) + Vector((0, 0, TOP - e + e * math.sqrt(max(0, 1 - ((r - .1) / R) ** 2)) - .03)), .05, .05, grey(), 0)
        k = 18
        gate = .19                          # a gap in the rail where the ladder arrives
        arc = [(r * math.cos(t), r * math.sin(t), z + .02) for t in np.linspace(f * math.pi / 2 + gate, f * math.pi / 2 + TAU - gate, k)]
        railing(arc, .98)
        manway((0, 0, TOP - .02), (0, 0, 1), .30, (0, 1, 0))
        for a, h in ((.7, .55), (1.9, .55), (3.3, .40), (4.3, .62), (5.4, .34)):
            nozzle((.66 * math.cos(a), .66 * math.sin(a), TOP - .10), (0, 0, 1), .055, h - .1)
        for a in (.7, 1.9):                 # a pair of spring relief valves with one shared vent
            q = Vector((.66 * math.cos(a), .66 * math.sin(a), TOP + .32))
            along(q, q + Vector((0, 0, 1)), [(0, .085), (.04, .085), (.05, .06), (.14, .075), (.16, .05), (.40, .045), (.42, .055), (.47, .05), (.48, 0)], [m], 18)
            pipe([q + Vector((0, 0, .11)), q * 1 + Vector((.24 * math.cos(a), .24 * math.sin(a), .11)), Vector((1.0 * math.cos(1.3), 1.0 * math.sin(1.3), TOP + .43))], .04, steel(), 10, .06)
        tube("Vent", (math.cos(1.3), math.sin(1.3), TOP + .38), (math.cos(1.3), math.sin(1.3), 13.0), .05, steel(), 14)
        sensor((.66 * math.cos(3.3), .66 * math.sin(3.3), TOP + .24), (0, 0, 1), .18)
        gauge((.66 * math.cos(5.4), .66 * math.sin(5.4), TOP + .36), (0, f, 0), .08)
        beacon((r * math.cos(.4), r * math.sin(.4), z + .98))
        for s in (-1, 1):
            t = f * math.pi / 2 + s * .5
            w = Vector((math.cos(t), math.sin(t), 0))
            box("Deck lamp", w * (r - .02) + Vector((0, 0, z + .85)), (.16, .16, .09), lamp(), .012)
        # Pipe down from the crown to the coil and the ground.
        a = math.radians(90 - 90 * side) + f * .45
        u = Vector((math.cos(a), math.sin(a), 0))
        q = Vector((.66 * math.cos(4.3), .66 * math.sin(4.3), 0))
        lagged([q + Vector((0, 0, TOP + .40)), q + Vector((0, 0, TOP + .62)), u * 1.55 + Vector((0, 0, TOP + .62)), u * (R + .16) + Vector((0, 0, TOP + .30)), u * (R + .16) + Vector((0, 0, .72)), u * (R + .55) + Vector((0, 0, .72))], .06, clad(), .2)
        for z in (3, 5, 7, 9):
            beam(u * (R - .01) + Vector((0, 0, z)), u * (R + .16) + Vector((0, 0, z)), .06, .04, iron(), .003)
            band(u * (R + .16) + Vector((0, 0, z)), (0, 0, 1), .06, .05, .012, iron(), 14)
    place(g.objs, (x, y, 0))
    ladder((x, y + f * (R + .20), G + .05), TOP - G - .20, (0, f), cage=True)
    top = Vector((x, y + f * (R + .02), TOP - .22))
    walkway(top + Vector((0, -f * .36, .03)), (.66, .74), 0, "", yellow())
    lathe("Kerb", [(R + .75, G), (R + .75, G + .10), (R + .68, G + .13), (R + .61, G + .10), (R + .61, G)], [pale()], 56).location = (x, y, 0)
    # Main outlet: from below the shell, through a bendy joint, two valves and a filter to the manifold.
    s = side
    o = y - f * .55
    lagged([(x + s * (R - .3), o, .95), (x + s * (R + .95), o, .95)], .15, cold(), None, 5)
    if Q.level < 2:
        n = 9 if Q.level == 0 else 4
        along((x + s * (R + .42), o, .95), (x + s * (R + .86), o, .95), [(0, .15), (0, .22), (.04, .22)] + [(.05 + i * .34 / (2 * n), .20 if i % 2 else .165) for i in range(2 * n + 1)] + [(.40, .22), (.44, .22), (.44, .15)], [steel()], 28)
    px = x + s * (R + 1.18)
    lagged([(x + s * (R + .95), o, .95), (px, o, .95), (px, o - f * .5, .95)], .13, cold(), .22, 5)
    valve(px, o - f * .92, .95, .115, m, (0, 1, 0))
    tag_y = {(True, True): .34, (True, False): -.34, (False, True): .34, (False, False): -.34}[(x > 0, y > 0)]
    lagged([(px, o - f * 1.32, .95), (px, tag_y, .95), (s * -.0 + (.9 if x > 0 else -.9), tag_y, .95)], .13, cold(), .3)
    shoe(px, o - f * 1.75, .95, .14)
    shoe((px + math.copysign(.9, x)) / 2, tag_y, .95, .14)
    sensor((px, o - f * 1.6, 1.08), (0, 0, 1), .18)


def middle():
    """Manifold skid, pumps, the pump house, coolers and cable trays between the tanks."""
    for s, m in ((-1, blue()), (1, red())):
        x = s * .72
        tube("Manifold", (x, -1.0, .95), (x, 1.5, .95), .17, steel(), 24)
        for y, d in ((-1.0, -1), (1.5, 1)):
            along((x, y, .95), (x, y + d * .12, .95), [(0, .28), (.055, .28), (.056, .27), (.066, .27), (.067, .28), (.12, .28), (.12, 0)], [steel()], 24)
            bolts((x, y + d * .06, .95), (0, 1, 0), .235, 12, .016, .085, iron())
        for y in (-.7, 1.1):
            shoe(x, y, .95, .17, wide=.34)
        gauge((x, .75, 1.32), (0, 1, 0), .09)
        sensor((x, .1, 1.10), (0, 0, 1), .2)
        nozzle((x, -.35, 1.10), (0, 0, 1), .05, .2)
        # Filling line north to the hoses.
        lagged([(x, 1.6, .95), (x, 2.0, .95), (x, 2.0, .62), (x, 7.5, .62), (x, 8.3, .62), (x, 8.3, 1.25)], .12, cold(), .25)
        valve(x, 7.35, .62, .115, m, (0, 1, 0))
        for y in (3.4, 5.4, 6.6):
            shoe(x, y, .62, .125)
        # Pump on its own frame, fed from the south end of the manifold.
        pump((s * 2.15, -2.1, G), 0, 1.25, m)
    # Pump house.
    box("House base", (0, -4.4, G + .08), (3.1, 3.7, .16), pale(), .02)
    box("House", (0, -4.4, 1.62), (2.8, 3.4, 2.42), sand(), .04)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("House corner", (sx * 1.38, -4.4 + sy * 1.68, 1.62), (.12, .12, 2.46), pale(), .015)
        for q in (-.85, 0, .85):
            box("House seam", (sx * 1.405, -4.4 + q, 1.62), (.03, .06, 2.38), pale(), .004)
        louvre((sx * 1.41, -3.95, 2.3), (.7, .6), 9, (sx, 0, 0), sand())
        louvre((sx * 1.41, -4.85, 2.3), (.7, .6), 9, (sx, 0, 0), sand())
        decal((sx * 1.415, -4.4, 1.2), (sx, 0, 0), "danger", .3)
    box("House roof", (0, -4.4, 2.90), (3.1, 3.7, .10), pale(), .02)
    for y in np.linspace(-6.0, -2.8, 9):
        box("Roof rib", (0, y, 2.965), (3.0, .05, .04), pale(), .006)
    for y in (-5.2, -3.6):
        fan((-.6, y, 2.96), .48, mat=pale())
    box("Roof unit", (.75, -4.4, 3.20), (.9, 1.8, .48), white(), .02)
    louvre((1.21, -4.4, 3.2), (1.5, .32), 6, (1, 0, 0), white())
    antenna((1.3, -2.8, 2.95), 1.4)
    for s, y in ((1, -2.69), (-1, -6.11)):  # doors at both ends
        box("Door frame", (0, y, 1.48), (1.10, .05, 2.10), pale(), .01)
        box("Door", (0, y + s * .03, 1.46), (.94, .04, 1.96), blue() if s > 0 else rust(), .01)
        handle((.34, y + s * .055, 1.42), (0, s, 0), .24, (0, 0, 1), steel(), .012, .06)
        box("Door window", (0, y + s * .052, 2.0), (.4, .01, .32), look("Room", (.46, .30, .17), glow=.55), .01)
        box("Door lamp", (0, y + s * .08, 2.68), (.4, .12, .09), warm(), .01)
        decal((-.26, y + s * .054, 1.45), (0, s, 0), "volts", .2)
        box("Step", (0, y + s * .32, G + .08), (1.1, .5, .12), grey(), .015)
    # Lagged pipes from the manifold go through the wall.
    for s in (-1, 1):
        lagged([(s * .72, -1.1, .95), (s * .72, -1.5, .95), (s * 1.02, -1.5, .95), (s * 1.02, -2.72, .95)], .10, cold(), .18)
        lagged([(s * 1.42, -3.3, 1.0), (s * 2.15, -3.3, 1.0), (s * 2.15, -3.0, .83)], .08, cold(), .15)
        pipe([(s * 2.4, -2.73, 1.3), (s * 2.4, -2.73, 1.75), (s * 2.4, -.9, 1.75), (s * 2.4, -.2, 1.75), (s * 2.4, -.2, 1.10)], .07, steel(), 14, .14)
        valve(s * 2.4, -1.6, 1.75, .06, (red() if s > 0 else blue()), (0, 1, 0))
        beam((s * 2.4, -1.0, G), (s * 2.4, -1.0, 1.67), .08, .08, grey())
        foot(s * 2.4, -1.0, G, grey(), .26, False)
    cooler((0, 4.25, 1.05), (2.5, 2.7, 2.1), 6)
    for x in (-1.3, 1.3):
        for y in (3.44, 5.06):
            beam((x, y, G), (x, y, .98), .09, .09, grey())
            foot(x, y, G, grey(), .24, False)
    tray((-1.75, -2.5, 3.12), (-1.75, 7.0, 3.12), .36, 7, 31, (.4, 3.1, 5.8, 9.2))
    cable_run([(-1.75, 7.0, 3.1), (-1.75, 7.35, 2.9), (-1.75, 7.6, 1.2)], 4, .018)


def filling():
    """The stand where ships and rovers fill up: two hose arms with couplings, a control post and stops."""
    box("Stand slab", (0, 8.75, G + .05), (5.2, 2.0, .14), pale(), .03)
    decal((0, 9.752, G + .055), (0, 1, 0), "stripes2", .10, wide=5.0)
    for x in (-1.7, 1.7):
        for y in (8.1,):
            beam((x, y, G + .1), (x, y, 2.75), .14, .14, yellow())
            foot(x, y, G + .1, yellow(), .36)
    beam((-2.0, 8.1, 2.80), (2.0, 8.1, 2.80), .14, .16, yellow())
    box("Stand roof", (0, 8.45, 2.93), (4.3, 1.5, .05), alu(), .01)
    for x in (-1.0, 1.0):
        beam((x, 8.1, 2.86), (x, 9.1, 2.90), .06, .08, yellow())
        box("Stand lamp", (x, 8.8, 2.87), (.6, .12, .05), lamp(), .01)
    for s, m, tag in ((-1, blue(), "LO2"), (1, red(), "LCH4")):
        x = s * .72
        along((x, 8.3, 1.25), (x, 8.3, 2.05), [(0, .12), (.02, .21), (.08, .21), (.10, .14), (.34, .14), (.36, .19), (.44, .19), (.46, .10), (.8, .10), (.8, 0)], [m], 24)
        bolts((x, 8.3, 1.30), (0, 0, 1), .175, 10, .013, .05, steel())
        pts = curve((x + s * .08, 8.35, 2.0), (x + s * .25, 9.2, 2.35), (x + s * .45, 9.35, 1.9), (x + s * .5, 9.15, 1.05), 26)
        sweep(pts, .075, look("Braided hose", (.45, .45, .46), "knit"), 14, True, .006)
        e = pts[-1]
        along(e + Vector((0, 0, .12)), e - Vector((0, 0, .42)), [(0, .085), (.05, .11), (.12, .11), (.13, .09), (.20, .09), (.21, .15), (.34, .15), (.35, .12), (.42, .12), (.42, .09), (.36, 0)], [m, steel()], 24, lambda k, i: 0 if k < 5 else 1)
        for q in (-1, 1):
            handle(e + Vector((q * .12, 0, -.05)), (q, 0, 0), .24, (0, 0, 1), dark(), .014, .08)
        beam((e.x, e.y, G + .1), (e.x, e.y, .60), .10, .10, grey())
        lathe("Hose cup", [(.13, 0), (.17, .02), (.17, .20), (.145, .20), (.14, .03)], [iron()], 20).location = (e.x, e.y, .54)
        box("Sign", (s * 1.42, 8.18, 2.42), (.98, .04, .42), white(), .006)
        decal((s * 1.42, 8.202, 2.42), (0, 1, 0), tag, .34)
    box("Control post", (0, 8.95, .98), (.44, .30, 1.20), white(), .03)
    decal((0, 9.102, 1.34), (0, 1, 0), "screen2", .22, mat=screen())
    for i in range(3):
        tube("Button", (-.11 + i * .11, 9.09, 1.10), (-.11 + i * .11, 9.125, 1.10), .028, (green(), yellow(), red())[i], 14)
    decal((0, 9.102, .80), (0, 1, 0), "danger", .16)
    for x in (-2.4, -.9, .9, 2.4):
        bollard(x, 10.0 if abs(x) < 2 else 9.95, G)
    beacon((0, 8.45, 2.95))


def tanks():
    lean()
    mound(25, 21, .25, 17, tracks=[(-3, 10.2, 3, 10.2)])
    for x, y, m, tag, sign, k in ((-6, -4.4, blue(), "LO2", "oxygen", "1"), (6, -4.4, red(), "LCH4", "fire", "2"), (-6, 4.4, blue(), "LO2", "oxygen", "3"), (6, 4.4, red(), "LCH4", "fire", "4")):
        tank(x, y, m, tag, sign, k)
    middle()
    filling()
    for x, y in ((-3.0, 8.6), (3.2, 8.6)):
        crate((x, y, G), (1.0, .8, .7), look("Tool box", (.40, .06, .03)) if x > 0 else sand(), .1, "TOOLS")
    light_mast((0, 7.0, G), 7, (0, 1))
    light_mast((0, -8.6, G), 7, (0, 1))
    trim()
