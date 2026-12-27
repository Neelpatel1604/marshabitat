"""Pieces that several buildings use."""
from kit import *


def airlock(at, turn=0.0, tag="AIRLOCK"):
    """A pressure lock with a real door: frame, seal, hinges, hand wheel, window, panel, lamps, steps and a dust brush."""
    w, g, p = white(), grey(), pale()
    out = [(-1.5, 0), (1.5, 0), (1.5, 2.2), (.95, 2.8), (-.95, 2.8), (-1.5, 2.2)]
    grow = lambda q: [(x * (1 + q / 1.5), z + (q if z > 1 else 0)) for x, z in out]
    with Group() as every:
        prism("Airlock", out, -2.6, 0, w, .05)
        for y in (-2.45, -1.75, -1.05, -.35):
            prism("Airlock rib", grow(.055), y - .04, y + .04, p, .015)
        for s in (-1, 1):               # side panels between the ribs, with screws
            for y in (-2.1, -1.4, -.7):
                box("Side panel", (s * 1.505, y, 1.15), (.03, .5, 1.75), w, .01)
                for a in (-.2, .2):
                    for z in (.36, 1.94):
                        bolt((s * 1.52, y + a, z), (s, 0, 0), .009)
        prism("Front ring", grow(.03), 0, .07, p, .02)
        # Door in a deep frame.
        door = lambda q: [(-.78 - q, .12 - q), (.78 + q, .12 - q), (.78 + q, 1.9), (.5 + q * .7, 2.3 + q), (-.5 - q * .7, 2.3 + q), (-.78 - q, 1.9)]
        prism("Door frame", door(.16), .06, .15, rust(), .02)
        prism("Door gap", door(.02), .1, .152, rubber())
        prism("Door", door(-.02), .1, .20, w, .025)
        prism("Door rib", door(-.13), .19, .222, p, .012)
        for z in (.75, 1.25):
            box("Door bar", (0, .225, z), (1.36, .03, .09), p, .01)
        porthole((0, .30, 1.72), (0, 1, 0), .19)       # the room behind the pane must sit in front of the door
        for z in (.45, 1.0, 1.75):      # hinges and clamps
            tube("Hinge", (-.90, .20, z - .1), (-.90, .20, z + .1), .035, iron(), 12)
            box("Hinge leaf", (-.80, .215, z), (.22, .02, .10), steel(), .004)
            box("Clamp", (.86, .20, z), (.16, .07, .09), iron(), .012)
        c = Vector((0, .28, 1.0))       # hand wheel
        tube("Wheel hub", (0, .2, 1.0), (0, .33, 1.0), .04, iron(), 14)
        n = 24
        sweep([c + Vector((math.cos(TAU * i / n), .12, math.sin(TAU * i / n))) * .17 for i in range(n + 1)], .013, red(), 8, False)
        for i in range(3):
            a = TAU * i / 3 + .5
            tube("Spoke", (0, .30, 1.0), (.17 * math.cos(a), .30, 1.0 + .17 * math.sin(a)), .009, red(), 6)
        decal((0, .221, .50), (0, 1, 0), "arrow", .16)
        box("Sign", (0, .16, 2.58), (1.05, .05, .20), dark(), .01)
        decal((0, .187, 2.58), (0, 1, 0), tag, .16)
        for s in (-1, 1):
            box("Door lamp", (s * .72, .13, 2.60), (.20, .10, .12), lamp(), .015)
            box("Lamp cage", (s * .72, .10, 2.67), (.26, .16, .02), g, .004)
            handle((s * 1.18, .06, 1.15), (0, 1, 0), .8, (0, 0, 1), yellow(), .018, .09)
        box("Panel", (1.18, .11, 1.78), (.24, .08, .34), g, .012)
        decal((1.18, .152, 1.83), (0, 1, 0), "screen3", .13, mat=screen())
        for i in range(3):
            box("Button", (1.12 + i * .06, .155, 1.67), (.035, .015, .035), (green(), yellow(), red())[i], .003)
        decal((-1.18, .072, 1.80), (0, 1, 0), "suit", .2)
        tube("Vent", (-1.18, .05, 2.1), (-1.18, .18, 2.1), .06, iron(), 14)
        # Porch: grating over a dust tray, steps, rails and a brush for boots.
        walkway((0, 1.05, .10), (2.5, 1.9), 0, "", g)
        box("Dust tray", (0, 1.05, -.02), (2.3, 1.8, .03), iron(), 0)
        for s in (-1, 1):
            railing([(s * 1.22, 1.95, .12), (s * 1.22, .12, .12)])
        for i in range(3 if Q.level < 2 else 0):
            tube("Boot brush", (-1.0, .5 + i * .14, .17), (-.45, .5 + i * .14, .17), .05, dark(), 10)
        box("Step", (0, 2.2, -.06), (2.4, .5, .14), p, .02)
        decal((0, 2.452, -.04), (0, 1, 0), "stripes2", .08, wide=2.2)
        # Pipes and cable over the roof.
        cable_run([(.7, -2.5, 2.93), (.7, -.2, 2.93), (.86, .02, 2.75)], 3, .014)
        for s in (-1, 1):
            tube("Air bottle", (s * 1.30, -2.2, 2.62), (s * 1.30, -.9, 2.62), .11, alu(), 16)
    place(every.objs, at, turn)


