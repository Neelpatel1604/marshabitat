"""Garage: an open-ended cloth shelter over a steel frame, like the field shelters used to repair aircraft and trucks.

Our own design. Two bays with a floor of locked plates, an overhead crane, benches and tool walls, a wheel on its
stand, charging stands for robots along the sides, and rover chargers outside.
"""
from kit import *
from objects.rover import spring, wheel
from objects.shared import bag, bottles
from objects.works import lean, trim

VIEWS = [("whole", (0, -1, 2.2), (.55, 1, .42), 33), ("inside", (0, -4, 2.0), (.10, 1, .10), 13), ("bench", (3.4, -9.4, 1.8), (-.3, 1, .2), 6), ("door", (-.4, -9.6, 1.6), (.12, 1, .12), 6.5), ("robots", (5.0, -4.9, 1.4), (-1, .75, .22), 6),
         ("charger", (8.4, 7.8, 1.2), (-.8, .75, .25), 6.5), ("side", (-7.5, -4, 1.5), (-1, .45, .35), 13), ("roof", (0, 2, 5.4), (.35, 1, .35), 10), ("back", (0, -5, 2), (-.6, -1, .4), 30)]
BUTTON = ("", (0, -.8, 2.0), (.55, 1, .42), 34)

R, TALL, BASE, Y0, BAY, BAYS, DEEP = 6.6, .92, .30, -10.5, 3.0, 5, .34
Y1 = Y0 + BAY * BAYS


def arch(t, y, out=0.0):
    return Vector(((R + out) * math.cos(t), y, BASE + (R + out) * TALL * math.sin(t)))


def frames():
    g = grey()
    zinc = look("Frame steel", (.47, .475, .48), "metal")
    n = 24 if Q.level == 0 else 14 if Q.level == 1 else 10
    for k in range(BAYS + 1):
        y = Y0 + BAY * k
        for o, r in ((-.06, .055), (-.06 - DEEP, .042)):
            sweep([arch(math.pi * i / n, y, o) for i in range(n + 1)], r, zinc, 10, False)
        m = 28
        for i in range(m if Q.level == 0 else 14 if Q.level == 1 else 0):   # lacing between the two tubes
            m_ = m if Q.level == 0 else 14
            a, b = (-.06, -.06 - DEEP) if i % 2 else (-.06 - DEEP, -.06)
            tube("Lacing", arch(math.pi * i / m_, y, a), arch(math.pi * (i + 1) / m_, y, b), .017, zinc, 7, caps=False)
        for q in (.25, .5, .75):        # bolted joints where the arch comes apart for shipping
            for o, r in ((-.06, .055), (-.06 - DEEP, .042)):
                c, d = arch(math.pi * q, y, o), (arch(math.pi * q + .01, y, o) - arch(math.pi * q, y, o)).normalized()
                along(c - d * .035, c + d * .035, [(0, r), (0, r * 1.7), (.03, r * 1.7), (.031, r * 1.55), (.039, r * 1.55), (.04, r * 1.7), (.07, r * 1.7), (.07, r)], [zinc], 18)
                bolts(c, d, r * 1.4, 6, .009, .048, iron())
        for s in (0, 1):
            x = (R - .06 - DEEP / 2) * (1 if s == 0 else -1)
            box("Foot plate", (x, y, BASE - .015), (.75, .42, .035), g, .006)
            for a in (-.3, .3):
                for b in (-.15, .15):
                    bolt((x + a, y + b, BASE), (0, 0, 1), .02)
                tube("Ground screw", (x + a, y, -1.2), (x + a, y, BASE - .02), .035, iron(), 8)
    # Tubes between the arches, and crossed wires in the end bays.
    for q in (.07, .2, .33, .5, .67, .8, .93):
        tube("Purlin", arch(math.pi * q, Y0, -.26), arch(math.pi * q, Y1, -.26), .032, zinc, 10)
    if Q.level < 2:
        for k in (0, 2, 4):
            a, b = Y0 + BAY * k, Y0 + BAY * (k + 1)
            for q0, q1 in ((.07, .2), (.2, .33), (.67, .8), (.8, .93)):
                for u, v in ((q0, q1), (q1, q0)):
                    p, q = arch(math.pi * u, a, -.30), arch(math.pi * v, b, -.30)
                    tube("Tie wire", p, q, .007, steel(), 5, caps=False)
                    m, d = p.lerp(q, .42), (q - p).normalized()
                    along(m - d * .11, m + d * .11, [(0, .007), (.01, .016), (.05, .016), (.055, .011), (.165, .011), (.17, .016), (.21, .016), (.22, .007)], [steel()], 8)
    for s in (-1, 1):
        box("Base rail", (s * (R - .04), (Y0 + Y1) / 2, BASE + .06), (.10, BAY * BAYS + .2, .12), g, .012)


def dip(u, v, k):
    """How far the cloth of bay k lies off the arches: it sags between them, with soft folds."""
    e = math.sin(math.pi * v)
    return .015 - .155 * e ** .8 * (.35 + .65 * math.sin(math.pi * u)) + (.012 * math.sin(u * 61 + k) + .016 * math.sin(v * 9 + u * 23 + k * 2)) * e


def stain(p):
    """Dust sticks low on the cloth, and runs down from the bands in streaks."""
    low = np.clip((3.4 - p[:, 2]) / 3.0, 0, 1)
    edge = np.abs((p[:, 1] - Y0) / BAY % 1 - .5) * 2
    streak = .5 + .5 * np.sin(p[:, 1] * 7.3 + np.sin(p[:, 1] * 2.9 + p[:, 0] * .2) * 2)
    return 1 - .20 * low ** 1.4 - .10 * edge ** 4 - .09 * streak * np.clip((5.6 - p[:, 2]) / 4, 0, 1)


