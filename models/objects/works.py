"""Plant fittings that the power and supply objects share: beams, lagged pipes, pumps, nozzles, sensors and cable trays."""
import time

from kit import *


def beam(a, b, w, h, mat, bevel=None):
    """A straight bar from a to b, w wide and h high."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s = frame(d)[0]
    if bevel is None and min(w, h) < .10:
        bevel = 0
    o = box("Beam", (0, 0, 0), (w, (b - a).length, h), mat, bevel)
    o.matrix_world = Matrix.Translation((a + b) / 2) @ Matrix((s, d, s.cross(d))).transposed().to_4x4()
    return o


def girder(a, b, w, h, mat, t=.014):
    """A rolled steel I-beam."""
    a, b = Vector(a), Vector(b)
    if Q.level == 2:
        return beam(a, b, w, h, mat, 0)
    d = (b - a).normalized()
    s = frame(d)[0]
    up = s.cross(d)
    for k in (-1, 1):
        beam(a + up * k * (h - t) / 2, b + up * k * (h - t) / 2, w, t, mat, 0)
    beam(a, b, t * .8, h - t * 2, mat, 0)


def foot(x, y, z, mat=None, size=.36, gusset=True):
    """A base plate with four anchor bolts, nuts and grout below it."""
    m = mat or grey()
    box("Grout", (x, y, z + .01), (size + .10, size + .10, .05), pale(), 0)
    box("Base plate", (x, y, z + .045), (size, size, .025), m, 0)
    for a in (-1, 1):
        for b in (-1, 1):
            q = Vector((x + a * size * .38, y + b * size * .38, z + .055))
            if not small(.12):
                along(q, q + Vector((0, 0, 1)), [(0, .024), (.022, .024), (.022, 0)], [steel()], 6, angle=20)
                along(q, q + Vector((0, 0, 1)), [(.02, .012), (.07, .012), (.07, 0)], [steel()], 4)
    if gusset and Q.level == 0:
        for a in range(4):
            u = Vector((math.cos(a * TAU / 4), math.sin(a * TAU / 4), 0))
            n = Vector((-u.y, u.x, 0)) * .006
            c = Vector((x, y, z + .055))
            v = [c + u * size * .12, c + u * size * .42, c + u * size * .12 + Vector((0, 0, size * .55))]
            mesh("Gusset", [q + n for q in v] + [q - n for q in v], [(0, 1, 2), (5, 4, 3), (1, 4, 5, 2)], [m], smooth=False)


def post(x, y, z0, z1, w=.16, mat=None):
    girder((x, y, z0 + .05), (x, y, z1), w, w, mat or grey())
    foot(x, y, z0, mat, w + .22)


def band(c, d, r, wide=.04, high=.008, mat=None, seg=20):
    """A clamp ring round a pipe or tank. d is the direction of the pipe."""
    if Q.level and high < .015:
        return
    c, d = Vector(c), Vector(d).normalized()
    thin = high <= .008                 # a thin strap is only a low ridge
    along(c - d * wide / 2, c + d * wide / 2, [(0, r - .002), (wide / 2, r + high), (wide, r - .002)] if thin else [(0, r - .002), (.003, r + high), (wide - .003, r + high), (wide, r - .002)], [mat or steel()], seg)


def lagged(points, r, mat=None, bend=None, step=.95, bands=True):
    """A pipe wrapped in insulation and thin metal cladding, with a strap at every joint."""
    m = mat or look("Cladding", (.70, .70, .69), "metal")
    pipe(points, r, m, 14, bend or r * 3)
    if not bands or Q.level:
        return
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        n = max(1, int((b - a).length / step))
        for i in range(n):
            band(a.lerp(b, (i + .5) / n), b - a, r, .035, .006, steel(), 14)


def shoe(x, y, z, r, z0=.25, mat=None, wide=None):
    """A short stand that carries one pipe running level, z is the middle of the pipe. The U-bolt goes over it."""
    m = mat or grey()
    h = z - r
    beam((x, y, z0 + .03), (x, y, h - .02), .08, .08, m)
    foot(x, y, z0, m, .24, False)
    box("Shoe", (x, y, h - .012), (wide or .24, wide or .24, .024), m, .003)


def nozzle(c, out, r, long=.2, mat=None, cover=False):
    """A short pipe on a vessel, ending in a bolted flange."""
    c, o = Vector(c), Vector(out).normalized()
    m = mat or steel()
    along(c, c + o, [(-.05, r * 1.35), (.012, r * 1.35), (.03, r), (long - r * .3, r), (long - r * .3, r * 1.75), (long, r * 1.75), (long, r * .8 if not cover else 0)] if not cover else
          [(-.05, r * 1.35), (.012, r * 1.35), (.03, r), (long - r * .3, r), (long - r * .3, r * 1.75), (long + r * .28, r * 1.75), (long + r * .30, r * 1.1), (long + r * .36, 0)], [m], 20)
    bolts(c + o * long, o, r * 1.45, 8, max(.008, r * .13), r * .42, iron())
    return c + o * long


def manway(c, out, r=.32, up=(0, 0, 1)):
    """An access hatch: neck, blind flange, a ring of bolts, a hinge arm and a handle."""
    c, o = Vector(c), Vector(out).normalized()
    along(c, c + o, [(-.12, r), (.14, r), (.14, r * 1.32), (.185, r * 1.32), (.19, r * 1.30), (.235, r * 1.30), (.245, r * 1.24), (.25, 0)], [pale()], 28)
    bolts(c + o * .19, o, r * 1.17, 16, .016, .075, steel())
    s = Vector(up).cross(o)
    s = s.normalized() if s.length > .1 else Vector((1, 0, 0))
    handle(c + o * .25, o, r * .9, s, steel(), .013, .07)
    tube("Hinge pin", c + s * r * 1.45 + o * .17 - Vector(up) * .13, c + s * r * 1.45 + o * .17 + Vector(up) * .13, .025, iron(), 10)
    beam(c + s * r * 1.45 + o * .23, c + o * .26, .05, .02, iron(), .003)


def sensor(c, out=(0, 0, 1), high=.16, mat=None, cable=None):
    """A field instrument: threaded stem, hexagon, round housing with a glass face, and a cable gland."""
    if small(.2):
        return
    c, o = Vector(c), Vector(out).normalized()
    along(c, c + o, [(0, .022), (.03, .022), (.03, .014), (high * .7, .014), (high * .7, .028), (high * .85, .028), (high * .85, .018), (high, .018)], [steel()], 8, angle=30)
    s, t = frame(o)
    q = c + o * (high + .045)
    along(q - s * .055, q + s * .055, [(0, 0), (0, .048), (.012, .055), (.10, .055), (.11, .048), (.11, .036), (.104, 0)], [mat or blue(), glass()], 20, lambda k, i: 1 if k == 5 else 0)
    tube("Gland", q - t * .05, q - t * .10, .014, dark(), 8)
    if cable:
        hose(q - t * .10, cable, .008, rubber(), .12, 10, 5)


def motor(a, b, r, mat=None, box_up=(0, 0, 1)):
    """An electric motor with cooling fins, a fan cowl, a terminal box and a lifting eye."""
    a, b = Vector(a), Vector(b)
    m = mat or look("Motor blue", (.05, .12, .20))
    L = (b - a).length
    d = (b - a).normalized()
    along(a, b, [(0, 0), (0, r * .55), (L * .03, r * .9), (L * .10, r * 1.0), (L * .12, r * .88), (L * .74, r * .88), (L * .76, r * 1.02), (L * .97, r * 1.02), (L, r * .92), (L, 0)], [m], 24)
    s, t = frame(d)
    if Q.level == 0:
        for i in range(20):
            q = TAU * i / 20
            u = s * math.cos(q) + t * math.sin(q)
            n = d.cross(u) * r * .018
            p, e = a + d * L * .13, a + d * L * .73
            v = [p + u * r * .86, e + u * r * .86, e + u * r * 1.0, p + u * r * 1.0]
            mesh("Fin", [k + n for k in v] + [k - n for k in v], [(3, 2, 1, 0), (4, 5, 6, 7), (2, 3, 7, 6)], [m], smooth=False)
        for k in (.3, .5, .7):
            along(b - d * .001, b + d * .004, [(0, r * k), (.003, r * k), (.003, r * (k + .1)), (0, r * (k + .1))][::-1], [dark()], 20)
    up = Vector(box_up)
    c = a + d * L * .42 + up * r * 1.08
    box("Terminal box", c, (max(.08, r * .8),) * 3 if r < .2 else (r * .8, r * .8, r * .45), m, .01)
    return d


def pump(at, turn=0.0, size=1.0, mat=None):
    """A pump set on a base frame: spiral casing, coupling guard, finned motor, flanges and drip tray. Water leaves upwards."""
    m = mat or blue()
    with Group() as g:
        for s in (-1, 1):
            beam((s * .26, -.75, .06), (s * .26, .75, .06), .09, .12, grey())
        for y in (-.70, 0, .70):
            beam((-.26, y, .06), (.26, y, .06), .07, .10, grey())
        box("Drip tray", (0, -.5, .125), (.56, .46, .02), steel(), .004)
        n = 28 if Q.level == 0 else 14
        c = Vector((0, -.52, .46))
        # The casing widens as it goes round, like a snail shell.
        pts = [c + Vector((math.cos(TAU * i / n), 0, math.sin(TAU * i / n))) * (.155 + .05 * i / n) for i in range(n + 1)]
        sweep(pts, [.055 + .045 * i / n for i in range(n + 1)], m, 12)
        along(c - Vector((0, .10, 0)), c + Vector((0, .10, 0)), [(0, 0), (0, .19), (.2, .19), (.2, 0)], [m], 28)
        nozzle(c - Vector((0, .08, 0)), (0, -1, 0), .075, .20, m)
        tube("Pump outlet", c + Vector((.2, 0, 0)), c + Vector((.2, 0, .26)), .07, m, 16, .06)
        nozzle(c + Vector((.2, 0, .2)), (0, 0, 1), .06, .16, m)
        bolts(c + Vector((0, .1, 0)), (0, 1, 0), .16, 10, .011, .02)
        along(c + Vector((0, .1, 0)), c + Vector((0, .42, 0)), [(0, .13), (.10, .09), (.32, .09)], [m], 18)
        o = lathe("Coupling guard", [(.105, 0), (.105, .24)], [yellow()], 18)
        o.matrix_world = Matrix.Translation((0, -.16, .46)) @ Matrix.Rotation(-math.pi / 2, 4, "X")
        motor((0, .08, .46), (0, .74, .46), .19, grey())
        for y in (-.42, .2, .56):
            box("Pedestal", (0, y, .22), (.34, .07, .22), m if y < 0 else grey(), .008)
        gauge((-.02, -.72, .80), (0, -1, 0), .055)
        decal((.30, .3, .07), (1, 0, 0), "plate1", .08, lift=.008)
    for o in g.objs:
        o.v = o.v * size
        o.matrix_world = Matrix.Translation(o.matrix_world.translation * size) @ o.matrix_world.to_3x3().to_4x4()
    place(g.objs, at, turn)


def exchanger(a, b, r, mat=None, z0=.25, bands=True):
    """A shell-and-tube heat exchanger lying level, with bolted heads, nozzles and saddles."""
    a, b = Vector(a), Vector(b)
    m = mat or white()
    d = (b - a).normalized()
    L = (b - a).length
    h = r * .9
    along(a, b, [(0, 0), (.02, r * .55), (h * .35, r * .95), (h * .5, r), (h, r), (h, r * 1.22), (h + .05, r * 1.22), (h + .055, r * 1.18), (h + .06, r * 1.22), (h + .11, r * 1.22), (h + .11, r), (L - h - .11, r), (L - h - .11, r * 1.22), (L - h - .06, r * 1.22),
                 (L - h - .055, r * 1.18), (L - h - .05, r * 1.22), (L - h, r * 1.22), (L - h, r), (L - h * .5, r), (L - h * .35, r * .95), (L - .02, r * .55), (L, 0)], [m], 32)
    for q in (h + .055, L - h - .055):
        bolts(a + d * q, d, r * 1.11, 14, .013, .085, iron())
    s = frame(d)[0]
    for k in (.3, .7):
        p = a + d * L * k
        if bands:
            band(p + d * .22, d, r, .05, .008)
        hgt = p.z - r - z0
        box("Leg", (0, 0, 0), (r * 1.5, .06, hgt + r * .5), grey(), .006).matrix_world = Matrix.Translation((p.x, p.y, z0 + (hgt + r * .5) / 2)) @ Matrix((s, d, Vector((0, 0, 1)) if s.cross(d).z > 0 else Vector((0, 0, -1)))).transposed().to_4x4()
        box("Leg base", (0, 0, 0), (r * 1.7, .2, .03), grey(), .004).matrix_world = Matrix.Translation((p.x, p.y, z0 + .02)) @ Matrix((s, d, Vector((0, 0, 1)) if s.cross(d).z > 0 else Vector((0, 0, -1)))).transposed().to_4x4()
    return d


def tray(a, b, wide=.4, n=7, seed=1, posts=None, z0=.25):
    """A ladder-type cable tray with cables of different thickness lying in it."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s = Vector((-d.y, d.x, 0)).normalized()
    m = alu()
    for k in (-1, 1):
        beam(a + s * k * wide / 2, b + s * k * wide / 2, .018, .09, m, 0)
    L = (b - a).length
    if Q.level == 0:
        for i in range(int(L / .3)):
            c = a + d * (i + .5) * .3
            beam(c - s * wide / 2 - Vector((0, 0, .035)), c + s * wide / 2 - Vector((0, 0, .035)), .03, .014, m, 0)
    rnd = random.Random(seed)
    mats = [rubber(), rubber(), look("Blue cable", (.02, .07, .22), "rubber"), look("Orange cable", (.55, .16, .02), "rubber"), look("Grey cable", (.22, .22, .23), "rubber")]
    n = n if Q.level == 0 else 2 if Q.level == 1 else 1
    for i in range(n):
        o = (i - (n - 1) / 2) * wide * .86 / max(n, 1)
        r = rnd.uniform(.010, .024) if Q.level == 0 else wide * .16
        k = max(2, round(L / 1.4))
        pts = [a + d * L * j / k + s * (o + rnd.uniform(-.012, .012)) + Vector((0, 0, r - .028)) for j in range(k + 1)]
        sweep(pts, r, mats[rnd.randrange(5)], 6)
    for q in posts or ():
        c = a + d * q
        beam((c.x, c.y, z0), (c.x, c.y, c.z - .05), .06, .06, grey())
        foot(c.x, c.y, z0, grey(), .2, False)
        beam(c - s * wide * .62 - Vector((0, 0, .065)), c + s * wide * .62 - Vector((0, 0, .065)), .06, .04, grey())


