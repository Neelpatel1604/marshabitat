"""Digging robot, 3.2 m between its drums. The idea follows NASA's RASSOR: two hollow drums with staggered scoops turn
against each other, so that a light robot is not pushed along while it digs. Ours is larger, and its layout is our own.

Each drum has four rings of scoops that let soil in when it turns one way, and out when it turns the other way.
"""
from kit import *
from objects.rover import spring, wheel

VIEWS = [("front", (0, 0, .85), (.8, 1, .42), 6.2), ("side", (0, 0, .85), (1, .12, .15), 6.0), ("drum", (.1, 1.95, .75), (.55, 1, .45), 2.7), ("mast", (0, .4, 1.75), (.6, 1, .25), 2.4),
         ("top", (0, 0, 1.2), (.5, -.7, 1.1), 4.2), ("wheel", (.95, 0, .6), (1, .25, .15), 2.6)]
BUTTON = ("", (0, 0, .85), (.8, 1, .42), 6.4)

AXLE, DRUM, HALF, OUT = .72, .415, .70, 1.95        # drum: height, radius, half its length, distance from the middle


def bare(): return look("Bare alloy", (.52, .525, .53), "metal")
def worn(): return look("Worn steel", (.40, .385, .37), "metal")


def drum(seed):
    """A digging drum lying along x at the origin. Its scoops bite towards +y at the bottom."""
    skin = bare()
    n, rows = 3, 4
    wide = 2 * HALF / rows
    rnd = random.Random(seed)
    for k in range(rows):
        x0 = -HALF + k * wide
        p = [(.004, DRUM * .90), (.004, DRUM + .012), (.016, DRUM + .018), (.028, DRUM + .012), (.034, DRUM), (wide - .034, DRUM), (wide - .028, DRUM + .012), (wide - .016, DRUM + .018), (wide - .004, DRUM + .012), (wide - .004, DRUM * .90)]
        if Q.level == 2:
            p = [(0, DRUM), (wide, DRUM)]
        along((x0, 0, 0), (x0 + 1, 0, 0), p, [skin], 48)
        turn = TAU / n * k / rows * 2 + .3
        for i in range(n):
            with Group() as g:
                a0, a1 = x0 + .045, x0 + wide - .045
                # A bent plate rising from the drum to a hard lip, two cheeks, and a dark mouth with soil in it.
                def back(u, v):
                    t = -.62 + .62 * u
                    r = DRUM - .004 + .118 * u ** 1.7
                    return (a0 + (a1 - a0) * v, r * math.sin(t), r * math.cos(t))
                sheet("Scoop", lambda u, v: back(1 - u, v), 9, 3, skin, .009, 60)
                lip = [Vector(back(1, v)) for v in (0, 1)]
                d = (Vector(back(1, 0)) - Vector(back(.93, 0))).normalized()
                up = Vector((1, 0, 0)).cross(d)
                e = .042
                mesh("Hard lip", [lip[0] - d * .03 + up * .006, lip[1] - d * .03 + up * .006, lip[1] + d * e, lip[0] + d * e, lip[0] - d * .03 - up * .016, lip[1] - d * .03 - up * .016, lip[1] + d * e - up * .004, lip[0] + d * e - up * .004],
                     [(3, 2, 1, 0), (4, 5, 6, 7), (2, 3, 7, 6), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)], [worn()], smooth=False, wear=[1] * 6)
                for q in range(5):      # teeth
                    c = lip[0].lerp(lip[1], (q + .5) / 5) + d * e
                    s = Vector((.017, 0, 0))
                    v = [c - s - d * .03 + up * .010, c + s - d * .03 + up * .010, c + s * .45 + d * .045, c - s * .45 + d * .045, c - s - d * .03 - up * .012, c + s - d * .03 - up * .012, c + s * .45 + d * .045 - up * .004, c - s * .45 + d * .045 - up * .004]
                    mesh("Tooth", v, [(3, 2, 1, 0), (4, 5, 6, 7), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)], [worn()], smooth=False, wear=[1] * 5)
                m = 7
                for x, s in ((a0, 1), (a1, -1)):        # cheeks
                    top = [Vector(back(j / m, 0)) for j in range(m + 1)]
                    v = [Vector((x, q.y, q.z)) for q in top] + [Vector((x, (DRUM - .01) * math.sin(-.62 + .62 * j / m), (DRUM - .01) * math.cos(-.62 + .62 * j / m))) for j in range(m + 1)]
                    f = [(j, j + 1, m + 2 + j, m + 1 + j) for j in range(m)]
                    mesh("Cheek", v + [q + Vector((.008 * s, 0, 0)) for q in v], [q if s < 0 else q[::-1] for q in f] + [tuple(2 * m + 2 + t for t in (q[::-1] if s < 0 else q)) for q in f], [skin], smooth=False)
                    bolt((x - s * .001, back(.45, 0)[1], DRUM * .955), (-s, 0, 0), .007, iron())
                r = DRUM + .002
                mesh("Mouth", [(a0 + .01, r * math.sin(t), r * math.cos(t)) for t in (-.26, .02)] + [(a1 - .01, r * math.sin(t), r * math.cos(t)) for t in (.02, -.26)], [(0, 3, 2, 1)], [dark()], smooth=False)
                h = rnd.uniform(.3, .75)            # soil still packed inside
                sheet("Soil", lambda u, v: (a0 + .012 + (a1 - a0 - .024) * v, *(lambda t, q: (q * math.sin(t), q * math.cos(t)))(-.40 + .37 * u, DRUM + .001 + .070 * h * u ** 1.6 * (1 - .3 * (2 * v - 1) ** 2) * (1 if u < .9 else .55))), 6, 5, soil2(), 0, 80).flip = True
            place(g.objs, (0, 0, 0), 0, turn + TAU * i / n)
    # End plates with holes, ribs, a bolted hub and the motor inside.
    for s in (-1, 1):
        x = s * (HALF - .012)
        along((x - s * .01, 0, 0), (x + s, 0, 0), [(0, DRUM * .93), (.012, DRUM * .93), (.016, DRUM * .90), (.016, .16), (.03, .15), (.05, .15), (.056, .14), (.056, 0)], [skin], 40)
        bolts((x + s * .012, 0, 0), (1, 0, 0), DRUM * .84, 16, .009, .010)
        bolts((x + s * .046, 0, 0), (1, 0, 0), .11, 8, .010, .010)
        for i in range(6):
            a = TAU * i / 6
            c = Vector((x + s * .007, .265 * math.cos(a), .265 * math.sin(a)))
            if Q.level == 2:
                along(c, c + Vector((s, 0, 0)), [(.008, .058), (.008, 0)], [dark()], 20)
                continue
            along(c, c + Vector((s, 0, 0)), [(-.001, .066), (.008, .066), (.010, .058), (.001, .054), (.001, 0)], [skin, dark()], 20, lambda k, j: 1 if k >= 3 else 0)
            b = a + TAU / 12
            tube("Plate rib", (x + s * .010, .15 * math.cos(b), .15 * math.sin(b)), (x + s * .010, DRUM * .9 * math.cos(b), DRUM * .9 * math.sin(b)), .009, skin, 6)