def cloth_cover():
    """Cloth panels that sag between the arches, with bands, lacing and tie-down straps."""
    mats = [look("Shelter cloth", (.56, .535, .475), "cloth"), look("Shelter cloth 2", (.52, .49, .43), "cloth")]
    band = look("Shelter band", (.25, .235, .205), "cloth")
    for k in range(BAYS):
        y = Y0 + BAY * k

        def panel(u, v, y=y, k=k): return arch(math.pi * u, y + BAY * v, dip(u, v, k))
        sheet("Shelter cloth", panel, 56, 12, mats[k % 2], .014, 70).shade = stain
    for k in range(BAYS + 1):
        y = Y0 + BAY * k
        n = 44
        rows = [(-.12, .0), (-.09, .040), (.09, .040), (.12, .0)]
        m = n if Q.level == 0 else 20 if Q.level == 1 else 12
        v = [arch(math.pi * i / m, y + d, o) for i in range(m + 1) for d, o in rows]
        mesh("Band", v, [(i * 4 + j, i * 4 + j + 1, (i + 1) * 4 + j + 1, (i + 1) * 4 + j) for i in range(m) for j in range(3)], [band], angle=60)
        if Q.level == 0:                # eyelets and cord along the band
            for i in range(2, 60):
                t = math.pi * i / 62
                a, b = arch(t, y - .06, .044), arch(t + math.pi / 124, y + .06, .044)
                tube("Cord", a, b, .006, white(), 4, caps=False)
                tube("Cord", b, arch(t + math.pi / 62, y - .06, .044), .006, white(), 4, caps=False)
    web = look("Load strap", (.55, .20, .02), "cloth")
    for k in range(BAYS):               # straps to ground anchors in the middle of each bay
        y = Y0 + BAY * (k + .5)
        m = 40 if Q.level == 0 else 16
        if Q.level < 2:
            v = [arch(math.pi * (.10 + .8 * i / m), y + d, dip(.10 + .8 * i / m, .5, k) + (.04, .07)[Q.level]) for i in range(m + 1) for d in (-.03, .03)]
            mesh("Strap", v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(m)], [web], angle=70)
        for s in (-1, 1):
            p = arch(math.pi * (.10 if s > 0 else .90), y, dip(.10 if s > 0 else .90, .5, k) + .04)
            a = Vector((s * 7.75, y, .27))
            d = (a - p).normalized()
            w = Vector((0, .03, 0))
            mesh("Strap", [p - w, p + w, a + w, a - w], [(0, 1, 2, 3), (3, 2, 1, 0)], [web], smooth=False)
            m_ = p.lerp(a, .62)
            box("Ratchet", (0, 0, 0), (.05, .10, .22), steel(), .006).matrix_world = Matrix.Translation(m_) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
            tube("Ratchet pin", m_ - w * 2.2, m_ + w * 2.2, .02, iron(), 10)
            tube("Anchor", (s * 7.75, y, -.9), (s * 7.75, y, .36), .028, iron(), 10)
            along((s * 7.75, y, .22), (s * 7.75, y, 1), [(0, .16), (.012, .16), (.014, .03)], [iron()], 18)
            sweep([a + Vector((0, .05 * math.cos(TAU * i / 12), .09 + .05 * math.sin(TAU * i / 12))) for i in range(13)], .011, steel(), 6, False)
    # Bags of soil hold the skirt down.
    rnd = random.Random(31)
    for s in (-1, 1):
        for k in range(17 if Q.level < 2 else 9):
            y = Y0 + .5 + k * (.87 if Q.level < 2 else 1.7)
            bag((s * (R + .30 + rnd.uniform(-.03, .03)), y, .36), (.80, .44, .26), math.pi / 2 + rnd.uniform(-.08, .08), 40 + k + (s > 0) * 50)
            if k % 2 and Q.level == 0:
                bag((s * (R + .26), y + .42, .58), (.76, .42, .24), math.pi / 2 + rnd.uniform(-.1, .1), 140 + k + (s > 0) * 50)
    # Back wall, with posts, a small door and an air duct.
    n = 36
    out = [arch(math.pi * i / n, 0, -.03) for i in range(n + 1)]
    prism("Back wall", [(p.x, p.z) for p in out], Y0 - .02, Y0 + .02, mats[1])
    for x in (-4.4, -2.2, 2.2, 4.4):
        h = BASE + TALL * math.sqrt((R - .1) ** 2 - x * x)
        for y in (Y0 + .10, Y0 - .08):
            box("Wall post", (x, y, (h + BASE) / 2), (.10, .10, h - BASE), look("Frame steel", (.47, .475, .48), "metal"), .012)
    for z in (2.6, 4.4):
        w = math.sqrt((R - .1) ** 2 - ((z - BASE) / TALL) ** 2)
        tube("Wall rail", (-w, Y0 - .08, z), (w, Y0 - .08, z), .035, grey(), 10)
    y = Y0 - .05
    prism("Side door frame", [(-.62, .25), (.62, .25), (.62, 2.5), (-.62, 2.5)], y - .10, y + .02, rust(), .02)
    prism("Side door", [(-.52, .32), (.52, .32), (.52, 2.4), (-.52, 2.4)], y - .14, y, white(), .02)
    for z in (.65, 1.35, 2.1):
        tube("Hinge", (.56, y - .13, z - .07), (.56, y - .13, z + .07), .025, iron(), 10)
        box("Hinge leaf", (.44, y - .145, z), (.26, .015, .07), steel(), .003)
    handle((-.40, y - .14, 1.3), (0, -1, 0), .30, (0, 0, 1), steel(), .013, .06)
    decal((0, y - .142, 1.95), (0, -1, 0), "TOOLS", .22)
    y = Y0 + .02                        # the same door from inside, with a push bar
    prism("Side door frame", [(-.62, .36), (.62, .36), (.62, 2.5), (-.62, 2.5)], y, y + .06, rust(), .012)
    prism("Side door", [(-.52, .38), (.52, .38), (.52, 2.4), (-.52, 2.4)], y, y + .085, white(), .012)
    for x in (-.36, .36):
        box("Bar end", (x, y + .11, 1.35), (.06, .06, .12), iron(), .008)
    tube("Push bar", (-.36, y + .145, 1.35), (.36, y + .145, 1.35), .018, red(), 10)
    decal((0, y + .086, 1.95), (0, 1, 0), "arrow", .26)
    decal((0, y + .086, .50), (0, 1, 0), "stripes2", .06, wide=.98)
    box("Exit lamp", (0, y + .06, 2.66), (.46, .10, .14), look("Green lamp", (.10, 1.0, .35), glow=1.4), .012)
    decal((0, -9.25, .361), (0, 0, 1), "KEEP CLEAR", .26, (0, -1, 0))
    y = Y0 - .05
    box("Door step", (0, y - .55, .27), (1.4, .75, .10), grate(), 0)
    # Power cabinet on the back wall, with its cables going in.
    cabinet((-3.3, Y0 - .42, .22), (1.0, .45, 1.5), white(), math.pi, "volts")
    cable_run([(-3.3, Y0 - .17, 1.7), (-3.3, Y0 - .17, 3.0)], 3, .020)
    box("Cable entry", (-3.3, Y0 - .12, 3.05), (.34, .20, .18), pale(), .012)
    decal((0, y - .142, .5), (0, -1, 0), "stripes2", .06, wide=.98)
    box("Door lamp", (0, y - .14, 2.68), (.40, .12, .10), lamp(), .015)
    fan((3.3, Y0 - .06, 3.4), .42, (0, -1, 0))