def bollard(x, y, z0=.25, h=.95):
    """A post that stops rovers."""
    lathe("Bollard", [(.09, 0), (.09, h - .06), (.075, h - .015), (.03, h), (.001, h)], [yellow()], 16).location = (x, y, z0)
    for z in (h * .55, h * .78):
        lathe("Bollard band", [(.091, z), (.093, z + .01), (.093, z + .09), (.091, z + .1)], [dark()], 16).location = (x, y, z0)
    lathe("Bollard base", [(.17, 0), (.17, .02), (.09, .025)], [iron()], 16).location = (x, y, z0)
    bolts((x, y, z0 + .02), (0, 0, 1), .135, 4, .013, .02)


def beacon(c, mat=None):
    """A warning lamp in a wire cage."""
    c = Vector(c)
    lathe("Beacon base", [(.075, 0), (.075, .04), (.06, .05)], [iron()], 16).location = c
    lathe("Beacon", [(.05, .05), (.05, .13), (.03, .16), (.001, .165)], [mat or redlamp()], 16).location = c
    if Q.level == 0:
        for i in range(4):
            a = TAU * i / 4
            u = Vector((math.cos(a), math.sin(a), 0))
            sweep([c + u * .07 + Vector((0, 0, .04)), c + u * .07 + Vector((0, 0, .15)), c + u * .04 + Vector((0, 0, .185)), c + Vector((0, 0, .19))], .005, steel(), 5)


