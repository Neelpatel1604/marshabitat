"""Ice well. The layout is our own, for a method that NASA has studied and tested.

A drill sets a lined hole through the soil into buried ice. A hose from a big reel then sends hot water down, which melts
a pool in the ice, and a pump brings water up to an insulated tank. The hose reel follows the RedWater drill of Honeybee
Robotics. A box holds heaters, filters and controls, and pipes, pumps, valves and a cuttings bin stand around it.
"""
from kit import *
from objects.shared import bottles, frame_tower, saddle
from objects.works import band, beacon, beam, bollard, exchanger, foot, lagged, motor, manway, nozzle, pump, sensor, shoe, tray

VIEWS = [("whole", (0, 0, 3.4), (.4, 1, .38), 32), ("drill", (-4.4, 0, 2), (.3, 1, .22), 10), ("reel", (-4.4, -4.6, 2), (-.9, -.7, .3), 10), ("tank", (5, -4.2, 2.2), (.35, -1, .25), 13), ("plant", (3, 5, 1.4), (-.3, 1, .35), 11), ("crown", (-4.4, 0, 9.6), (.8, 1, .3), 8), ("pipes", (-1.2, -1, .9), (.2, 1, .5), 8)]
BUTTON = ("", (0, 0, 3.2), (.4, 1, .36), 36)
X, G = -4.4, .25