def arm(f):
    """The two arms at one end (f = 1 for the front), their turning motors, and the drum they carry."""
    g, i_ = grey(), iron()
    a, b = Vector((0, .80, 1.02)), Vector((0, OUT, AXLE))
    tilt = math.atan2(b.z - a.z, b.y - a.y)
    with Group() as every:
        with Group() as d:
            drum(3 + f)
        place(d.objs, (0, OUT, AXLE))
        L = (b - a).length
        for s in (-1, 1):
            x = s * .815
            with Group() as k:          # a box arm with cut-outs, tapering to the drum
                prism("Arm", [(-.13, -.11), (.10, -.115), (L - .08, -.08), (L + .03, -.070), (L + .07, 0), (L + .03, .070), (L - .08, .08), (.10, .115), (-.13, .11), (-.17, 0)], -.028, .028, yellow(), .012)
                for q0, q1, h in ((.20, .46, .055), (.54, .80, .046)):
                    for e in (-1, 1):
                        prism("Cut-out", [(q0, -h), (q1, -h * .86), (q1, h * .86), (q0, h)], e * .0285, e * .031, i_, 0)
                        for u in (q0 - .03, q1 + .03):
                            bolt((u, e * .028, 0), (0, e, 0), .009)
                decal((.50, .034 if s > 0 else -.034, 0), (0, s, 0), "NO STEP", .045, lift=.002)
            place(k.objs, (0, 0, 0), math.pi / 2)
            move(k.objs, Matrix.Translation((x, a.y, a.z)) @ Matrix.Rotation(tilt, 4, "X"))
            # Turning motor at the shoulder, drum motor at the end.
            along((s * .60, a.y, a.z), (s * .60 + s, a.y, a.z), [(0, 0), (0, .145), (.03, .155), (.10, .155), (.105, .14), (.13, .14), (.135, .155), (.20, .155), (.21, .14), (.28, .135), (.29, .12), (.29, .05), (.30, .045), (.30, 0)], [i_, bare()], 32, lambda j, q: 1 if j in (6, 7) or j > 9 else 0)
            bolts((s * .885, a.y, a.z), (1, 0, 0), .095, 8, .010, .010)
            along((s * .745, b.y, b.z), (s * .745 + s, b.y, b.z), [(0, 0), (0, .10), (.06, .10), (.07, .085), (.12, .085), (.125, .095), (.17, .095), (.18, .08), (.18, 0)], [i_, bare()], 28, lambda j, q: 1 if j > 4 else 0)
            bolts((s * .925, b.y, b.z), (1, 0, 0), .06, 6, .008, .007)
            # Armoured cable from the body to the drum motor.
            up = Vector((0, -math.sin(tilt), math.cos(tilt)))
            q = [a + up * .14, a.lerp(b, .3) + up * .15, a.lerp(b, .75) + up * .13, b + up * .11]
            for j in range(2):
                sweep(rounded([Vector((s * .60, .60 + j * .04, 1.15))] + [Vector((s * (.80 + j * .03), p.y, p.z)) for p in q], .08), .011, (rubber(), look("Orange cable", (.55, .16, .02), "rubber"))[j], 8)
            for t in (.3, .75):
                p = a.lerp(b, t) + up * .125
                box("Cable clip", (s * .815, p.y, p.z), (.08, .035, .04), steel(), .004)
        for j, y in enumerate((1.12,)):
            tube("Cross tube", (-.80, y, a.z + (y - a.y) * math.tan(tilt)), (.80, y, a.z + (y - a.y) * math.tan(tilt)), .038, g, 14)
        # A scraper that keeps soil off the drum.
        box("Scraper", (0, 1.44, 1.02), (1.36, .014, .13), worn(), .003)
        for x in (-.55, 0, .55):
            tube("Scraper arm", (x, 1.12, .945), (x, 1.44, 1.0), .014, g, 8)
            bolt((x, 1.447, 1.02), (0, 1, 0), .010)
    if f < 0:
        m = Matrix.Rotation(math.pi, 4, "Z")
        move(every.objs, m)


