"""Starship: 52.1 m tall and 9 m wide. The legs, the cargo door and the lift are our own design.

From photos of the real ship: steel rings 1.83 m high that bulge a little between their welds, about 18,000
black hexagon tiles on the belly with a stepped edge, flaps with thick covered hinges, pipe covers up the
back, three small and three large engine bells, vents, small steering thrusters and catch pins.
"""
from kit import *

R, BASE, TOP, NOSE = 4.5, 2.2, 2.2 + 52.1, 13.5
STRAIGHT = TOP - NOSE
RING, TILE, ROW = 1.83, .29, 4.06 / 16
VIEWS = [("whole", (0, 0, 27), (.75, .9, .12), 118), ("belly", (0, 0, 27), (-.8, -.75, .12), 118), ("base", (0, 0, 5), (.7, .8, .22), 27), ("side", (-4, 0, 8), (-1, -.35, .12), 24),
         ("door", (0, 3, 33), (.5, 1, .12), 22), ("nose", (0, 0, 46), (-.9, .35, .1), 30), ("under", (0, 0, 2.6), (.35, .8, -.06), 15), ("lift", (0, 6, 1.5), (.6, 1, .25), 10)]
BUTTON = ("", (0, 0, 27), (.55, .9, .1), 128)


def nose_r(h):
    """Radius h metres above the start of the nose."""
    rho = (R * R + NOSE * NOSE) / (2 * R)
    return max(.02, math.sqrt(max(0, rho * rho - h * h)) + R - rho)


def outline():
    """Points up the side of the ship as (distance along the skin, radius, height)."""
    out, s, last = [], 0, (R, BASE)
    zs = [(R, BASE + i * ROW) for i in range(int((STRAIGHT - BASE) / ROW) + 1)]
    n = 90
    zs += [(nose_r(NOSE * math.sin(i / n * math.pi / 2)), STRAIGHT + NOSE * math.sin(i / n * math.pi / 2)) for i in range(0, n + 1)]
    for r, z in zs:
        s += math.hypot(r - last[0], z - last[1])
        out.append((s, r, z))
        last = (r, z)
    return out


LINE = outline()
def at(s):
    """Radius and height at a distance along the skin."""
    a = np.array(LINE)
    return float(np.interp(s, a[:, 0], a[:, 1])), float(np.interp(s, a[:, 0], a[:, 2]))


