"""Greenhouse: three clear tunnels with about 285 m² of beds, joined by a work room. Our own design.

From photos of research greenhouses for the Moon and Antarctica: rows of plants in white trays, bars of pink and
white lights, water lines and hoses, strings for tall plants, a cloth air duct, and hoops under a double cover.
"""
from kit import *
from objects.shared import airlock, bottles, saddle

VIEWS = [("whole", (0, 0, 2), (.4, 1, .5), 58), ("tunnel", (0, -2, 1.8), (1, .15, .5), 13), ("inside", (0, 1.5, 1.6), (.02, 1, .12), 4.5), ("back", (0, -12, 1.5), (-.35, -1, .35), 20), ("front", (4, 13, 2), (.3, 1, .22), 14)]
BUTTON = ("", (0, 0, 1), (.45, 1, .55), 60)
R, Y0, Y1, BASE = 3.6, -15, 7.5, .35


def tunnel(cx, crop, rnd):
    n = 24 if Q.level == 0 else 14 if Q.level == 1 else 8
    arc = [(R * math.cos(math.pi * i / n), BASE + R * math.sin(math.pi * i / n)) for i in range(n + 1)]
    bays = 9
    step = (Y1 - Y0) / bays
    clear = look("Cover", (.80, .82, .82), "film")
    m = 4 if Q.level == 0 else 2 if Q.level == 1 else 1
    # The clear cover is pulled tight over the hoops and puffs out between them.
    v, f, uv = [], [], []
    for k in range(bays * m + 1):
        puff = .07 * math.sin(math.pi * (k % m) / m) if m > 1 else 0
        for x, z in arc:
            v.append((cx + x * (1 + puff / R), Y0 + step * k / m, BASE + (z - BASE) * (1 + puff / R)))
    w = n + 1
    for k in range(bays * m):
        for i in range(n):
            f.append((k * w + i, k * w + i + 1, (k + 1) * w + i + 1, (k + 1) * w + i)[::-1])
            c = [(i * .47, k * step / m), (i * .47 + .47, k * step / m), (i * .47 + .47, (k + 1) * step / m), (i * .47, (k + 1) * step / m)]
            uv.append(c[::-1])
    mesh("Cover", v, f, [clear], angle=80, uv=uv)
    ends = look("End wall", (.62, .61, .58), "quilt")
    for y, flip in ((Y0, 0), (Y1, 1)):
        q = tuple(range(n + 1))
        mesh("End wall", [(cx + x, y, z) for x, z in arc], [q[::-1] if flip else q], [ends], smooth=False)
        mesh("End wall", [(cx + x, y + (.04 if not flip else -.04), z) for x, z in arc], [q if flip else q[::-1]], [white()], smooth=False)
    for k in range(bays + 1):           # hoops: a pair of tubes with spacers at both ends of the tunnel
        y = Y0 + step * k
        r = .06 if k in (0, bays) else .042
        sweep([(cx + x * .985, y, BASE + (z - BASE) * .985) for x, z in arc], r, alu(), 8)
        if Q.level == 0:
            sweep([(cx + x * .93, y, BASE + (z - BASE) * .93) for x, z in arc[2:-2]], .02, alu(), 5)
            for i in range(3, n - 2, 3):
                x, z = arc[i]
                tube("Spacer", (cx + x * .985, y, BASE + (z - BASE) * .985), (cx + x * .93, y, BASE + (z - BASE) * .93), .012, alu(), 5, caps=False)
            for s in (-1, 1):
                box("Hoop shoe", (cx + s * R * .985, y, .58), (.16, .20, .34), iron(), 0)
                bolt((cx + s * (R * .985 + .08), y, .62), (s, 0, 0), .020)
            sweep([(cx + x * 1.012, y, BASE + (z - BASE) * 1.012) for x, z in arc], .016, look("Rope", (.42, .20, .05), "cloth"), 4)
    for i in ([3, 7, 12, 17, 21] if Q.level == 0 else [round(n * q) for q in (.2, .5, .8)]):
        x, z = arc[i]
        tube("Runner", (cx + x * .985, Y0, BASE + (z - BASE) * .985), (cx + x * .985, Y1, BASE + (z - BASE) * .985), .024, alu(), 5, caps=False)
    for s in (-1, 1):
        box("Kerb", (cx + s * R, (Y0 + Y1) / 2, .36), (.34, Y1 - Y0, .46), pale(), .03)
        if Q.level == 0:
            for k in range(bays):
                box("Kerb joint", (cx + s * R, Y0 + step * (k + .5), .36), (.35, .02, .47), dark(), 0)
        box("Clamp rail", (cx + s * (R + .03), (Y0 + Y1) / 2, .63), (.07, Y1 - Y0, .06), alu(), .008)
    box("Floor", (cx, (Y0 + Y1) / 2, .25), (2 * R - .3, Y1 - Y0, .06), look("Floor", (.36, .36, .35)), 0)
    for x in (-1.75, 0, 1.75):          # grating paths
        o = mesh("Path", [(cx + x - .24, Y0 + .3, .34), (cx + x + .24, Y0 + .3, .34), (cx + x + .24, Y1 - .3, .34), (cx + x - .24, Y1 - .3, .34)], [(0, 1, 2, 3)], [grate()])
    L = Y1 - Y0 - 1.4
    mid = (Y0 + Y1) / 2
    for b, x in enumerate((-2.62, -.95, .95, 2.62)):
        side = abs(x) > 2
        w = 1.12
        kind = crop[b % len(crop)]
        # A tray with raised walls, on legs, with roots growing in dark pads.
        box("Tray", (cx + x, mid, .74), (w, L, .05), white(), 0)
        for s in (-1, 1):
            box("Tray wall", (cx + x + s * (w / 2 - .015), mid, .83), (.03, L, .18), white(), 0)
            box("Tray end", (cx + x, mid + s * (L / 2 - .015), .83), (w, .03, .18), white(), .006)
        box("Root pad", (cx + x, mid, .83), (w - .08, L - .08, .10), look("Root pad", (.055, .040, .030), "knit"), 0)
        for k in range(12 if Q.level == 0 else 5):
            y = Y0 + 1.1 + k * (L - .8) / (11 if Q.level == 0 else 4)
            for s in (-1, 1):
                tube("Tray leg", (cx + x + s * .46, y, .27), (cx + x + s * .46, y, .73), .018, alu(), 4, caps=False)
            if Q.level == 0:
                box("Tray beam", (cx + x, y, .69), (w - .06, .04, .05), alu(), 0)
        for s in (-1, 1) if Q.level == 0 else ():      # drip lines
            tube("Water line", (cx + x + s * .20, Y0 + .8, .905), (cx + x + s * .20, Y1 - .8, .905), .010, dark(), 4, caps=False)
        tube("Drain", (cx + x, Y0 + .6, .60), (cx + x, Y1 - .6, .57), .035, pale(), 4, caps=False)
        high = {0: .34, 1: 1.05, 2: .52, 3: .62}[kind] * (.62 if side and kind == 1 else 1)
        gap = {0: .36, 1: .50, 2: .34, 3: .27}[kind] * (1, 1.7, 3.2)[Q.level]
        for row in (-.28, .28) if kind != 3 or Q.level else (-.36, -.12, .12, .36):
            for k in range(int((L - .5) / gap)):
                y = Y0 + 1.0 + (k + rnd.uniform(.1, .9)) * gap
                leafy((cx + x + row + rnd.uniform(-.05, .05), y, .87), high * rnd.uniform(.78, 1.12) * (1, 1.2, 1.5)[Q.level], kind, rnd, 4 if kind in (0, 2) else 5 if kind == 1 else 3, {0: 1.0, 1: .45, 2: .7, 3: .28}[kind])
        if kind == 1 and Q.level == 0:  # strings and red fruit for the tall plants
            for k in range(20):
                y = Y0 + 1.1 + k * (L - .9) / 19
                for row in (-.28, .28):
                    tube("String", (cx + x + row, y, .9), (cx + x + row * .9, y, 2.5 if not side else 1.75), .003, white(), 4, caps=False)
                for _ in range(2):
                    ball((cx + x + rnd.uniform(-.4, .4), y + rnd.uniform(-.3, .3), .95 + rnd.uniform(.1, .7) * high), .032, look("Tomato", (.55, .035, .012), "gloss"), 6)
    pink, day = look("Grow light", (1.0, .45, .78), glow=1.7), look("Grow light white", (1.0, .88, .76), glow=1.7)
    for x in (-2.35, -.95, .95, 2.35):  # light bars, hung on wires
        z = 2.75 if abs(x) < 2 else 2.0
        box("Light rail", (cx + x, mid, z + .05), (.16, L, .06), alu(), .006)
        n2 = 10 if Q.level == 0 else 1
        for k in range(n2):
            y = Y0 + .7 + (k + .5) * L / n2
            for s, c in ((-1, pink), (1, day)):
                box("Grow light", (cx + x + s * .04, y, z + .012), (.055, L / n2 * .9, .022), c, 0)
            if Q.level == 0:
                tube("Light wire", (cx + x, y, z + .08), (cx + x, y, BASE + math.sqrt(max(.1, (R * .93) ** 2 - x * x))), .004, steel(), 4, caps=False)
    # A cloth duct with holes blows air along the top.
    sweep([(cx, y, 3.42 + .02 * (i % 2)) for i, y in enumerate(np.linspace(Y0 + .3, Y1, 28 if Q.level == 0 else 6))], .20, look("Air duct", (.74, .74, .72), "cloth"), 14)
    if Q.level == 0:
        for k in range(16):
            for s in (-1, 1):
                a = math.radians(-35)
                p = Vector((cx + s * .206 * math.cos(a), Y0 + 1.2 + k * 1.3, 3.43 + .206 * math.sin(a)))
                along(p, p + Vector((s * math.cos(a), 0, math.sin(a))), [(0, .035), (.004, .03), (.004, 0)], [dark()], 8)
    # Outside: sensors and a vent on the back wall, and a flexible joint to the work room.
    fan((cx + 1.5, Y0 - .02, 2.45), .38, (0, -1, 0))
    louvre((cx - 1.5, Y0 - .02, 2.45), (.8, .6), 8, (0, -1, 0), pale())
    cabinet((cx, Y0 - .32, .25), (.9, .42, 1.3), white(), math.pi)
    vessel((cx, 7.35, 1.75), (cx, 10.6, 1.75), 1.45, [white(), rust()], 36, [(.55, .68)], .12)
    ring = [(q, 1.46 + (.09 if i % 2 else 0)) for i, q in enumerate(np.linspace(.5, 1.3, 11))]
    along((cx, 7.3, 1.75), (cx, 8, 1.75), ring, [rubber()], 36)
    along((cx, 7.42, 1.75), (cx, 8, 1.75), [(0, 1.46), (0, 1.66), (.09, 1.66), (.09, 1.46)], [pale()], 36)
    bolts((cx, 7.46, 1.75), (0, 1, 0), 1.58, 24, .02, .06)