def cooler(c, size, n, turn=0.0, mat=None):
    """Upright radiator panels in a row between two headers. Each one has tubes on both faces and bolted joints."""
    w, d, h = size
    m = mat or white()
    with Group() as g:
        for i in range(n):
            x = (i - (n - 1) / 2) * w / max(1, n - 1)
            box("Radiator", (x, 0, h / 2), (.022, d, h), m, .006)
            for s in (-1, 1):
                box("Radiator edge", (x, s * d / 2, h / 2), (.045, .035, h + .03), alu(), .004)
            k = round(d / .28) if Q.level == 0 else round(d / .8) if Q.level == 1 else 0
            for j in range(k):
                y = -d / 2 + (j + .5) * d / k
                for s in (-1, 1):
                    tube("Radiator tube", (x + s * .014, y, .03), (x + s * .014, y, h - .03), .013, m, 6, caps=False)
            for z in (0, h):
                tube("Radiator header", (x, -d / 2, z), (x, d / 2, z), .036, alu(), 10)
            for s in (-1, 1):
                pipe([(x, s * d * .44, 0), (x, s * d * .44, -.32)], .022, steel(), 8)
                band((x, s * d * .44, -.14), (0, 0, 1), .022, .05, .012, iron(), 8)
        for s in (-1, 1):
            tube("Main header", (-w / 2 - .3, s * d * .44, -.36), (w / 2 + .3, s * d * .44, -.36), .075, steel(), 14)
            for q in (-1, 1):
                along((q * (w / 2 + .3), s * d * .44, -.36), (q * (w / 2 + .4), s * d * .44, -.36), [(0, .13), (.03, .13), (.03, 0)], [iron()], 16)
            beam((-w / 2 - .1, s * d * .30, -.03), (w / 2 + .1, s * d * .30, -.03), .08, .06, grey())
    place(g.objs, c, turn)