def frame_tower(w, h, levels, mat, top=None):
    """A bolted lattice tower standing at the origin."""
    top = top or w
    q = lambda k, sx, sy: Vector((sx * (w + (top - w) * k / levels) / 2, sy * (w + (top - w) * k / levels) / 2, h * k / levels))
    ring = [(1, 1), (-1, 1), (-1, -1), (1, -1), (1, 1)]
    for a in ring[:4]:
        tube("Tower leg", q(0, *a), q(levels, *a), .075, mat, 12)
        c = q(0, *a)
        box("Tower foot", (c.x, c.y, .03), (.46, .46, .06), iron(), .01)
        for sx in (-1, 1):
            for sy in (-1, 1):
                bolt((c.x + sx * .16, c.y + sy * .16, .06), (0, 0, 1), .02)
    for k in range(levels):
        for a, b in zip(ring, ring[1:]):
            tube("Tower bar", q(k + 1, *a), q(k + 1, *b), .042, mat, 8, caps=False)
            u, v = (a, b) if k % 2 else (b, a)
            tube("Tower brace", q(k, *u), q(k + 1, *v), .03, mat, 8, caps=False)
            if Q.level == 0:            # plates where the bars meet
                p = q(k + 1, *a)
                d = (q(k + 1, *b) - p).normalized()
                n = d.cross(Vector((0, 0, 1)))
                c = p + d * .13 - Vector((0, 0, .06))
                o = box("Joint plate", (0, 0, 0), (.26, .014, .24), iron(), .003)
                o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, "Z")
                for e in (-.07, .07):
                    bolt(c + d * e + n * .007 * (1 if n.dot(c) > 0 else -1), n if n.dot(c) > 0 else -n, .011)


def saddle(x, y, half, z, r, mat=None, along_x=True):
    """A welded stand that a lying tank of radius r rests on. z is the middle of the tank."""
    m = mat or grey()
    n = 14
    edge = [(half * (2 * i / n - 1), z - math.sqrt(max(.05, r * r - (half * (2 * i / n - 1)) ** 2)) + .02) for i in range(n + 1)]
    with Group() as g:
        prism("Saddle", [(half * .92, .24), (-half * .92, .24)] + edge, -.05, .05, m, .008)
        box("Saddle base", (0, 0, .22), (half * 2.05, .42, .06), m, .01)
        for q in (-.7, 0, .7):
            box("Saddle web", (q * half, 0, .24 + (z - r * .95 - .24) * .5), (.035, .34, max(.1, z - r * .95 - .24)), m, .004)
        a = math.asin(min(1, half / r))
        lathe("Saddle pad", [(r + .004, -.14), (r + .03, -.14), (r + .03, .14), (r + .004, .14)], [rubber()], 24, arc=(-math.pi / 2 - a, -math.pi / 2 + a)).matrix_world = Matrix.Translation((0, 0, z)) @ Matrix.Rotation(math.pi / 2, 4, "X")
        for sx in (-1, 1):
            for sy in (-1, 1):
                bolt((sx * half * .85, sy * .15, .25), (0, 0, 1), .02)
    place(g.objs, (x, y, 0), math.pi / 2 if along_x else 0)


