"""Four humanoid robots, 1.73 m tall. The height and the general layout follow what is reported for Tesla's Optimus.

From photos: a smooth black oval face, light shells over a dark knitted body suit, big round shoulder motors,
bare rams beside the thighs and shins, tendons in the forearms that pull five-fingered hands, and flat feet
with a toe joint. Ours adds what Mars needs: dust gaiters at the joints, a warm backpack, a chest lamp and number.
"""
from kit import *

VIEWS = [("front", (0, 0, .90), (.35, 1, .10), 4.3), ("back", (0, 0, .90), (-.5, -1, .12), 4.3), ("bust", (0, 0, 1.40), (.55, 1, .10), 1.55), ("hand", (.27, .06, .84), (1, .75, .2), .75),
         ("legs", (0, 0, .42), (.8, 1, .15), 2.1), ("team", (0, -.2, .8), (.4, 1, .3), 6.5)]
BUTTON = ("", (0, 0, .88), (.35, 1, .10), 4.6)
SPOTS = {}

HIP, KNEE, THIGH, SHIN = .885, .47, .415, .385      # joint heights and lengths
UPPER, FORE = .285, .250


def suit(): return look("Body suit", (.030, .031, .035), "knit")
def silver_(): return look("Robot shell", (.60, .605, .61), "shell")
def black(): return look("Black shell", (.020, .021, .023), "shell")
def dull(): return look("Dull alloy", (.36, .365, .37), "metal")


def motor(c, axis, r, half, face=True):
    """A joint motor: machined drum with fins, cap, screws and a coloured seal."""
    c, d = Vector(c), Vector(axis).normalized()
    p = [(-half, 0), (-half, r * .80), (-half + r * .12, r * .96), (-half * .5, r)]
    for q in (-.22, .22) if Q.level == 0 else ():
        p += [(half * (q - .10), r), (half * (q - .08), r * .94), (half * (q + .08), r * .94), (half * (q + .10), r)]
    p += [(half * .5, r), (half - r * .12, r * .96), (half, r * .80), (half, r * .52), (half - .003, r * .50), (half - .003, 0)]
    along(c, c + d, p, [dull(), black()], 20, lambda k, i: 1 if k >= len(p) - 3 else 0)
    if face:
        bolts(c, d, r * .68, 6, .0028, half + .0018, iron())


