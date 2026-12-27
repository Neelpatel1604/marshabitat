"""Crew rover: 6 m long, 5.2 m wide and 3.8 m tall, the size planned for Toyota and JAXA's pressurised moon rover.

The body, cabin and layout are our own design. From photos and papers: six wheels that each drive and steer on
their own, thin metal wheels with wavy treads and springy spokes like those on NASA's Mars rovers, a wide
raked windscreen, a heat radiator on the roof, and a hatch at the back.
"""
from kit import *

VIEWS = [("front", (0, 0, 1.9), (.75, 1, .25), 11), ("back", (0, 0, 1.9), (-.75, -1, .3), 11), ("side", (0, 0, 1.9), (1, .05, .08), 11), ("wheel", (2.1, 1.0, 1.1), (1, .55, .12), 4.6),
         ("nose", (0, 2.4, 2.3), (-.45, 1, .22), 5.2), ("roof", (0, -.3, 3.4), (.7, .55, .9), 7.5), ("hatch", (0, -2.8, 2.0), (.45, -1, .1), 5), ("under", (1.0, 0, .9), (.75, 1, -.12), 6)]
BUTTON = ("", (0, 0, 1.75), (.75, 1, .3), 11.5)

RAD, WIDE = .85, .72                    # wheels


def tread(): return look("Wheel skin", (.60, .60, .605), "metal")
def cream(): return look("Rover shell", (.70, .69, .665), "shell")
def seam(): return look("Rover seam", (.075, .077, .082))


def wheel(r=RAD, w=WIDE, bars=44, spokes=10, wave=.035):
    """A metal wheel standing at the origin with its axle along x and its outer face towards +x.
    A thin crowned skin with wavy treads, a stiffening ring inside, bent spring spokes, and a hub with its motor."""
    h, t = w / 2, r * .032
    k = r / .85
    skin = tread()
    crown = lambda x: r + .012 * k * (1 - (x / h) ** 2)
    rows = 6 if Q.level == 0 else 2
    out = [(h + x, crown(x)) for x in np.linspace(-h + .012 * k, h - .012 * k, rows)]
    prof = [(0, r - t * 1.6), (0, r - t * .4)] + out + [(w, r - t * .4), (w, r - t * 1.6), (w - .02 * k, r - t * 1.6), (w - .025 * k, r - t * .7), (.025 * k, r - t * .7), (.02 * k, r - t * 1.6), (0, r - t * 1.6)]
    if Q.level:                         # from further away only the outline of the rim counts
        prof = [(0, r - t * 1.6), (0, r - t * .4), (h, r + .012 * k), (w, r - t * .4), (w, r - t * 1.6), (0, r - t * 1.6)]
    along((-h, 0, 0), (h, 0, 0), prof, [skin], 64)
    n = bars if Q.level == 0 else round(bars * .4) if Q.level == 1 else 0
    v, f = [], []
    steps = 10 if Q.level == 0 else 4
    high, thick = .034 * k, .0065 * k
    for i in range(n):                  # treads, each one a shallow wave across the wheel
        b = len(v)
        for j in range(steps + 1):
            q = 2 * j / steps - 1
            a = TAU * i / n + wave * math.sin(q * math.pi)
            top = crown(q * h) + high * min(1, (1 - abs(q)) * 9 + .35)
            for rr, d in ((r - .004, -1), (top, -.7), (top, .7), (r - .004, 1)):
                e = a + d * thick / r
                v.append((q * h * .985, rr * math.cos(e), rr * math.sin(e)))
        for j in range(steps):
            p = b + j * 4
            f += [(p + m, p + m + 1, p + m + 5, p + m + 4) for m in range(3)]
        f += [(b, b + 3, b + 2, b + 1), (b + steps * 4, b + steps * 4 + 1, b + steps * 4 + 2, b + steps * 4 + 3)]
    if n:
        mesh("Treads", v, [q[::-1] for q in f], [skin], angle=35, wear=[1] * len(f))
    x0 = w * .12                        # the spokes sit a little outside the middle
    along((x0 - .035 * k, 0, 0), (x0 + .035 * k, 0, 0), [(0, r - t * .8), (0, r - t * 2.9), (.07 * k, r - t * 2.9), (.07 * k, r - t * .8)][::-1], [iron()], 48)
    hub = r * .27
    for i in range(spokes):
        def flat(u, q, a=TAU * i / spokes):
            rr = hub * .92 + (r - t * 2.7 - hub * .92) * u
            e = a + .52 * math.sin(u * math.pi * .92) * (1 - u * .25)
            return (x0 + (q - .5) * w * (.34 - .10 * math.sin(u * math.pi)), rr * math.cos(e), rr * math.sin(e))
        s = sheet("Spoke", flat, 12 if Q.level == 0 else 8, 2 if Q.level < 2 else 1, look("Spring metal", (.40, .39, .385), "metal"), .008 * k, 70)
        if Q.level == 0:
            for q in (.28, .72):        # bolts through the ring
                p = Vector(flat(.965, q))
                bolt(p, -Vector((0, p.y, p.z)), .011 * k, steel())
    # Hub: motor drum with cooling fins, a stepped cap, and two rings of bolts.
    p = [(-.30 * w, 0), (-.30 * w, hub * .80), (-.27 * w, hub * .86)]
    if Q.level == 0:
        for i in range(5):
            q = (-.24 + i * .06) * w
            p += [(q, hub * .86), (q, hub * .98), (q + .025 * w, hub * .98), (q + .025 * w, hub * .86)]
    p += [(.08 * w, hub * .94), (.27 * w, hub * .94), (.28 * w, hub * .90), (.28 * w, hub * .62), (.33 * w, hub * .58), (.35 * w, hub * .50), (.35 * w, hub * .28), (.37 * w, hub * .26), (.37 * w, 0)]
    if Q.level:
        p = [(-.30 * w, 0), (-.30 * w, hub * .86), (.27 * w, hub * .94), (.28 * w, hub * .62), (.35 * w, hub * .50), (.35 * w, 0)]
    along((0, 0, 0), (1, 0, 0), p, [iron(), alu()], 32, lambda j, i: 1 if j >= len(p) - (7 if Q.level == 0 else 3) else 0)
    bolts((.28 * w, 0, 0), (1, 0, 0), hub * .76, 10, .013 * k, .010 * k)
    bolts((.35 * w, 0, 0), (1, 0, 0), hub * .39, 6, .009 * k, .007 * k)