def drill():
    """The derrick with its crown wheels, cables, travelling block, turning motor, drill pipe and well head."""
    y = yellow()
    with Group() as t:
        frame_tower(3.4, 10.4, 7, y, 1.3)
        # Working floor with a hole in the middle, 1.35 m up.
        for s in (-1, 1):
            walkway((s * 1.02, 0, 1.40), (1.0, 2.7), 0, "" if s > 0 else "w", grey())
            railing([(1.52, s * 1.35, 1.42), (1.52, s * .42, 1.42)])      # the gap is for the stairs
        walkway((0, .98, 1.40), (1.04, .74), 0, "", grey())     # the back stays open for the hose
        for sx in (-1, 1):
            for sy in (-1, 1):
                beam((sx * 1.46, sy * 1.30, .05), (sx * 1.46, sy * 1.30, 1.32), .09, .09, grey())
        stairs((2.6, -.02, .0), (1.40, 1.05), .75, math.pi / 2, 7)
        # Crown with two wheels.
        box("Crown", (0, 0, 10.46), (1.55, 1.55, .12), grey(), .02)
        for x in (-.42, -.14, .14, .42):
            box("Wheel cheek", (x, 0, 10.80), (.03, .72, .62), y, .01)
        for x in (-.28, .28):
            along((x - .07, 0, 10.88), (x + .07, 0, 10.88), [(0, 0), (0, .40), (.03, .40), (.05, .33), (.09, .33), (.11, .40), (.14, .40), (.14, 0)], [iron()], 32)
        tube("Wheel shaft", (-.52, 0, 10.88), (.52, 0, 10.88), .05, steel(), 14)
        railing([(.40, .74, 10.52), (.74, .74, 10.52), (.74, -.74, 10.52), (-.74, -.74, 10.52), (-.74, .74, 10.52), (-.40, .74, 10.52)], .9, toe=False) if Q.level < 2 else None
        # Travelling block, hook and turning motor on two guide rails.
        for x in (-.28, .28):
            for d in (-.33, .33):
                tube("Hoist cable", (x, d, 10.9), (x * .7, d * .5, 7.55), .013, steel(), 6, caps=False)
            tube("Winch cable", (x, .40, 10.88), (x * .8, 1.02, 1.95), .013, steel(), 6, caps=False)
        for x in (-.20, .20):
            along((x - .05, 0, 7.45), (x + .05, 0, 7.45), [(0, 0), (0, .25), (.02, .25), (.03, .21), (.07, .21), (.08, .25), (.10, .25), (.10, 0)], [iron()], 24)
        box("Block", (0, 0, 7.42), (.64, .16, .40), rust(), .03)
        decal((0, .083, 7.42), (0, 1, 0), "stripes2", .07, wide=.56)
        sweep([(0, 0, 7.22), (0, 0, 7.05), (.12, 0, 6.95), (.14, 0, 6.82), (.03, 0, 6.72), (-.08, 0, 6.77)], .035, iron(), 10)
        lathe("Hook ring", [(.10, -.02), (.135, 0), (.10, .02), (.07, 0), (.10, -.02)], [steel()], 20).matrix_world = Matrix.Translation((0, 0, 6.68)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        box("Drill head", (0, 0, 6.18), (.66, .56, .74), rust(), .05)
        for s in (-1, 1):
            motor((s * .20, .16, 6.55), (s * .20, .16, 7.02), .13, grey(), (0, 1, 0))
            box("Head bracket", (s * .52, 0, 6.18), (.40, .24, .5), iron(), .02)
            for z in (6.0, 6.36):
                tube("Guide wheel", (s * .70 - .03, .09, z), (s * .70 + .03, .09, z), .07, steel(), 16)
            tube("Guide rail", (s * .72, 0, 1.4), (s * .60, 0, 10.4), .045, steel(), 14)
            for z in (3, 4.5, 6, 7.5, 9):
                w = .72 - (z - 1.4) / 9 * .12
                h = (3.4 + (1.3 - 3.4) * z / 10.4) / 2
                beam((s * w, 0, z), (s * h, 0, z), .05, .05, y)
        decal((0, .284, 6.24), (0, 1, 0), "danger", .20)
        decal((0, .284, 5.98), (0, 1, 0), "plate1", .11)
        # Drill pipe with screwed joints, and a spinning clamp above the floor.
        tube("Swivel", (0, 0, 5.62), (0, 0, 5.84), .15, iron(), 20)
        tube("Drill pipe", (0, 0, .2), (0, 0, 5.7), .075, steel(), 20)
        for z in (2.45, 4.35):
            along((0, 0, z), (0, 0, z + .5), [(0, .075), (.05, .105), (.23, .105), (.24, .099), (.25, .105), (.45, .105), (.5, .075)], [iron()], 20)
        box("Pipe clamp", (0, 0, 1.62), (.62, .5, .24), y, .03)
        for s in (-1, 1):
            tube("Clamp ram", (s * .3, 0, 1.62), (s * .56, 0, 1.62), .06, steel(), 14)
        # Hose for flushing, from the leg up to the swivel.
        hose((.15, 0, 5.74), (-1.05, -.92, 5.2), .035, rubber(), 1.7, 26, 10)
        tube("Stand pipe", (-1.05, -.92, .3), (-1.05, -.92, 5.25), .04, steel(), 12)
        # Well head: lining, bolted spools, side valves and gauges.
        lathe("Casing", [(.62, -.35), (.62, .05), (.55, .10), (.30, .12), (.30, .30)], [iron()], 32)
        for z0, z1, r in ((.28, .62, .26), (.66, .98, .23), (1.02, 1.22, .19)):
            along((0, 0, z0), (0, 0, z1), [(0, r), (0, r * 1.45), (.045, r * 1.45), (.05, r), (z1 - z0 - .05, r), (z1 - z0 - .045, r * 1.45), (z1 - z0, r * 1.45), (z1 - z0, 0)], [rust() if r == .23 else grey()], 28)
            bolts((0, 0, z1 + .02), (0, 0, 1), r * 1.24, 12, .016, .075, steel())
        for a, z, m in ((.0, .45, grey()), (math.pi, .45, grey()), (math.pi / 2, .82, red())):
            o = Vector((math.cos(a), math.sin(a), 0))
            valve(*(o * .52 + Vector((0, 0, z))), .055, m, o)
            tube("Well stub", o * .18 + Vector((0, 0, z)), o * .41 + Vector((0, 0, z)), .058, m, 16)
        gauge((.18, .34, 1.02), (0, 1, 0), .07)
        # Winch.
        with Group() as w:
            along((-.34, 0, .42), (.34, 0, .42), [(0, 0), (0, .36), (.03, .36), (.03, .22)] + [(q, .22 + (.018 if i % 2 else 0)) for i, q in enumerate(np.linspace(.05, .63, 25 if Q.level == 0 else 5))] + [(.65, .22), (.65, .36), (.68, .36), (.68, 0)], [steel()], 28)
            motor((.40, 0, .42), (.95, 0, .42), .17, grey())
            for s in (-1, 1):
                prism("Winch side", [(-.36, .0), (.36, .0), (.14, .56), (-.14, .56)], s * .40 - .02, s * .40 + .02, y, .006).matrix_world = Matrix.Rotation(math.pi / 2, 4, "Z")
        place(w.objs, (0, 1.24, 1.44))
        for x in (-1.6, 1.6):               # floodlights and lamp on the tower
            box("Tower lamp", (x * .74, 1.32, 3.1), (.26, .10, .18), grey(), .015)
            box("Tower lamp glass", (x * .74, 1.378, 3.1), (.22, .01, .14), lamp(), .004)
        beacon((.62, .62, 10.52))
        cable_run([(1.46, -1.62, .5), (.62, -.70, 10.2)], 3, .013)
    place(t.objs, (X, 0, G))
    walkway((X, 1.19, G + 10.50), (.80, .84), 0, "ew", grey())
    for s in (-1, 1):
        beam((X + s * .38, 1.56, G + 10.42), (X + s * .38, .70, G + 9.5), .05, .05, yellow())
    ladder((X, 1.74, G + .05), 10.5, (0, 1), cage=True)
    n = len(PARTS)                          # the tower leans in, so stand-offs tie the ladder to it
    for z in (3, 4.5, 6, 7.5, 9):
        q = (3.4 + (1.3 - 3.4) * z / 10.4) / 2
        for s in (-1, 1):
            beam((X + s * .23, q, z + G), (X + s * .23, 1.72, z + G), .03, .03, yellow(), 0)


def reel():
    """A powered reel of tough insulated hose, with a guide arch that bends it down into the well."""
    c = Vector((X, -5.35, 1.72))
    y, orange = yellow(), look("Well hose", (.52, .15, .02), "rubber")
    for s in (-1, 1):
        x = c.x + s * .92
        along((x - .03, c.y, c.z), (x + .03, c.y, c.z), [(0, 1.16), (0, 1.28), (.06, 1.28), (.06, 1.16), (0, 1.16)], [y], 48)
        along((x - .03, c.y, c.z), (x + .03, c.y, c.z), [(0, .001), (0, .24), (.06, .24), (.06, .001)], [iron()], 28)
        for i in range(10):
            a = TAU * i / 10
            u = Vector((0, math.cos(a), math.sin(a)))
            beam((x, c.y + u.y * .2, c.z + u.z * .2), (x, c.y + u.y * 1.2, c.z + u.z * 1.2), .06, .05, y, .006)
        for f in (-1, 1):                   # the stand
            beam((x + s * .18, c.y, c.z), (x + s * .18, c.y + f * 1.0, G + .12), .10, .10, grey())
        beam((x + s * .18, c.y - 1.15, G + .07), (x + s * .18, c.y + 1.15, G + .07), .14, .14, grey())
        box("Bearing", (x + s * .18, c.y, c.z), (.16, .30, .26), iron(), .02)
        bolts((x + s * .26, c.y, c.z), (1, 0, 0), .085, 4, .012, .02)
    for f in (-1.05, 1.05):
        beam((c.x - 1.1, c.y + f, G + .07), (c.x + 1.1, c.y + f, G + .07), .12, .12, grey())
    # The wound hose: rows of turns, with the next layer half covering the one below.
    r, wind = .052, 16
    prof = []
    for i in range(wind):
        for k in range(5 if Q.level == 0 else 2):
            t = math.pi * k / (5 if Q.level == 0 else 2)
            prof.append((.89 + (i - (wind - 1) / 2) * .108 - r * math.cos(t), 1.0 + r * math.sin(t)))
    along((c.x - .89, c.y, c.z), (c.x + .89, c.y, c.z), [(0, .5)] + prof + [(1.78, .5)], [orange], 56, angle=70)
    along((c.x - .5, c.y, c.z), (c.x + .1, c.y, c.z), [(0, 1.05 - .05)] + [(.05 + i * .054 / 1, 1.05 + (.05 if i % 2 else .0)) for i in range(10 if Q.level == 0 else 0)] + [(.6, 1.0)], [orange], 56, angle=70)
    tube("Drum", (c.x - .88, c.y, c.z), (c.x + .88, c.y, c.z), .52, grey(), 40)
    for s in (-1, 1):                       # the plates that keep the hose on the drum
        x = c.x + s * .885
        along((x - .008, c.y, c.z), (x + .008, c.y, c.z), [(0, .30), (0, 1.17), (.016, 1.17), (.016, .30), (0, .30)], [pale()], 48)
        bolts((x, c.y, c.z), (1, 0, 0), .60, 16, .014, .02)
    motor((c.x + 1.28, c.y - .1, c.z - .0), (c.x + 1.9, c.y - .1, c.z), .21, grey())
    box("Gearbox", (c.x + 1.2, c.y - .05, c.z), (.18, .42, .46), iron(), .03)
    box("Reel controls", (c.x - 1.28, c.y + .9, 1.45), (.20, .36, .48), white(), .015)
    decal((c.x - 1.385, c.y + .9, 1.50), (-1, 0, 0), "screen2", .2, mat=screen())
    beam((c.x - 1.28, c.y + .9, G), (c.x - 1.28, c.y + .9, 1.2), .07, .07, grey())
    tube("Rotary joint", (c.x - 1.0, c.y, c.z), (c.x - 1.34, c.y, c.z), .09, brass(), 18)
    # Guide arch with rollers.
    top, rad = Vector((X, -2.35, 3.95)), .95
    arc = [top + Vector((0, -rad * math.cos(a), rad * math.sin(a) - rad)) for a in np.linspace(.5, math.pi * .80, 18)]
    for s in (-1, 1):
        sweep([p + Vector((s * .13, 0, -.06)) for p in arc], .032, y, 8)
    for i, p in enumerate(arc):
        if i % 2 == 0:
            tube("Arch roller", p + Vector((-.13, 0, -.05)), p + Vector((.13, 0, -.05)), .038, steel(), 12)
    for s in (-1, 1):
        beam((X + s * .5, -2.35, G), (X + s * .14, -2.35, top.z - .1), .09, .09, y)
        beam((X + s * .5, -2.9, G + .1), (X + s * .14, arc[3].y, arc[3].z - .1), .07, .07, y)
        foot(X + s * .5, -2.35, G, y, .3)
        foot(X + s * .5, -2.9, G, y, .24, False)
    path = curve((X + .1, c.y + .35, c.z + 1.07), (X + .05, c.y + 1.4, c.z + 1.55), arc[0] - Vector((0, .5, .45)), arc[0], 12)[:-1] + arc
    path += curve(arc[-1], arc[-1] + Vector((0, .35, -.6)), (X, -1.35, 1.2), (X, -.45, G + .82), 12)[1:]
    sweep(path, r, orange, 10)
    along((X, -.62, G + .92), (X, -.2, G + .82), [(0, 0), (0, .10), (.08, .12), (.10, .085), (.42, .085)], [steel()], 20)


def tank():
    """The water tank: lagged shell with straps, saddles, hatch, level gauge, platform, heater and pipes."""
    with Group() as g:
        a, b, z, r = -3.6, 3.6, 1.86, 1.55
        vessel((a, 0, z), (b, 0, z), r, [white(), blue()], 56, [(.02, .055), (.945, .98)], .5)
        for x in np.linspace(-2.6, 2.6, 7):
            band((x, 0, z), (1, 0, 0), r, .06, .012, steel(), 56)
            for s in (-1, 1):
                box("Strap lock", (x, s * r * 1.004, z - .25), (.09, .06, .14), iron(), .008)
        for x in (-2.0, 2.0):
            saddle(x, 0, 1.12, z, r)
            box("Footing", (x, 0, .07), (.80, 2.6, .25), pale(), .02)
        for s in (0, math.pi):
            n = len(PARTS)
            decal_round((0, 0, z), r, .28, 0, "WATER", .62, axis="x")
            decal_round((0, 0, z), r, .10, -2.15, "plate2", .20, axis="x")
            place(PARTS[n:], (0, 0, 0), s)
        manway((0, 0, z + r), (0, 0, 1), .33, (0, 1, 0))
        # Platform along the top.
        for s in (-1, 1):
            walkway((s * 1.55, 0, z + r + .13), (2.0, .95), 0, "ns", grey())
            for x in (.7, 2.4):
                beam((s * x, -.42, z + r * .955), (s * x, -.42, z + r + .06), .05, .05, grey())
                beam((s * x, .42, z + r * .955), (s * x, .42, z + r + .06), .05, .05, grey())
        nozzle((-2.95, 0, z + r * .985), (0, 0, 1), .07, .30, cover=True)
        lathe("Vent hood", [(.05, 0), (.05, .26), (.15, .28), (.15, .33), (.04, .42), (.001, .42)], [steel()], 18).location = (-3.2, 0, z + r * .85)
        sensor((-2.7, .3, z + r * .97), (0, .2, 1), .18, cable=(-2.7, 1.2, z + .98))
        # Sight glass with cocks at the east end.
        x = 3.62
        for h in (-.75, .75):
            nozzle((3.25 if abs(h) > .5 else x, .5, z + h), (1, 0, 0), .025, .42)
        tube("Sight glass", (x + .05, .5, z - .8), (x + .05, .5, z + .8), .028, pane(), 12)
        tube("Water in the glass", (x + .05, .5, z - .8), (x + .05, .5, z + .36), .018, look("Water", (.05, .22, .42), "gloss"), 10)
        for q in (-.05, .05):
            tube("Glass guard", (x + .05, .5 + q, z - .8), (x + .05, .5 + q, z + .8), .008, steel(), 6)
        # Heaters pushed into the west end.
        for h in (-.55, 0):
            nozzle((-3.52, -.4, z + h), (-1, 0, 0), .13, .16)
            tube("Heater head", (-3.70, -.4, z + h), (-3.95, -.4, z + h), .17, grey(), 20)
            hose((-3.90, -.4, z + h + .15), (-4.42 + h * .1, -1.2, 1.32), .018, look("Orange cable", (.55, .16, .02), "rubber"), .1, 12, 6, out=(-.2, 0, 1), into=(0, 0, 1))
        cabinet((-4.4, -1.2, 0), (.7, .42, 1.15), white(), math.pi / 2, "volts")     # switches the heaters
    place(g.objs, (5, -4.2, G))
    walkway((8.15, -4.2, G + 3.54), (1.2, .8), 0, "ns", grey())
    for q in (-.36, .36):                   # posts carry the end of the walkway, past the round end of the tank
        beam((8.70, -4.2 + q, G), (8.70, -4.2 + q, G + 3.46), .08, .08, grey())
        foot(8.70, -4.2 + q, G, grey(), .22, False)
    beam((8.70, -4.56, G + 1.2), (8.70, -3.84, G + 2.6), .04, .04, grey())
    ladder((8.93, -4.2, G + .03), 3.55, (1, 0), cage=True)


def plant():
    """A box with the heaters, filters and controls, with a service door, cooling unit, and equipment along its front."""
    container((5.0, 2.4, G + .02), (2.6, 6.4, 2.6), white(), math.pi / 2, blue(), "WATER", "plate2")
    # Personnel door, step and lamp on the front.
    y = 3.71
    box("Door frame", (7.5, y, 1.36), (1.06, .06, 2.10), pale(), .01)
    box("Door", (7.5, y + .035, 1.36), (.92, .04, 1.96), blue(), .01)
    handle((7.82, y + .06, 1.36), (0, 1, 0), .24, (0, 0, 1), steel(), .012, .06)
    box("Door window", (7.5, y + .058, 1.9), (.34, .01, .34), look("Room", (.46, .30, .17), glow=.55), .01)
    box("Door sill", (7.5, y + .3, .33), (1.0, .55, .06), grate() if Q.level == 0 else grey(), 0)
    box("Door lamp", (7.5, y + .08, 2.56), (.34, .12, .10), warm(), .01)
    louvre((2.40, y + .01, 2.2), (.76, .5), 8, (0, 1, 0), white())
    cabinet((4.6, 4.05, G), (.95, .5, 1.55), white(), 0, "volts")
    # Cooling unit and aerial on the roof.
    box("Cooler base", (3.5, 2.4, 2.92), (2.5, 1.5, .08), grey(), .01)
    box("Cooler", (3.5, 2.4, 3.24), (2.4, 1.4, .56), sand(), .03)
    for x in (2.9, 4.1):
        fan((x, 2.4, 3.52), .46)
    louvre((3.5, 3.11, 3.24), (2.0, .36), 6, (0, 1, 0), sand())
    pipe([(4.8, 2.1, 3.15), (5.5, 2.1, 3.15), (5.5, 2.1, 2.86)], .04, steel(), 10)
    antenna((7.7, 1.5, 2.85), 1.5)
    dish((7.1, 1.9, 3.18), .42, -.4)
    # Water treatment skid in front: filters, a heat exchanger and a dosing pump.
    box("Skid", (2.0, 5.7, G + .06), (4.6, 1.5, .12), grey(), .012)
    for i in range(3):
        x = .30 + i * .62
        lathe("Filter", [(.001, .50), (.12, .52), (.21, .62), (.21, 1.42), (.25, 1.42), (.25, 1.47), (.247, 1.475), (.25, 1.48), (.25, 1.53), (.20, 1.56), (.10, 1.63), (.001, 1.64)], [steel()], 28).location = (x, 5.7, 0)
        bolts((x, 5.7, 1.475), (0, 0, 1), .228, 12, .010, .075, iron())
        for k in range(3):
            a = TAU * k / 3 + .5
            beam((x + .19 * math.cos(a), 5.7 + .19 * math.sin(a), G + .12), (x + .19 * math.cos(a), 5.7 + .19 * math.sin(a), .72), .035, .035, grey(), 0)
        pipe([(x, 5.92, .72), (x, 6.18, .72), (x, 6.18, .55)], .035, steel(), 10)
        valve(x, 6.03, 1.35, .032, blue(), (0, 1, 0))
        pipe([(x, 5.88, 1.35), (x, 6.3, 1.35)], .032, steel(), 10)
        gauge((x, 5.7, 1.78), (0, 1, 0), .06)
    tube("Header", (.05, 6.18, .52), (3.0, 6.18, .52), .05, steel(), 14)
    tube("Header", (.05, 6.3, 1.35), (2.1, 6.3, 1.35), .045, steel(), 14)
    lagged([(2.05, 6.3, 1.35), (2.55, 6.3, 1.35), (2.55, 6.3, 1.66), (2.55, 5.55, 1.66), (2.55, 5.55, 1.26)], .05)
    nozzle((2.98, 6.18, .52), (1, 0, 0), .05, .08, cover=True)
    nozzle((.07, 6.3, 1.35), (-1, 0, 0), .045, .08, cover=True)
    exchanger((2.15, 5.55, .92), (4.2, 5.55, .92), .22, blue(), G + .12)
    for x, z in ((2.55, 1), (3.8, 1)):
        nozzle((x, 5.55, .92 + .2), (0, 0, z), .045, .16)
    lagged([(3.8, 5.55, 1.26), (3.8, 5.55, 1.6), (3.8, 3.7, 1.6)], .055)
    decal((2.9, 5.77, .98), (0, 1, 0), "hot", .2, lift=.02)
    sensor((3.2, 5.55, 1.14), (0, 0, 1), .16)


def ground_pipes():
    """Hot water out to the well, water back to the tank, the pump set, and the cables."""
    lagged([(X + .64, .0, .70), (-3.3, 0, .70), (-3.3, -1.0, .70), (.2, -1.0, .70), (.2, -3.9, .70), (.2, -3.9, 1.4), (1.56, -3.9, 1.4)], .075)
    lagged([(-.05, 1.5, .78), (.9, 1.5, .78), (.9, 2.0, .78), (1.85, 2.0, .78)], .085, gold())
    pump((-1.6, 3.6, G), 0, 1.15)
    pump((-.35, 3.6, G), 0, 1.15)
    for x in (-1.6, -.35):
        pipe([(x + .23, 3.0, 1.17), (x + .23, 3.0, 1.62), (x + .23, 2.35, 1.62)], .065, steel(), 14, .14)
        valve(x + .23, 2.65, 1.62, .06, blue(), (0, 1, 0))
        pipe([(x, 2.70, .78), (x, 1.5, .78)], .065, steel(), 14)
        shoe(x, 1.85, .78, .065)
    pipe([(-1.7, 2.35, 1.62), (1.0, 2.35, 1.62), (1.85, 2.35, 1.62)], .085, steel(), 16, flanges=True)
    pipe([(-1.9, 1.5, .78), (.0, 1.5, .78)], .085, steel(), 16)
    pipe([(-1.75, 1.5, .78), (-2.6, 1.5, .78), (-2.6, .95, .78), (X, .95, .78), (X, .95, 1.07), (X, .64, 1.07)], .06, steel(), 14)
    nozzle((-1.68, 2.35, 1.62), (-1, 0, 0), .085, .10, cover=True)
    nozzle((-1.88, 1.5, .78), (0, 0, 1), .06, .14, cover=True)
    for x in (.6,):
        beam((x, 2.35, G), (x, 2.35, 1.52), .09, .09, grey())
        foot(x, 2.35, G, grey(), .28)
    for x, y in ((-2.0, -1.0), (-.7, -1.0), (.2, -2.4), (.4, 1.5)):
        shoe(x, y, .70 if y < 0 else .78, .085)
    valve(-1.35, -1.0, .70, .07, red(), (1, 0, 0))
    tray((-2.4, -2.0, .62), (3.0, -2.0, .62), .34, 6, 5, (.3, 1.9, 3.5, 5.0))
    for i in range(3):                      # on from the tray to the drill
        hose((-2.36, -2.1 + i * .08, .63), (-2.92 + i * .04, -1.62, .80), .014, (rubber(), look("Blue cable", (.02, .07, .22), "rubber"), rubber())[i], .1, 10, 6, out=(-1, 0, .1), into=(.6, -.3, -.5))
    cable_run([(3.0, -2.0, .55), (3.0, -1.2, .30), (3.0, 1.05, .30)], 3, .02)
    # Connection point for the water line at the front edge.
    box("Outlet frame", (-1.0, 6.9, .62), (1.3, .10, .72), blue(), .015)
    for s in (-.35, .1):
        nozzle((-1.0 + s, 6.96, .70), (0, 1, 0), .06, .18)
    pipe([(-1.35, 6.85, .70), (-1.35, 6.2, .70), (.05, 6.18, .52)], .05, steel(), 12)
    decal((-.55, 6.953, .72), (0, 1, 0), "arrow", .16)
    for x in (-1.6, -.4):
        foot(x, 6.9, G, blue(), .24, False)


def yard():
    """Spare drill pipe on a rack, a screw conveyor and bin for cuttings, posts, tools and lamps."""
    for q in (-2.5, 0, 2.2):
        beam((-9.1, q, G + .30), (-7.2, q, G + .30), .12, .16, yellow())
        for x in (-9.05, -7.25):
            beam((x, q, G), (x, q, G + (1.05 if q else .22)), .09, .09, yellow())
            foot(x, q, G, yellow(), .22, False)
    for i in range(13):
        row = 0 if i < 7 else 1
        k = i if i < 7 else i - 7 + .5
        x, z = -8.75 + k * .215, G + .46 + row * .18
        along((x, -3.3, z), (x, 3.0, z), [(0, .055), (0, .10), (.30, .10), (.36, .075), (5.9, .075), (5.96, .10), (6.24, .10), (6.24, .082), (6.3, .06), (6.3, .045)], [steel() if i % 3 else iron()], 16)
        for y, o in ((-3.302, -1), (3.0, 1)):
            along((x, y, z), (x, y + o * .004, z), [(0, .054), (.004, 0)], [dark()], 14)
    with Group() as g:                      # inclined screw conveyor
        tube("Conveyor", (0, 0, 0), (0, 0, 3.0), .15, pale(), 20)
        for z in (.05, 1.5, 2.95):
            band((0, 0, z), (0, 0, 1), .15, .05, .035, iron(), 20)
        motor((0, 0, 3.05), (0, 0, 3.6), .15, grey(), (0, 1, 0))
        box("Conveyor inlet", (0, .1, .12), (.5, .5, .34), pale(), .02)
    place(g.objs, (-5.35, 1.55, .72), .62, math.radians(-62))
    beam((-6.35, 3.05, G), (-6.35, 3.05, 1.72), .08, .08, grey())
    beam((-6.75, 3.45, G), (-6.75, 3.45, 1.98), .08, .08, grey())
    with Group() as g:                      # the bin
        w, d, h = 1.7, 1.3, .95
        for s in (-1, 1):
            box("Bin side", (s * w / 2, 0, h / 2), (.05, d, h), rust(), .01)
            box("Bin end", (0, s * d / 2, h / 2), (w, .05, h), rust(), .01)
            for x in (-.5, 0, .5):
                box("Bin rib", (x, s * (d / 2 + .04), h / 2), (.07, .05, h - .06), rust(), .008)
            beam((-w / 2 - .03, s * d / 2, h), (w / 2 + .03, s * d / 2, h), .09, .07, rust())
            beam((s * w / 2, -d / 2, h), (s * w / 2, d / 2, h), .09, .07, rust())
            box("Bin skid", (s * .55, 0, .02), (.12, d + .1, .10), iron(), .01)
        hill = bumps(4)
        sheet("Cuttings", lambda u, v: ((u - .5) * (w - .06), (v - .5) * (d - .06), .66 + .42 * max(0, 1 - math.hypot((u - .5) * 1.9, (v - .5) * 1.9)) + hill(u * 9, v * 9) * .035), 16, 12, look("Icy cuttings", (.34, .21, .15), "soil"))
        decal((0, d / 2 + .068, .5), (0, 1, 0), "code3", .28)
    place(g.objs, (-7.15, 4.15, G + .02), .1)
    for x, y in ((-2.2, 7.4), (.9, 7.4), (9.4, 4.6), (9.4, .6)):
        bollard(x, y, G)
    crate((-4.0, 5.6, G), (1.3, .9, .8), look("Tool box", (.40, .06, .03)), .15, "TOOLS")
    crate((-3.95, 5.65, G + .8), (.8, .55, .4), sand(), -.1, "PARTS")
    for i in range(3):                      # spare drill bits on a stand
        c = Vector((-5.6 + i * .42, 6.3, G))
        tube("Bit shank", c + Vector((0, 0, .32)), c + Vector((0, 0, .62)), .06, steel(), 14)
        lathe("Drill bit", [(.02, .02), (.10, .0), (.15, .06), (.15, .24), (.08, .34)], [iron()], 18).location = c
        for k in range(6):
            a = TAU * k / 6
            ball(c + Vector((.11 * math.cos(a), .11 * math.sin(a), .015)), .026, brass(), 8)
    box("Bit stand", (-5.18, 6.3, G + .04), (1.4, .5, .05), grey(), .006)
    bottles((8.62, 2.3, G), 5, -math.pi / 2, None, "gas")   # gas that blows cuttings out of the hole
    light_mast((9.0, 6.9, G), 6, (-.7, -.7))
    light_mast((-9.0, 6.6, G), 6, (.7, -.7))


def well():
    mound(20, 17, .25, 11, tracks=[(-3, 9, -2, 5), (-2, 5, 8.6, 5.8)])
    drill()
    reel()
    tank()
    plant()
    ground_pipes()
    yard()