def ram(a, b, r, share=.55):
    """An electric ram: motor housing, rod, and an eye at each end."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    n = (b - a).length
    m = a + d * n * share
    along(a, b, [(.006, 0), (.008, r * .7), (.014, r), (n * share - .012, r), (n * share - .006, r * .86), (n * share, r * .84), (n * share + .003, r * .5), (n * share + .003, 0)], [black()], 16)
    along(a, b, [(n * share * .35, r * 1.0), (n * share * .35, r * 1.10), (n * share * .42, r * 1.10), (n * share * .42, r)], [look("Ring", (.55, .27, .04), "metal")], 14)
    tube("Rod", m, b, r * .42, steel(), 10)
    for q in (a, b):
        s = frame(d)[0]
        for w, e, m, k in ((.9, .75, dull(), 10), (1.1, .32, iron(), 6)):
            along(q - s * r * w, q + s * r * w, [(0, 0), (0, r * e), (r * w * 2, r * e), (r * w * 2, 0)], [m], k)


def gaiter(rings, mat=None):
    """A folded dust sleeve over a joint. rings are (point, radius)."""
    pts, rad = [], []
    for k in range(17):
        t = k / 16 * (len(rings) - 1)
        i = min(int(t), len(rings) - 2)
        (p, r), (q, w) = rings[i], rings[i + 1]
        pts.append(Vector(p).lerp(Vector(q), t - i)); rad.append((r + (w - r) * (t - i)) * (1.0 if k % 2 else .92))
    sweep(pts, rad, mat or rubber(), 18, False)


def screws(at, spots, out=.0040):
    """Small screws through a cover, at (degrees, height)."""
    for a, z in spots:
        a = math.radians(a)
        p, q = at(a, z, out), at(a, z, out + .01)
        e = at(a + .02, z, out) - at(a - .02, z, out)
        n = e.cross(Vector((0, 0, 1))).normalized()
        along(p, p + n, [(-.001, .0034), (.0010, .0031), (.0010, .0013), (.0002, 0)], [iron()], 7, angle=20)


def foot():
    """Flat sole with tread, a flexing toe, and an ankle bracket. The ankle is at the origin."""
    sole = rubber()
    top = -.085
    prof = [(-.075, .0), (-.068, .030), (.045, .040), (.125, .040), (.165, .030), (.182, .008)]
    ring = [(w, y) for y, w in prof] + [(-w, y) for y, w in prof[::-1]]
    n = len(ring)
    v = [(x * k, y, z) for k, z in ((.97, top), (1.0, top + .003), (1.0, top + .015), (.96, top + .018)) for x, y in ring]
    mesh("Sole", v, [tuple(range(n))[::-1], tuple(range(3 * n, 4 * n))] + [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)], [sole], angle=40)
    for i in range(9 if Q.level == 0 else 0):
        y = -.062 + i * .026
        w = float(np.interp(y, [q[0] for q in prof], [q[1] for q in prof])) * 1.92
        box("Tread", (0, y, top + .002), (w, .011, .008), sole, .0015)
    # Heel and toe covers with a gap where the foot bends.
    hull = skin_of([(top + .014, .041, .062, 0, -.015), (top + .035, .040, .060, 0, -.017), (top + .058, .034, .052, 0, -.020), (top + .074, .026, .042, 0, -.020)], .75)
    cover(hull, 0, 360, top + .014, top + .072, silver_(), 0, .003, 28, 6)
    toe = [(top + .014, .040, .050, 0, .108), (top + .026, .039, .049, 0, .106), (top + .040, .034, .042, 0, .102), (top + .047, .022, .030, 0, .098)]
    loft(toe, [silver_()], 24, .75, fine=2)
    for i in range(4):
        box("Toe bend", (0, .038 + i * .0065, top + .022 + (i % 2) * .003), (.074 - i * .001, .005, .026), rubber(), .0015)
    box("Ankle bracket", (0, -.010, -.028), (.038, .052, .055), dull(), .006)
    motor((0, 0, 0), (1, 0, 0), .024, .034)
    if Q.level == 0:
        for s in (-1, 1):
            bolt((s * .026, .10, top + .043), (0, .1, 1), .003, iron())


def shin():
    """Knee at the origin, ankle at -SHIN."""
    at = skin_of([(-SHIN + .055, .026, .028, 0, -.002), (-SHIN + .12, .032, .037, 0, -.008), (-.20, .043, .054, 0, -.018), (-.13, .048, .060, 0, -.020), (-.07, .045, .054, 0, -.012), (-.045, .040, .046, 0, -.004)], .85)
    loft([(z, *((at(0, z) - at(math.pi, z)).x / 2 - .006, (at(math.pi / 2, z) - at(-math.pi / 2, z)).y / 2 - .006), 0, (at(math.pi / 2, z) + at(-math.pi / 2, z)).y / 2) for z in np.linspace(-SHIN + .05, -.04, 6)], [suit()], 16, .85)
    cover(at, 28, 152, -SHIN + .062, -.052, silver_(), .003, .005, 12, 10, .003)
    cover(at, 198, 342, -SHIN + .115, -.075, silver_(), .003, .005, 12, 9, .003)
    screws(at, [(40, -.31), (140, -.31), (40, -.075), (140, -.075), (212, -.10), (328, -.10), (218, -.25), (322, -.25)])
    for s in (-1, 1):
        ram((s * .043, -.020, -.085), (s * .024, -.034, -SHIN + .012), .0115, .62)
    motor((0, 0, 0), (1, 0, 0), .041, .043)
    gaiter([((0, -.004, -SHIN + .062), .030), ((0, -.002, -SHIN + .020), .026)])


def thigh():
    """Hip at the origin, knee at -THIGH."""
    at = skin_of([(-THIGH + .045, .042, .046, 0, .002), (-THIGH + .10, .050, .056, 0, .006), (-.22, .060, .068, 0, .010), (-.12, .068, .076, 0, .006), (-.05, .068, .076, 0, .0), (-.01, .060, .066, 0, -.002)], .82)
    loft([(z, *((at(0, z) - at(math.pi, z)).x / 2 - .006, (at(math.pi / 2, z) - at(-math.pi / 2, z)).y / 2 - .006), 0, (at(math.pi / 2, z) + at(-math.pi / 2, z)).y / 2) for z in np.linspace(-THIGH + .035, .0, 6)], [suit()], 16, .82)
    cover(at, 35, 145, -THIGH + .065, -.075, silver_(), .003, .006, 12, 10, .004)
    cover(at, 215, 325, -THIGH + .10, -.10, black(), .003, .005, 10, 8, .003)
    screws(at, [(46, -.33), (134, -.33), (46, -.10), (134, -.10), (228, -.13), (312, -.13), (228, -.29), (312, -.29)])
    for s in (-1, 1):                   # bare rams along both sides, in dark channels
        ram((s * .067, .006, -.085), (s * .049, .002, -THIGH + .055), .0135, .6)
    cover(at, 52, 128, -THIGH + .035, -THIGH + .068, black(), .002, .004, 12, 4, .002)
    # Knee cap
    with Group() as g:
        ball((0, 0, 0), .040, black(), 22, .62)
        lathe("Knee ring", [(.036, -.010), (.043, -.006), (.043, .004), (.036, .010)], [silver_()], 28)
    place(g.objs, (0, .026, -THIGH - .002), 0, -math.pi / 2)


def finger(at, turn, bend, size=1.0, thumb=False):
    """Three links with round joints, a rubber tip pad, and two tendons."""
    with Group() as g:
        z, a, p = 0.0, 0.0, Vector((0, 0, 0))
        for k, (n, r) in enumerate((((.040, .0088), (.026, .0078), (.022, .0068)))):
            n, r = n * size, r * size
            a += bend * (.8 if k == 0 else 1.1)
            d = Vector((0, math.sin(a), -math.cos(a)))
            e = p + d * n
            along(p - Vector((r * .95, 0, 0)), p + Vector((r * .95, 0, 0)), [(0, 0), (0, r * .92), (r * 1.9, r * .92), (r * 1.9, 0)], [dull()], 10)
            m = black() if k < 2 else rubber()
            along(p, e, [(r * .5, 0), (r * .5, r * .80), (r * .9, r * .95), (n - r * 1.1, r * .90), (n - r * .7, r * .7), (n - r * .7, 0)] if k < 2 else
                  [(r * .5, 0), (r * .5, r * .82), (r, r * .95), (n * .6, r * .95), (n * .85, r * .72), (n, r * .25), (n, 0)], [m], 10)
            if Q.level == 0 and k < 2:
                q = d.cross(Vector((1, 0, 0)))
                tube("Tendon", p + q * r * 1.0 + d * r * .3, e + q * r * .95 - d * r * .3, .0009, steel(), 4, caps=False)
                box("Finger plate", tuple(p.lerp(e, .5) + q * r * 0), (r * 1.15, r * 2.0, n * .42), silver_() if k == 0 else black(), .001).matrix_world = Matrix.Translation(p.lerp(e, .5)) @ Matrix.Rotation(a, 4, "X") @ Matrix.Translation(-p.lerp(e, .5))
            p = e
    place(g.objs, at, turn)


def hand(s, bend):
    """Wrist at the origin, fingers down, palm facing the body."""
    with Group() as g:
        along((0, 0, .004), (0, 0, -.018), [(0, 0), (0, .023), (.004, .025), (.016, .024), (.022, .018), (.022, 0)], [dull()], 24)
        loft([(-.016, .022, .015, 0, 0), (-.030, .031, .0165, 0, 0), (-.065, .038, .0165, 0, .001), (-.088, .037, .014, 0, .002), (-.096, .034, .011, 0, .003)], [black()], 24, .6, fine=2)
        loft([(-.034, .024, .004, 0, -.0155), (-.060, .031, .0045, 0, -.0155), (-.084, .030, .0040, 0, -.0130)], [silver_()], 20, .5, fine=2)
        for x in (-.016, .016):
            for z in (-.042, -.078):
                along((x, -.018, z), (x, -.03, z), [(0, 0), (0, .0024), (.0028, .0022), (.0028, 0)], [iron()], 8)
        box("Palm pad", (0, .0165, -.066), (.052, .006, .036), rubber(), .002)
        for i, (x, k) in enumerate(((-.029, .90), (-.010, 1.02), (.010, 1.0), (.028, .84))):
            finger((x, .002, -.096), 0, bend * (.85 + .1 * i), k)
        with Group() as t:
            finger((0, 0, 0), 0, bend * .5 + .1, 1.05)
        place(t.objs, (-.034, .010, -.040), math.radians(-60), .30, math.radians(38))
    # Fingers curl towards +y in the hand's own frame. Turn the palm towards the body.
    place(g.objs, (0, 0, 0), math.radians(90) * s)
    if s < 0:
        m = Matrix.Scale(-1, 4, Vector((0, 1, 0)))
        for o in g.objs:
            o.matrix_world = m @ o.matrix_world
            o.flip = not o.flip


def forearm(s):
    """Elbow at the origin, wrist at -FORE."""
    at = skin_of([(-FORE + .015, .024, .024, 0, 0), (-FORE + .06, .029, .030, 0, 0), (-.13, .038, .041, 0, .002), (-.07, .043, .046, 0, .002), (-.035, .038, .041, 0, 0)], .85)
    loft([(z, *((at(0, z) - at(math.pi, z)).x / 2 - .006, (at(math.pi / 2, z) - at(-math.pi / 2, z)).y / 2 - .006), 0, 0) for z in np.linspace(-FORE + .008, -.03, 5)], [suit()], 14, .85)
    side = 0 if s > 0 else 180
    cover(at, side - 68, side + 68, -FORE + .040, -.048, silver_(), .003, .005, 10, 9, .003)
    cover(at, side + 112, side + 248, -FORE + .040, -.085, black(), .003, .004, 10, 8, .003)
    screws(at, [(side - 54, -.065), (side + 54, -.065), (side - 54, -.19), (side + 54, -.19)])
    if Q.level == 0:                    # finger tendons run to the wrist in thin sleeves
        for i in range(5):
            a = math.radians(90 + (i - 2) * 9)
            sweep([at(a, z, .001) for z in (-.10, -.14, -.18, -.215, -FORE + .012)] + [Vector((math.cos(a) * .018, math.sin(a) * .020, -FORE - .010))], .0020, steel(), 5)
    motor((0, 0, 0), (1, 0, 0), .035, .037)
    along((0, 0, -FORE + .030), (0, 0, -FORE), [(0, .0265), (.004, .029), (.018, .029), (.024, .026)], [dull()], 26)
    decal(at(math.radians(side), -.115, .004), (1 if side == 0 else -1, 0, 0), "code1", .013)


def upper(s):
    """Shoulder at the origin, elbow at -UPPER."""
    at = skin_of([(-UPPER + .03, .034, .037, 0, 0), (-.19, .041, .044, 0, 0), (-.12, .047, .050, 0, 0), (-.06, .050, .052, 0, 0), (-.02, .044, .046, 0, 0)], .85)
    loft([(z, *((at(0, z) - at(math.pi, z)).x / 2 - .005, (at(math.pi / 2, z) - at(-math.pi / 2, z)).y / 2 - .005), 0, 0) for z in np.linspace(-UPPER + .025, -.02, 5)], [suit()], 14, .85)
    side = 0 if s > 0 else 180
    cover(at, side - 80, side + 80, -UPPER + .055, -.085, silver_(), .003, .005, 10, 9, .003)
    screws(at, [(side - 64, -.105), (side + 64, -.105), (side - 64, -.215), (side + 64, -.215)])
    ram((s * -.034, -.030, -.075), (s * -.018, -.036, -UPPER + .012), .0105, .6)
    # Round shoulder shell over the motor.
    r = .068
    n = 16
    def dome(u, v):
        a, e = TAU * u * s, .18 + 1.35 * v          # opens inwards, towards the body
        return Vector((s * (r * 1.02 * math.sin(e) - .012), r * math.cos(e) * math.cos(a), r * math.cos(e) * math.sin(a)))
    sheet("Shoulder shell", dome, n, 6, silver_(), .005, 70)
    along((s * .054, 0, 0), (s * .07, 0, 0), [(0, .017), (.004, .017), (.006, .014), (.006, .009), (.003, .008), (.003, 0)], [black()], 22)
    motor((s * -.012, 0, 0), (1, 0, 0), .055, .028, False)


def torso(name, high):
    """Everything above the hips except arms and head."""
    # Pelvis
    pel = skin_of([(.845, .045, .050, 0, 0), (.875, .085, .070, 0, 0), (.915, .118, .082, 0, 0), (.955, .122, .084, 0, 0), (.990, .100, .076, 0, 0)], .72)
    loft([(z, (pel(0, z) - pel(math.pi, z)).x / 2 - .005, (pel(math.pi / 2, z) - pel(-math.pi / 2, z)).y / 2 - .005, 0, 0) for z in np.linspace(.848, .99, 6)], [suit()], 24, .72)
    cover(pel, 40, 140, .880, .972, silver_(), .003, .006, 20, 8, .004)
    cover(pel, 215, 325, .880, .972, black(), .003, .006, 20, 8, .004)
    screws(pel, [(52, .955), (128, .955), (60, .895), (120, .895)])
    for s in (-1, 1):
        motor((s * .118, 0, .905), (1, 0, 0), .054, .020)
    # Waist: a folded sleeve with cables beside it
    loft([(z, .083 - .010 * math.sin((z - .985) / .115 * math.pi) + (.0032 if i % 2 else 0), .066 - .008 * math.sin((z - .985) / .115 * math.pi) + (.0032 if i % 2 else 0), 0, 0) for i, z in enumerate(np.linspace(.982, 1.105, 19))], [rubber()], 30, .85)
    for s in (-1, 1):
        ram((s * .072, -.050, .985), (s * .084, -.058, 1.115), .0095, .6)
        if Q.level == 0:
            for k in range(2):
                hose((s * (.030 + k * .013), -.070, .985), (s * (.034 + k * .014), -.082, 1.12), .0036, None, 0, 10, 6, 0, (0, -.6, 1), (0, -.6, -1))
    # Chest
    ch = skin_of([(1.095, .098, .078, 0, 0), (1.13, .120, .090, 0, .002), (1.20, .142, .102, 0, .004), (1.28, .158, .110, 0, .004), (1.36, .160, .104, 0, .0), (1.42, .134, .084, 0, -.006), (1.455, .085, .062, 0, -.010), (1.468, .052, .048, 0, -.010)], .68)
    loft([(z, (ch(0, z) - ch(math.pi, z)).x / 2 - .006, (ch(math.pi / 2, z) - ch(-math.pi / 2, z)).y / 2 - .006, 0, (ch(math.pi / 2, z) + ch(-math.pi / 2, z)).y / 2) for z in np.linspace(1.097, 1.467, 10)], [suit()], 28, .68)
    w = silver_()
    # The breast plate is cut lower in the middle, and split from the side plates by a dark gap.
    cover(ch, 38, 142, 1.225, 1.425, w, .004, .007, 24, 12, .005, lambda u, v: (u, v + (1 - v) * .16 * (abs(u - .5) * 2) ** 2))
    cover(ch, 44, 136, 1.118, 1.212, w, .003, .006, 20, 6, .004, lambda u, v: (u, v + v * .0 + (1 - v) * .0))
    for s in (0, 180):
        cover(ch, s - 32, s + 32, 1.13, 1.285, w, .003, .006, 12, 8, .004)
    cover(ch, 48, 132, 1.432, 1.462, black(), .002, .005, 18, 4, .002)
    screws(ch, [(47, 1.40), (133, 1.40), (47, 1.275), (133, 1.275), (54, 1.135), (126, 1.135), (54, 1.195), (126, 1.195)])
    front = lambda x, z: next(ch(math.radians(a), z, .0055) for a in np.linspace(90, 40 if x > 0 else 140, 101) if abs(ch(math.radians(a), z, .0055).x) >= abs(x))
    p = front(0, 1.375)
    along(p - Vector((0, .010, 0)), p + Vector((0, 1, 0)), [(0, .017), (.012, .017), (.013, .0145), (.010, .0135), (.010, 0)], [black(), lamp()], 24, lambda k, i: 1 if k == 3 else 0)
    p = front(.082, 1.345)
    decal(p, (.35, 1, .05), name, .030, lift=.004)
    decal(front(-.088, 1.348), (-.38, 1, .05), "robot", .026, lift=.004)
    decal(front(0, 1.165), (0, 1, -.12), "code2", .010, lift=.004)
    p = front(-.045, 1.250)
    box("Status bar", tuple(p + Vector((0, -.0015, 0))), (.030, .005, .004), led(), .001)
    # Backpack: battery and heater, with vents, handle, sockets and a short aerial.
    with Group() as g:
        prism("Backpack", [(-.112, .0), (.112, .0), (.122, .06), (.122, .25), (.092, .295), (-.092, .295), (-.122, .25), (-.122, .06)], -.075, .012, w, .014)
        prism("Backpack seam", [(-.114, .05), (.114, .05), (.124, .075), (.124, .235), (.095, .275), (-.095, .275), (-.124, .235), (-.124, .075)], -.050, -.042, black(), .002)
        box("Battery hatch", (0, -.076, .10), (.150, .008, .120), black(), .003)
        box("Battery latch", (-.052, -.082, .150), (.020, .008, .010), yellow(), .002)
        box("Battery latch", (.052, -.082, .150), (.020, .008, .010), yellow(), .002)
        decal((0, -.0802, .118), (0, -1, 0), "volts", .034)
        decal((0, -.0802, .070), (0, -1, 0), "code3", .012)
        louvre((0, -.068, .218), (.120, .050), 7, (0, -1, 0), black())
        handle((0, -.060, .285), (0, -.35, 1), .085, (1, 0, 0), black(), .0055, .022)
        for x in (-.090, .090):
            for z in (.055, .245):
                along((x, -.074, z), (x, -.09, z), [(0, 0), (0, .0040), (.0032, .0036), (.0032, .0015), (.0014, .0013), (.0014, 0)], [iron()], 8)
        for x in (-.100, -.082):
            along((x, -.070, .150), (x, -.09, .150), [(0, .0075), (.010, .0075), (.010, .0055), (.004, .005), (.004, 0)], [iron()], 14)
        antenna((.104, -.030, .275), .13)
        for o in PARTS[-1:]:
            o.v = o.v * np.array([.35, .35, 1])
    place(g.objs, (0, -.088, 1.130))
    # Neck
    gaiter([((0, -.010, 1.455), .050), ((0, -.006, 1.485), .043), ((0, .0, 1.520), .041)])
    for s in (-1, 1):
        ram((s * .046, -.034, 1.452), (s * .036, -.036, 1.532), .0065, .55)


def head(turn, nod):
    """Neck joint at the origin."""
    with Group() as g:
        at = skin_of([(.000, .030, .034, 0, .006), (.016, .050, .058, 0, .010), (.045, .066, .080, 0, .012), (.085, .076, .092, 0, .008), (.130, .077, .094, 0, .002), (.168, .066, .080, 0, -.002), (.192, .043, .052, 0, -.004), (.204, .012, .015, 0, -.004)], .96)
        loft([(z, (at(0, z) - at(math.pi, z)).x / 2 - .004, (at(math.pi / 2, z) - at(-math.pi / 2, z)).y / 2 - .004, 0, (at(math.pi / 2, z) + at(-math.pi / 2, z)).y / 2) for z in np.linspace(.0, .2035, 16)], [black()], 36, .96)
        face = look("Face", (.010, .011, .013), "gloss")
        # One smooth face from chin to crown, with the shell wrapping round behind it.
        cover(at, 12, 168, .014, .190, face, .002, .004, 24, 16, .004)
        cover(at, 176, 364, .030, .200, silver_(), .003, .005, 22, 12, .004)
        for s in (0, 180):
            p = at(math.radians(s), .100, .004)
            d = Vector((1 if s == 0 else -1, 0, 0))
            along(p - d * .006, p + d, [(0, .022), (.010, .022), (.013, .019), (.013, .012), (.010, .011), (.010, 0)], [dull(), black()], 24, lambda k, i: 1 if k >= 3 else 0)
        for s in (-1, 1):               # cameras behind the face, seen as rings
            a = math.radians(90 - s * 24)
            p, n = at(a, .112, .0035), Vector((math.cos(a), math.sin(a) * 1.0, .03)).normalized()
            along(p - n * .003, p + n, [(0, .0115), (.004, .0112), (.0045, .0095), (.0035, .0088), (.0035, 0)], [iron(), glass()], 22, lambda k, i: 1 if k == 3 else 0)
        p = at(math.pi / 2, .150, .0035)
        along(p - Vector((0, .003, 0)), p + Vector((0, 1, .15)), [(0, .006), (.004, .0058), (.004, 0)], [glass()], 14)
        for i in range(5):
            a = math.radians(90 + (i - 2) * 6)
            p = at(a, .060, .0032)
            box("Face light", tuple(p), (.0055, .003, .0025), led(), .0005)
        decal(at(math.radians(270), .125, .0045), (0, -1, .05), "arrow", .014)
    place(g.objs, (0, 0, 1.522), turn, nod)


def pose(name, legs, arms, turn=0.0, nod=0.0, lean=0.0, extra=None):
    """legs and arms are for the left (-x) and right side: (hip, out, knee) and (swing, out, elbow, twist, grip), in degrees."""
    with Group() as every:
        with Group() as top:
            torso(name, 0)
            head(math.radians(turn), math.radians(nod))
            for s, (swing, out, elbow, twist, grip) in zip((-1, 1), arms):
                with Group() as arm:
                    with Group() as low:
                        with Group() as h:
                            hand(s, math.radians(grip))
                        place(h.objs, (0, 0, -FORE - .006), math.radians(twist) * s)
                        forearm(s)
                    place(low.objs, (0, 0, -UPPER), 0, math.radians(elbow))
                    upper(s)
                m = Matrix.Translation((s * .205, -.004, 1.368)) @ Matrix.Rotation(math.radians(-out) * s, 4, "Y") @ Matrix.Rotation(math.radians(swing), 4, "X")
                move(arm.objs, m)
        move(top.objs, Matrix.Translation((0, 0, HIP)) @ Matrix.Rotation(math.radians(-lean), 4, "X") @ Matrix.Translation((0, 0, -HIP)))
        low_z = 9
        for s, (hip, out, knee) in zip((-1, 1), legs):
            with Group() as leg:
                with Group() as lower:
                    with Group() as f:
                        foot()
                    place(f.objs, (0, 0, -SHIN), 0, math.radians(knee - hip))
                    shin()
                place(lower.objs, (0, 0, -THIGH), 0, math.radians(-knee))
                thigh()
            m = Matrix.Translation((s * .098, 0, HIP)) @ Matrix.Rotation(math.radians(-out) * s, 4, "Y") @ Matrix.Rotation(math.radians(hip), 4, "X")
            move(leg.objs, m)
            low_z = min(low_z, HIP - (THIGH * math.cos(math.radians(hip)) + SHIN * math.cos(math.radians(hip - knee))) * math.cos(math.radians(out)) - .087)
        if extra:
            extra()
    for o in every.objs:
        o.matrix_world = Matrix.Translation((0, 0, -low_z)) @ o.matrix_world
    return every.objs


def carried_box():
    crate((0, .43, .965), (.355, .30, .27), sand(), 0, "TOOLS")


def tablet():
    box("Tablet", (0, .43, 1.20), (.27, .011, .18), dark(), .005).matrix_world = Matrix.Translation((0, .43, 1.20)) @ Matrix.Rotation(math.radians(-38), 4, "X") @ Matrix.Translation((0, -.43, -1.20))
    decal((0, .43, 1.20), (0, -.79, .62), "screen1", .15, mat=screen(), lift=.007)


def robot():
    out = []
    poses = [("1", ((-3, 2, 3), (4, 2, 6)), ((4, 7, 14, 8, 14), (-2, 8, 22, 6, 18)), -10, -3, 0, None),
             ("2", ((4, 3, 6), (2, 3, 6)), ((22, 1, 62, 0, 7), (22, 1, 62, 0, 7)), 0, -12, -2, carried_box),
             ("3", ((16, 2, 10), (-14, 2, 16)), ((-20, 6, 18, 6, 16), (24, 6, 34, 6, 16)), 6, -2, 3, None),
             ("4", ((2, 4, 4), (-2, 4, 4)), ((26, -4, 78, 60, 26), (30, -2, 74, 60, 26)), 8, -24, 1, tablet)]
    for i, (n, legs, arms, turn, nod, lean, extra) in enumerate(poses):
        del PARTS[:]
        out.append((f"v{i}", list(pose(n, legs, arms, turn, nod, lean, extra))))
        SPOTS[f"v{i}"] = ((0, 0, 0), (-1.0, -.7, 0), (1.05, -.5, 0), (.2, -1.6, 0))[i]
    return out