def front():
    """The open end: a stiff edge with padding, a rolled-up curtain, lights and bay signs."""
    n = 40 if Q.level == 0 else 20
    v, f = [], []
    for y in (Y1 + .10, Y1 + .02):
        for i in range(n + 1):
            t = math.pi * i / n
            v += [arch(t, y, .03), arch(t, y, -.52)]
    m = 2 * (n + 1)
    for i in range(n):
        a = 2 * i
        f += [(a, a + 1, a + 3, a + 2)[::-1], (m + a, m + a + 1, m + a + 3, m + a + 2), (a + 1, a + 3, m + a + 3, m + a + 1)[::-1], (a, a + 2, m + a + 2, m + a)]
    mesh("Front edge", v, [q[::-1] for q in f], [rust()], angle=30)
    sweep([arch(math.pi * i / n, Y1 + .12, .0) for i in range(n + 1)], .045, dark(), 10, False)
    sweep([arch(math.pi * i / n, Y1 + .12, -.50) for i in range(n + 1)], .03, dark(), 10, False)
    if Q.level == 0:
        for i in range(1, 60):
            bolt(arch(math.pi * i / 60, Y1 + .10, -.08), (0, 1, 0), .014)
            bolt(arch(math.pi * i / 60, Y1 + .10, -.42), (0, 1, 0), .014)
    decal(arch(math.pi / 2, Y1 + .105, -.25), (0, 1, 0), "stripes", .26, wide=2.6)
    # Curtain rolled up in straps below the crown.
    along((-3.55, Y1 - .25, 4.80), (3.55, Y1 - .25, 4.80), [(0, 0), (0, .08), (.1, .08), (.1, .17), (.14, .185)] + [(q, .185 + .012 * (i % 2)) for i, q in enumerate(np.linspace(.3, 6.8, 17))] + [(6.96, .185), (7.0, .17), (7.0, .08), (7.1, .08), (7.1, 0)], [look("Shelter cloth", (.56, .535, .475), "cloth")], 24)
    for x in (-3.2, -1.1, 1.1, 3.2):
        along((x - .035, Y1 - .25, 4.80), (x + .035, Y1 - .25, 4.80), [(0, .195), (0, .208), (.07, .208), (.07, .195)], [look("Load strap", (.55, .20, .02), "cloth")], 24)
        tube("Curtain hanger", (x, Y1 - .25, 4.95), (x, Y1 - .12, BASE + TALL * math.sqrt((R - .4) ** 2 - x * x)), .02, steel(), 8)
    for s, tag in ((1, "BAY 1"), (-1, "BAY 2")):        # seen from outside, bay 1 is on the left
        x = s * 2.35
        box("Bay sign", (x, Y1 + .20, 4.98), (1.35, .06, .56), look("Sign blue", (.02, .07, .19)), .02)
        box("Bay sign rim", (x, Y1 + .195, 4.98), (1.42, .05, .63), alu(), .01)
        decal((x, Y1 + .231, 4.98), (0, 1, 0), tag, .46)
        for q in (-.45, .45):
            tube("Sign arm", (x + q, Y1 + .19, 5.28), (x + q, Y1 + .06, 5.52), .016, steel(), 8)
    for t in (.17, .36, .64, .83):      # floodlights
        p = arch(math.pi * t, Y1 + .28, -.25)
        with Group() as g:
            box("Lamp body", (0, 0, 0), (.42, .13, .30), grey(), .02)
            for i in range(9 if Q.level == 0 else 0):
                box("Cooling fin", (-.17 + i * .0425, -.09, 0), (.008, .07, .27), grey(), 0)
            box("Lamp rim", (0, .068, 0), (.40, .03, .28), iron(), .008)
            for i in range(3):
                for j in range(2):
                    box("Lamp", (-.12 + i * .12, .085, -.06 + j * .12), (.10, .01, .10), lamp(), .004)
            for q in (-1, 1):
                box("Yoke", (q * .222, -.02, 0), (.014, .05, .22), steel(), .003)
        place(g.objs, p, 0, -.55)
        tube("Lamp arm", p + Vector((0, -.18, .02)), p + Vector((0, -.04, .02)), .022, steel(), 8)
    for s in (-1, 1):                   # padded posts at both sides of the way in
        tube("Guard post", (s * 6.0, Y1 + .55, -.3), (s * 6.0, Y1 + .55, 1.15), .09, yellow(), 18)
        for z in (.45, .80):
            along((s * 6.0, Y1 + .55, z), (s * 6.0, Y1 + .55, z + .12), [(0, .091), (.0, .094), (.12, .094), (.12, .091)], [dark()], 18)
        ball((s * 6.0, Y1 + .55, 1.15), .09, yellow(), 18, .5)


def floor():
    m = look("Floor plate", (.27, .275, .28))
    m2 = look("Floor plate 2", (.23, .235, .24))
    rnd = random.Random(9)
    box("Floor base", (0, -3, .29), (12.5, 15.1, .09), iron(), .01)
    nx, ny = 8, 10
    if Q.level == 0:
        for i in range(nx):
            for j in range(ny):
                x, y = -6.2 + (i + .5) * 1.55, Y0 + .02 + (j + .5) * 1.5
                box("Floor plate", (x, y, .345), (1.535, 1.485, .03), rnd.choice((m, m, m2)), .006)
                for a in (-.68, .68):
                    for b in (-.66, .66):
                        along((x + a, y + b, .36), (x + a, y + b, 1), [(0, .020), (.002, .019), (.002, .010), (.0004, .009), (.0004, 0)], [steel()], 8)
    else:
        box("Floor plate", (0, -3, .345), (12.4, 15, .03), m, 0)
    for x in (-3.1, 3.1):
        for s in (-1, 1):
            box("Bay line", (x + s * 2.7, -1.9, .3612), (.12, 12.3, .003), yellow(), 0)
        box("Bay line", (x, -8.05, .3612), (5.5, .12, .003), yellow(), 0)
        decal((x, 3.6, .361), (0, 0, 1), "BAY 1" if x > 0 else "BAY 2", .75, (0, -1, 0))
        for y in (-5, -1.5, 2):         # sunken tie-down points
            along((x, y, .345), (x, y, 1), [(.0, .075), (.018, .075), (.020, .060), (.004, .055), (.004, 0)], [steel()], 18)
            tube("Tie bar", (x - .055, y, .357), (x + .055, y, .357), .009, iron(), 6)
    mesh("Drain", [(-.16, -8, .3625), (.16, -8, .3625), (.16, 4.2, .3625), (-.16, 4.2, .3625)], [(0, 1, 2, 3)], [grate()])
    for s in (-1, 1):
        box("Drain edge", (s * .175, -1.9, .362), (.03, 12.2, .012), steel(), .003)
    # Ramp down to the ground.
    prism("Ramp", [(4.48, .10), (4.48, .355), (4.62, .36), (6.05, .285), (6.05, .10)], -6.0, 6.0, grey(), .01).matrix_world = Matrix.Rotation(math.pi / 2, 4, "Z")
    for i in range(12 if Q.level == 0 else 0):
        y = 4.72 + i * .108
        box("Ramp grip", (0, y, .362 - (y - 4.62) * .0524), (11.6, .022, .016), steel(), .004)
    decal((0, 4.55, .361), (0, 0, 1), "stripes2", .11, (0, -1, 0), wide=11.8, lift=.002)
    for i in range(9 if Q.level == 0 else 0):               # soil carried in on wheels
        rock((rnd.choice((-3.1, 3.1)) + rnd.choice((-1, 1)) * rnd.uniform(1.6, 2.4), rnd.uniform(-5, 4), .36), rnd.uniform(.012, .035), 300 + i)


def prints():
    """Red dust that the wheels leave on the floor, print by print and thinner further in."""
    if Q.level:
        return
    rnd = random.Random(5)
    v, f = [], []
    for x in (-3.1, 3.1):
        for a in (-1.1, 1.1):
            for i in range(66):
                y, keep = 4.40 - i * .12, 1 - (i / 66) ** 1.6
                if rnd.random() > keep:
                    continue
                w = .24 * (.45 + .55 * keep) * rnd.uniform(.8, 1.05)
                c, h = x + a + rnd.uniform(-.015, .015) + (.24 - w) * rnd.choice((-1, 0, 1)), .028 * rnd.uniform(.7, 1.3)
                b = len(v)              # a shallow V, like the treads
                v += [(c - w, y - h - .03, .3636), (c, y - h + .03, .3636), (c + w, y - h - .03, .3636), (c + w, y + h - .03, .3636), (c, y + h + .03, .3636), (c - w, y + h - .03, .3636)]
                f += [(b, b + 1, b + 4, b + 5), (b + 1, b + 2, b + 3, b + 4)]
    mesh("Dust prints", v, f, [look("Dust print", (.30, .165, .10), "soil")], smooth=False)