def bag(c, size, turn, seed, mat=None):
    """A sack filled with soil: it sags, bulges and has a sewn end."""
    rnd = random.Random(seed)
    w, d, h = size
    m = mat or rnd.choice((look("Soil bag", (.44, .33, .24), "cloth"), look("Soil bag 2", (.40, .29, .21), "cloth"), look("Soil bag 3", (.47, .37, .28), "cloth")))
    n, k = (12, 9) if Q.level == 0 else (8, 5) if Q.level == 1 else (4, 4)
    a, b = rnd.uniform(-.06, .06), rnd.uniform(0, 6)
    v = []
    for i in range(n + 1):
        t = 2 * i / n - 1
        e = (1 - abs(t) ** 5) ** .5
        for j in range(k):
            q = TAU * j / k
            sg = lambda x, p: math.copysign(abs(x) ** p, x)
            r = 1 + .05 * math.sin(3 * t + b + q * 2)
            v.append((t * w / 2, sg(math.cos(q), .8) * d / 2 * (.35 + .65 * e) * r, sg(math.sin(q), .75) * h / 2 * max(.12, e) * r + a * t))
    f = [(i * k + j, (i + 1) * k + j, (i + 1) * k + (j + 1) % k, i * k + (j + 1) % k)[::-1] for i in range(n) for j in range(k)]
    f += [tuple(range(k))[::-1], tuple(range(n * k, n * k + k))]
    mesh("Soil bag", v, f, [m], angle=70).matrix_world = Matrix.Translation(c) @ Matrix.Rotation(turn, 4, "Z")


def bottles(at, n, turn=0.0, mat=None, sign="oxygen", r=.13, h=1.45):
    """Gas bottles standing in a rack, joined by a manifold with a dial."""
    with Group() as g:
        w = n * r * 2.35
        for i in range(n):
            x = (i - (n - 1) / 2) * r * 2.35
            lathe("Bottle", [(r * .8, .06), (r, .10), (r, h * .80), (r * .86, h * .88), (r * .42, h * .95), (r * .30, h)], [mat or alu()], 20).location = (x, 0, 0)
            lathe("Bottle ring", [(r + .001, h * .66), (r + .004, h * .67), (r + .004, h * .74), (r + .001, h * .75)], [rust()], 20).location = (x, 0, 0)
            tube("Bottle valve", (x, 0, h), (x, 0, h + .09), r * .24, brass(), 10)
            pipe([(x, 0, h + .06), (x, -.10, h + .10), (x, -.10, h + .22)], .011, steel(), 6)
        tube("Manifold", (-w / 2, -.10, h + .22), (w / 2, -.10, h + .22), .022, steel(), 10)
        gauge((0, -.10, h + .34), (0, 1, 0), .06)
        for z in (.35, h * .6):
            for s in (-1, 1):
                box("Rack bar", (0, s * (r + .03), z), (w + .1, .025, .05), yellow(), .004)
        for s in (-1, 1):
            box("Rack side", (s * (w / 2 + .04), 0, h * .42), (.035, r * 2 + .14, h * .84), yellow(), .006)
        box("Rack floor", (0, 0, .04), (w + .12, r * 2 + .16, .04), grey(), .006)
        decal((0, r + .046, h * .6), (0, 1, 0), sign, .16)
    place(g.objs, at, turn)


