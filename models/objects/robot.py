"""Four humanoid robots, 1.73 m tall, shaped like Tesla's Optimus as shown in public in 2025.

Measured from photos on Wikimedia Commons: a plain glossy black face in a matt black hood that runs down into the
shoulders, one white chest plate that narrows to a black belly, bare black motors at the waist and hips, white
sleeves with a padded elbow, thigh shells cut open in front of the hip, two rams behind each shin, and black shoes.
No Tesla name or logo. The numbers are ours.
"""
from kit import *
import kit


def cover(at, a0, a1, z0, z1, mat, out=.004, thick=.004, nu=16, nv=10, edge=0.0, trim=None):
    """The kit's moulded plate, with fewer rows further away."""
    k = (.8, .36, .22)[Q.level]
    kit.cover(at, a0, a1, z0, z1, mat, out, thick, max(4, round(nu * k)), max(3, round(nv * k)), edge if Q.level == 0 else 0, trim)

VIEWS = [("front", (0, 0, .90), (.35, 1, .10), 4.3), ("back", (0, 0, .90), (-.5, -1, .12), 4.3), ("bust", (0, 0, 1.40), (.55, 1, .10), 1.55), ("hand", (.27, .06, .84), (1, .75, .2), .75),
         ("legs", (0, 0, .42), (.8, 1, .15), 2.1), ("team", (0, -.2, .8), (.4, 1, .3), 6.5)]
BUTTON = ("", (0, 0, .88), (.35, 1, .10), 4.6)
SPOTS = {}

HIP, KNEE, THIGH, SHIN = .885, .47, .415, .385      # joint heights and lengths
UPPER, FORE = .285, .250


def suit(): return look("Body suit", (.030, .031, .035), "knit")
def silver_(): return look("Robot shell", (.76, .755, .745), "shell")
def black(): return look("Black shell", (.020, .021, .023), "shell")
def hood(): return look("Hood", (.022, .022, .024), "knit")
def matt(): return look("Matt black", (.030, .030, .033), "paint")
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


def core(at, z0, z1, mat, n=8, off=.006, seg=20, power=.85):
    """The dark inside of a limb, a little smaller than its covers."""
    rings = []
    for z in np.linspace(z0, z1, max(3, round(n * (1, .55, .4)[Q.level]))):
        x0, x1, y0, y1 = at(math.pi, z).x, at(0, z).x, at(-math.pi / 2, z).y, at(math.pi / 2, z).y
        rings.append((z, (x1 - x0) / 2 - off, (y1 - y0) / 2 - off, (x0 + x1) / 2, (y0 + y1) / 2))
    loft(rings, [mat], seg, power)


def foot():
    """A smooth black shoe with a high collar. The ankle is at the origin."""
    loft([(-.087, .046, .127, 0, .048), (-.083, .0485, .130, 0, .048), (-.074, .0485, .130, 0, .048), (-.071, .046, .127, 0, .048)], [rubber()], 40, .80)
    loft([(-.072, .0465, .127, 0, .047), (-.060, .0465, .124, 0, .044), (-.044, .043, .108, 0, .030), (-.024, .039, .083, 0, .008), (.000, .037, .062, 0, -.010), (.026, .036, .052, 0, -.016), (.036, .034, .049, 0, -.016)], [matt()], 40, .82, fine=3)
    loft([(.030, .029, .043, 0, -.016), (.0365, .029, .043, 0, -.016)], [rubber()], 28, .85)
    motor((0, 0, 0), (1, 0, 0), .020, .026)


def shin():
    """Knee at the origin, ankle at -SHIN. One long white shell, open behind for two rams."""
    at = skin_of([(-SHIN + .012, .022, .025, 0, -.002), (-.30, .0255, .030, 0, -.003), (-.22, .030, .038, 0, -.006), (-.14, .036, .047, 0, -.010), (-.06, .0405, .053, 0, -.006), (.0, .041, .051, 0, .002), (.040, .031, .038, 0, .006)], .88)
    core(at, -SHIN + .014, .030, matt())
    cover(at, -28, 208, -SHIN + .016, .036, silver_(), .003, .004, 30, 22, .004)
    cover(at, 28, 152, -.100, .037, silver_(), .0052, .003, 20, 12, .002, lambda u, v: (u, 1 - (1 - v) * (1 - .55 * (abs(u - .5) * 2) ** 2.2)))
    for s in (-1, 1):
        ram((s * .040, -.040, -.075), (s * .020, -.036, -SHIN + .010), .0175, .58)
        tube("Ram cap", (s * .0395, -.0400, -.083), (s * .0375, -.0397, -.100), .0205, matt(), 20)
    motor((0, 0, 0), (1, 0, 0), .034, .040)


