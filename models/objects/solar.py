"""One solar table, 14 m by 6 m, tilted 28 degrees to the south. The planner sets 12 of them in rows.

Half-size modules in thin aluminium frames, on purlins and rafters. Below: junction boxes, looped cables, a cable
tray, pinned legs on plates and screw anchors, two tilt rams, a power box, and a brush that rolls along to push dust off.
"""
from kit import *
from objects.works import band, beam, girder, sensor, tray

VIEWS = [("whole", (0, 0, 1.8), (.55, -1, .45), 23), ("back", (0, 0, 1.6), (-.5, 1, .2), 17), ("cells", (4.6, -1.6, 1.6), (.25, -1, .55), 5.5), ("under", (4.6, 1.2, 1.6), (.5, 1, -.02), 5.5), ("brush", (7, -1.2, 1.7), (1, -.8, .5), 5)]
BUTTON = ("", (0, 0, 1.7), (.5, -1, .5), 26)
TILT, MID = math.radians(28), 2.2


def module(x, y, w, d, rnd):
    """Glass over cells, a slim frame, and on the back a junction box with two leads."""
    cell = look("Solar cell", (.52, .56, .72), "cell")
    a, b = w / 2 - .035, d / 2 - .035
    nu, nv = round(a * 2 / .16) / 6, round(b * 2 / .16) / 6
    u, v = rnd.randrange(6) / 6, rnd.randrange(6) / 6
    mesh("Glass", [(x - a, y - b, .018), (x + a, y - b, .018), (x + a, y + b, .018), (x - a, y + b, .018)], [(0, 1, 2, 3)], [cell], uv=[[(u, v), (u + nu, v), (u + nu, v + nv), (u, v + nv)]]).still = True
    mesh("Margin", [(x + s * (w / 2 - .01), y + t * (d / 2 - .01), .016) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], [look("Backsheet edge", (.05, .055, .065), "gloss")])
    mesh("Backsheet", [(x + s * (w / 2 - .01), y + t * (d / 2 - .01), -.004) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(3, 2, 1, 0)], [look("Backsheet", (.50, .50, .49), "shell")])
    for s in (-1, 1):
        box("Frame", (x + s * (w / 2 - .011), y, 0), (.022, d, .045), alu(), .003 if Q.level == 0 else 0)
        box("Frame", (x, y + s * (d / 2 - .011), 0), (w - .044, .022, .045), alu(), 0)
    if Q.level == 0:
        box("Junction box", (x, y + d * .28, -.018), (.16, .10, .03), dark(), .005)
        for s in (-1, 1):
            hose((x + s * .07, y + d * .28, -.022), (x + s * w * .49, y + d * .34, -.05), .005, rubber(), .10, 7, 5)


def brush():
    """A cleaning brush as long as the table is high. It rolls on the top and bottom edges."""
    x = 7.18
    box("Brush beam", (x + .05, 0, .17), (.10, 6.2, .12), white(), .015)
    for y in np.linspace(-2.7, 2.7, 10):
        bolt((x + .05, y, .23), (0, 0, 1), .010)
    hair = look("Bristles", (.05, .07, .12), "knit")
    n = 60 if Q.level == 0 else 12
    p = [(q, .085 + (.016 if i % 2 else 0)) for i, q in enumerate(np.linspace(0, 5.9, n))]
    along((x - .09, -2.95, .125), (x - .09, 2.95, .125), [(0, 0)] + p + [(5.9, 0)], [hair], 14, angle=60)
    tube("Brush axle", (x - .09, -3.06, .125), (x - .09, 3.06, .125), .018, steel(), 8)
    for s in (-1, 1):
        box("Carriage", (x, s * 3.10, .09), (.34, .10, .24), yellow(), .02)
        for q in (-.11, .11):
            tube("Wheel", (x + q, s * 3.05, .055), (x + q, s * 2.99, .055), .045, rubber(), 14)
            tube("Side wheel", (x + q, s * 3.055, -.02), (x + q, s * 3.055, -.06), .03, rubber(), 12)
        decal((x, s * 3.152, .09), (0, s, 0), "stripes2", .05, wide=.28)
    tube("Brush motor", (x - .09, 3.14, .125), (x - .09, 3.36, .125), .055, grey(), 14)
    box("Drive box", (x + .05, 2.2, .27), (.15, .34, .08), dark(), .01)
    mesh("Drive cell", [(x - .02, 2.04, .312), (x + .12, 2.04, .312), (x + .12, 2.36, .312), (x - .02, 2.36, .312)], [(0, 1, 2, 3)], [look("Solar cell", (.52, .56, .72), "cell")])