def inflated(x0, x1, r, z, bays, straps=20, mats=None, seg=None):
    """A fabric module lying along x: a woven shell that bulges between straps, with hoops, long straps and buckles."""
    s = 1 if x1 > x0 else -1
    L = abs(x1 - x0)
    fabric, webbing = mats or (cloth(), look("Strap", (.43, .40, .345), "cloth"))
    seg = seg or (straps * 4 if Q.level == 0 else straps * 2 if Q.level == 1 else 18)
    e = r * .62
    rows, prof = (bays * 5 if Q.level == 0 else bays * 2 if Q.level == 1 else 3), []
    for i in range(rows + 1):
        t = i / rows
        prof.append((e * .55 + (L - e * 1.55) * t, r, abs(math.sin(math.pi * bays * t))))
    k = 8 if Q.level == 0 else 4
    ends = [(L - e * (1 - math.sin(math.pi / 2 * i / k)), r * math.cos(math.pi / 2 * i / k) if i < k else .02, .25 * (1 - i / k)) for i in range(1, k + 1)]
    first = [(0, r * .86, 0), (e * .2, r * .95, 0)]
    prof = first + prof + ends
    v, f, uv = [], [], []
    for q, w, puff in prof:
        for i in range(seg):
            a = TAU * i / seg
            bulge = (abs(math.sin(a * straps / 2)) ** .7 * puff * .055 + puff * .02) * (w / r) if Q.level < 2 else 0
            v.append((x0 + s * q, (w + bulge) * math.cos(a), z + (w + bulge) * math.sin(a)))
    for j in range(len(prof) - 1):
        for i in range(seg):
            q = (j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i)
            f.append(q if s > 0 else q[::-1])
            w = TAU * r / seg
            c = [(i * w, prof[j][0]), ((i + 1) * w, prof[j][0]), ((i + 1) * w, prof[j + 1][0]), (i * w, prof[j + 1][0])]
            uv.append(c if s > 0 else c[::-1])
    mesh("Fabric shell", v, f, [fabric], angle=75, uv=uv)
    if Q.level == 2:
        return
    lo, hi = e * .55, L - e
    for b in range(bays + 1):           # hoops
        q = x0 + s * (lo + (hi - lo) * b / bays)
        along((q - .05, 0, z), (q + .05, 0, z), [(-.03, r - .01), (-.02, r + .016), (.12, r + .016), (.13, r - .01)], [webbing], 48)
    for i in range(straps):             # long straps, over the end as well
        a = TAU * i / straps
        c, d = math.cos(a), math.sin(a)
        if d < -.75:
            continue
        line = [(lo, r + .012)] + [(lo + (hi - lo) * (b + h) / bays, r + (.012 if not h else .030)) for b in range(bays) for h in (0, .5)] + [(hi, r + .012)] + [(q, w + .014) for q, w, _ in ends[:-1]]
        side = Vector((0, -d, c)) * .045
        p = [Vector((x0 + s * q, w * c, z + w * d)) for q, w in line]
        v = [m for q in p for m in (q - side, q + side)]
        mesh("Strap", v, [((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) if s < 0 else (2 * j + 2, 2 * j + 3, 2 * j + 1, 2 * j)) for j in range(len(p) - 1)], [webbing], angle=70)
        if Q.level == 0:
            for b in range(1, bays, 2):
                q = x0 + s * (lo + (hi - lo) * b / bays)
                o = box("Buckle", (0, 0, 0), (.10, .012, .12), steel(), .003)
                o.matrix_world = Matrix.Translation((q, (r + .024) * c, z + (r + .024) * d)) @ Matrix.Rotation(a - math.pi / 2, 4, "X")
    along((x0 + s * (L - .02), 0, z), (x0 + s * (L + .1), 0, z), [(-.12, .62), (.0, .60), (.05, .55), (.06, .30), (.02, .28), (.02, 0)], [pale()], 32)
    bolts((x0 + s * L, 0, z), (1, 0, 0), .5, 16, .018, .05)