def thigh(s=1):
    """Hip at the origin, knee at -THIGH. The white shell reaches the hip on the outside and is cut away in front."""
    at = skin_of([(-THIGH + .012, .040, .046, 0, .004), (-.34, .0475, .058, 0, .006), (-.25, .0555, .070, 0, .008), (-.16, .0625, .079, 0, .007), (-.08, .064, .080, 0, .003), (-.01, .058, .072, 0, .0), (.018, .046, .058, 0, .0)], .84)
    core(at, -THIGH + .016, -.03, matt(), 9, .008)
    outer = 0 if s > 0 else 180
    lo, hi = -THIGH + .018, .012

    def cut(u, v):
        a = math.radians(-90 + 360 * u - outer)
        reach = .5 + .5 * math.cos(a)                    # 1 on the outside, 0 between the legs
        top = -.155 + .165 * max(0, (reach - .42) / .58) ** .75
        front = max(0, math.sin(math.radians(-90 + 360 * u)))
        top -= .018 * front ** 2
        base = lo + .022 * front ** 3                     # a small arch over the knee
        return u, (base + (top - base) * v - lo) / (hi - lo)
    cover(at, -90, 270, lo, hi, silver_(), .003, .004, 48, 22, .003, cut)
    cover(at, 180 - outer - 62, 180 - outer + 34, lo + .006, -.255, matt(), .0052, .003, 14, 10, .002, lambda u, v: (u, v * (1 - .55 * (u if s > 0 else 1 - u))))
    for q in (-1, 1):                   # linkage in the open front
        ram((q * .022, .040, -.040), (q * .024, .046, -.150), .0125, .55)
    motor((0, .010, -.050), (1, 0, 0), .034, .040)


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
                box("Finger plate", tuple(p.lerp(e, .5) + q * r * 0), (r * 1.15, r * 2.0, n * .42), silver_(), .001).matrix_world = Matrix.Translation(p.lerp(e, .5)) @ Matrix.Rotation(a, 4, "X") @ Matrix.Translation(-p.lerp(e, .5))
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
    """Elbow at the origin, wrist at -FORE. A white sleeve, then an open frame around a black ram."""
    at = skin_of([(-FORE + .004, .021, .021, 0, 0), (-FORE + .03, .025, .027, 0, 0), (-.165, .034, .038, 0, .001), (-.11, .041, .045, 0, .002), (-.05, .044, .048, 0, .002), (.0, .043, .047, 0, 0)], .88)
    core(at, -.150, -.012, matt(), 6, .006)
    cover(at, 0, 360, -.152, -.040, silver_(), .003, .004, 36, 10, .003)
    side = 0 if s > 0 else 180
    cover(at, side - 78, side + 78, -FORE + .010, -.148, silver_(), .003, .006, 18, 12, .003, lambda u, v: (.5 + (u - .5) * (.55 + .45 * v), v))
    cover(at, side + 150, side + 210, -FORE + .010, -.148, silver_(), .003, .006, 10, 12, .003)
    ram((0, .004, -.138), (0, .002, -FORE + .010), .0185, .62)
    tube("Ram cap", (0, .004, -.146), (0, .0035, -.158), .0215, matt(), 22)
    ram((s * .010, -.024, -.145), (s * .006, -.016, -FORE + .008), .0085, .60)
    along((0, 0, -FORE + .014), (0, 0, -FORE), [(0, .022), (.003, .0245), (.012, .0245), (.014, .022)], [silver_()], 28)
    # Padded elbow with quilted ribs.
    with Group() as g:
        ball((0, 0, 0), .0455, hood(), 26, 1.0)
        for i in range(7 if Q.level == 0 else 0):
            z = (i - 3) * .0135
            r = math.sqrt(max(0, .0455 ** 2 - z * z)) + .0012
            lathe("Rib", [(r - .003, z - .0062), (r + .0006, z - .003), (r + .0006, z + .003), (r - .003, z + .0062)], [hood()], 26)
    place(g.objs, (0, 0, 0))


def upper(s):
    """Shoulder at the origin, elbow at -UPPER. A round white cap over a white sleeve."""
    at = skin_of([(-UPPER + .030, .041, .045, 0, 0), (-.19, .045, .049, 0, 0), (-.12, .049, .054, 0, 0), (-.05, .052, .058, 0, 0), (.0, .051, .057, 0, 0), (.028, .042, .047, 0, 0), (.044, .024, .028, 0, 0), (.050, .006, .008, 0, 0)], .90)
    core(at, -UPPER + .034, .030, matt(), 8, .005)
    cover(at, 0, 360, -.142, .0495, silver_(), .003, .004, 40, 22, .002)
    for a in (0, 180):
        cover(at, a - 89.2, a + 89.2, -UPPER + .036, -.1455, silver_(), .003, .004, 20, 8, .0025)
    motor((s * -.046, 0, -.002), (1, 0, 0), .044, .018, False)