def crane():
    """A travelling crane: two rails under the arches, a bridge, and a hoist with its hook."""
    y, z = -5.6, 4.62
    m = yellow()
    for s in (-1, 1):
        x = s * 3.75
        box("Crane rail web", (x, -3, z), (.03, 14.6, .22), m, 0)
        for q in (-.11, .11):
            box("Crane rail flange", (x, -3, z + q), (.14, 14.6, .022), m, .003)
        for k in range(BAYS + 1):
            yy = Y0 + BAY * k
            top = BASE + TALL * math.sqrt((R - .06 - DEEP) ** 2 - 3.75 ** 2)
            box("Rail hanger", (x, yy, (z + top) / 2 + .05), (.07, .12, top - z + .02), grey(), .008)
            box("Hanger plate", (x, yy, z + .13), (.18, .20, .018), iron(), .003)
        box("End truck", (x, y, z - .02), (.20, .92, .16), grey(), .015)
        for q in (-.36, .36):
            tube("Truck wheel", (x - .12, y + q, z - .02), (x + .12, y + q, z - .02), .07, iron(), 18)
        box("Rail stop", (x, 4.2, z), (.16, .06, .26), red(), .01)
    for q in (-.10, .10):
        box("Bridge flange", (0, y, z - .22 + q * 1.3), (7.5, .17, .024), m, .003)
    box("Bridge web", (0, y, z - .22), (7.5, .03, .26), m, 0)
    decal((1.9, y + .017, z - .22), (0, 1, 0), "stripes2", .14, wide=2.0)
    decal((-1.9, y + .017, z - .22), (0, 1, 0), "stripes2", .14, wide=2.0)
    decal((0, y + .017, z - .22), (0, 1, 0), "LIFT", .17)
    if Q.level < 2:                     # the power cable hangs in loops from a wire
        tube("Loop wire", (-3.6, y + .13, z - .16), (2.2, y + .13, z - .16), .005, steel(), 5, caps=False)
        n, p = 9, []
        for i in range(n * 8 + 1):
            t = i / 8
            p.append((-3.55 + t * .62, y + .13, z - .175 - .30 * math.sin(math.pi * (t % 1)) ** .7))
        sweep(p, .012, dark(), 6)
        for i in range(n + 1):
            box("Loop slider", (-3.55 + i * .62, y + .13, z - .165), (.05, .035, .035), iron(), 0)
    x = 2.4
    with Group() as h:
        for q in (-1, 1):
            box("Trolley plate", (0, q * .13, .02), (.42, .02, .34), iron(), .006)
            for e in (-.13, .13):
                tube("Trolley wheel", (e, q * .035, .10), (e, q * .12, .10), .045, steel(), 16)
        along((-.42, 0, -.28), (.42, 0, -.28), [(0, 0), (0, .10), (.03, .125), (.22, .125), (.23, .15), (.56, .15), (.57, .125), (.80, .125), (.84, .09), (.84, 0)], [rust()], 26)
        for i in range(7 if Q.level == 0 else 0):
            along((-.36 + i * .022, 0, -.28), (0, 0, -.28), [(0, .125), (0, .140), (.008, .140), (.008, .125)], [iron()], 26)
        decal((.0, .152, -.28), (0, 1, 0), "code2", .13)
        n = 34 if Q.level == 0 else 0
        for i in range(n):              # chain, link by link
            c = Vector((.0, 0, -.45 - i * .036))
            d = Vector((1, 0, 0)) if i % 2 else Vector((0, 1, 0))
            sweep([c + d * .013 * math.cos(TAU * j / 8) + Vector((0, 0, .025 * math.sin(TAU * j / 8))) for j in range(9)], .0045, steel(), 5, False)
        if not n:
            tube("Chain", (0, 0, -.4), (0, 0, -1.7), .014, steel(), 5)
        box("Hook block", (0, 0, -1.76), (.12, .10, .20), yellow(), .02)
        tube("Hook pin", (-.075, 0, -1.74), (.075, 0, -1.74), .025, steel(), 12)
        sweep([(0, 0, -1.86), (0, 0, -1.93)] + [(.06 - .068 * math.cos(a), 0, -1.99 - .072 * math.sin(a)) for a in np.linspace(.0, 3.6, 14)], [.018, .02, .022, .024, .026, .026, .026, .025, .024, .022, .02, .018, .015, .012, .009, .007], iron(), 10)
        # Hand control on its own cable.
        sweep(curve((-.36, .05, -.36), (-.38, .1, -.9), (-.44, .1, -1.6), (-.44, .1, -2.0), 14), .011, dark(), 7)
        box("Control", (-.44, .1, -2.14), (.085, .06, .30), yellow(), .015)
        for i in range(5):
            tube("Button", (-.44, .128, -2.04 - i * .05), (-.44, .140, -2.04 - i * .05), .014, (red(), dark(), dark(), dark(), dark())[i], 10)
    place(h.objs, (x, y, z - .30))