# ------------------------------------------------------------ Saving triangles
CLEAR = {"glass", "film", "grate", "decal", "leaf"}     # what lies behind these can be seen


def flat_caps(part):
    """Round parts close their flat ends with a ring of quads to a tiny hole. One flat face looks the same."""
    v, f = part.v, part.f
    if part.name.startswith(("Hose", "Shelter")) or len(f) < 6 or len(f[0]) != 4:
        return
    n = f[0][3]                         # corners in each ring
    if n < 3 or len(v) % n or f[0] != (0, 1, n + 1, n) or len(f) != len(v) - n:
        return
    rows, drop, more = len(v) // n, set(), []
    for tip, rim, k in ((0, 1, 0), (rows - 1, rows - 2, rows - 2)):
        a, b = v[tip * n:tip * n + n], v[rim * n:rim * n + n]
        if rows < 3 or np.ptp(a, 0).max() > .004 or abs(b[:, 2] - a[0, 2]).max() > 1e-6:
            continue
        ring = list(range(rim * n, rim * n + n))
        ids = range(k * n, k * n + n)
        if part.m and len({part.m[i] for i in ids}) > 1:
            continue
        drop.update(ids)
        more.append((tuple(ring[::-1] if k == 0 else ring), k * n))
    if not more:
        return
    keep = [i for i in range(len(f)) if i not in drop]
    part.f = [f[i] for i in keep] + [q for q, _ in more]
    for key in ("m", "wear"):
        old = getattr(part, key)
        if old:
            setattr(part, key, [old[i] for i in keep] + [old[i] for _, i in more])
    if part.uv:
        part.uv = [part.uv[i] for i in keep] + [[tuple(v[j][:2]) for j in q] for q, _ in more]