def spring(a, b, r, wire, turns, mat):
    """A coil spring round a damper."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s, t = frame(d)
    n = (b - a).length
    along(a, b, [(0, 0), (0, r * .55), (n * .52, r * .55), (n * .54, r * .3), (n, r * .3), (n, 0)], [iron(), steel()], 14, lambda k, i: 1 if k >= 3 else 0)
    for q in (.08, .92) if Q.level == 0 else ():
        along(a.lerp(b, q) - d * .012, a.lerp(b, q) + d * .012, [(0, 0), (0, r * 1.15), (.024, r * 1.15), (.024, 0)], [iron()], 18)
    if Q.level < 2:
        turns = turns if Q.level == 0 else 5
        k = turns * (12 if Q.level == 0 else 8)
        sweep([a.lerp(b, .1 + .8 * i / k) + (s * math.cos(TAU * i * turns / k) + t * math.sin(TAU * i * turns / k)) * r for i in range(k + 1)], wire, mat, 7)
    for q in (a, b) if Q.level == 0 else ():
        tube("Spring eye", q - s * r * .7, q + s * r * .7, r * .36, steel(), 12)


# ------------------------------------------------------------ The body, as a function of angle and distance along the rover
TOPS = [(-2.90, .98, 1.72, 3.02), (-2.84, 1.26, 1.50, 3.26), (-2.66, 1.46, 1.34, 3.47), (-2.2, 1.55, 1.28, 3.55), (0, 1.56, 1.27, 3.56), (1.2, 1.56, 1.27, 3.56), (1.75, 1.545, 1.28, 3.50),
        (2.2, 1.49, 1.31, 3.27), (2.55, 1.39, 1.37, 2.92), (2.80, 1.22, 1.46, 2.52), (2.93, 1.00, 1.58, 2.20)]
_skin = skin_of([(y, w, (hi - lo) / 2, 0, (hi + lo) / 2) for y, w, lo, hi in TOPS], .42)


def body(a, y, out=0.0):
    """Angle 0 is the -x side, pi / 2 the roof and pi the +x side."""
    p = _skin(a, y, out)
    return Vector((-p.x, p.z, p.y))


def normal(a, y):
    a = math.radians(a)
    return (body(a + .01, y) - body(a - .01, y)).cross(body(a, min(y + .01, 2.93)) - body(a, y - .01)).normalized()


def on(a, y, out=0.0): return body(math.radians(a), y, out)


def shell_mesh(holes):
    """The pressure hull with real openings for the windows, and a lining inside the cabin."""
    ys = sorted({*np.linspace(-2.90, 2.93, (34, 16, 9)[Q.level]).round(3), -2.90, -2.87, -2.84, -2.78, 2.86, 2.93} - {0} if Q.level == 0 else {*np.linspace(-2.90, 2.93, (34, 16, 9)[Q.level]).round(3), -2.84, 2.2, 2.8})
    an = {*np.linspace(0, 360, (72, 36, 20)[Q.level] + 1).round(2)}
    if Q.level < 2:
        for a0, a1, y0, y1 in holes:
            ys = [y for y in ys if abs(y - y0) > .03 and abs(y - y1) > .03] + [y0, y1]
            an = {a for a in an if all(abs((a - e + 180) % 360 - 180) > 1.2 for e in (a0, a1))} | {a0 % 360, a1 % 360}
    an = sorted(an - {360.0} | {0.0})
    ys = sorted(ys)
    n = len(an)
    inside_ = lambda a, y: any((a - a0) % 360 < (a1 - a0) and y0 < y < y1 for a0, a1, y0, y1 in holes)

    def skin(out, lo, mats, flip, pick):
        yy = [y for y in ys if y >= lo]
        v = [on(a, y, out) for y in yy for a in an]
        f, m = [], []
        for k in range(len(yy) - 1):
            for i in range(n):
                a = an[i] + ((an[(i + 1) % n] - an[i]) % 360) / 2
                y = (yy[k] + yy[k + 1]) / 2
                if Q.level < 2 and inside_(a, y):
                    continue
                q = (k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)
                f.append(q[::-1] if flip else q)
                m.append(pick(a, y))
        for k, turn in ((0, True), (len(yy) - 1, False)):
            q = tuple(k * n + i for i in range(n))
            f.append(q[::-1] if turn != flip else q); m.append(pick(0, yy[k]))
        add(Part("Hull", v, f, mats, m, angle=50))
    skin(0, -9, [seam(), cream(), quilt()], False, lambda a, y: 2 if 222 < a < 318 and -2.5 < y < 2.3 else 1 if y > 1.22 or y < -2.5 else 0)
    if Q.level < 2:
        skin(-.055, .75, [look("Cabin lining", (.30, .29, .27), "shell")], True, lambda a, y: 0)


def plate(a0, a1, y0, y1, mat, screws=True, out=.018):
    """A cover plate with rolled edges and screws along its rim."""
    na = max(4, int(abs(a1 - a0) / 6))
    cover(body, a0, a1, y0, y1, mat, out, .012, na + 4, max(4, int((y1 - y0) / .22)), .008)
    if screws and Q.level == 0:
        p, q = 1.6 * (1 if a1 > a0 else -1), .045
        long = (on(a1, y0) - on(a0, y0)).length
        for i in range(max(2, round((y1 - y0) / .30)) + 1):
            y = y0 + q + (y1 - y0 - 2 * q) * i / max(2, round((y1 - y0) / .30))
            for a in (a0 + p, a1 - p):
                bolt(on(a, y, out), normal(a, y), .0085, iron())
        for i in range(1, max(1, round(long / .32))):
            a = a0 + (a1 - a0) * i / max(1, round(long / .32))
            for y in (y0 + q, y1 - q):
                bolt(on(a, y, out), normal(a, y), .0085, iron())


def window(a0, a1, y0, y1, corner=.12):
    """A clear pane in a rounded, bolted frame, over an opening in the hull."""
    if Q.level == 2:
        cover(body, a0, a1, y0, y1, glass(), .02, .01, 8, 5)
        return
    cover(body, a0, a1, y0, y1, pane(), .012, .010, 16, 10)
    deg = (on(a1, (y0 + y1) / 2) - on(a0, (y0 + y1) / 2)).length / abs(a1 - a0)

    def loop(grow, out):
        pts = []
        ra, ry = (corner + grow) / deg, corner + grow
        A0, A1, Y0, Y1 = a0 - grow / deg, a1 + grow / deg, y0 - grow, y1 + grow
        side = 6 if Q.level == 0 else 3
        for (ca, cy, t0) in ((A1 - ra, Y1 - ry, 0), (A0 + ra, Y1 - ry, 90), (A0 + ra, Y0 + ry, 180), (A1 - ra, Y0 + ry, 270)):
            for i in range(side + 1):
                t = math.radians(t0 + 90 * i / side)
                pts.append((ca + ra * math.cos(t), cy + ry * math.sin(t)))
        full = []                       # more points on the straight sides, so that they follow the curve of the body
        for p, q in zip(pts, pts[1:] + pts[:1]):
            m = max(1, round(math.hypot((q[0] - p[0]) * deg, q[1] - p[1]) / (.12 if Q.level == 0 else .3)))
            full += [(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m) for i in range(m)]
        return full
    base = loop(0, 0)
    flat, up, side = [on(*q) for q in base], [normal(*q) for q in base], []
    for i in range(len(base)):          # away from the pane, along the body
        d = flat[(i + 1) % len(base)] - flat[i - 1]
        side.append(d.cross(up[i]).normalized())

    def ring(name, steps, mat):
        n = len(base)
        rows = [[flat[i] + side[i] * g + up[i] * o for i in range(n)] for g, o in steps]
        v = [p for r in rows for p in r]
        f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rows) - 1) for i in range(n)]
        mesh(name, v, [q[::-1] for q in f], [mat], angle=45)
    ring("Window seal", [(-.035, .008), (-.032, .022), (-.005, .024), (.0, .018)], rubber())
    ring("Window frame", [(-.008, .010), (-.004, .034), (.004, .038), (.050, .038), (.058, .030), (.062, -.01)], look("Window frame", (.115, .118, .125)))
    if Q.level == 0:
        n = len(base)
        for i in range(0, n, 2):
            bolt(flat[i] + side[i] * .028 + up[i] * .038, up[i], .0075)


def headlight(c, out, r):
    c, o = Vector(c), Vector(out).normalized()
    along(c - o * .09, c + o, [(0, 0), (0, r * .7), (.05, r * 1.12), (.115, r * 1.18), (.125, r * 1.10), (.125, r), (.085, r * .92)], [iron()], 24)
    along(c, c + o, [(-.006, r * .93), (.012, r * .5), (.016, 0)], [lamp()], 20)
    if Q.level == 0:
        s, t = frame(o)
        for q in (-.4, .4):
            tube("Lamp guard", c + t * q * r - s * r * .95 + o * .042, c + t * q * r + s * r * .95 + o * .042, .005, iron(), 6)


def cabin():
    """What can be seen through the windscreen: two seats, a dashboard with screens, sticks, and a warm lamp."""
    d = look("Seat", (.10, .105, .115), "cloth")
    box("Cabin floor", (0, 1.7, 1.66), (2.5, 1.9, .06), iron(), 0)
    box("Cabin wall", (0, .80, 2.45), (2.8, .05, 1.9), look("Cabin wall", (.36, .35, .33), "shell"), 0)
    box("Inner door", (0, .835, 2.40), (.74, .03, 1.5), pale(), .03)
    for s in (-1, 1):
        x = s * .52
        loft([(1.98, .25, .26, x, 1.42), (2.03, .28, .28, x, 1.42), (2.09, .26, .27, x, 1.42)], [d], 20, .5)
        with Group() as g:
            loft([(0, .24, .055, 0, 0), (.12, .27, .075, 0, 0), (.5, .27, .065, 0, 0), (.62, .20, .05, 0, 0)], [d], 20, .5)
            loft([(.66, .13, .04, 0, .01), (.70, .15, .05, 0, .01), (.84, .14, .045, 0, .01)], [d], 16, .5)
            for q in (-.12, .12):
                box("Seat belt", (q, .072, .30), (.05, .008, .56), look("Load strap", (.55, .20, .02), "cloth"), 0)
        place(g.objs, (x, 1.16, 2.06), 0, .22)
        tube("Seat post", (x, 1.42, 1.68), (x, 1.42, 1.98), .07, iron(), 12)
        for q in (-.31, .31):
            box("Arm rest", (x + q, 1.42, 2.28), (.07, .36, .05), dark(), .015)
        along((x + .31, 1.62, 2.30), (x + .31, 1.62, 2.46), [(0, .035), (.03, .022), (.08, .02), (.13, .028), (.16, .015), (.16, 0)], [dark()], 12)
    prism("Dashboard", [(-1.2, 1.9), (1.2, 1.9), (1.05, 2.26), (-1.05, 2.26)], 1.98, 2.36, dark(), .04)
    for x, k in ((-.62, "screen1"), (0, "screen3"), (.62, "screen2")):
        with Group() as g:
            box("Screen case", (0, 0, 0), (.50, .03, .34), dark(), .008)
            decal((0, -.016, 0), (0, -1, 0), k, .30, mat=screen())
        place(g.objs, (x, 1.97, 2.34), 0, -.25)
    box("Cabin lamp", (0, 1.30, 3.42), (1.1, .16, .03), warm(), .008)
    box("Switch panel", (0, 1.62, 3.36), (.8, .34, .05), dark(), .01)
    decal((0, 1.62, 3.334), (0, 0, -1), "lights", .26, (0, 1, 0), mat=screen())


def hatch():
    """The way out: a rounded pressure door in a deep frame, facing +y, with its sill at z = 0."""
    w, p = cream(), pale()
    door = lambda q: [(-.40 - q, .0 - q), (.40 + q, .0 - q), (.52 + q, .12), (.52 + q, 1.38), (.36 + q * .7, 1.56 + q), (-.36 - q * .7, 1.56 + q), (-.52 - q, 1.38), (-.52 - q, .12)]
    prism("Hatch housing", door(.20), -.32, .02, w, .03)
    prism("Hatch frame", door(.12), .0, .07, rust(), .018)
    prism("Hatch gap", door(.015), .06, .072, rubber())
    prism("Hatch", door(-.015), .03, .112, w, .022)
    prism("Hatch rib", door(-.10), .10, .128, p, .010)
    porthole((0, .20, 1.18), (0, 1, 0), .15)
    for z in (.30, .78, 1.22):
        tube("Hinge", (-.60, .10, z - .08), (-.60, .10, z + .08), .028, iron(), 12)
        box("Hinge leaf", (-.51, .118, z), (.17, .018, .08), steel(), .003)
        box("Clamp", (.57, .10, z), (.12, .06, .07), iron(), .010)
        bolt((.57, .13, z), (0, 1, 0), .012)
    tube("Wheel hub", (0, .11, .62), (0, .21, .62), .032, iron(), 14)
    n = 24
    sweep([(math.cos(TAU * i / n) * .14, .205, .62 + math.sin(TAU * i / n) * .14) for i in range(n + 1)], .011, red(), 8, False)
    for i in range(3):
        a = TAU * i / 3 + .5
        tube("Spoke", (0, .195, .62), (.14 * math.cos(a), .205, .62 + .14 * math.sin(a)), .008, red(), 6)
    decal((0, .130, .30), (0, 1, 0), "arrow", .13)
    decal((.30, .130, .84), (0, 1, 0), "suit", .12)
    if Q.level == 0:
        for q in (-1, 1):
            bolt_row((q * .605, .068, .2), (q * .605, .068, 1.35), (0, 1, 0), 7, .009, iron())


def running_gear():
    """Frame, battery box, wheels with their own springs, arms, steering and guards."""
    g, i_ = grey(), iron()
    for s in (-1, 1):
        box("Frame rail", (s * .72, -.05, 1.05), (.11, 5.1, .20), g, .015)
        box("Rail lip", (s * .72, -.05, 1.16), (.20, 5.1, .02), g, .004)
        for y in np.arange(-2.4, 2.5, .4) if Q.level == 0 else ():
            along((s * .776, y, 1.05), (s * .776 + s, y, 1.05), [(0, .036), (.004, .034), (.004, .026), (.001, 0)], [i_, dark()], 14, lambda k, i: 1 if k >= 2 else 0)
    for y in (-2.5, -1.0, 1.0, 2.4):
        tube("Cross tube", (-.72, y, 1.05), (.72, y, 1.05), .055, g, 14)
    box("Battery case", (0, 0, 1.02), (1.18, 1.75, .36), alu(), .03)
    for y in np.linspace(-.75, .75, 7):
        box("Battery rib", (0, y, .845), (1.10, .04, .03), alu(), .005)
    box("Skid plate", (0, 1.75, .93), (1.1, 1.1, .03), alu(), .006)
    box("Pump case", (0, -1.75, 1.02), (.9, 1.0, .30), pale(), .025)
    for s in (-1, 1):
        for q in (-.12, .0, .12):
            pipe([(s * .25 + q, -2.3, .84), (s * .25 + q, -1.0, .84), (s * .45 + q * .4, -.9, .80), (s * .55 + q * .3, .95, .80), (s * .55 + q * .3, 2.2, .98)], .016, (steel(), brass(), rubber())[round(q / .12) + 1], 8)
    # One corner, built at y = 0 on the +x side, then copied to all six.
    with Group() as c:
        hub = Vector((2.2, 0, RAD))
        box("Upright", (1.70, 0, .86), (.12, .22, .62), i_, .03)
        along((1.62, 0, RAD), (2.0, 0, RAD), [(0, 0), (0, .17), (.03, .20), (.16, .20), (.18, .16), (.38, .16), (.38, 0)], [i_], 24)
        bolts((1.655, 0, RAD), (1, 0, 0), .165, 8, .014, .015)
        for z0, x0, d, z1 in ((.80, .80, .36, .60), (1.12, .86, .26, 1.13)):
            if Q.level == 0:
                ball((1.70, 0, z1), .055, steel(), 14)
            for q in (-1, 1):
                tube("Arm", (x0, q * d, z0), (1.68, q * .035, z1), .043, g, 12, .034, caps=Q.level == 0)
                if Q.level == 0:
                    tube("Arm bush", (x0, q * d - .07, z0), (x0, q * d + .07, z0), .058, i_, 14)
                box("Arm bracket", (x0 - .05, q * d, z0), (.08, .05, .16), g, .008 if Q.level == 0 else 0)
            if Q.level < 2:
                tube("Arm web", (x0 + .32, d * .62, z0 + (z1 - z0) * .4), (x0 + .32, -d * .62, z0 + (z1 - z0) * .4), .028, g, 10)
        for q in (-1, 1):
            spring((1.42, q * .11, .68), (1.16, q * .15, 1.40), .062, .011, 8, rust())
        box("Spring mount", (1.14, 0, 1.40), (.18, .46, .10), i_, .02 if Q.level == 0 else 0)
        tube("Steering rod", (1.0, .17, .94), (1.66, .15, .96), .02, steel(), 10)
        for p in ((1.0, .17, .94), (1.66, .15, .96)) if Q.level == 0 else ():
            ball(p, .034, i_, 12)
        if Q.level < 2:
            tube("Steering motor", (1.0, .05, .94), (1.0, .29, .94), .055, dark(), 16)
        for q in range((3, 1, 0)[Q.level]):              # power and data for the wheel motor, with slack for steering
            sweep(curve((.86, -.10 - q * .035, 1.20), (1.30, -.22 - q * .05, 1.48), (1.62, -.26 - q * .03, 1.28), (1.66, -.09 - q * .02, 1.02), 16), .011, (rubber(), look("Orange cable", (.55, .16, .02), "rubber"), rubber())[q], 7)
        # Guard over the wheel, rolled at both edges, held by two stays.
        rr = 1.0
        def guard(u, v):
            a = math.radians(27 + 126 * u)
            e = max(0, abs(v - .5) * 2 - .9) * 10
            q = rr - .035 * e * e
            return (1.80 + .79 * v, q * math.cos(a), RAD + q * math.sin(a))
        sheet("Wheel guard", guard, (22, 18, 14)[Q.level], (16, 8, 4)[Q.level], cream(), .014, 60)
        for a in (55, 125) if Q.level < 2 else ():
            a = math.radians(a)
            p = Vector((1.86, rr * .945 * math.cos(a), RAD + rr * .945 * math.sin(a)))
            tube("Guard stay", (1.50, p.y, p.z + .02), p + Vector((.62, 0, 0)), .017, i_, 8)
        for u in (.02, .98):            # rubber flaps
            p, q = Vector(guard(u, .06)), Vector(guard(u, .94))
            d = -1 if u > .5 else 1
            mesh("Mud flap", [p, q, q + Vector((0, d * .07, -.24)), p + Vector((0, d * .07, -.24)), p + Vector((0, d * .012, 0)), q + Vector((0, d * .012, 0)), q + Vector((0, d * .082, -.24)), p + Vector((0, d * .082, -.24))],
                 [t if d < 0 else t[::-1] for t in ((0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (0, 3, 7, 4), (2, 1, 5, 6))], [rubber()], smooth=False)
            for t in (.15, .5, .85):
                bolt(p.lerp(q, t) + Vector((0, d * .015, -.03)), (0, d, .2), .010)
    with Group() as w:
        wheel()
    corner = [Matrix.Translation((0, y, 0)) for y in (-2.0, 0, 2.0)]
    base = list(c.objs)
    for o in base:
        o.matrix_world = Matrix.Translation((0, 0, 0)) @ o.matrix_world
    copies(base, [corner[0], corner[2]])
    allc = PARTS[PARTS.index(base[0]):PARTS.index(w.objs[0])] + PARTS[PARTS.index(w.objs[-1]) + 1:]
    mirror(allc)
    rnd = random.Random(4)
    spots = []
    for s in (1, -1):
        for y in (-2.0, 0, 2.0):
            steer = math.radians({2.0: 7, -2.0: -5}.get(y, 0))
            m = Matrix.Translation((s * 2.2, y, RAD)) @ Matrix.Rotation(steer, 4, "Z") @ Matrix.Rotation(rnd.uniform(0, 6), 4, "X")
            spots.append(m @ (Matrix() if s > 0 else Matrix.Rotation(math.pi, 4, "Z")))
    copies(w.objs, spots[1:])
    move(w.objs, spots[0])


def roof():
    g, p = grey(), pale()
    # Radiator: a framed panel with tubes and thin fins, standing on feet.
    with Group() as r:
        box("Radiator tray", (0, 0, 0), (2.10, 2.30, .03), alu(), .004)
        for s in (-1, 1):
            box("Radiator side", (s * 1.06, 0, .035), (.05, 2.36, .10), p, .008)
            box("Radiator end", (0, s * 1.16, .035), (2.10, .05, .10), p, .008)
            tube("Header pipe", (-1.0, s * 1.07, .055), (1.0, s * 1.07, .055), .026, steel(), 12)
            for y in (-.8, 0, .8):
                box("Radiator foot", (s * .95, y, -.05), (.09, .09, .09), g, .008 if Q.level == 0 else 0)
        n = 46 if Q.level == 0 else 14 if Q.level == 1 else 0
        for i in range(n):
            box("Radiator fin", (0, -1.0 + 2.0 * i / (n - 1), .042), (2.04, .006 if Q.level == 0 else .02, .062), white(), 0)
        for i in range(9 if Q.level == 0 else 0):
            tube("Radiator tube", (-.92 + i * .23, -1.07, .055), (-.92 + i * .23, 1.07, .055), .011, brass(), 8, caps=False)
        decal((.80, 1.187, .035), (0, 1, 0), "hot", .08)
    place(r.objs, (0, -1.10, 3.63))
    pipe([(.85, .02, 3.70), (.85, .28, 3.70), (.85, .30, 3.50)], .028, quilt(), 12)
    pipe([(.70, .02, 3.70), (.70, .28, 3.70), (.70, .30, 3.50)], .028, quilt(), 12)
    for s in (-1, 1):                   # long grab rails on both roof edges
        y = [-2.3, -1.2, 0, 1.1]
        q = [on(90 - s * 38, a, .10) for a in y]
        sweep(q, .021, yellow(), 9)
        for a, b in zip(y, q):
            tube("Rail stand", on(90 - s * 38, a, -.01), b, .014, yellow(), 8)
            along(on(90 - s * 38, a, .010), b, [(0, .036), (.006, .034), (.008, .015)], [yellow()], 12)
    # Lamp bar over the windscreen.
    with Group() as b:
        box("Lamp bar", (0, 0, 0), (1.9, .09, .10), dark(), .02)
        for i in range(8):
            x = -.80 + i * .2286
            box("Lamp cup", (x, .045, 0), (.17, .02, .075), iron(), .008)
            box("Lamp", (x, .056, 0), (.145, .012, .055), lamp(), .004)
        for s in (-1, 1):
            box("Bar foot", (s * .8, -.02, -.09), (.05, .06, .12), g, .008)
    place(b.objs, (0, 1.66, 3.67), 0, -.12)
    # Camera mast, lidar, dish and whips.
    tube("Camera mast", (.85, .95, 3.52), (.85, .95, 3.76), .035, p, 14)
    along((.85, .95, 3.70), (.85, .95, 3.78), [(0, .035), (.01, .055), (.06, .055), (.07, .035)], [iron()], 18)
    camera((.85, .97, 3.835), -.1, 0, .95)
    along((-.85, 1.05, 3.54), (-.85, 1.05, 4), [(0, .11), (.02, .11), (.03, .085), (.10, .085), (.105, .09), (.185, .09), (.20, .08), (.21, .04), (.21, 0)], [p, glass()], 28, lambda k, i: 1 if k == 5 else 0)
    if Q.level < 2:
        dish((-.80, .52, 3.82), .21, .6, .75)
    box("Dish base", (-.80, .52, 3.57), (.22, .22, .06), g, .01)
    for x in (-1.12, 1.12):
        antenna((x, -2.42, 3.44), .46)
    box("Radio box", (.80, .62, 3.60), (.34, .26, .12), p, .02)
    louvre((.80, .752, 3.60), (.24, .07), 4)
    hose((.80, .75, 3.60), (.85, .93, 3.57), .010, None, -.05)
    for s in (-1, 1):
        along((s * .5, -2.52, 3.47), (s * .5, -2.52, 4), [(0, .05), (.02, .055), (.05, .05), (.055, .042), (.10, .040), (.115, .02), (.115, 0)], [dark(), redlamp()], 18, lambda k, i: 1 if k >= 3 else 0)
    decal((0, .58, 3.586), (0, 0, 1), "code1", .55, (0, 1, 0), lift=.004)
    box("Lift plate", (.45, .32, 3.585), (.14, .10, .012), steel(), .003)
    lathe("Lift eye", [(.038, 0), (.054, .008), (.054, .022), (.038, .030), (.031, .022), (.031, .008), (.038, 0)], [steel()], 20).matrix_world = Matrix.Translation((.435, .32, 3.635)) @ Matrix.Rotation(math.pi / 2, 4, "Y")


def rover():
    g, p, w = grey(), pale(), cream()
    # Windows as (from angle, to angle, from y, to y). The windscreen has two halves, then one pane on each side.
    wins = [(50, 88.6, 1.93, 2.76), (91.4, 130, 1.93, 2.76), (6, 37, 1.50, 2.30), (143, 174, 1.50, 2.30)]
    shell_mesh(wins)
    for q in wins:
        window(*q, .13 if q[0] in (50, 91.4) else .11)
    if Q.level < 2:
        cabin()
    # Cover plates in three rows on each side, over a dark gap.
    cut = [-2.52, -1.62, -.62, .36, 1.24]
    for y0, y1 in zip(cut, cut[1:]):
        for a0, a1 in ((-40, -15), (-9.2, 40), (140, 189.2), (195, 220)):
            plate(a0, a1, y0 + .008, y1 - .008, w)
        plate(41, 89, y0 + .008, y1 - .008, w)
        plate(91, 139, y0 + .008, y1 - .008, w)
    for a0, a1 in ((-14.4, -9.8), (189.8, 194.4)):      # coloured belt
        cover(body, a0, a1, -2.52, 2.62, rust(), .024, .016, 4, 40, .006)
    for y in (-2.54, 1.26):             # raised rings where the sections are joined
        n = 60 if Q.level == 0 else 30
        rows = [(-.045, .0), (-.04, .032), (.04, .032), (.045, .0)]
        v = [on(360 * i / n, y + dy, o) for dy, o in rows for i in range(n)]
        mesh("Hull ring", v, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)], [p], angle=40)
        for i in range(0, 48 if Q.level == 0 else 0):
            a = 360 * (i + .5) / 48
            bolt(on(a, y, .032), normal(a, y), .010)
    # Sides: portholes, handles, labels, sockets and tools.
    for s in (-1, 1):
        a = 0 if s < 0 else 180
        d = Vector((s, 0, 0))
        at = lambda y, z, o=0.0: Vector((s * (1.572 + o), y, z))
        for y in (-1.12, -.13):
            porthole(at(y, 2.72, .11), d, .22)
        for y in (.80, -2.10):
            handle(at(y, 2.62), d, .72, (0, 0, 1), yellow(), .017, .085)
        def stuck(y, z):                # a spot on the curved side, and the direction it faces
            a = min((q for q in np.linspace(-30, 60, 181)), key=lambda q: abs(on(q, y).z - z))
            a = a if s < 0 else 180 - a
            return on(a, y, .024), normal(a, y)
        number(*stuck(.53, 2.72), "07", .24)
        decal(*stuck(-1.66, 3.02), "RESCUE", .12)
        decal(*stuck(-2.28, 2.98), "danger", .13)
        # Service panel with sockets for air, water and power.
        box("Socket panel", at(-1.12, 2.13, .012), (.05, .74, .36), g, .012)
        for i, (r, m) in enumerate(((.055, blue()), (.055, green()), (.075, red()))):
            c = at(-1.36 + i * .21, 2.15, .035)
            along(c, c + d, [(0, r * 1.25), (.012, r * 1.25), (.016, r), (.075, r), (.08, r * .9), (.08, 0)], [m], 20)
            along(c, c + d, [(.030, r * 1.02), (.032, r * 1.10), (.055, r * 1.10), (.057, r * 1.02)], [steel()], 20)
            if Q.level == 0:
                sweep(curve(c + d * .08, c + d * .13 + Vector((0, 0, -.10)), c + d * .02 + Vector((0, .02, -.16)), c + Vector((0, .02, -.13)), 8), .003, steel(), 5)
        decal(at(-1.12, 2.005, .037), d, "stripes2", .035, wide=.68)
        # Lockers above the wheels, with lids, hinges and catches.
        for y in (-.13, .80):
            box("Locker", at(y, 2.10, .05), (.14, .80, .38), w, .03)
            box("Locker lid", at(y, 2.13, .125), (.022, .72, .26), p, .01)
            for q in (-.25, .25):
                box("Catch", at(y + q, 2.03, .145), (.025, .05, .08), steel(), .005)
                tube("Hinge", at(y + q - .05, 2.27, .132), at(y + q + .05, 2.27, .132), .011, iron(), 8)
            decal(at(y, 2.15, .137), d, "TOOLS" if y > 0 else "PARTS", .09)
        # A floodlight, a small camera, and orange side lamps.
        with Group() as f:
            box("Flood lamp", (0, 0, 0), (.24, .07, .13), dark(), .015)
            box("Lamp", (0, .038, 0), (.20, .01, .09), lamp(), .003)
            box("Bracket", (0, -.05, 0), (.06, .06, .05), iron(), .006)
        place(f.objs, at(-.62, 3.13, .09), -s * math.pi / 2, -.35)
        for y in (-2.45, 1.38):
            box("Side lamp", at(y, 2.0, .008), (.03, .10, .04), look("Amber lamp", (1.0, .42, .05), glow=1.6), .008)
    # Shovel, rake and a sample grabber strapped to the left side.
    for i, z in enumerate((2.98, 3.06, 3.14)):
        x = -1.572 - .045
        tube("Tool handle", (x, -1.0 - i * .05, z), (x, .35, z), .014, (yellow(), alu(), alu())[i], 8)
        if i == 0:
            sheet("Shovel", lambda u, v: (x - .012 - .03 * math.sin(v * math.pi), .35 + .26 * u, z + (v - .5) * .17 * (1 - .5 * u ** 3)), 8, 6, steel(), .003)
        for y in (-.75, .15):
            box("Tool clip", (x + .015, y, z), (.055, .04, .045), dark(), .008)
    # Nose: lights, bumper, winch, tow eyes and low cameras.
    for s in (-1, 1):
        for i, a in enumerate((0, .27)):
            headlight((s * (.50 + a), 3.015, 1.93), (s * .06, 1, -.05), .088)
        for i in range(2):              # small lamps under the main pair
            box("Lamp", (s * (.50 + i * .27), 3.0, 1.80), (.16, .012, .022), lamp(), .003)
        plate(*((-40, -15) if s < 0 else (195, 220)), 1.32, 2.30, w)
        along((s * .86, 2.84, 1.72), (s * .9, 3.1, 1.70), [(0, .06), (.03, .06), (.04, .045), (.04, 0)], [look("Amber lamp", (1.0, .42, .05), glow=1.6)], 18)
        box("Tow bracket", (s * .72, 2.62, 1.10), (.10, .34, .20), g, .02)
        q = 16
        sweep([(s * .72, 2.84 + .06 * math.cos(TAU * i / q), 1.08 + .075 * math.sin(TAU * i / q)) for i in range(q + 1)], .016, red(), 8, False)
    prism("Lamp housing", [(-.93, 1.74), (.93, 1.74), (.99, 1.82), (.99, 2.02), (.93, 2.09), (-.93, 2.09), (-.99, 2.02), (-.99, 1.82)], 2.74, 2.995, dark(), .035)
    louvre((0, 2.997, 1.84), (.42, .10), 4)
    sweep(rounded([(-1.42, 2.46, 1.32), (-1.10, 2.86, 1.32), (1.10, 2.86, 1.32), (1.42, 2.46, 1.32)], .2), .055, g, 14)
    sweep(rounded([(-.95, 2.88, 1.34), (-.80, 2.93, 1.62), (.80, 2.93, 1.62), (.95, 2.88, 1.34)], .12), .028, g, 10)
    for x in (-.4, 0, .4):
        tube("Bumper bar", (x, 2.90, 1.34), (x, 2.93, 1.62), .018, g, 8)
    box("Winch case", (0, 2.70, 1.16), (.52, .20, .20), iron(), .02)
    tube("Winch drum", (-.17, 2.82, 1.16), (.17, 2.82, 1.16), .065, steel(), 20)
    for i in range(12 if Q.level == 0 else 0):
        a = Vector((-.15 + i * .027, 2.82, 1.16))
        along(a - Vector((.010, 0, 0)), a + Vector((.010, 0, 0)), [(0, .065), (.01, .078), (.02, .065)], [dark()], 14)
    camera((0, 3.01, 2.00), 0, -.30, .62)
    # Back: hatch, folding steps, lamps, bottles and a ladder to the roof.
    with Group() as h:
        hatch()
    place(h.objs, (0, -2.86, 1.62), math.pi)
    for s in (-1, 1):
        handle((s * .83, -2.87, 2.35), (0, -1, 0), .95, (0, 0, 1), yellow(), .018, .10)
        box("Tail lamp", (s * .98, -2.89, 1.90), (.13, .06, .26), redlamp(), .015)
        box("Tail lamp rim", (s * .98, -2.875, 1.90), (.16, .05, .29), dark(), .015)
        box("Flood lamp", (s * .62, -2.86, 3.24), (.20, .10, .10), dark(), .012)
        box("Lamp", (s * .62, -2.915, 3.235), (.17, .012, .07), lamp(), .003)
        tube("Air bottle", (s * 1.12, -2.93, 2.12), (s * 1.12, -2.93, 2.92), .095, (blue(), alu())[s > 0], 20)
        lathe("Bottle neck", [(.094, 0), (.085, .04), (.03, .09), (.028, .13), (.001, .13)], [(blue(), alu())[s > 0]], 18).matrix_world = Matrix.Translation((s * 1.12, -2.93, 2.90))
        tube("Bottle valve", (s * 1.12, -2.93, 3.02), (s * 1.12, -2.93, 3.09), .02, brass(), 10)
        pipe([(s * 1.12, -2.93, 3.07), (s * 1.12, -2.80, 3.13), (s * 1.12, -2.60, 3.20)], .010, steel(), 7)
        for z in (2.26, 2.74):
            along((s * 1.12, -2.93, z - .02), (s * 1.12, -2.93, z + .02), [(0, .096), (.0, .103), (.04, .103), (.04, .096)], [iron()], 20)
            box("Bottle clamp", (s * 1.12, -2.83, z), (.06, .08, .05), iron(), .006)
        # Steps fold down on two side plates.
        prism("Step side", [(-.10, .42), (.10, .42), (.16, 1.52), (-.02, 1.52)], -.012, .012, g, .003).matrix_world = Matrix.Translation((s * .42, -2.98, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
        sweep(rounded([(s * .46, -3.02, .9), (s * .46, -3.14, 1.2), (s * .46, -3.08, 2.1), (s * .60, -2.88, 2.25)], .15), .016, yellow(), 8)
    for i, z in enumerate((.48, .78, 1.08, 1.38)):
        y = -3.0 - .06 * (1 - i / 3)
        box("Step frame", (0, y, z), (.84, .24, .035), g, .005)
        mesh("Step", [(-.40, y - .11, z + .02), (.40, y - .11, z + .02), (.40, y + .11, z + .02), (-.40, y + .11, z + .02)], [(0, 1, 2, 3)], [grate()])
        decal((0, y - .121, z), (0, -1, 0), "stripes2", .032, wide=.8)
    running_gear()
    roof()