def skin():
    """The steel hull, with a real opening for the cargo door."""
    tones = [(.600, .603, .615), (.570, .575, .590), (.625, .627, .635), (.590, .590, .598), (.560, .562, .575), (.610, .608, .612)]
    mats = [look(f"Hull {i}", q, "hull") for i, q in enumerate(tones)] + [look("Hull hot", (.545, .495, .43), "hull"), look("Hull hot 2", (.555, .555, .585), "hull")]
    seg = 96 if Q.level == 0 else 48 if Q.level == 1 else 24
    lo, hi = STRAIGHT - 9.5, STRAIGHT - 5.3
    rnd = random.Random(2)
    marks = [BASE + i * RING for i in range(int((STRAIGHT - BASE) / RING) + 1)] + [STRAIGHT]
    prof, tone = [], []
    for i, (a, b) in enumerate(zip(marks, marks[1:])):
        t = 6 if i == 0 else 7 if i == 1 else rnd.randrange(6)
        # Never a corner right under a weld: it would be baked black, and with it the whole ring.
        cuts = [a, a + .05, (a + b) / 2, b - .05] if Q.level == 0 else [a + .05, b - .05] if Q.level == 1 else [a]
        for z in sorted({*cuts, *(q for q in (lo, hi) if a < q < b)}):
            prof.append((R - .014 * abs(2 * (z - a) / (b - a) - 1) ** 6, z)); tone.append(t)
    m = 22 if Q.level == 0 else 11 if Q.level == 1 else 6
    for i in range(m + 1):
        h = NOSE * math.sin(i / m * math.pi / 2)
        prof.append((nose_r(h), STRAIGHT + h)); tone.append((i * 5 // m) % 6)
    v = [(r * math.cos(TAU * i / seg), r * math.sin(TAU * i / seg), z) for r, z in prof for i in range(seg)]
    f, pick, uv = [], [], []
    for k in range(len(prof) - 1):
        for i in range(seg):
            a = 360 * (i + .5) / seg
            mid = (prof[k][1] + prof[k + 1][1]) / 2
            if 67.4 < a < 112.6 and lo - .01 < mid < hi + .01:
                continue                # the doorway
            f.append((k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i))
            pick.append(tone[k])
            w = TAU * R / seg
            off = rnd.random() * 0 + tone[k] * .7
            uv.append([(i * w + off, prof[k][1]), ((i + 1) * w + off, prof[k][1]), ((i + 1) * w + off, prof[k + 1][1]), (i * w + off, prof[k + 1][1])])
    add(Part("Hull", v, f, mats, pick, uv, 40))
    if Q.level < 2:
        weld = look("Weld", (.44, .42, .41), "metal")
        for i, z in enumerate(marks[1:]):       # a bead round every ring, on the bare side
            if lo < z < hi:
                arcs = ((0, 65), (115, 180))
            else:
                arcs = ((0, 180),)
            for a, b in arcs:
                lathe("Weld", [(R - .016, z - .022), (R - .003, z - .008), (R - .003, z + .008), (R - .016, z + .022)], [weld], 64, arc=(math.radians(a), math.radians(b)))
        if Q.level == 0:
            for i, (a, b) in enumerate(zip(marks, marks[1:])):   # one upright weld in every ring, never in line
                t = math.radians(20 + (i * 67) % 140)
                if not (65 < math.degrees(t) < 115 and a < hi and b > lo):
                    p = Vector((math.cos(t), math.sin(t), 0))
                    tube("Upright weld", p * (R - .012) + Vector((0, 0, a)), p * (R - .012) + Vector((0, 0, b)), .016, weld, 6, caps=False)
            for i in range(9):              # the nose is made of long petals
                t = math.radians(4 + i * 21.5)
                sweep([(r * math.cos(t), r * math.sin(t), z) for r, z in ((nose_r(h) - .008, STRAIGHT + h) for h in np.linspace(.1, NOSE * .97, 16))], .016, weld, 6)
            for h in (4.6, 9.0):
                r = nose_r(h)
                lathe("Weld", [(r - .004, STRAIGHT + h - .02), (r + .010, STRAIGHT + h), (nose_r(h + .02) - .004, STRAIGHT + h + .02)], [weld], 64, arc=(0, math.pi))


def tiles():
    """The heat shield, standing 3 cm off the steel. Its edge follows whole tiles."""
    # Blackened tiles in three tones, so that patches of replaced tiles can be seen.
    tone = [look(f"Heat tiles {i}", q, "tiles") for i, q in enumerate(((.017, .017, .019), (.026, .025, .027), (.042, .040, .041)))]
    reach = math.radians(93)
    rnd = random.Random(5)
    total = LINE[-1][0]
    out = .03
    rows = int(total / ROW) - 1
    group = (3, 7, 14)[Q.level]
    cols = (40, 22, 12)[Q.level]
    k = 0
    turn = lambda a: (math.sin(a), -math.cos(a))        # angle 0 is the belly, which faces -Y
    while k < rows:
        g = min(group if k * ROW < STRAIGHT - BASE - group * ROW else max(1, min(group, 2 if Q.level == 0 else 6)), rows - k)
        (r0, z0), (r1, z1) = at(k * ROW), at((k + g) * ROW)
        lim = min(math.floor(reach * r / TILE - .5) * TILE / r for r in (r0, max(r1, .1)))
        if lim < .3:
            lim = reach
        n = cols
        v, f, uv, pick = [], [], [], []
        for r, z, s in ((r0, z0, k * ROW), (r1, z1, (k + g) * ROW)):
            for i in range(n + 1):
                a = -lim + 2 * lim * i / n
                x, y = turn(a)
                v.append(((r + out) * x, (r + out) * y, z))
        for i in range(n):
            f.append((i, i + 1, n + 2 + i, n + 1 + i))
            pick.append(rnd.choice((0, 0, 0, 0, 1, 1, 2)) if Q.level < 2 else 0)
            u = [(-lim + 2 * lim * j / n) for j in (i, i + 1)]
            uv.append([(u[0] * r0, k * ROW - ROW / 2), (u[1] * r0, k * ROW - ROW / 2), (u[1] * r1, (k + g) * ROW - ROW / 2), (u[0] * r1, (k + g) * ROW - ROW / 2)])
        add(Part("Heat shield", v, f, tone, pick, uv, 40), True).still = True
        if Q.level == 0:                # the stepped edge, row by row
            for j in range(k, k + g):
                (a0, b0), (a1, b1) = at(j * ROW), at((j + 1) * ROW)
                r = (a0 + a1) / 2
                if r < .9:
                    continue
                q = math.floor(reach * r / TILE) + (.5 if j % 2 else 0)
                e = q * TILE / r
                for s in (-1, 1):
                    p = []
                    for (rr, zz) in ((a0, b0), (a1, b1)):
                        for ang in (lim, e):
                            x, y = turn(s * ang)
                            p.append(((rr + out) * x, (rr + out) * y, zz))
                            p.append(((rr - .01) * x, (rr - .01) * y, zz))
                    o = [(0, 2, 6, 4), (2, 3, 7, 6), (4, 6, 7, 5), (0, 1, 3, 2)]
                    w = [(s * lim * r, j * ROW - ROW / 2), (s * e * r, j * ROW - ROW / 2), (s * e * r, (j + 1) * ROW - ROW / 2), (s * lim * r, (j + 1) * ROW - ROW / 2)]
                    side = [(0, 0), (.02, 0), (.02, .2), (0, .2)]
                    add(Part("Tile edge", p, [t if s > 0 else t[::-1] for t in o], tone, None, [(t if s > 0 else t[::-1]) for t in (w, side, side, side)], 20), True).still = True
        k += g


def flap(s, pts, root, hinge, thick):
    """A steel wing with tiles on its belly side, a rounded front edge, ribs behind, and a covered hinge."""
    p = [(s * x, z) for x, z in pts]
    tile = look("Heat tiles 1", (.026, .025, .027), "tiles")
    hull = look("Hull 0", (.6, .6, .61), "hull")
    prism("Flap belly", p, -thick, 0, tile, .13)
    prism("Flap back", p, 0, thick * .8, hull, .10)
    c = Vector((sum(x for x, _ in p) / len(p), 0, sum(z for _, z in p) / len(p)))
    y = thick * .8
    if Q.level < 2:
        for q in (.2, .4, .6, .8):      # stiffeners on the back
            a, b = Vector((p[0][0], y, p[0][1])).lerp(Vector((p[3][0], y, p[3][1])), q), Vector((p[1][0], y, p[1][1])).lerp(Vector((p[2][0], y, p[2][1])), q)
            a, b = a.lerp(b, .06), b.lerp(a, .08)
            tube("Flap rib", a, b, .045, hull, 8)
        for q in (.35, .75):
            a, b = Vector((p[0][0], y, p[0][1])).lerp(Vector((p[1][0], y, p[1][1])), q), Vector((p[3][0], y, p[3][1])).lerp(Vector((p[2][0], y, p[2][1])), q)
            tube("Flap rib", a.lerp(b, .08), b.lerp(a, .08), .03, hull, 8)
        if Q.level == 0:
            for (a, b) in ((p[1], p[2]), (p[0], p[1])):
                a, b = Vector((a[0], y + .003, a[1])), Vector((b[0], y + .003, b[1]))
                a, b = a.lerp(c + Vector((0, y, 0)), .1), b.lerp(c + Vector((0, y, 0)), .1)
                n = int((b - a).length / .3)
                for i in range(n):
                    q = a.lerp(b, i / n)
                    ball((q.x, y, q.z), .018, hull, 6, .5)
    # The hinge cover: a long half-round fairing with tiles in front, and split rings where it turns.
    (x0, z0), (x1, z1) = hinge
    a, b = Vector((s * x0, -.02, z0)), Vector((s * x1, -.02, z1))
    n = (b - a).length
    hinge_cover(a, b, root, tile, hull)
    if Q.level < 2:
        for q in np.linspace(.14, .86, 5):
            m = a.lerp(b, q)
            d = (b - a).normalized()
            along(m - d * .05, m + d * .05, [(0, root + .0), (.01, root + .025), (.09, root + .025), (.1, root)], [iron()], 28)


def hinge_cover(a, b, r, tile, hull):
    n = 28 if Q.level == 0 else 16 if Q.level == 1 else 8
    L = (b - a).length
    prof = [(0, .04), (.12, r * .55), (.5, r * .9), (1.1, r), (L - 1.1, r), (L - .5, r * .88), (L - .12, r * .5), (L, .04)]
    d = (b - a).normalized()
    v = []
    for q, w in prof:
        for i in range(n):
            t = TAU * i / n
            v.append(a + d * q + Vector((math.cos(t), 0, 0)) * w + Vector((0, math.sin(t), 0)) * w)
    f, pick, uv = [], [], []
    for k in range(len(prof) - 1):
        for i in range(n):
            f.append((k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i))
            pick.append(0 if math.sin(TAU * (i + .5) / n) < .25 else 1)
            w = TAU * r / n
            uv.append([(i * w, prof[k][0]), ((i + 1) * w, prof[k][0]), ((i + 1) * w, prof[k + 1][0]), (i * w, prof[k + 1][0])])
    add(Part("Hinge cover", v, f, [tile, hull], pick, uv, 50))


def engine(x, y, bell, long, vac):
    """A rocket engine: cooled bell with fine channels, chamber, two pumps and their pipes."""
    with Group() as g:
        top = BASE + .35 + long
        dirt = look("Bell", (.30, .265, .245), "metal")
        n = 10
        prof = []
        for i in range(n + 1):
            t = i / n
            prof.append((bell * (1 - t) ** .0 * (1 - .80 * t ** 1.55), BASE + .35 + long * t))
        inner = [(r - .025, z) for r, z in prof]
        lathe("Bell", [inner[0], (prof[0][0] + .012, prof[0][1] - .005)] + prof, [dirt], 40, angle=60)
        lathe("Bell inside", inner[::-1], [look("Bell inside", (.10, .085, .08), "metal")], 40, angle=60)
        if vac:
            for t in (.12, .26, .42, .60):  # stiffening rings on the wide bells
                r, z = np.interp(t, np.linspace(0, 1, n + 1), [q[0] for q in prof]), BASE + .35 + long * t
                lathe("Bell ring", [(r, z - .03), (r + .035, z - .025), (r + .03, z + .025), (r - .02, z + .03)], [steel()], 40)
        else:
            for a in (.6, 2.7):         # rams that swing the engine
                q = Vector((math.cos(a), math.sin(a), 0))
                tube("Ram", q * bell * .62 + Vector((0, 0, BASE + .35 + long * .62)), q * 1.15 + Vector((0, 0, BASE + 3.1)), .055, steel(), 10)
        r = bell * .2
        lathe("Chamber", [(r, top), (r * 1.5, top + .12), (r * 1.6, top + .5), (r * 1.2, top + .62), (r * 1.2, top + .9)], [iron()], 24)
        for a in (0.4, 2.5):
            q = Vector((math.cos(a), math.sin(a), 0)) * (r * 1.5 + .16)
            tube("Pump", q + Vector((0, 0, top - .12)), q + Vector((0, 0, top + .6)), .15, steel(), 16)
            tube("Pump cap", q + Vector((0, 0, top + .02)), q + Vector((0, 0, top + .10)), .19, iron(), 16)
            pipe([q + Vector((0, 0, top - .1)), q * 1.02 + Vector((0, 0, top - .34)), Vector((q.x * .55, q.y * .55, top - .34))], .05, steel(), 10)
        lathe("Manifold", [(bell * .985, BASE + .42), (bell * 1.03, BASE + .47), (bell * 1.03, BASE + .53), (bell * .965, BASE + .58)], [steel()], 40)
    place(g.objs, (x, y, 0))


def leg(t):
    """A landing leg: hinged main strut with a damper, side braces, and a wide foot that can tilt."""
    q, s = math.cos(t), math.sin(t)
    p = lambda d, w, z: Vector((d * q - w * s, d * s + w * q, z))
    # A streamlined housing on the skirt.
    with Group() as g:
        prism("Leg housing", [(-.55, 0), (.55, 0), (.55, 2.4), (.28, 3.3), (-.28, 3.3), (-.55, 2.4)], -.30, .22, pale(), .08)
        box("Leg hatch", (0, .23, 1.45), (.7, .03, 1.2), white(), .012)
        if Q.level == 0:
            bolt_row((-.30, .25, .92), (.30, .25, .92), (0, 1, 0), 5, .016)
            bolt_row((-.30, .25, 1.98), (.30, .25, 1.98), (0, 1, 0), 5, .016)
    place(g.objs, p(R + .1, 0, BASE + .25), t - math.pi / 2)
    a, b = p(R + .25, 0, BASE + 1.9), p(6.35, 0, .62)
    d = (b - a).normalized()
    m = a.lerp(b, .58)
    tube("Main strut", a, m, .235, pale(), 24)
    along(m - d * .16, m + d * .05, [(0, .235), (.02, .285), (.17, .285), (.21, .2)], [iron()], 24)
    tube("Damper", m, b, .150, steel(), 20)
    along(b - d * .1, b + d * .1, [(0, .15), (0, .21), (.2, .21), (.2, 0)], [iron()], 20)
    for w in (-1, 1):
        tube("Side brace", p(R + .02, w * 1.0, BASE + .5), p(6.1, w * .12, .72), .085, pale(), 14)
        ball(p(R + .02, w * 1.0, BASE + .5), .15, iron(), 14)
        if Q.level == 0:
            hose(a + d * .3 + p(0, w * .25, 0), m + d * .3 + p(0, w * .18, 0), .018, rubber(), .15, 10, 6)
    if Q.level == 0:
        for k in (.25, .5):
            c = a.lerp(m, k)
            along(c - d * .02, c + d * .02, [(0, .235), (0, .25), (.04, .25), (.04, .235)], [yellow()], 24)
    c = p(6.35, 0, 0)
    ball(c + Vector((0, 0, .62)), .24, steel(), 20)
    lathe("Foot", [(1.10, -.02), (1.16, .03), (1.14, .09), (.98, .13), (.45, .30), (.30, .50), (.12, .52)], [pale()], 36).location = c
    lathe("Foot sole", [(1.12, .0), (1.0, -.05), (.4, -.06)][::-1], [iron()], 36).location = c
    if Q.level < 2:
        for i in range(8):              # webs that stiffen the foot
            a_ = TAU * i / 8
            u = Vector((math.cos(a_), math.sin(a_), 0))
            n = Vector((-u.y, u.x, 0)) * .012
            v = [c + u * .30 + Vector((0, 0, .46)), c + u * .34 + Vector((0, 0, .2)), c + u * 1.02 + Vector((0, 0, .11)), c + u * 1.02 + Vector((0, 0, .16))]
            mesh("Web", [k + n for k in v] + [k - n for k in v], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4)], [pale()], smooth=False)
    tube("Foot post", c - Vector((0, 0, 3.2)), c - Vector((0, 0, .02)), .5, iron(), 16)