def bench(x, kind):
    """A work bench with drawers, a vice, a lamp, bins, and a wall of tools behind it."""
    y, top = -9.45, 1.22
    a, g = alu(), grey()
    paint = (blue(), rust())[kind]
    with Group() as every:
        box("Bench top", (0, 0, top), (3.3, 1.0, .07), look("Bench top", (.33, .30, .26)), .012)
        box("Bench edge", (0, .505, top), (3.32, .025, .09), steel(), .005)
        for sx in (-1.55, 1.55):
            for sy in (-.42, .42):
                box("Bench leg", (sx, sy, .77), (.08, .08, .84), g, .008)
                box("Bench foot", (sx, sy, .37), (.15, .15, .02), iron(), .003)
        box("Bench shelf", (0, 0, .52), (3.1, .84, .03), g, .004)
        for cx, rows in ((-.95, 5), (.95, 4)):
            box("Drawer case", (cx, .02, .80), (1.05, .86, .70), paint, .014)
            for i in range(rows):
                h = .66 / rows
                z = .47 + (i + .5) * h
                box("Drawer", (cx, .457, z), (.99, .02, h - .018), paint, .005)
                tube("Drawer grip", (cx - .30, .485, z + h * .22), (cx + .30, .485, z + h * .22), .008, steel(), 7)
                if Q.level == 0:
                    for q in (-.30, .30):
                        tube("Grip end", (cx + q, .46, z + h * .22), (cx + q, .487, z + h * .22), .007, steel(), 6)
                    box("Drawer tag", (cx, .469, z - h * .15), (.12, .004, .035), white(), .001)
        crate((0, .05, .535), (.62, .62, .42), sand(), 0, "PARTS")
        # Vice
        v = Vector((-1.25, .33, top + .035))
        along(v, v + Vector((0, 0, 1)), [(0, .10), (.02, .10), (.03, .075), (.06, .07), (.07, 0)], [iron()], 20)
        box("Vice body", v + Vector((0, -.02, .12)), (.13, .24, .11), blue(), .015)
        for q in (.04, .17):
            box("Vice jaw", v + Vector((0, q, .175)), (.19, .035, .07), iron(), .006)
        tube("Vice screw", v + Vector((0, .1, .11)), v + Vector((0, .33, .11)), .015, steel(), 10)
        tube("Vice handle", v + Vector((-.11, .31, .11)), v + Vector((.11, .31, .11)), .008, steel(), 8)
        # Tool wall
        box("Tool board", (0, -.60, 2.55), (3.2, .04, 1.55), look("Tool board", (.17, .18, .19)), .008)
        for z in (1.77, 3.33):
            box("Board rail", (0, -.575, z), (3.26, .07, .05), a, .006)
        for q in (-1.61, 1.61):
            box("Board rail", (q, -.575, 2.55), (.05, .07, 1.6), a, .006)
        f = -.565
        rnd = random.Random(kind + 4)
        for i in range(9):              # spanners in order of size
            s, px = .20 + i * .022, -1.42 + i * .115
            pz = 3.18 - s / 2
            box("Spanner", (px, f, pz), (.018 + i * .0012, .009, s), steel(), .002)
            for e in (-1, 1):
                along((px, f - .006, pz + e * s / 2), (px, f + 1, pz + e * s / 2), [(0, .006), (0, .021 + i * .0014), (.012, .021 + i * .0014), (.012, .009)], [steel()], 10)
        for i in range(6):              # screwdrivers
            px = .02 + i * .10
            tube("Driver", (px, f + .01, 2.80), (px, f + .01, 3.0), .005, steel(), 6)
            along((px, f + .01, 3.0), (px, f + .01, 4), [(0, .010), (.02, .017), (.10, .019), (.12, .012), (.12, 0)], [(red(), yellow(), blue())[i % 3]], 10)
        for i in range(3):              # hammers
            px = .78 + i * .24
            tube("Hammer handle", (px, f + .015, 2.66), (px, f + .015, 3.08), .013, (yellow(), dark(), rust())[i], 8)
            along((px - .075, f + .015, 3.10), (px + .075, f + .015, 3.10), [(0, 0), (0, .026), (.045, .028), (.055, .018), (.12, .018), (.15, .006), (.15, 0)], [iron()], 12)
        for i in range(2):              # power drills
            px, pz = -1.25 + i * .42, 2.38
            along((px - .10, f + .05, pz), (px + 1, f + .05, pz), [(0, 0), (0, .036), (.13, .038), (.15, .030), (.19, .022), (.21, .010), (.27, .006), (.27, 0)], [(yellow(), rust())[i], iron()], 14, lambda k, j: 1 if k >= 4 else 0)
            box("Drill grip", (px - .06, f + .05, pz - .10), (.045, .04, .15), dark(), .012)
            box("Drill battery", (px - .05, f + .05, pz - .19), (.10, .065, .055), dark(), .010)
        sweep([(-.32 + .13 * math.cos(t) * (1 - t * .006), f + .03 + t * .0018, 2.32 + .13 * math.sin(t) * (1 - t * .006)) for t in np.linspace(0, TAU * 5, 90 if Q.level == 0 else 30)], .011, look("Orange cable", (.55, .16, .02), "rubber"), 6)
        for r_ in range(2):             # bins for small parts
            for i in range(7):
                px = .12 + i * .205
                c = (red(), blue(), yellow(), green())[rnd.randrange(4)]
                with Group() as b:
                    mesh("Bin", [(-.09, 0, 0), (.09, 0, 0), (.09, .20, 0), (-.09, .20, 0), (-.09, 0, .14), (.09, 0, .14), (.09, .20, .07), (-.09, .20, .07)], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], [c], smooth=False)
                    mesh("Bin inside", [(-.082, .008, .05), (.082, .008, .05), (.082, .19, .05), (-.082, .19, .05)], [(0, 1, 2, 3)], [steel() if rnd.random() < .6 else iron()], smooth=False)
                place(b.objs, (px, f + .0, 2.36 - r_ * .24))
        if kind == 1:                   # a computer for fault finding
            box("Monitor", (.45, -.22, 1.62), (.78, .04, .50), dark(), .012)
            decal((.45, -.199, 1.62), (0, 1, 0), "screen3", .44, mat=screen())
            box("Monitor stand", (.45, -.25, 1.33), (.08, .05, .22), iron(), .008)
            box("Monitor foot", (.45, -.22, 1.262), (.32, .20, .014), iron(), .004)
            box("Keyboard", (.45, .12, 1.268), (.46, .16, .022), dark(), .005)
            for r_ in range(4 if Q.level == 0 else 0):
                for i in range(13):
                    box("Key", (.45 - .204 + i * .034, .068 + r_ * .034, 1.282), (.027, .027, .008), g, .002)
        else:                           # a motor being repaired
            along((.35, 0, 1.40), (.85, 0, 1.40), [(0, 0), (0, .10), (.03, .14), (.30, .14), (.31, .12), (.36, .12), (.37, .05), (.50, .05), (.50, 0)], [iron(), alu()], 26, lambda k, j: 1 if k > 3 else 0)
            for i in range(9 if Q.level == 0 else 0):
                along((.39 + i * .03, 0, 1.40), (1, 0, 1.40), [(0, .14), (0, .16), (.008, .16), (.008, .14)], [iron()], 26)
            for q in (.42, .62):
                box("Motor cradle", (q, 0, 1.28), (.04, .26, .06), yellow(), .008)
            for i in range(5):
                bolt((-.3 + i * .09, .28 + .04 * (i % 2), 1.256), (0, 0, 1), .022)
        # Lamp on a bending arm
        p = [Vector((1.45, -.35, top + .03)), Vector((1.45, -.35, top + .45)), Vector((1.15, -.05, top + .72))]
        tube("Lamp clamp", p[0], p[0] + Vector((0, 0, .06)), .04, iron(), 14)
        for u, v_ in zip(p, p[1:]):
            tube("Lamp arm", u, v_, .012, a, 8)
            ball(v_, .022, iron(), 10)
        along(p[2] + Vector((-.02, .02, .04)), p[2] + Vector((-.05, .05, -1)), [(0, .02), (.03, .035), (.11, .085), (.112, .08), (.08, .06)], [red()], 20)
        along(p[2] + Vector((-.02, .02, -.045)), p[2] + Vector((-.05, .05, -1)), [(0, .055), (.01, 0)], [lamp()], 16)
        box("Strip lamp", (0, -.50, 3.46), (2.6, .12, .06), a, .008)
        box("Lamp", (0, -.50, 3.424), (2.5, .08, .014), lamp(), .003)
    place(every.objs, (x, y, 0))


def dock(s, y):
    """A stand where a robot parks and charges: foot plate with prints, back post, padded clamps and a plug on an arm."""
    w, g = white(), grey()
    with Group() as k:
        box("Dock floor", (0, .10, .41), (.86, .86, .10), g, .02)
        decal((0, .53, .41), (0, 1, 0), "stripes2", .05, wide=.8)
        for q in (-.13, .13):
            box("Foot mark", (q, .12, .4615), (.12, .30, .004), yellow(), .001)
        prism("Dock post", [(-.26, .46), (.26, .46), (.26, 1.75), (.18, 1.98), (-.18, 1.98), (-.26, 1.75)], -.30, -.16, w, .025)
        prism("Dock channel", [(-.09, .50), (.09, .50), (.09, 1.86), (-.09, 1.86)], -.17, -.15, dark(), .004)
        for z in (.95, 1.42):
            box("Dock pad", (0, -.115, z), (.30, .07, .11), rubber(), .02)
            for q in (-1, 1):
                sweep(rounded([(q * .15, -.12, z), (q * .27, -.10, z), (q * .27, .06, z)], .06), .018, steel(), 9)
                ball((q * .27, .06, z), .03, rubber(), 12)
        box("Dock light", (0, -.15, 1.90), (.30, .015, .035), led(), .004)
        decal((0, -.158, 1.68), (0, 1, 0), "robot", .15)
        decal((.17, -.158, 1.20), (0, 1, 0), "volts", .09)
        decal((-.17, -.157, 1.20), (0, 1, 0), "code4", .10)
        box("Charge box", (.42, -.24, 1.16), (.22, .20, .52), g, .02)
        decal((.42, -.138, 1.26), (0, 1, 0), "screen1", .11, mat=screen())
        sweep(curve((.42, -.14, .98), (.48, .15, .85), (.30, .20, .62), (.18, .04, .98), 18), .014, rubber(), 8)
        along((.18, .04, .98), (.12, -.04, 1.06), [(0, .016), (.02, .026), (.08, .026), (.09, .018), (.12, .018), (.12, 0)], [yellow()], 12)
        for q in (-.36, .36):
            for e in (-.24, .44):
                bolt((q, e, .46), (0, 0, 1), .014)
        cable_run([(.42, -.30, .92), (.42, -.33, .44), (.42, -.42, .40)], 2, .012)
    place(k.objs, (s * 5.35, y, 0), s * math.pi / 2)