def greenhouse():
    mound(31, 34, .25, 6, tracks=[(-3, 17, 3, 16)])
    rnd = random.Random(3)
    for cx, crop in ((-9.4, (2, 0, 0, 2)), (0, (0, 1, 1, 0)), (9.4, (3, 3, 2, 0))):
        tunnel(cx, crop, rnd)
    # The work room, a hard module with windows, across the front.
    z = 2.15
    vessel((-13.6, 11.8, z), (13.6, 11.8, z), 1.95, [white(), rust()], 48, [(.17, .185), (.815, .83)], .3)
    for x in (-10.4, -7.0, -3.4, 3.4, 7.0, 10.4):
        along((x - .05, 11.8, z), (x + .05, 11.8, z), [(-.02, 1.94), (0, 2.02), (.10, 2.02), (.12, 1.94)], [pale()], 48)
        bolts((x, 11.8, z), (1, 0, 0), 1.985, 20, .015, .07)
    for x in (-12, -9.45, -5.2, 5.2, 9.45, 12):
        # The room behind the pane is drawn just outside the hull, so the window sits in a deep collar.
        out = Vector((0, 1, .155)).normalized()
        c = Vector((x, 11.8, z)) + out * (1.95 + .085)
        along(c - out * .22, c, [(0, .50), (.10, .50), (.16, .56), (.23, .56), (.23, .50)], [pale()], 32)
        porthole(c, out, .40)
    for s in (-1, 1):
        for i in range(2 if Q.level < 2 else 0):
            tube("Handrail", (s * 2.6, 11.8 + 1.45 * (1 if i else -1), z + 1.45), (s * 13, 11.8 + 1.45 * (1 if i else -1), z + 1.45), .022, yellow(), 8)
            y = 1.45 * (1 if i else -1)
            for k in range(8 if Q.level == 0 else 0):       # feet that hold the rail off the hull
                x = s * (2.8 + k * 10 / 7)
                tube("Rail foot", (x, 11.8 + y * .92, z + 1.33), (x, 11.8 + y, z + 1.45), .016, yellow(), 6, caps=False)
        for x in (4.6, 9.4, 12.2):
            saddle(s * x, 11.8, 1.3, z, 1.95, along_x=True)
        cable_run([(s * 2.0, 13.55, 1.2), (s * 13.0, 13.55, 1.2)], 3, .022)
        cabinet((s * 10.6, 14.35, .25), (1.3, .55, 1.25), sand())
    with Group() as g:
        box("Name board", (0, 0, 0), (3.0, .05, .62), white(), .01)
        decal((0, .027, 0), (0, 1, 0), "GREENHOUSE", .46)
        for s in (-1, 1):
            tube("Board post", (s * 1.2, -.05, -.3), (s * 1.2, -.05, -1.1), .025, pale(), 8)
    place(g.objs, (6.9, 12.9, 4.55), 0)
    airlock((0, 15.4, .32))
    prism("Lock tunnel", [(-1.35, .3), (1.35, .3), (1.35, 2.65), (.95, 3.1), (-.95, 3.1), (-1.35, 2.65)], 12.4, 12.95, pale(), .03)
    # Water and plant food behind: tanks with level glasses, pumps, valves and pipes to every tunnel.
    for s in (-1, 1):
        x = s * 4.7
        vessel((x, -15.6, .55), (x, -15.6, 3.6), .85, [white(), blue()], 32, [(.42, .62)], .4)
        for i in range(4):
            a = TAU * (i + .5) / 4
            tube("Tank leg", (x + .72 * math.cos(a), -15.6 + .72 * math.sin(a), .2), (x + .72 * math.cos(a), -15.6 + .72 * math.sin(a), 1.0), .05, grey(), 10)
        decal_round((x, -15.6, 0), .856, -math.pi / 2, 2.13, "WATER", .3)
        tube("Level glass", (x + s * .62, -16.22, 1.1), (x + s * .62, -16.22, 3.0), .022, pane(), 8)
        ladder((x - s * .9, -15.6, .3), 3.2, (-s, 0))
        box("Pump base", (x, -14.1, .3), (.9, .5, .10), grey(), .01)
        tube("Pump", (x - .3, -14.1, .55), (x + .05, -14.1, .55), .17, blue(), 18)
        tube("Pump motor", (x + .08, -14.1, .55), (x + .38, -14.1, .55), .14, iron(), 18)
        pipe([(x, -15.6, .75), (x, -14.7, .75), (x - .2, -14.1, .75), (x - .2, -14.1, .6)], .06, steel(), 12)
        pipe([(x + .2, -14.1, .7), (x + .2, -13.4, .7), (x + .2, 9.6, .7), (x + .2, 10.2, 1.2)], .055, steel(), 10)
        pipe([(x - .1, -13.4, .5), (x - .1, 9.6, .5), (x - .1, 10.2, 1.0)], .045, look("Food pipe", (.03, .22, .10)), 10)
        for y in (-9, 0, 6):
            box("Pipe stand", (x + .05, y, .42), (.6, .08, .5), grey(), .01)
        valve(x + .2, -11.5, .7, .055, red())
        bottles((s * 7.0, -16.1, .26), 4, math.pi, look("CO2 bottle", (.25, .26, .27)), "gas")
    light_mast((-13.6, 15.6, .24), 5, (.3, 1))
    light_mast((13.6, 15.6, .24), 5, (-.3, 1))