def doorway():
    """The cargo hold behind the door, with crates and lamps, the raised door, and the lift down to the ground."""
    lo, hi = STRAIGHT - 9.5, STRAIGHT - 5.3
    a0, a1 = math.radians(67.5), math.radians(112.5)
    x = R * math.cos(a0)
    y = R * math.sin(a0)
    w = white()
    # The hold: floor, ceiling, back and side walls seen from outside.
    mesh("Hold floor", [(-x, y, lo), (x, y, lo), (x, -1.2, lo), (-x, -1.2, lo), (0, R, lo)], [(0, 3, 2, 1, 4)[::-1]], [grey()], smooth=False)
    mesh("Hold ceiling", [(-x, y, hi), (x, y, hi), (x, -1.2, hi), (-x, -1.2, hi), (0, R, hi)], [(0, 3, 2, 1, 4)], [w], smooth=False)
    mesh("Hold back", [(-x, -1.2, lo), (x, -1.2, lo), (x, -1.2, hi), (-x, -1.2, hi)], [(1, 0, 3, 2)], [w], smooth=False)
    for s in (-1, 1):
        q = [(s * x, y, lo), (s * x, -1.2, lo), (s * x, -1.2, hi), (s * x, y, hi)]
        mesh("Hold wall", q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], [w], smooth=False)
        for k in range(4):
            box("Hold rib", (s * (x - .04), -.6 + k * 1.3, (lo + hi) / 2), (.08, .10, hi - lo), pale())
        box("Hold lamp", (s * .9, 1.6, hi - .07), (.16, 2.6, .05), lamp(), .01)
    for q, m, t in (((-.95, .6, lo), sand(), .05), ((.85, .4, lo), pale(), -.08), ((-.9, .5, lo + 1.32), blue(), .1)):
        crate(q, (1.25, 1.2, 1.3 if q[2] == lo else .9), m, t, "PARTS")
    # Frame round the opening.
    for z in (lo, hi):
        lathe("Door frame", [(R - .12, z - .12), (R + .07, z - .10), (R + .07, z + .10), (R - .12, z + .12)], [iron()], 16, arc=(a0 - .03, a1 + .03))
    for a in (a0, a1):
        p = Vector((math.cos(a), math.sin(a), 0))
        with Group() as g:
            box("Door jamb", (0, 0, (lo + hi) / 2), (.22, .18, hi - lo), iron(), .03)
        place(g.objs, p * R, a - math.pi / 2)
    decal((0, R + .08, lo - .0), (0, 1, 0), "stripes2", .16, wide=3.0, lift=.02)
    # The door leaf, swung up on two rams.
    with Group() as g:
        n = 10 if Q.level == 0 else 5
        rows = lambda r, z: [(r * math.cos(a0 + (a1 - a0) * i / n), r * math.sin(a0 + (a1 - a0) * i / n) - R, z) for i in range(n + 1)]
        h = hi - lo - .1
        v = rows(R + .06, 0) + rows(R + .06, -h) + rows(R - .06, 0) + rows(R - .06, -h)
        m = n + 1
        f = [(i, m + i, m + i + 1, i + 1) for i in range(n)] + [(2 * m + i + 1, 3 * m + i + 1, 3 * m + i, 2 * m + i) for i in range(n)]
        f += [(i, i + 1, 2 * m + i + 1, 2 * m + i) for i in range(n)] + [(m + i + 1, m + i, 3 * m + i, 3 * m + i + 1) for i in range(n)] + [(0, 2 * m, 3 * m, m), (n, m + n, 3 * m + n, 2 * m + n)]
        mesh("Cargo door", v, f, [look("Hull 2", (.62, .62, .63), "hull")], angle=30)
        for i in range(4 if Q.level < 2 else 0):
            box("Door rib", (0, -.16, -h * (i + .5) / 4), (x * 1.75, .10, .08), pale())
    place(g.objs, (0, R + .1, hi + .12), 0, math.radians(100))
    for s in (-1, 1):
        tube("Door ram", (s * 1.35, R - .15, hi - 1.2), (s * 1.35, R + 1.55, hi + .28), .05, steel(), 10)
        tube("Ram sleeve", (s * 1.35, R - .15, hi - 1.2), (s * 1.35, R + .75, hi - .42), .075, iron(), 10)
    # Lift: two rails out of the hold, a winch, four cables and an open platform.
    for s in (-1, 1):
        box("Lift arm", (s * 1.25, 5.2, hi - .42), (.18, 4.6, .24), yellow())
        tube("Pulley", (s * 1.25 - .05, 7.3, hi - .62), (s * 1.25 + .05, 7.3, hi - .62), .17, iron(), 18)
        for d in (-.95, .75):
            tube("Lift cable", (s * 1.25, 6.4 + d, hi - .5), (s * 1.62, 6.4 + d, 1.75), .016, steel(), 6, caps=False)
    tube("Winch", (-.7, 4.6, hi - .36), (.7, 4.6, hi - .36), .19, iron(), 20)
    box("Lift beam", (0, 7.35, hi - .42), (2.7, .16, .22), yellow())
    walkway((0, 6.4, .62), (3.5, 2.5), 0, "ew", yellow())
    box("Lift skirt", (0, 7.67, .53), (3.5, .05, .20), dark())
    decal((0, 7.70, .53), (0, 1, 0), "stripes2", .17, wide=3.1)
    for s in (-1, 1):
        for d in (-.95, .75):
            box("Lift post", (s * 1.66, 6.4 + d, 1.2), (.09, .09, 1.2), yellow())
        box("Lift lamp", (s * 1.5, 7.62, 1.72), (.12, .10, .10), lamp(), .01)
        tube("Lift lamp post", (s * 1.5, 7.6, .62), (s * 1.5, 7.6, 1.7), .02, yellow(), 8)
        box("Lift foot", (s * 1.5, 7.2, .28), (.3, .3, .5), iron(), .02)
        box("Lift foot", (s * 1.5, 5.6, .28), (.3, .3, .5), iron(), .02)
    box("Lift controls", (1.55, 5.75, 1.45), (.14, .26, .36), grey(), .015)
    decal((1.475, 5.75, 1.47), (-1, 0, 0), "screen2", .15, mat=screen())
    prism("Ramp", [(0, .62), (0, .52), (1.25, .0), (1.25, .05)], -1.6, 1.6, steel(), .01).matrix_world = Matrix.Translation((0, 7.7, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z")


def fittings():
    """Pipe covers, vents, thrusters, catch pins, aerials, ports and markings on the bare side."""
    hull = look("Hull 1", (.57, .575, .59), "hull")
    for a, wide in ((41, .42), (139, .30)):
        t = math.radians(a)
        p = Vector((math.cos(t), math.sin(t), 0))
        with Group() as g:
            z0, z1 = BASE + .9, STRAIGHT - 1.2
            prism("Pipe cover", [(-wide, -.06), (wide, -.06), (wide * .8, .15), (wide * .45, .21), (-wide * .45, .21), (-wide * .8, .15)], 0, z1 - z0, hull, .02).matrix_world = Matrix.Translation((0, 0, z1)) @ Matrix.Rotation(-math.pi / 2, 4, "X") @ Matrix.Scale(1, 4)
            if Q.level < 2:
                for i in range(int((z1 - z0) / RING) + 1):
                    box("Cover strap", (0, .10, z0 + .5 + i * RING), (wide * 2.15, .27, .07), steel(), .012)
        # The flat outline was pushed along y, which now runs down the ship.
        place(g.objs, p * R, t - math.pi / 2)
    for a, z, r in ((25, 11.4, .20), (155, 11.4, .20), (25, 20.6, .16), (156, 22.4, .16), (60, STRAIGHT - 1.6, .20), (120, STRAIGHT - 1.6, .20)):
        t = math.radians(a)
        p = Vector((math.cos(t), math.sin(t), 0))
        c = p * (R - .02) + Vector((0, 0, z))
        along(c, c + p, [(0, r * 1.7), (.05, r * 1.7), (.06, r * 1.15), (.20, r), (.20, r * .8), (.03, r * .75), (.03, 0)], [steel()], 20)
        bolts(c + p * .05, p, r * 1.42, 10, .014, .015)
    # Steering thrusters: four pods of three nozzles.
    for a in (12, 168, 52, 128):
        t = math.radians(a)
        z = STRAIGHT + 1.0 if a in (12, 168) else BASE + 9.0
        r = nose_r(1.0) if a in (12, 168) else R
        with Group() as g:
            box("Thruster pod", (0, .02, 0), (.75, .16, .5), pale(), .05)
            for i in range(3):
                x = -.22 + i * .22
                along((x, .08, 0), (x, .2, 0), [(0, .055), (.10, .085), (.10, .07), (.02, .04), (.02, 0)], [iron()], 14)
        place(g.objs, Vector((math.cos(t), math.sin(t), 0)) * r + Vector((0, 0, z)), t - math.pi / 2)
    for s in (-1, 1):                   # pins that the launch tower holds the ship by
        t = math.radians(90 - s * 72)
        p = Vector((math.cos(t), math.sin(t), 0))
        c = p * R + Vector((0, 0, STRAIGHT - 2.6))
        along(c - p * .05, c + p * .42, [(0, .34), (.09, .34), (.10, .2), (.40, .17), (.40, .24), (.47, .24), (.47, 0)], [iron()], 20)
        bolts(c + p * .045, p, .275, 10, .02, .015)
    for a in (72, 90, 108):             # flat aerials below the nose
        t = math.radians(a)
        with Group() as g:
            box("Flat aerial", (0, .03, 0), (.62, .05, 1.0), shell(), .012)
            bolt_row((-.27, .056, -.45), (-.27, .056, .45), (0, 1, 0), 5, .012)
            bolt_row((.27, .056, -.45), (.27, .056, .45), (0, 1, 0), 5, .012)
        place(g.objs, Vector((math.cos(t), math.sin(t), 0)) * R + Vector((0, 0, STRAIGHT - 3.4)), t - math.pi / 2)
    # Fuel and power sockets low on the side.
    t = math.radians(63)
    with Group() as g:
        box("Socket plate", (0, .05, 0), (1.5, .10, 1.2), pale(), .03)
        for x, z, r in ((-.42, .22, .2), (.0, .22, .2), (-.42, -.28, .12), (-.1, -.28, .12), (.2, -.28, .09)):
            along((x, .1, z), (x, .3, z), [(0, r * 1.3), (.04, r * 1.3), (.05, r), (.14, r), (.14, r * .75), (.05, r * .7), (.05, 0)], [steel()], 20)
        decal((.5, .1, .25), (0, 1, 0), "cold", .26)
        decal((.5, .1, -.2), (0, 1, 0), "danger", .2)
    place(g.objs, Vector((math.cos(t), math.sin(t), 0)) * R + Vector((0, 0, BASE + 5.4)), t - math.pi / 2)
    number_round((0, 0, 0), R, math.pi / 2, 24.6, "S-01", 1.5)
    decal_round((0, 0, 0), R, math.radians(112), STRAIGHT - 10.4, "RESCUE", .26)
    decal_round((0, 0, 0), R, math.radians(66), STRAIGHT - 10.4, "NO STEP", .26)


def starship():
    skin()
    tiles()
    lathe("Skirt rim", [(R - .10, BASE + .02), (R + .02, BASE - .02), (R + .02, BASE + .12), (R - .0, BASE + .16)], [steel()], 96)
    lathe("Skirt inside", [(R - .10, BASE + 3.3), (R - .10, BASE + .02)], [iron()], 64)
    lathe("Engine bay roof", [(.02, BASE + 2.95), (R - .1, BASE + 2.95)][::-1], [look("Heat blanket", (.30, .29, .28), "foil")], 48)
    for i in range(12 if Q.level < 2 else 0):
        t = TAU * i / 12
        box("Skirt rib", (0, 0, 0), (.10, .16, 2.7), iron()).matrix_world = Matrix.Rotation(t, 4, "Z") @ Matrix.Translation((R - .2, 0, BASE + 1.5)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
    for i in range(3):
        t = TAU * i / 3 + .5
        engine(1.02 * math.cos(t), 1.02 * math.sin(t), .65, 1.35, False)
        t += TAU / 6
        engine(2.98 * math.cos(t), 2.98 * math.sin(t), 1.15, 1.75, True)
    b, st = BASE, STRAIGHT
    for s in (-1, 1):
        flap(s, [(4.55, b + .7), (8.25, b + 1.35), (8.45, b + 6.9), (4.55, b + 12.4)], .62, ((4.50, b + .25), (4.50, b + 12.9)), .34)
        flap(s, [(3.95, st + 2.3), (6.75, st + 3.2), (6.45, st + 6.3), (3.05, st + 8.7)], .42, ((4.02, st + 1.6), (2.98, st + 8.9)), .24)
    n = 7
    for i in range(n):                  # crew windows
        h = 2.3
        r = nose_r(h)
        t = math.radians(90 + (i - (n - 1) / 2) * 13)
        up = (nose_r(h - .1) - nose_r(h + .1)) / .2
        o = Vector((math.cos(t), math.sin(t), up))
        porthole(Vector((r * math.cos(t), r * math.sin(t), st + h)), o, .40)
    doorway()
    fittings()
    for a in (28, 62, 118, 152, 225, 315):      # clear of the flaps, the lift and the pipe covers
        leg(math.radians(a))