def torso(name, high):
    """Everything above the hips except arms and head."""
    # Bare motors at the waist and hips, on a dark cross beam.
    motor((0, 0, .938), (0, 0, 1), .047, .036, False)
    motor((0, -.004, .902), (1, 0, 0), .036, .046)
    prism("Hip beam", [(-.112, .885), (.112, .885), (.118, .905), (.060, .935), (-.060, .935), (-.118, .905)], -.036, .016, matt(), .006)
    for s in (-1, 1):
        motor((s * .098, 0, .888), (0, 0, 1), .045, .038, False)
        for k in range(8 if Q.level == 0 else 0):
            a = TAU * k / 8
            p = Vector((s * .098 + .0462 * math.cos(a), .0462 * math.sin(a), .900))
            bolt(p, (math.cos(a), math.sin(a), 0), .0034, iron())
        ram((s * .060, -.040, .905), (s * .050, -.052, .985), .0095, .55)
    if Q.level == 0:
        for k in range(4):
            x = (k - 1.5) * .020
            hose((x, -.034, .905), (x * 1.5, -.056, .985), .0036, None, 0, 10, 6, 0, (0, -.8, .6), (0, -.6, -1))
    # Black belly
    loft([(.952, .036, .036, 0, .002), (.962, .050, .046, 0, .002), (.985, .078, .062, 0, .002), (1.015, .106, .078, 0, .001), (1.045, .1225, .0875, 0, .0), (1.075, .127, .091, 0, .0), (1.085, .124, .088, 0, 0)], [matt()], 44, .74, fine=3)
    # One white chest plate, a black gap down each side, and a white back plate.
    ch = skin_of([(1.040, .1245, .089, 0, .0), (1.09, .132, .097, 0, .002), (1.16, .1425, .106, 0, .004), (1.235, .1535, .1135, 0, .005), (1.275, .1555, .1125, 0, .004), (1.33, .1505, .1015, 0, .001), (1.385, .1425, .083, 0, -.004), (1.395, .139, .080, 0, -.005)], .66)
    core(ch, 1.05, 1.392, matt(), 12, .007, 36, .66)
    cover(ch, 13, 167, 1.046, 1.387, silver_(), .003, .006, 44, 26, .004, lambda u, v: (u, v + (1 - v) * .085 * (abs(u - .5) * 2) ** 2.4))
    cover(ch, 200, 340, 1.075, 1.380, silver_(), .003, .006, 36, 20, .004)
    louvre((0, ch(-math.pi / 2, 1.20).y - .004, 1.20), (.110, .060), 8, (0, -1, 0), matt())
    front = lambda x, z: next(ch(math.radians(a), z, .0040) for a in np.linspace(90, 30 if x > 0 else 150, 121) if abs(ch(math.radians(a), z, .0040).x) >= abs(x))
    decal(front(0, 1.325), (0, 1, .16), name, .026, lift=.003)
    # Hood: from the shoulders up to the head in one curve.
    loft([(1.378, .1405, .080, 0, -.005), (1.392, .138, .078, 0, -.005), (1.408, .122, .073, 0, -.006), (1.428, .098, .066, 0, -.007), (1.452, .078, .060, 0, -.006), (1.480, .066, .057, 0, -.004), (1.510, .0605, .057, 0, .0), (1.545, .059, .058, 0, .003)], [hood()], 44, .82, fine=4)


def head(turn, nod):
    """Neck joint at the origin."""
    with Group() as g:
        at = skin_of([(-.020, .054, .054, 0, .003), (.004, .060, .066, 0, .009), (.040, .069, .083, 0, .014), (.085, .0755, .094, 0, .010), (.125, .0765, .096, 0, .003), (.160, .069, .086, 0, -.003), (.186, .050, .063, 0, -.006), (.201, .026, .033, 0, -.007), (.207, .008, .010, 0, -.007)], .97)
        core(at, -.020, .2065, hood(), 26, .0, 48, .97)
        # One plain mirror-black face from chin to crown.
        cover(at, 14, 166, .000, .196, look("Face", (.006, .006, .008), "gloss"), .0026, .005, 40, 30, .004, lambda u, v: (u, v + (1 - v) * .16 * (abs(u - .5) * 2) ** 2.5 - v * .10 * (abs(u - .5) * 2) ** 2.5))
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
                thigh(s)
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