def seen_from():
    """Directions spread evenly over a ball."""
    n, g = 44, math.pi * (3 - math.sqrt(5))
    return [Vector((math.sqrt(1 - z * z) * math.cos(g * i), math.sqrt(1 - z * z) * math.sin(g * i), z)) for i, z in ((i, 1 - (2 * i + 1) / n) for i in range(n))]


def trim(near=.25):
    """Leaves out faces that nobody can see: buried ends, backs of plates and undersides that rest on something.

    From many spots on each face it looks in all directions. A face stays when one look gets out into the open,
    or reaches the front of something at least near metres away.
    """
    from mathutils.bvhtree import BVHTree
    for p in PARTS:
        flat_caps(p)
    V, F, base, world = [], [], 0, []
    for p in PARTS:
        q = p.points()
        world.append(q)
        for i, face in enumerate(p.f):
            if p.mats[p.m[i] if p.m else 0].kind not in CLEAR:
                k = [base + j for j in face]
                F.append(k[::-1] if p.flip else k)
        V += q.tolist()
        base += len(q)
    tree, looks = BVHTree.FromPolygons(V, F), seen_from()
    gone = total = 0
    ray, start = tree.ray_cast, time.time()

    def open_(c, n):
        c = c + n * .002
        low = -.4 if c.z < 3 else -.95  # nobody looks up from under the ground
        for d in (n, *looks):
            if d.z < low or d.dot(n) < .05:
                continue
            _, m, _, far = ray(c, d, 3)
            if far is None or (far > near and m.dot(d) < 0):
                return True
        return False

    for p, q in zip(PARTS, world):
        keep, area = [], np.zeros((len(p.f), 3))
        for k in {len(face) for face in p.f}:       # the direction of every face, all of one size at a time
            ids = [i for i, face in enumerate(p.f) if len(face) == k]
            a = q[np.array([p.f[i] for i in ids])]
            area[ids] = np.cross(a, np.roll(a, -1, 1)).sum(1)
        for i, face in enumerate(p.f):
            total += 1
            a = q[list(face)]
            n = area[i]
            size = math.sqrt(n @ n)
            if size < 1e-12 or p.mats[p.m[i] if p.m else 0].kind in ("soil", *CLEAR):
                keep.append(i)
                continue
            n = Vector(n / size * (-1 if p.flip else 1))
            mid = a.mean(0)
            if open_(Vector(mid), n):
                keep.append(i)
                continue
            wide = np.linalg.norm(a - mid, axis=1).max()
            if len(a) == 4:
                k, h = (min(24, 2 + int(math.dist(a[0], e) / .15)) for e in (a[1], a[3]))
                s, r = np.meshgrid((np.arange(k) + .5) / k, (np.arange(h) + .5) / h)
                s, r = s.reshape(-1, 1), r.reshape(-1, 1)
                spots = (a[0] * (1 - s) + a[1] * s) * (1 - r) + (a[3] * (1 - s) + a[2] * s) * r
            elif wide < .5:
                spots = np.concatenate([mid + (a - mid) * r for r in (.45, .92)])
            else:
                keep.append(i)          # a large odd shape: leave it alone
                continue
            if any(open_(Vector(s), n) for s in spots.tolist()):
                keep.append(i)
        if len(keep) < len(p.f):
            gone += len(p.f) - len(keep)
            p.m = [p.m[i] for i in keep] if p.m else p.m
            p.uv = [p.uv[i] for i in keep] if p.uv else p.uv
            p.wear = [p.wear[i] for i in keep] if p.wear else p.wear
            p.f = [p.f[i] for i in keep]
    PARTS[:] = [p for p in PARTS if len(p.f)]
    print(f"TRIM {gone} of {total} faces hidden, {sum(len(f) - 2 for p in PARTS for f in p.f)} triangles left, {time.time() - start:.0f} s", flush=True)


def lean(off=.003):
    """Call this first in a large object: thin round parts get no more sides than the eye can tell apart."""
    Q.off = off * (1, 3.5, 10)[Q.level]
    if Q.level == 0:
        Q.size = 1.6                    # long pipes and beams are cut into fewer lengths for the baked light