def digger():
    g, y, i_, p = grey(), yellow(), iron(), pale()
    # Body: a welded tub with bolted side covers and a sloping deck.
    prism("Tub", [(-.50, .74), (.50, .74), (.60, .86), (.60, 1.18), (.52, 1.27), (-.52, 1.27), (-.60, 1.18), (-.60, .86)], -.92, .92, g, .025)
    for f in (-1, 1):
        prism("End cover", [(-.44, .80), (.44, .80), (.53, .90), (.53, 1.14), (.46, 1.21), (-.46, 1.21), (-.53, 1.14), (-.53, .90)], f * .915, f * .945, y, .012)
        decal((0, f * .946, .86), (0, f, 0), "stripes2", .05, wide=.8)
        bolts_ = [(-.42, 1.17), (.42, 1.17), (-.50, .92), (.50, .92), (-.40, .83), (.40, .83)]
        for x, z in bolts_:
            bolt((x, f * .945, z), (0, f, 0), .010)
        for s in (-1, 1):
            along((s * .32, f * .93, 1.06), (s * .32, f * .93 + f, 1.06), [(0, 0), (0, .062), (.05, .066), (.056, .06), (.056, .052), (.040, .048)], [i_], 24)
            along((s * .32, f * .93, 1.06), (s * .32, f * .93 + f, 1.06), [(.036, .049), (.044, .02), (.045, 0)], [lamp()], 18)
        camera((0, f * .965, 1.07), 0 if f > 0 else math.pi, 0, .55)
        decal((0, f * .9455, .965), (0, f, 0), "code3", .085)
    for s in (-1, 1):
        d = Vector((s, 0, 0))
        box("Side cover", (s * .605, 0, 1.02), (.022, 1.50, .27), y, .010)
        bolt_row((s * .616, -.70, 1.13), (s * .616, .70, 1.13), d, 8, .009)
        bolt_row((s * .616, -.70, .91), (s * .616, .70, .91), d, 8, .009)
        number((s * .617, 0, 1.03), d, "12", .15)
        decal((s * .617, -.40 * s, 1.03), d, "danger", .10)
        decal((s * .617, .40 * s, 1.03), d, "robot", .11)
        # Legs that carry the wheels, joined by a rocking beam so that all four stay on the ground.
        with Group() as k:
            prism("Rocker", [(-.66, .42), (-.54, .42), (-.12, .72), (.12, .72), (.54, .42), (.66, .42), (.66, .56), (.20, .90), (-.20, .90), (-.66, .56)], -.03, .03, bare(), .012)
        place(k.objs, (s * .668, 0, 0), math.pi / 2)
        along((s * .59, 0, .82), (s * .59 + s, 0, .82), [(0, .10), (.03, .10), (.035, .085), (.12, .085), (.125, .06), (.14, .055), (.14, 0)], [i_], 24)
        bolts((s * .725, 0, .82), (1, 0, 0), .07, 6, .008, .006)
        for q in (-.62, .62):
            along((s * .62, q, .5), (s * .62 + s, q, .5), [(0, 0), (0, .10), (.09, .10), (.10, .085), (.22, .085), (.22, 0)], [i_], 22)
            sweep(curve((s * .60, q * .72, .84), (s * .75, q * .78, .86), (s * .76, q * .96, .74), (s * .71, q, .60), 10), .010, rubber(), 7)
    with Group() as w:
        wheel(.5, .33, 30, 8, .06)
    spots = [Matrix.Translation((s * .905, q, .5)) @ Matrix.Rotation(1.3 * q + s, 4, "X") @ (Matrix() if s > 0 else Matrix.Rotation(math.pi, 4, "Z")) for s in (1, -1) for q in (-.62, .62)]
    copies(w.objs, spots[1:])
    move(w.objs, spots[0])
    for f in (-1, 1):
        arm(f)
    # Deck: a finned radiator, the battery with its catches, the computer in foil, and a lifting frame.
    box("Deck", (0, 0, 1.275), (1.02, 1.72, .02), p, .004)
    box("Battery", (0, -.42, 1.385), (.74, .56, .20), sand(), .025)
    box("Battery lid", (0, -.42, 1.49), (.70, .52, .025), p, .008)
    for x in (-.24, .24):
        box("Battery strap", (x, -.42, 1.505), (.045, .575, .010), look("Load strap", (.55, .20, .02), "cloth"), .002)
        for e in (-1, 1):
            box("Strap side", (x, -.42 + e * .284, 1.40), (.045, .008, .21), look("Load strap", (.55, .20, .02), "cloth"), .001)
        box("Buckle", (x, -.42, 1.514), (.06, .07, .014), steel(), .003)
    decal((0, -.42, 1.5035), (0, 0, 1), "volts", .15, (0, 1, 0))
    handle((0, -.705, 1.40), (0, -1, 0), .22, (1, 0, 0), i_, .009, .04)
    n = 24 if Q.level == 0 else 10 if Q.level == 1 else 0
    box("Radiator base", (0, .12, 1.30), (.80, .40, .03), alu(), .004)
    for i in range(n):
        box("Fin", (-.38 + .76 * i / (n - 1), .12, 1.345), (.006 if Q.level == 0 else .014, .38, .062), alu(), 0)
    box("Computer", (-.20, .52, 1.36), (.46, .30, .15), gold(), .02)
    box("Computer lid", (-.20, .52, 1.44), (.42, .26, .012), p, .004)
    for x in (-.37, -.03):
        for q in (.42, .62):
            bolt((x, q, 1.446), (0, 0, 1), .008)
    decal((-.20, .52, 1.447), (0, 0, 1), "plate1", .10, (0, 1, 0))
    for i in range(4):                  # plugs and their cables
        c = Vector((-.36 + i * .105, .68, 1.36))
        along(c - Vector((0, .02, 0)), c + Vector((0, 1, 0)), [(0, .02), (.035, .02), (.037, .015), (.055, .013), (.055, 0)], [steel()], 12)
        sweep(curve(c + Vector((0, .05, 0)), c + Vector((0, .14, .01)), Vector((-.30 + i * .11, .84, 1.42)), Vector((-.28 + i * .11, .86, 1.28)), 10), .008, (rubber(), look("Orange cable", (.55, .16, .02), "rubber"))[i % 2], 7)
    for s in (-1, 1):
        sweep(rounded([(s * .47, -.80, 1.27), (s * .47, -.80, 1.60), (s * .47, .74, 1.60), (s * .47, .74, 1.27)], .12), .021, i_, 10)
        for q in (-.80, .74):
            along((s * .47, q, 1.284), (s * .47, q, 2), [(0, .045), (.010, .043), (.013, .024)], [i_], 14)
        lathe("Lift eye", [(.030, 0), (.044, .008), (.044, .022), (.030, .030), (.024, .022), (.024, .008), (.030, 0)], [steel()], 18).matrix_world = Matrix.Translation((s * .47 - .015, 0, 1.655)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    tube("Frame bar", (-.47, -.80, 1.52), (.47, -.80, 1.52), .015, i_, 10)
    # Mast: a turning head with two eyes, a laser scanner on top, and a lamp.
    x, q = .30, .56
    along((x, q, 1.28), (x, q, 3), [(0, .085), (.02, .085), (.03, .06), (.09, .055), (.10, .036), (.60, .032), (.61, .046), (.66, .046), (.67, .034), (.74, .034), (.74, 0)], [i_, p], 20, lambda k, j: 1 if k == 4 else 0)
    bolts((x, q, 1.295), (0, 0, 1), .07, 6, .008, .008)
    sweep([(x + .045 * math.cos(t * .9), q + .045 * math.sin(t * .9), 1.36 + t * .031) for t in np.linspace(0, 16, 60 if Q.level == 0 else 14)], .007, rubber(), 6)
    camera((x, q + .01, 2.07), 0, -.18, 1.12)
    along((x, q, 2.14), (x, q, 3), [(0, .055), (.015, .055), (.02, .048), (.032, .048), (.036, .052), (.085, .052), (.09, .046), (.10, .030), (.10, 0)], [i_, glass()], 24, lambda k, j: 1 if k == 4 else 0)
    box("Work lamp", (x, q + .075, 1.80), (.18, .05, .07), dark(), .008)
    box("Lamp", (x, q + .102, 1.80), (.15, .006, .05), lamp(), .002)
    antenna((-.38, -.80, 1.60), .52)
    along((-.41, .72, 1.61), (-.41, .72, 2), [(0, .035), (.015, .038), (.03, .034), (.032, .028), (.07, .026), (.078, .012), (.078, 0)], [dark(), look("Amber lamp", (1.0, .42, .05), glow=1.6)], 18, lambda k, j: 1 if k >= 3 else 0)
    along((.52, -.55, 1.24), (.7, -.55, 1.30), [(0, .045), (.05, .045), (.055, .055), (.075, .055), (.075, 0)], [blue()], 20)
    # Soil that has settled on flat places.
    rnd = random.Random(8)
    for i in range(16 if Q.level == 0 else 0):
        rock((rnd.uniform(-.5, .5), rnd.choice((-.80, .82, .33, -.10)) + rnd.uniform(-.05, .05), 1.283), rnd.uniform(.008, .02), 60 + i)