def charger(x, y):
    """A rover charger: a cabinet on a plinth, a heavy plug in its holster, and a cable on a spring arm."""
    s = -1 if x > 0 else 1             # it faces the parking place
    w, g = white(), grey()
    with Group() as k:
        box("Charger plinth", (0, 0, .30), (.86, .72, .16), look("Fired soil", (.36, .17, .115), "sinter"), .025)
        prism("Charger", [(-.34, .38), (.34, .38), (.34, 2.0), (.24, 2.18), (-.24, 2.18), (-.34, 2.0)], -.24, .24, w, .035)
        prism("Charger band", [(-.35, .62), (.35, .62), (.35, .74), (-.35, .74)], -.25, .25, rust(), .01)
        box("Charger front", (0, .245, 1.62), (.54, .03, .62), dark(), .02)
        decal((0, .262, 1.74), (0, 1, 0), "screen1", .28, mat=screen())
        for i in range(3):
            tube("Button", (-.14 + i * .14, .25, 1.44), (-.14 + i * .14, .275, 1.44), .024, (green(), yellow(), red())[i], 14)
        decal((-.20, .243, .95), (0, 1, 0), "volts", .17)
        decal((.18, .243, 1.20), (0, 1, 0), "plate1", .085)
        louvre((0, -.245, 1.5), (.46, .50), 9, (0, -1, 0), g)
        for q in (-1, 1):
            louvre((q * .345, 0, 1.0), (.30, .36), 7, (q, 0, 0), g)
        along((.16, .24, .98), (.16, 1, .98), [(0, .085), (.04, .085), (.06, .075), (.06, .055), (.02, .05), (.02, 0)], [iron()], 20)
        along((.16, .27, .98), (.16, .56, .93), [(0, .045), (.07, .045), (.075, .058), (.12, .058), (.13, .040), (.24, .034), (.26, .024), (.26, 0)], [yellow(), dark()], 18, lambda a, b: 1 if a < 1 else 0)
        sweep(curve((.16, .53, .935), (.18, .82, .85), (.20, .66, .30), (.05, .50, .36), 14) + curve((.05, .50, .36), (-.12, .34, .44), (-.42, .40, .5), (-.46, .10, .9), 14)[1:], .026, rubber(), 10)
        sweep(rounded([(-.46, .10, .9), (-.46, .05, 1.6), (-.46, .0, 2.05), (-.30, 0, 2.05)], .2), .024, rubber(), 10)
        tube("Cable arm", (-.32, 0, 2.05), (-.56, 0, 2.05), .03, steel(), 12)
        box("Charger lamp", (0, .20, 2.205), (.36, .05, .03), led(), .008)
        for a in (-.36, .36):
            for b in (-.28, .28):
                bolt((a, b, .38), (0, 0, 1), .018)
    place(k.objs, (x, y, 0), s * -math.pi / 2)
    for q in (-.75, .75):               # posts that keep wheels away
        a, b = x + s * .75, y + q
        tube("Guard post", (a, b, -.4), (a, b, 1.0), .055, yellow(), 16)
        along((a, b, .62), (a, b, .74), [(0, .056), (0, .058), (.12, .058), (.12, .056)], [dark()], 16)
        ball((a, b, 1.0), .055, yellow(), 14, .5)