def solar():
    rnd = random.Random(6)
    m = look("Galvanised", (.50, .505, .51), "metal")
    with Group() as g:
        if Q.level < 2:
            for i in range(7):
                for j in range(6):
                    module(-6 + i * 2, -2.5 + j, 1.975, .975, rnd)
        else:
            mesh("Glass", [(-7, -3, .02), (7, -3, .02), (7, 3, .02), (-7, 3, .02)], [(0, 1, 2, 3)], [look("Solar cell", (.52, .56, .72), "cell")])
            mesh("Backsheet", [(-7, -3, -.01), (7, -3, -.01), (7, 3, -.01), (-7, 3, -.01)], [(3, 2, 1, 0)], [look("Backsheet", (.5, .5, .49), "shell")])
            for y in range(-3, 4, 1):
                mesh("Frame", [(-7, y - .025, .03), (7, y - .025, .03), (7, y + .025, .03), (-7, y + .025, .03)], [(0, 1, 2, 3)], [alu()])
            for i in range(8):
                mesh("Frame", [(-7.025 + i * 2, -3, .031), (-6.975 + i * 2, -3, .031), (-6.975 + i * 2, 3, .031), (-7.025 + i * 2, 3, .031)], [(0, 1, 2, 3)], [alu()])
        for y in (-2.25, -.75, .75, 2.25):  # purlins: folded C-sections
            box("Purlin", (0, y, -.085), (13.9, .012, .12), m, 0)
            for z, s in ((-.031, .025), (-.139, .025)):
                box("Purlin lip", (0, y + s, z), (13.9, .06, .010), m, 0)
            if Q.level == 0:
                for i in range(8):          # clamps that hold the modules
                    box("Clamp", (-7 + i * 2 if 0 < i < 7 else (-6.98 if i == 0 else 6.98), y, .026), (.05, .07, .012), steel(), .003)
                    bolt((-7 + i * 2 if 0 < i < 7 else (-6.98 if i == 0 else 6.98), y, .032), (0, 0, 1), .010)
        for x in (-5, 0, 5):
            girder((x, -2.75, -.225), (x, 2.75, -.225), .10, .16, m)
            for y in (-2.25, -.75, .75, 2.25):
                box("Cleat", (x + .055, y - .03, -.13), (.07, .05, .10), iron(), .004)
                bolt((x + .055, y - .056, -.11), (0, -1, 0), .012)
        for x0, x1 in ((-5, 0), (0, 5)):    # crossed wires keep the frame square
            for a, b in ((-2.6, 2.6), (2.6, -2.6)):
                tube("Tie wire", (x0, a, -.32), (x1, b, -.32), .007, steel(), 5, caps=False)
        tray((-6.6, 1.35, -.24), (6.6, 1.35, -.24), .16, 5, 3)
        brush()
    place(g.objs, (0, 0, MID), 0, TILT)
    c, s = math.cos(TILT), math.sin(TILT)
    down = lambda y, z: (y * c - z * s, MID + y * s + z * c)
    for x in (-5, 0, 5):
        for q in (-1.9, 1.9):
            y, z = down(q, -.31)
            tube("Leg sleeve", (x, y, .06), (x, y, z * .62), .075, m, 14)
            tube("Leg", (x, y, z * .5), (x, y, z - .05), .058, steel(), 14)
            band((x, y, z * .62), (0, 0, 1), .06, .07, .024, iron(), 14)
            tube("Lock pin", (x - .13, y, z * .56), (x + .13, y, z * .56), .013, yellow(), 8)
            for k in (-1, 1):               # fork and pin under the rafter
                box("Fork", (x + k * .062, y, z), (.012, .13, .20), iron(), .003)
            tube("Pivot", (x - .10, y, z + .03), (x + .10, y, z + .03), .022, steel(), 12)
            tube("Ground screw", (x, y, -4), (x, y, .10), .068, m, 14)     # reaches down on a slope, so no plate hangs in the air
            along((x, y, .06), (x, y, .17), [(0, .068), (0, .15), (.024, .15), (.026, .142), (.028, .15), (.052, .15), (.052, .10), (.10, .078)], [m], 20)
            bolts((x, y, .088), (0, 0, 1), .118, 6, .013, .044, iron())
        (y0, z0), (y1, z1) = down(-1.9, -.31), down(1.9, -.31)
        tube("Brace", (x, y0, .22), (x, y1, z1 * .55), .028, m, 10)
        for y, z in ((y0, .22), (y1, z1 * .55)):
            band((x, y, z), (0, 0, 1), .076, .09, .012, iron(), 14)
    for x in (-5, 5):                       # tilt rams
        a, b = Vector((x + .16, 0, .32)), Vector((x + .16, *down(1.0, -.33)))
        e = a.lerp(b, .6)
        tube("Ram", a, e, .045, grey(), 14)
        tube("Ram rod", e, b, .024, steel(), 12)
        band(a.lerp(b, .58), b - a, .045, .05, .008, iron(), 14)
        box("Ram motor", a.lerp(b, .2) + Vector((.09, 0, 0)), (.09, .12, .24), dark(), .012)
        (y0, _), (y1, _) = down(-1.9, -.31), down(1.9, -.31)
        beam((x + .16, y0, .32), (x + .16, y1, .32), .06, .08, m)
    for z, r in ((.5, .02),):
        y1 = down(1.9, -.31)[0]
        for x0, x1 in ((-5, 0), (0, 5)):
            tube("Cross brace", (x0, y1, .35), (x1, y1, 2.45), .018, m, 8, caps=False)
            tube("Cross brace", (x1, y1, .35), (x0, y1, 2.45), .018, m, 8, caps=False)
    # Power box on the back of the end leg, with its cable into the ground trench.
    y1 = down(1.9, -.31)[0]
    for q in (-.25, .25):
        beam((4.0 + q, y1, -4), (4.0 + q, y1, 1.75), .05, .05, m)
    box("Power box", (4.0, y1 + .16, 1.25), (.78, .26, .92), white(), .015)
    box("Power box door", (4.0, y1 + .297, 1.25), (.70, .02, .84), white(), .006)
    box("Rain hood", (4.0, y1 + .18, 1.73), (.86, .36, .025), pale(), .004)
    handle((4.28, y1 + .305, 1.25), (0, 1, 0), .13, (0, 0, 1), steel(), .008, .035)
    louvre((3.86, y1 + .31, .98), (.36, .16), 5, (0, 1, 0), white())
    decal((3.86, y1 + .308, 1.42), (0, 1, 0), "volts", .19)
    decal((4.10, y1 + .308, 1.44), (0, 1, 0), "plate1", .10)
    for i in range(9 if Q.level == 0 else 0):
        box("Cooling fin", (3.66 + i * .085, y1 + .0, 1.25), (.010, .07, .7), alu(), 0)
    for i, q in enumerate((-.24, -.12, 0, .12, .24)):
        tube("Gland", (4.0 + q, y1 + .16, .79), (4.0 + q, y1 + .16, .73), .022, dark(), 8)
        if i < 3:
            hose((4.0 + q, y1 + .16, .74), (4.35 + i * .05, down(1.35, -.27)[0], down(1.35, -.27)[1]), .010, (rubber(), rubber(), red())[i], .5, 14, 6, into=(0, .2, -1))
        else:
            sweep([(4.0 + q, y1 + .16, .74), (4.0 + q, y1 + .16, .55), (4.0 + q, y1 + .13, .35), (4.0 + q, y1 + .10, .1), (4.0 + q, y1 + .10, -3)], .020, rubber(), 7)
    y1 = down(1.9, -.31)[0]
    tube("Earth rod", (5.35, y1 + .1, -3), (5.35, y1 + .1, .22), .012, brass(), 8)
    hose((5.35, y1 + .1, .18), (5.07, y1, .5), .007, look("Earth wire", (.10, .30, .04), "rubber"), .1, 8, 5)
    # Sun and dust sensor on a short mast at the high edge.
    y, z = down(2.95, 0)
    tube("Sensor mast", (-6.85, y - .1, z - .25), (-6.85, y - .1, z + .28), .018, steel(), 8)
    lathe("Sun sensor", [(.055, 0), (.055, .025), (.04, .035), (.04, .05), (.028, .07), (.001, .078)], [white()], 16).location = (-6.85, y - .1, z + .28)
    # The table's number on the lower edge beam end.
    y, z = down(-3.03, -.05)
    box("Number plate", (-6.4, y, z - .16), (.34, .012, .22), white(), .003)
    for q in (-.11, .11):                   # held by two straps on the frame
        beam((-6.4 + q, y + .012, z - .20), (-6.4 + q, y + .035, z + .06), .025, .006, steel(), 0)
    decal((-6.4, y - .007, z - .16), (0, -1, 0), "code2", .16)