def shelves(x, seed):
    """Open shelves beside the back door, with boxes, cans, coils and rolls of cloth."""
    rnd = random.Random(seed + 8)
    w, d, y = 1.02, .50, Y0 + .42
    for a in (-1, 1):
        for b in (-1, 1):
            box("Shelf post", (x + a * w / 2, y + b * d / 2, 1.56), (.045, .045, 2.4), blue(), 0)
            box("Shelf foot", (x + a * w / 2, y + b * d / 2, .366), (.10, .10, .012), iron(), 0)
    for a in (-1, 1):
        for z in (.7, 1.5, 2.3):
            tube("Shelf brace", (x + a * w / 2, y - d / 2, z - .25), (x + a * w / 2, y + d / 2, z + .25), .008, steel(), 5, caps=False)
    paints = (red, blue, yellow, white, sand, green)
    for k, z in enumerate((.50, .98, 1.46, 1.94, 2.42)):
        box("Shelf", (x, y, z), (w, d, .03), rust(), .003)
        z += .015
        what = (k + (seed > 0) * 2) % 5
        if what == 0:                   # drums of grease
            for i in range(4):
                lathe("Can", [(.09, 0), (.098, .005), (.098, .02), (.092, .025), (.092, .24), (.098, .245), (.098, .26), (.085, .262), (.084, .25), (.001, .25)], [paints[rnd.randrange(6)]()], 18).location = (x - .36 + i * .24, y + rnd.uniform(-.06, .08), z)
        elif what == 1:                 # plastic boxes with lids
            for i in range(3):
                c, h = paints[rnd.randrange(6)](), rnd.uniform(.20, .30)
                box("Store box", (x - .33 + i * .33, y + .02, z + h / 2), (.29, .40, h), c, .012)
                box("Store lid", (x - .33 + i * .33, y + .02, z + h), (.31, .42, .025), dark(), .006)
                box("Box tag", (x - .33 + i * .33, y + .222, z + h * .55), (.12, .004, .06), white(), 0)
        elif what == 2:                 # coils of cable and hose, standing up
            for i in range(4):
                c, m = Vector((x - .36 + i * .235, y + .03, z + .17)), (look("Orange cable", (.55, .16, .02), "rubber"), rubber(), blue(), rubber())[i]
                for j in range(4 if Q.level == 0 else 1):
                    q = .15 if Q.level else rnd.uniform(.138, .152)
                    sweep([c + Vector((-.045 + j * .03, q * math.cos(TAU * u / 16), q * math.sin(TAU * u / 16))) for u in range(17)], .015 if Q.level == 0 else .04, m, 6, False)
        elif what == 3:                 # filters
            for i in range(3):
                lathe("Filter", [(.001, 0), (.13, 0), (.13, .03), (.115, .032)] + [(.115, .032), (.115, .25)] + [(.13, .252), (.13, .28), (.05, .282), (.001, .282)], [white(), alu()], 24, lambda a, c: 0 if 3 <= a // 24 <= 5 else 1).location = (x - .33 + i * .33, y, z)
        else:                           # rolls of shelter cloth for patches
            for i, (a, b) in enumerate(((-.12, .10), (.12, .10), (0, .30))):
                along((x - .46, y + a, z + b), (x + .46, y + a, z + b), [(0, .035), (.0, .10), (.92, .10), (.92, .035)], [look("Shelter cloth", (.56, .535, .475), "cloth") if i != 1 else rust()], 18)


def services():
    """Compressed air and power along both sides, coiled air hoses, rolling steps and a trolley jack."""
    for s in (-1, 1):
        t = math.pi * (.13 if s > 0 else .87)
        tube("Air pipe", arch(t, Y0 + .3, -.468), arch(t, Y1 - .5, -.468), .022, blue(), 10)
        for k in range(BAYS + 1):
            c = arch(t, Y0 + BAY * k, -.46)
            if 0 < k < BAYS:
                box("Pipe clip", c, (.07, .035, .07), steel(), .004)
        top = arch(t, 1.82, -.468)
        tube("Air drop", top, (top.x, 1.82, 1.70), .014, steel(), 8)
        ball(top, .034, brass(), 10)
        t2 = math.pi * (.165 if s > 0 else .835)
        cable_run([arch(t2, Y0 + .3, -.47), arch(t2, Y1 - .5, -.47)], 3, .014)
        c = arch(t, -2.35, -.468)       # coiled hose with an air gun
        ball(c, .034, brass(), 10)
        tube("Air tap", c, c - Vector((0, 0, .16)), .013, brass(), 8)
        n = 11
        k = n * 9 if Q.level == 0 else n * 5
        if Q.level < 2:
            sweep([c + Vector((.055 * math.cos(TAU * i * n / k), .055 * math.sin(TAU * i * n / k), -.18 - .62 * (i / k) ** 1.25)) for i in range(k + 1)], .008, yellow(), 5)
        e = c + Vector((.055, 0, -.80))
        tube("Air gun", e, e - Vector((0, 0, .14)), .016, dark(), 8)
        tube("Air gun tip", e - Vector((0, 0, .03)), e - Vector((s * .13, 0, .015)), .009, brass(), 7)
    with Group() as g:                  # rolling steps
        stairs((0, 0, .12), (1.25, 1.15), .72, 0, 5)
        walkway((0, 1.55, 1.38), (.76, .80), 0, "ew")
        railing([(-.38, 1.95, 1.40), (.38, 1.95, 1.40)])
        for sx in (-1, 1):
            for y in (1.20, 1.90):
                tube("Step leg", (sx * .36, y, .12), (sx * .36, y, 1.34), .024, yellow(), 8)
                tube("Castor", (sx * .36 - .022, y, .075), (sx * .36 + .022, y, .075), .075, dark(), 16)
                box("Castor fork", (sx * .36, y, .14), (.07, .07, .05), steel(), 0)
            tube("Step brace", (sx * .36, 1.20, .30), (sx * .36, 1.90, 1.20), .014, yellow(), 7)
            box("Step frame", (sx * .36, .98, .13), (.05, 1.90, .05), yellow(), .006)
        for y in (.05, 1.90):
            box("Step frame", (0, y, .13), (.72, .05, .05), yellow(), .006)
    place(g.objs, (0, -3.3, .36))
    with Group() as g:                  # trolley jack
        for sx in (-.13, .13):
            prism("Jack side", [(-.42, .05), (.30, .05), (.36, .12), (.30, .17), (-.20, .21), (-.42, .17)], sx - .012, sx + .012, red(), .003).matrix_world = Matrix.Rotation(math.pi / 2, 4, "Z")
            for y, q in ((-.36, .055), (.30, .075)):
                tube("Jack wheel", (sx * 1.15 - .022, y, q), (sx * 1.15 + .022, y, q), q, iron(), 14)
        tube("Jack axle", (-.16, .30, .075), (.16, .30, .075), .016, steel(), 8)
        tube("Jack axle", (-.16, -.36, .055), (.16, -.36, .055), .014, steel(), 8)
        along((0, -.34, .13), (0, .0, .13), [(0, 0), (0, .05), (.22, .05), (.23, .025), (.40, .025), (.40, 0)], [red(), steel()], 14, lambda a, b: 1 if a > 2 else 0)
        for sx in (-.05, .05):
            tube("Jack arm", (sx, -.28, .12), (sx, .30, .30), .018, red(), 8)
        along((0, .30, .28), (0, .30, 1), [(0, .03), (.03, .03), (.04, .065), (.06, .065), (.06, 0)], [steel()], 16)
        tube("Jack handle", (0, -.40, .16), (0, -1.05, 1.02), .015, steel(), 8)
        tube("Jack grip", (0, -.96, .90), (0, -1.05, 1.02), .021, rubber(), 10)
    place(g.objs, (-2.9, -2.7, .36), .5)


def inside():
    bench(-3.55, 0)
    bench(3.55, 1)
    for s in (-1, 1):
        shelves(s * 1.25, s)
    services()
    for s in (-1, 1):
        for y in (-6.55, -5.45, -3.6):
            dock(s, y)
    for y in (-9, -6, -3, 0, 3):        # lamps under the arches
        for x in (-1.7, 1.7):
            z = 5.42
            box("Lamp tray", (x, y, z), (1.9, .26, .07), white(), .012)
            box("Lamp", (x, y, z - .038), (1.8, .18, .012), lamp(), .003)
            for q in (-.7, .7):
                tube("Lamp wire", (x + q, y, z + .03), (x + q, y, BASE + TALL * math.sqrt((R - .13) ** 2 - (x + q) ** 2)), .006, steel(), 5)
    tube("Cable pipe", (0, Y0 + .2, 5.75), (0, Y1 - .3, 5.75), .03, steel(), 10)
    # A spare wheel on its trolley in bay 2, and a jack beside it.
    with Group() as t:
        with Group() as q:
            wheel()
        place(q.objs, (0, 0, 1.10), .0)
        for x in (-.32, .32):
            box("Trolley rail", (x, 0, .17), (.07, 1.3, .07), yellow(), .01)
            for y in (-.42, .42):
                tube("Trolley roller", (x * 1.25, y, .30), (x * .3, y, .30), .05, rubber(), 14)
                box("Roller stand", (x, y, .24), (.06, .10, .14), iron(), .008)
            for y in (-.6, .6):
                tube("Castor", (x - .025, y, .065), (x + .025, y, .065), .065, dark(), 16)
                box("Castor fork", (x, y, .11), (.08, .07, .06), steel(), .008)
        for y in (-.6, .6):
            box("Trolley bar", (0, y, .17), (.70, .06, .06), yellow(), .01)
        sweep(rounded([(-.32, .62, .18), (-.32, .80, 1.05), (.32, .80, 1.05), (.32, .62, .18)], .12), .02, yellow(), 9)
    place(t.objs, (-4.9, -.9, .36), .35)
    for x, y in ((-2.2, -4.2), (-3.9, -5.6)):       # axle stands
        for i in range(3):
            a = TAU * i / 3
            tube("Stand leg", (x + .28 * math.cos(a), y + .28 * math.sin(a), .37), (x, y, .82), .022, red(), 9)
            along((x + .28 * math.cos(a), y + .28 * math.sin(a), .36), (x + .28 * math.cos(a), y + .28 * math.sin(a), 1), [(0, .055), (.012, .055), (.014, 0)], [red()], 12)
        tube("Stand post", (x, y, .60), (x, y, 1.12), .032, steel(), 12)
        box("Stand head", (x, y, 1.14), (.20, .12, .04), steel(), .008)
        for q in (-.085, .085):
            box("Stand lip", (x + q, y, 1.175), (.025, .12, .05), steel(), .005)
    # Tool chest on wheels
    with Group() as c:
        box("Chest", (0, 0, .62), (1.0, .52, .86), rust(), .02)
        for i in range(6):
            z = .27 + i * .135
            box("Drawer", (0, .265, z), (.92, .02, .118), rust(), .005)
            tube("Drawer grip", (-.36, .285, z + .035), (.36, .285, z + .035), .007, steel(), 7)
        box("Chest mat", (0, 0, 1.056), (.94, .46, .012), rubber(), .003)
        for x in (-.4, .4):
            for y in (-.18, .18):
                tube("Castor", (x - .025, y, .07), (x + .025, y, .07), .07, dark(), 16)
                box("Castor fork", (x, y, .145), (.08, .08, .08), steel(), .008)
        handle((.51, 0, .85), (1, 0, 0), .4, (0, 1, 0), steel(), .013, .07)
        for i in range(4):
            tube("Socket", (-.3 + i * .08, .05, 1.062), (-.3 + i * .08, .05, 1.10 + i * .008), .018 + i * .003, steel(), 12)
        box("Tablet", (.22, .0, 1.075), (.30, .20, .014), dark(), .005)
        decal((.22, 0, 1.083), (0, 0, 1), "screen2", .17, (0, 1, 0), mat=screen())
    place(c.objs, (.95, -4.2, .36), -.5)
    crate((-1.45, -7.3, .36), (.95, .7, .6), blue(), .1, "PARTS")
    crate((-1.40, -7.3, .97), (.6, .45, .38), sand(), -.12, "TOOLS")
    # Hose reel and extinguishers on the side frames.
    for s in (-1, 1):
        for y in (1.5,):
            c = Vector((s * 5.62, y + .32, 1.45))
            along(c - Vector((.09, 0, 0)), c + Vector((.09, 0, 0)), [(0, 0), (0, .27), (.012, .27), (.014, .12), (.166, .12), (.168, .27), (.18, .27), (.18, 0)], [red()], 28)
            for i in range(6 if Q.level == 0 else 1):
                r_ = .145 + (i // 3) * .035
                along(c + Vector((-.065 + (i % 3) * .042, 0, 0)), c + Vector((1, 0, 0)), [(0, r_), (.004, r_ + .032), (.034, r_ + .032), (.038, r_)], [rubber()], 26)
            sweep(curve(c + Vector((-s * .02, .0, -.17)), c + Vector((-s * .05, .1, -.6)), c + Vector((-s * .3, .3, -1.0)), c + Vector((-s * .5, .1, -1.07)), 14), .016, rubber(), 8)
            box("Reel bracket", (c.x + s * .13, c.y, .91), (.08, .14, 1.10), grey(), .01)
            box("Reel foot", (c.x + s * .06, c.y, .37), (.36, .36, .02), iron(), .003)
        e = Vector((s * 5.70, -1.12, .361))
        lathe("Extinguisher", [(.07, 0), (.085, .02), (.085, .42), (.06, .50), (.025, .53), (.022, .56), (.001, .56)], [red()], 20).location = e
        box("Extinguisher grip", e + Vector((-s * .03, 0, .60)), (.14, .03, .04), dark(), .008)
        decal(e + Vector((-s * .088, 0, .28)), (-s, 0, 0), "fire", .11)


def outside():
    for x in (-8.4, 8.4):
        for y in (6.2, 9.4):
            charger(x, y)
        cable_run([(x * 1.045, 9.0, .275), (x * 1.045, 6.6, .275)], 3, .022)
        light_mast((x * 1.24, 11.4, .22), 5.6, (-x, -8))
        for i in range(2):              # stop blocks
            box("Wheel stop", (x * .56, 6.2 + i * 3.2, .32), (.22, 1.6, .14), yellow(), .03)
            for q in (-.6, .6):
                bolt((x * .56, 6.2 + i * 3.2 + q, .39), (0, 0, 1), .022)
    crate((-9.2, 1.7, .25), (1.4, 1.1, 1), blue(), .15, "PARTS")
    crate((-9.25, 1.7, 1.26), (1.0, .85, .66), sand(), -.1, "TOOLS")
    crate((-9.4, 3.3, .25), (1.0, .8, .7), white(), -.3, "MEDICAL")
    # Spare rover wheels lying on a pallet.
    with Group() as q:
        wheel()
    for i in range(6):
        box("Pallet board", (9.3, .55 + i * .34, .40), (1.9, .26, .03), alu(), .004)
    for x in (-.8, 0, .8):
        box("Pallet runner", (9.3 + x, 1.4, .32), (.12, 1.95, .12), grey(), .008)
    lay = [Matrix.Translation((9.3, 1.4, .79 + i * .74)) @ Matrix.Rotation(.4 + i * 2.1, 4, "Z") @ Matrix.Rotation(-math.pi / 2, 4, "Y") for i in range(2)]
    copies(q.objs, lay[1:])
    move(q.objs, lay[0])
    for a in (-1, 1):
        p = [(9.3 + a * .34, .50, .42), (9.3 + a * .34, .50, 1.93), (9.3 + a * .34, 2.30, 1.93), (9.3 + a * .34, 2.30, .42)]
        v = [t for u in p for t in ((u[0] - .025, *u[1:]), (u[0] + .025, *u[1:]))]
        mesh("Load strap", v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(3)] + [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(3)], [look("Load strap", (.55, .20, .02), "cloth")], smooth=False)
    # Heater and air cleaner beside the shelter, with fat hoses through the cloth.
    with Group() as h:
        box("Heater skid", (0, 0, .34), (1.5, 2.7, .14), iron(), .015)
        box("Heater", (0, -.3, 1.12), (1.25, 1.9, 1.42), sand(), .04)
        box("Heater lid", (0, -.3, 1.86), (1.32, 1.98, .05), pale(), .012)
        fan((0, -.75, 1.90), .38)
        fan((0, .16, 1.90), .38)
        louvre((-.63, -.3, 1.2), (1.3, .7), 10, (-1, 0, 0), grey())
        decal((-.63, .45, 1.62), (-1, 0, 0), "hot", .20)
        decal((-.63, -1.0, 1.62), (-1, 0, 0), "danger", .18)
        cabinet((0, 1.0, .40), (.9, .5, 1.1), white(), 0, "volts")
        for y in (-.85, .2):
            c = [(.62, y, 1.25), (.95, y, 1.25), (1.25, y + .05, 1.62), (2.0, y + .1, 1.72)]
            along((1.52, y + .1, 1.71), (1.80, y + .1, 1.73), [(0, .20), (0, .30), (.03, .31), (.25, .31), (.28, .30), (.28, .20)], [rust()], 24)
            along((1.99, y + .1, 1.72), (2.06, y + .1, 1.72), [(0, .20), (0, .225), (.05, .225), (.05, .19), (.03, .18), (.03, 0)], [steel(), dark()], 24, lambda a, b: 1 if a == 4 else 0)
            sweep(curve(*c, 34 if Q.level == 0 else 10), .19, cloth(), 20, True, .016)
            along((.60, y, 1.25), (1, y, 1.25), [(0, .25), (.02, .25), (.03, .21), (.10, .21), (.10, .19)], [steel()], 24)
    place(h.objs, (-8.0, -5.4, 0))
    bottles((8.35, -5.2, .25), 5, -math.pi / 2, blue(), "oxygen")
    bottles((8.35, -7.2, .25), 4, -math.pi / 2, None, "gas")


def garage():
    lean()
    mound(24, 26, .25, 20, tracks=((-3.1, 4, -3.1, 13), (3.1, 4, 3.1, 13), (-6, 7.5, -3.1, 12), (6, 7.5, 3.1, 12)))
    frames()
    cloth_cover()
    floor()
    prints()
    front()
    crane()
    inside()
    outside()
    trim()
