"""Shared parts for the 3D objects. Sizes are metres, z is up, and the front faces +Y.

Parts are plain lists of points and faces until the end, so thousands of bolts stay quick.
Every surface kind is a row in src/plan/models/surfaces.json, which the app reads too.
The same script makes three versions of an object: Q.level 0 is for close up, 1 for the middle
distance and 2 for far away. Curves get fewer sides there, and small parts are left out.
"""
import json
import math
import random
import struct
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

from atlas import SIZE, SPOTS

TAU = math.tau
ROOT = Path(__file__).parent.parent
SURFACES = json.loads((ROOT / "src/plan/models/surfaces.json").read_text())
SOIL = (0.310, 0.152, 0.0855)       # the same colour as the photographed ground nearby
DUST = (0.40, 0.205, 0.115)
SKY = {"glass", "film", "decal", "leaf", "screen"}    # these cast no soft shadow


class Q:
    """How much detail to make. size is the rough scale of the object, and sets what counts as small."""
    level = 0
    size = 1.0
    off = 0.0       # metres that a round side may be off. Small pipes and bolts then get fewer sides


class Look:
    def __init__(self, name, rgb, kind, glow):
        self.name, self.rgb, self.kind, self.glow = name, rgb, kind, glow


LOOKS = {}
PARTS = []


def look(name, rgb, kind="paint", glow=0.0):
    """A colour on a kind of surface. glow is how brightly a lamp shines."""
    kind = {"matte": "paint", "clear": "film"}.get(kind, kind)
    if glow and kind != "screen":
        kind = "glow"
    LOOKS[name] = LOOKS.get(name) or Look(name, rgb, kind, glow)
    return LOOKS[name]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    LOOKS.clear()
    PARTS.clear()
    Q.off = 0.0


def white(): return look("White", (0.70, 0.69, 0.66))
def shell(): return look("Shell", (0.72, 0.715, 0.70), "shell")
def cloth(): return look("Strap cloth", (0.60, 0.575, 0.52), "cloth")
def quilt(): return look("Blanket", (0.68, 0.665, 0.63), "quilt")
def sand(): return look("Sand paint", (0.50, 0.46, 0.39))
def rust(): return look("Band", (0.50, 0.135, 0.045))
def grey(): return look("Grey", (0.20, 0.205, 0.21))
def pale(): return look("Pale grey", (0.42, 0.43, 0.43))
def dark(): return look("Dark", (0.028, 0.028, 0.031))
def steel(): return look("Steel", (0.58, 0.585, 0.60), "metal")
def alu(): return look("Aluminium", (0.78, 0.785, 0.79), "metal")
def iron(): return look("Dark metal", (0.155, 0.155, 0.165), "metal")
def brass(): return look("Brass", (0.72, 0.50, 0.20), "metal")
def gold(): return look("Foil", (0.86, 0.60, 0.24), "foil")
def silver(): return look("Silver foil", (0.80, 0.80, 0.80), "foil")
def glass(): return look("Glass", (0.018, 0.026, 0.034), "gloss")
def pane(): return look("Pane", (0.10, 0.14, 0.16), "glass")
def rubber(): return look("Rubber", (0.022, 0.022, 0.024), "rubber")
def knit(): return look("Knit", (0.035, 0.036, 0.040), "knit")
def soil(): return look("Soil", SOIL, "soil")
def soil2(): return look("Soil dark", (0.262, 0.124, 0.070), "soil")
def yellow(): return look("Yellow", (0.68, 0.33, 0.018))
def blue(): return look("Blue", (0.025, 0.105, 0.30))
def red(): return look("Red", (0.46, 0.035, 0.018))
def green(): return look("Green", (0.03, 0.20, 0.08))
def grate(): return look("Grating", (0.42, 0.43, 0.44), "grate")
def warm(): return look("Warm light", (1.0, 0.72, 0.42), glow=1.3)
def lamp(): return look("Lamp", (1.0, 0.86, 0.66), glow=2.6)
def led(): return look("Small light", (0.30, 0.85, 1.0), glow=1.8)
def redlamp(): return look("Red lamp", (1.0, 0.10, 0.04), glow=2.2)
def label(): return look("Label", (0.5, 0.5, 0.5), "decal")
def screen(): return look("Screen", (0.5, 0.5, 0.5), "screen", 1.0)


# ------------------------------------------------------------ Parts
class Part:
    """Points, faces, a look for each face, and where it stands."""

    def __init__(self, name, v, f, mats, m=None, uv=None, angle=38, wear=None, smooth=True):
        self.name, self.v, self.f = name, np.asarray(v, float).reshape(-1, 3), f
        self.mats, self.m, self.uv, self.angle, self.wear, self.smooth = mats, m, uv, angle, wear, smooth
        self.matrix_world = Matrix()
        self.flip = False
        self.still = False              # True keeps its pattern exactly in place
        self.shade = None               # gives a brightness for each of many points, for soot and stains

    @property
    def location(self): return self.matrix_world.translation

    @location.setter
    def location(self, p): self.matrix_world = Matrix.Translation(p) @ self.matrix_world.to_3x3().to_4x4()

    def points(self):
        m = np.array(self.matrix_world)
        return self.v @ m[:3, :3].T + m[:3, 3]


SMALL = (0.0, 0.22, 0.8)


def small(size):
    """True when a part this big would not be seen in this version."""
    return size < SMALL[Q.level] * Q.size


def sides(n, least=5):
    return n if Q.level == 0 else max(min(least, n), round(n * (.5 if Q.level == 1 else .3)))


def enough(n, r):
    """Fewer sides for a thin round part, as long as it stays within Q.off of the true circle."""
    least = 5 if r < .015 else 6
    return n if not Q.off or n <= least else min(n, max(least, math.ceil(math.pi / math.acos(max(0, 1 - Q.off / max(r, Q.off))))))


def add(p, keep=False):
    if len(p.v) and (keep or not small(float(np.linalg.norm(p.v.max(0) - p.v.min(0))))):
        PARTS.append(p)
    return p


class Group:
    """Collects everything made inside a with block, so that it can be placed as one."""
    def __enter__(self):
        self.start = len(PARTS)
        return self

    def __exit__(self, *_):
        self.objs = PARTS[self.start:]


def place(objs, at=(0, 0, 0), turn=0.0, tilt=0.0, roll=0.0):
    """Moves parts together: roll around y, tilt around x, then turn around z, then move."""
    move(objs, Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Rotation(roll, 4, "Y"))


def move(objs, m):
    for o in objs:
        o.matrix_world = m @ o.matrix_world


def copies(objs, places):
    """Repeats parts at other places, given as matrices. The first parts stay where they are."""
    for m in places:
        for o in objs:
            c = Part(o.name, o.v, o.f, o.mats, o.m, o.uv, o.angle, o.wear, o.smooth)
            c.matrix_world = m @ o.matrix_world
            c.flip, c.still, c.shade = o.flip, o.still, o.shade
            PARTS.append(c)


def mirror(objs, axis="x"):
    """Adds a mirrored copy on the other side."""
    s = Matrix.Scale(-1, 4, Vector((1, 0, 0) if axis == "x" else (0, 1, 0)))
    n = len(PARTS)
    copies(objs, [s])
    for o in PARTS[n:]:
        o.flip = not o.flip
    return PARTS[n:]


def mesh(name, verts, faces, mats, pick=None, smooth=True, angle=38, uv=None, wear=None):
    v = [tuple(q) for q in verts]
    m = None
    if pick:
        a = np.asarray(v, float)
        m = [pick(i, Vector(a[list(f)].mean(0))) for i, f in enumerate(faces)]
    return add(Part(name, v, faces, mats if isinstance(mats, (list, tuple)) else [mats], m, uv, angle, wear, smooth))


# ------------------------------------------------------------ Round shapes
def lathe(name, profile, mats, seg=48, pick=None, arc=(0, TAU), wobble=None, angle=38, uvr=None):
    """Spins (radius, z) points, listed from bottom to top, around the z axis."""
    seg = max(3, sides(seg, 8) if seg >= 8 else seg) if not pick and not wobble else seg
    if not pick and not wobble and abs(arc[1] - arc[0] - TAU) < 1e-6:
        seg = enough(seg, max(r for r, _ in profile))
    full = abs(arc[1] - arc[0] - TAU) < 1e-6
    cols = seg if full else seg + 1
    v = []
    for k, (r, z) in enumerate(profile):
        for i in range(cols):
            a = arc[0] + (arc[1] - arc[0]) * i / seg
            dr, dz = wobble(k, i) if wobble else (0, 0)
            v.append(((r + dr) * math.cos(a), (r + dr) * math.sin(a), z + dz))
    f = [(k * cols + i, k * cols + (i + 1) % cols, (k + 1) * cols + (i + 1) % cols, (k + 1) * cols + i)
         for k in range(len(profile) - 1) for i in range(seg)]
    big = uvr or max(r for r, _ in profile)
    run = [0.0]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        run.append(run[-1] + math.hypot(r1 - r0, z1 - z0))
    w = (arc[1] - arc[0]) * big / seg
    # Nearly flat rings look better with a flat pattern than with one squeezed towards the middle.
    uv = []
    for k in range(len(profile) - 1):
        flat = abs(profile[k + 1][1] - profile[k][1]) < .35 * abs(profile[k + 1][0] - profile[k][0])
        for i in range(seg):
            if flat:
                uv.append([v[j][:2] for j in f[k * seg + i]])
            else:
                uv.append([(i * w, run[k]), ((i + 1) * w, run[k]), ((i + 1) * w, run[k + 1]), (i * w, run[k + 1])])
    return mesh(name, v, f, mats, pick, uv=uv, angle=angle)


def frame(d):
    """Two directions across d. The first is as level as possible."""
    d = Vector(d).normalized()
    s = Vector((0, 0, 1)).cross(d)
    s = Vector((1, 0, 0)) if s.length < 1e-4 else s.normalized()
    return s, d.cross(s)


def along(a, b, profile, mats, seg=24, pick=None, angle=38):
    """Like lathe, but around the line from a to b. Profile points are (distance from a, radius)."""
    a, b = Vector(a), Vector(b)
    if pick:
        seg = enough(sides(seg, 8), max(r for _, r in profile))
    q = lathe("Round", [(max(r, .0008), z) for z, r in profile], mats, seg, pick and (lambda i, c: pick(i // seg, i % seg)), angle=angle)
    d = (b - a).normalized()
    s, t = frame(d)
    q.matrix_world = Matrix.Translation(a) @ Matrix((s, t, d)).transposed().to_4x4() @ q.matrix_world
    return q


def tube(name, a, b, r, mat, seg=10, r2=None, caps=True):
    n = (Vector(b) - Vector(a)).length
    e = r if r2 is None else r2
    if not caps:
        p = [(0, r), (n, e)]
    elif Q.level == 0 and r > .012:     # a small bevel at both ends
        c = min(r * .14, n * .2, .02)
        p = [(0, 0), (0, r - c), (c, r), (n - c, e), (n, max(e - c, .001)), (n, 0)]
    else:
        p = [(0, 0), (0, r), (n, e), (n, 0)]
    return along(a, b, p, [mat], seg)


def ball(c, r, mat, seg=18, squash=1.0):
    n = max(4, sides(seg, 6) // 2)
    o = lathe("Ball", [(max(.0008, r * math.sin(math.pi * i / n)), -r * squash * math.cos(math.pi * i / n)) for i in range(n + 1)], [mat], seg, angle=80)
    o.matrix_world = Matrix.Translation(c) @ o.matrix_world
    return o


def vessel(a, b, r, mats, seg=36, bands=(), dome=0.55, rib=0.0, weld=True):
    """A pressure vessel with rounded ends. bands are (from, to) shares of the length in the second colour."""
    n = (Vector(b) - Vector(a)).length
    e = r * dome
    marks = sorted({e, n - e, *[e + (n - 2 * e) * q for w in bands for q in w]})
    k = 9 if Q.level == 0 else 6 if Q.level == 1 else 4
    prof = [(e - e * math.cos(i / k * math.pi / 2), r * math.sin(i / k * math.pi / 2)) for i in range(k)]
    for q in marks:
        if rib and e < q < n - e and not small(rib * 6):
            prof += [(q - 0.06, r), (q - 0.05, r + rib), (q + 0.05, r + rib), (q + 0.06, r)]
        else:
            prof.append((q, r))
    prof += [(n - q, w) for q, w in reversed(prof[:k])]

    def pick(j, i):
        mid = (prof[j][0] + prof[j + 1][0]) / 2
        return 1 if any(e + (n - 2 * e) * u <= mid <= e + (n - 2 * e) * w for u, w in bands) else 0
    o = along(a, b, prof, mats, seg, pick if bands else None)
    if weld and Q.level == 0:
        for q in (e, n - e):
            along(a, b, [(q - .02, r - .002), (q - .008, r + .006), (q + .008, r + .006), (q + .02, r - .002)], [mats[0]], seg)
    return o


def rounded(points, bend):
    """The same path with rounded corners."""
    p = [Vector(q) for q in points]
    out = [p[0]]
    n = (4 if Q.off else 6) if Q.level == 0 else 3 if Q.level == 1 else 1
    for i in range(1, len(p) - 1):
        a, b = p[i - 1] - p[i], p[i + 1] - p[i]
        la, lb = a.length, b.length
        a, b = a / la, b / lb
        turn = math.acos(max(-1, min(1, a.dot(b))))
        if math.pi - turn < .03 or n == 1:
            out.append(p[i])
            continue
        cut = min(bend / math.tan(turn / 2), la * .48, lb * .48)
        s, e = p[i] + a * cut, p[i] + b * cut
        for k in range(n + 1):
            t = k / n
            w = 2 * math.sin(turn / 2)      # close to a true arc for right angles
            m = (1 - t) ** 2, 2 * t * (1 - t) * w / 2, t * t
            out.append((s * m[0] + p[i] * m[1] + e * m[2]) / sum(m))
    return out + [p[-1]]


def sweep(pts, r, mat, seg=10, caps=True, rib=0):
    """A smooth hose through points. rib makes every second ring a little thicker, like armour."""
    pts = [Vector(p) for p in pts]
    if Q.level and not rib and len(pts) > 6:
        pts = pts[:-1][::Q.level + 1] + [pts[-1]]
    seg = enough(sides(seg, 4 if Q.level == 2 else 5), max(r) if isinstance(r, (list, tuple)) else r)
    v, side, run, d0 = [], None, [0.0], None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if side is None:
            side = frame(d)[0]
        side = (side - d * side.dot(d))
        side = frame(d)[0] if side.length < 1e-5 else side.normalized()
        up = d.cross(side)
        q = r[i * len(r) // len(pts)] if isinstance(r, (list, tuple)) else r + (rib if i % 2 else 0)
        # Rings at a sharp corner lean, so make them a little wider.
        if 0 < i < len(pts) - 1:
            c = (pts[i] - pts[i - 1]).normalized().dot((pts[i + 1] - pts[i]).normalized())
            q *= 1 / max(.75, math.sqrt(max(0, (1 + c) / 2)))
        v += [p + (side * math.cos(TAU * k / seg) + up * math.sin(TAU * k / seg)) * q for k in range(seg)]
        if i:
            run.append(run[-1] + (p - pts[i - 1]).length)
    f = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(len(pts) - 1) for k in range(seg)]
    w = TAU * (r if not isinstance(r, (list, tuple)) else r[0]) / seg
    uv = [[(k * w, run[i]), ((k + 1) * w, run[i]), ((k + 1) * w, run[i + 1]), (k * w, run[i + 1])] for i in range(len(pts) - 1) for k in range(seg)]
    if caps:
        f += [tuple(reversed(range(seg))), tuple(range((len(pts) - 1) * seg, len(pts) * seg))]
        uv += [[(0, 0)] * seg] * 2
    return mesh("Hose", v, f, [mat], angle=60, uv=uv)


def curve(a, b, c, d, n=14):
    """Points on a smooth curve from a to d, pulled towards b and c."""
    a, b, c, d = map(Vector, (a, b, c, d))
    return [a * (1 - t) ** 3 + b * 3 * t * (1 - t) ** 2 + c * 3 * t * t * (1 - t) + d * t ** 3 for t in (i / n for i in range(n + 1))]


def hose(a, b, r, mat=None, sag=.3, n=14, seg=8, rib=0, out=None, into=None):
    """A slack hose or cable between two points. out and into are the directions at each end."""
    a, b = Vector(a), Vector(b)
    d = (b - a).length * .35
    p = a + (Vector(out).normalized() * d if out else Vector((0, 0, -sag)))
    q = b + (Vector(into).normalized() * d if into else Vector((0, 0, -sag)))
    return sweep(curve(a, p, q, b, n * (3 if rib else 1)), r, mat or rubber(), seg, True, rib)


def pipe(points, r, mat, seg=12, bend=None, flanges=False, caps=True):
    """A pipe with smooth bends. flanges adds bolted joints on the long straight pieces."""
    o = sweep(rounded(points, bend or r * 3), r, mat, seg, caps)
    if flanges and Q.level < 2:
        for a, b in zip(points, points[1:]):
            a, b = Vector(a), Vector(b)
            if (b - a).length > r * 12:
                flange(a.lerp(b, .5), b - a, r)
    return o


def flange(c, axis, r, mat=None, n=8):
    """Two bolted rings where pipes meet."""
    c, d = Vector(c), Vector(axis).normalized()
    t = r * .28
    for s in (-1, 1):
        along(c + d * s * t * .1, c + d * s * t * 1.1, [(0, r), (0, r * 1.62), (t * .85, r * 1.62), (t, r * 1.5), (t, r)], [mat or steel()], 20)
    if Q.level == 0:
        bolts(c, d, r * 1.4, n, r * .13, t * 1.55, iron())


def bolts(c, axis, r, n, size=.018, long=.03, mat=None, start=0.0):
    """A ring of bolts through a joint. long is how far they reach on each side."""
    if small(size * 4):
        return
    c, axis = Vector(c), Vector(axis).normalized()
    s, t = frame(axis)
    for i in range(n):
        p = c + (s * math.cos(TAU * i / n + start) + t * math.sin(TAU * i / n + start)) * r
        along(p - axis * long, p + axis * long, [(0, 0), (0, size), (2 * long, size), (2 * long, 0)], [mat or steel()], 6)


def bolt(p, out, size=.014, mat=None):
    """One bolt head."""
    if small(size * 5):
        return
    p, out = Vector(p), Vector(out).normalized()
    along(p, p + out, [(0, size * 1.25), (size * .9, size * 1.05), (size * .95, 0)], [mat or steel()], 6, angle=20)


def bolt_row(a, b, out, n, size=.014, mat=None):
    a, b = Vector(a), Vector(b)
    for i in range(n):
        bolt(a.lerp(b, i / max(1, n - 1)), out, size, mat)


# ------------------------------------------------------------ Flat shapes
def prism(name, outline, y0, y1, mat, bevel=0.0):
    """Pushes a flat (x, z) outline from y0 to y1, with bevelled edges."""
    p = [Vector((x, z)) for x, z in outline]
    n = len(p)
    if sum(p[i].x * p[(i + 1) % n].y - p[(i + 1) % n].x * p[i].y for i in range(n)) < 0:
        p.reverse()
    if y1 < y0:
        y0, y1 = y1, y0
    if Q.level == 2 or (Q.level == 1 and bevel < .02 * Q.size):
        bevel = 0
    if not bevel:
        v = [(q.x, y0, q.y) for q in p] + [(q.x, y1, q.y) for q in p]
        f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
        return mesh(name, v, f, [mat], angle=30)
    b = min(bevel, (y1 - y0) * .45)
    d = [(p[(i + 1) % n] - p[i]).normalized() for i in range(n)]
    v, f, wear, first, last, inner = [], [], [], [], [], []
    ring = lambda q, y: (v.append((q.x, y, q.y)), len(v) - 1)[1]
    for i in range(n):
        d0, d1 = d[i - 1], d[i]
        turn = d0.x * d1.y - d0.y * d1.x
        c = d0.dot(d1)
        m = Vector((-(d0.y + d1.y), d0.x + d1.x))
        m = m.normalized() * (b / max(.35, math.sqrt(max(0, (1 + c) / 2)))) if m.length > 1e-6 else Vector((0, 0))
        q = p[i] + m
        inner.append((ring(q, y0), ring(q, y1)))
        if turn > .35:                  # outward corner: cut it
            e = b * min(1, (1 - c) + .3)
            a0, a1 = p[i] - d0 * e, p[i] + d1 * e
        else:
            a0 = a1 = p[i]
        first.append((ring(a0, y0 + b), ring(a0, y1 - b)))
        last.append((ring(a1, y0 + b), ring(a1, y1 - b)) if a1 is not a0 else first[-1])
    f.append(tuple(q[0] for q in inner)); wear.append(0)
    f.append(tuple(q[1] for q in reversed(inner))); wear.append(0)
    for i in range(n):
        k = (i + 1) % n
        a, c = last[i], first[k]
        f += [(a[0], a[1], c[1], c[0]), (inner[i][0], a[0], c[0], inner[k][0]), (a[1], inner[i][1], inner[k][1], c[1])]
        wear += [0, 1, 1]
        if first[i] is not last[i]:
            s, e = first[i], last[i]
            f += [(s[0], s[1], e[1], e[0]), (s[0], e[0], inner[i][0]), (e[1], s[1], inner[i][1])]
            wear += [1, 1, 1]
    return mesh(name, v, f, [mat], angle=52, wear=wear)


def box(name, c, size, mat, bevel=None):
    x, y, z = c
    a, b, d = (s / 2 for s in size)
    if bevel is None:
        bevel = min(.025, max(.0015, min(size) * .10))
    return prism(name, [(x - a, z - d), (x + a, z - d), (x + a, z + d), (x - a, z + d)], y - b, y + b, mat, bevel)


def loft(rings, mats, seg=24, power=.7, pick=None, caps=True, angle=50, fine=1):
    """A smooth body through level rings of (z, half width, half depth, middle x, middle y). power below 1 squares it."""
    seg = sides(seg, 8)
    if fine > 1 and Q.level < 2:        # a smooth curve through the rings
        q = np.array(rings, float)
        out = []
        for i in range(len(q) - 1):
            a, b, c, d = q[max(0, i - 1)], q[i], q[i + 1], q[min(len(q) - 1, i + 2)]
            for k in range(fine if Q.level == 0 else max(1, fine // 2)):
                t = k / (fine if Q.level == 0 else max(1, fine // 2))
                out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
        rings = out + [tuple(q[-1])]
    sg = lambda x: math.copysign(abs(x) ** power, x)
    v = [(cx + max(a, 1e-3) * sg(math.cos(TAU * i / seg)), cy + max(b, 1e-3) * sg(math.sin(TAU * i / seg)), z) for z, a, b, cx, cy in rings for i in range(seg)]
    f = [(k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i) for k in range(len(rings) - 1) for i in range(seg)]
    if caps:
        f += [tuple(reversed(range(seg))), tuple(range((len(rings) - 1) * seg, len(rings) * seg))]
    if rings[0][0] > rings[-1][0]:
        f = [q[::-1] for q in f]
    return mesh("Body", v, f, mats, pick, angle=angle)


def sheet(name, point, nu, nv, mat, both=0.0, angle=60, back=True):
    """A curved sheet. point(u, v) gives each place for u and v from 0 to 1. both is its thickness, or 0 for one side.
    back=False leaves out the side that nobody can see, but keeps the rim."""
    nu, nv = (max(2, round(q * (1, .6, .35)[Q.level])) for q in (nu, nv))
    p = [Vector(point(i / nu, j / nv)) for i in range(nu + 1) for j in range(nv + 1)]
    w = nv + 1
    f = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(nu) for j in range(nv)]
    lu = sum((p[(i + 1) * w] - p[i * w]).length for i in range(nu)) / nu
    lv = sum((p[j + 1] - p[j]).length for j in range(nv)) / nv
    uv = [[(i * lu, j * lv), ((i + 1) * lu, j * lv), ((i + 1) * lu, (j + 1) * lv), (i * lu, (j + 1) * lv)] for i in range(nu) for j in range(nv)]
    if both:
        nor = [Vector() for _ in p]
        for q in f:
            c = (p[q[2]] - p[q[0]]).cross(p[q[3]] - p[q[1]]).normalized()
            for k in q:
                nor[k] += c
        n = len(p)
        p += [a - b.normalized() * both for a, b in zip(p, nor)]
        rim = [i * w for i in range(nu + 1)] + [nu * w + j for j in range(1, w)] + [i * w + nv for i in range(nu - 1, -1, -1)] + [j for j in range(nv - 1, 0, -1)]
        if back:
            uv += [q[::-1] for q in uv]
            f += [tuple(n + k for k in q[::-1]) for q in f]
        for a, b in zip(rim, rim[1:] + rim[:1]):
            f.append((b, a, n + a, n + b))
            uv.append([(0, 0), (.1, 0), (.1, .02), (0, .02)])
    return mesh(name, p, f, [mat], angle=angle, uv=uv)


# ------------------------------------------------------------ Labels
def decal(c, out, spot, high, up=(0, 0, 1), mat=None, wide=None, lift=.003):
    """A printed label or a screen, standing just off a surface at c that faces out."""
    x, y, w, h = SPOTS[spot]
    wide = wide or high * w / h
    if small(max(high, wide) * (.6 if Q.level == 1 else .5)):
        return
    out = Vector(out).normalized()
    up = Vector(up)
    up = (up - out * up.dot(out)).normalized()
    r = up.cross(out)
    c = Vector(c) + out * lift
    v = [c + r * sx * wide / 2 + up * sy * high / 2 for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    u0, u1, v0, v1 = x / SIZE, (x + w) / SIZE, 1 - (y + h) / SIZE, 1 - y / SIZE
    add(Part("Label", v, [(0, 1, 2, 3)], [mat or label()], uv=[[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]]), True)


def decal_round(c, r, angle, z, spot, high, wide=None, axis="z", mat=None, lift=.004):
    """A label bent round a cylinder. angle points at its middle. axis is z or x."""
    x, y, w, h = SPOTS[spot]
    wide = wide or high * w / h
    if small(max(high, wide) * .5):
        return
    n = max(2, sides(max(4, round(wide / r * 14))))
    u0, u1, v0, v1 = x / SIZE, (x + w) / SIZE, 1 - (y + h) / SIZE, 1 - y / SIZE
    c, v, f, uv = Vector(c), [], [], []
    for i in range(n + 1):
        t = i / n - .5
        if axis == "z":
            a = angle + t * wide / r
            v += [c + Vector(((r + lift) * math.cos(a), (r + lift) * math.sin(a), z + s * high / 2)) for s in (-1, 1)]
        else:                           # around a lying cylinder: angle is up from +Y, text runs along x
            v += []
    if axis == "x":
        for i in range(n + 1):
            a = angle + (i / n - .5) * high / r
            v += [c + Vector((z - s * wide / 2, (r + lift) * math.cos(a), (r + lift) * math.sin(a))) for s in (-1, 1)]
        for i in range(n):
            q = i / n, (i + 1) / n
            f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            uv.append([(u0, v0 + (v1 - v0) * q[0]), (u1, v0 + (v1 - v0) * q[0]), (u1, v0 + (v1 - v0) * q[1]), (u0, v0 + (v1 - v0) * q[1])])
    else:
        for i in range(n):
            q = [u0 + (u1 - u0) * k / n for k in (i, i + 1)]
            f.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
            uv.append([(q[0], v0), (q[1], v0), (q[1], v1), (q[0], v1)])
    add(Part("Label", v, f, [mat or label()], uv=uv), True)


def number(c, out, text, high, up=(0, 0, 1), gap=.72):
    """Stencilled figures in a row."""
    out, up = Vector(out).normalized(), Vector(up)
    r = up.cross(out).normalized()
    for i, k in enumerate(str(text)):
        decal(Vector(c) + r * (i - (len(str(text)) - 1) / 2) * high * gap, out, k, high, up)


def number_round(c, r, angle, z, text, high, gap=.72):
    for i, k in enumerate(str(text)):
        decal_round(c, r, angle + (i - (len(str(text)) - 1) / 2) * high * gap / r, z, k, high)


def leafy(at, high, kind, rnd, count=5, lean=.5):
    """A plant made of leaf pictures on bent cards. kind picks the leaf: 0 lettuce, 1 tomato, 2 soy, 3 wheat."""
    u0, v0 = (kind % 2) * .5, .5 - (kind // 2) * .5
    count = max(2, count - Q.level * 2)
    at = Vector(at)
    m = look(f"Leaf {kind}", (.5, .5, .5), "leaf")
    v, f, uv = [], [], []
    a0 = rnd.uniform(0, TAU)
    for i in range(count):
        a = a0 + TAU * i / count + rnd.uniform(-.3, .3)
        h = high * rnd.uniform(.78, 1.08)
        d, s = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0)) * h * .5
        lay = lean * rnd.uniform(.6, 1.3)
        rows = 3 if Q.level == 0 else 1
        k = len(v)
        for j in range(rows + 1):
            t = j / rows
            p = at + d * (h * lay * t ** 1.6) + Vector((0, 0, h * (t - .28 * lay * t * t)))
            v += [p - s, p + s]
        for j in range(rows):
            q = k + 2 * j
            f.append((q, q + 1, q + 3, q + 2))
            t0, t1 = v0 + .5 * j / rows, v0 + .5 * (j + 1) / rows
            uv.append([(u0, t0), (u0 + .5, t0), (u0 + .5, t1), (u0, t1)])
    add(Part("Plant", v, f, [m], uv=uv, angle=80), True)


# ------------------------------------------------------------ Ready-made details
def railing(points, h=1.05, mat=None, toe=True):
    """Handrail with a middle rail, posts on foot plates, and a kick board."""
    mat = mat or yellow()
    p = [Vector(q) for q in points]
    loop = (p[0] - p[-1]).length < .01
    for q, r in ((h, .024), (h * .55, .017)):
        sweep(rounded([a + Vector((0, 0, q)) for a in p], .12), r, mat, 8, not loop)
    for k, (a, b) in enumerate(zip(p, p[1:])):
        n = max(1, round((b - a).length / 1.5))
        for i in range(n + (0 if loop or k < len(p) - 2 else 1)):
            q = a.lerp(b, i / n)
            tube("Rail post", q, q + Vector((0, 0, h)), .021, mat, 8, caps=False)
            box("Post foot", q + Vector((0, 0, .008)), (.10, .10, .016), mat, .002)
        if toe and Q.level == 0:
            d = (b - a).normalized()
            s, m = Vector((-d.y, d.x, 0)) * .006, Vector((0, 0, .11))
            mesh("Kick board", [a - s, b - s, b + s, a + s, a - s + m, b - s + m, b + s + m, a + s + m], [(0, 1, 5, 4), (2, 3, 7, 6), (4, 5, 6, 7)], [mat], smooth=False)


def ladder(foot, h, out=(0, 1), mat=None, cage=False, wide=.46):
    """A ladder standing off a wall, facing out, with brackets and an optional safety cage."""
    mat = mat or yellow()
    o = Vector((*out, 0)).normalized()
    s = Vector((-o.y, o.x, 0)) * wide / 2
    f = Vector(foot)
    for k in (-1, 1):
        a = f + s * k
        sweep(rounded([a, a + Vector((0, 0, h)), a + Vector((0, 0, h + .1)) - o * .28], .1), .022, mat, 8)
    n = int(h / .3)
    for i in range(1, n + 1):
        tube("Rung", f - s + Vector((0, 0, i * .3)), f + s + Vector((0, 0, i * .3)), .014, mat if Q.level else steel(), 6, caps=False)
    if Q.level == 0:
        for z in (h * .15, h * .5, h * .85):
            for k in (-1, 1):
                tube("Bracket", f + s * k + Vector((0, 0, z)), f + s * k - o * .16 + Vector((0, 0, z)), .012, mat, 6, caps=False)
    if cage and Q.level < 2:
        k0 = 8
        ring = lambda i: s * 1.55 * math.cos(math.pi * i / k0) + o * (.10 + .62 * math.sin(math.pi * i / k0))
        rows = [z for z in np.arange(2.3, h + .9, .9)]
        for z in rows:
            sweep([f + ring(i) + Vector((0, 0, z)) for i in range(k0 + 1)], .013, mat, 6)
        for i in range(1, k0, 1 if Q.level == 0 else 3):
            tube("Cage bar", f + ring(i) + Vector((0, 0, rows[0])), f + ring(i) + Vector((0, 0, rows[-1])), .010, mat, 5, caps=False)


def walkway(c, size, turn=0.0, rails="", mat=None, legs=0.0):
    """Open grating you can see through, in a steel frame. rails names the sides that get a handrail: n, s, e, w."""
    w, d = size
    with Group() as g:
        mesh("Grating", [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0)], [(0, 1, 2, 3)], [grate()], uv=[[(0, 0), (w, 0), (w, d), (0, d)]])
        f = mat or grey()
        for s in (-1, 1):
            box("Frame", (0, s * d / 2, -.04), (w + .08, .06, .12), f)
            box("Frame", (s * w / 2, 0, -.04), (.06, d, .12), f)
        for i in range(1, max(1, round(w / 1.1))):
            box("Joist", (-w / 2 + i * w / max(1, round(w / 1.1)), 0, -.06), (.05, d, .07), f)
        if "n" in rails: railing([(-w / 2, d / 2, .02), (w / 2, d / 2, .02)])
        if "s" in rails: railing([(-w / 2, -d / 2, .02), (w / 2, -d / 2, .02)])
        if "e" in rails: railing([(w / 2, -d / 2, .02), (w / 2, d / 2, .02)])
        if "w" in rails: railing([(-w / 2, -d / 2, .02), (-w / 2, d / 2, .02)])
        if legs:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    tube("Walkway leg", (sx * w * .46, sy * d * .42, -legs), (sx * w * .46, sy * d * .42, -.05), .04, f, 8)
    place(g.objs, c, turn)


def stairs(foot, top, wide=.8, turn=0.0, steps=None):
    """Open steps rising towards +Y before turning."""
    h, d = top
    n = steps or max(2, round(h / .2))
    with Group() as g:
        for i in range(n):
            y, z = d * (i + .5) / n, h * (i + 1) / n
            mesh("Step", [(-wide / 2, y - d / n * .6, z), (wide / 2, y - d / n * .6, z), (wide / 2, y + d / n * .6, z), (-wide / 2, y + d / n * .6, z)], [(0, 1, 2, 3)], [grate()])
            box("Step nose", (0, y - d / n * .6, z - .015), (wide, .03, .04), yellow())
        for s in (-1, 1):
            prism("Stringer", [(0, -.02), (.22, -.02), (d, h - .10), (d, h + .02), (d - .1, h + .02), (0, .12)], -.02, .02, grey(), .004).matrix_world = Matrix.Translation((s * wide / 2, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
            sweep(rounded([(s * wide / 2, .06, .1), (s * wide / 2, .06, 1.0), (s * wide / 2, d - .05, h + 1.0), (s * wide / 2, d - .05, h)], .1), .02, yellow(), 8)
    place(g.objs, foot, turn)


def porthole(c, out, r=0.42, light=True):
    """A round window: bolted steel ring, seal, thick pane, and a lit room behind it."""
    c, out = Vector(c), Vector(out).normalized()
    along(c - out * .10, c + out * .1, [(0, r * 1.34), (.14, r * 1.34), (.165, r * 1.28), (.165, r * 1.12), (.150, r * 1.05), (.115, r)], [pale()], 32)
    along(c, c + out, [(.045, r * 1.06), (.058, r * 1.05), (.058, r * .96), (.03, r * .95)], [rubber()], 32)
    bolts(c + out * .066, out, r * 1.2, 12, r * .042, .012)
    if Q.level == 2:
        along(c, c + out, [(.05, r), (.052, 0)], [warm() if light else glass()], 12)
        return
    along(c, c + out, [(.035, r), (.045, r * .6), (.048, 0)], [pane()], 32)
    along(c, c + out, [(-.075, r * .98), (-.07, 0)], [look("Room", (.46, .30, .17), glow=.55) if light else dark()], 24)
    if light and Q.level == 0:          # a ceiling lamp, a shelf and things on it, seen through the pane
        s, t = frame(out)
        q = random.Random(int(abs(c.x * 97 + c.y * 31 + c.z * 13) * 10))
        k = c - out * .055
        up = t if t.z > 0 else -t
        mesh("Room lamp", [k + s * a * r + up * b * r for a, b in ((-.55, .52), (.55, .52), (.5, .68), (-.5, .68))], [(0, 1, 2, 3)] if s.cross(up).dot(out) > 0 else [(3, 2, 1, 0)], [lamp()])
        for i in range(4):
            a, w, h = -.6 + i * .34, q.uniform(.16, .28), q.uniform(.2, .5)
            v = [k + out * .006 + s * (a + u * w) * r + up * (-.5 + b * h) * r for u, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
            mesh("On the shelf", v, [(0, 1, 2, 3)] if s.cross(up).dot(out) > 0 else [(3, 2, 1, 0)], [q.choice((blue(), rust(), white(), dark()))])


def handle(c, out, wide=.4, axis=(1, 0, 0), mat=None, r=.014, off=.07):
    """A grab bar."""
    c, out, a = Vector(c), Vector(out).normalized(), Vector(axis).normalized()
    p = [c - a * wide / 2, c - a * wide / 2 + out * off, c + a * wide / 2 + out * off, c + a * wide / 2]
    sweep(rounded(p, off * .6), r, mat or yellow(), 8)
    for q in (p[0], p[3]):
        along(q, q + out, [(0, r * 2.2), (.008, r * 2.2), (.012, r)], [mat or yellow()], 10)


def louvre(c, size, n, out=(0, 1, 0), mat=None):
    """An air vent with slanted slats in a frame."""
    w, h = size
    with Group() as g:
        box("Vent back", (0, -.01, 0), (w, .02, h), dark(), 0)
        for s in (-1, 1):
            box("Vent frame", (s * w / 2, .015, 0), (.03, .05, h + .06), mat or grey())
            box("Vent frame", (0, .015, s * h / 2), (w + .06, .05, .03), mat or grey())
        for i in range(n if Q.level == 0 else n // 2 if Q.level == 1 else 0):
            z = -h / 2 + (i + .5) * h / (n if Q.level == 0 else n // 2)
            mesh("Slat", [(-w / 2, .035, z - .3 * h / n), (w / 2, .035, z - .3 * h / n), (w / 2, .0, z + .45 * h / n), (-w / 2, .0, z + .45 * h / n)], [(0, 1, 2, 3)[::-1]], [mat or grey()])
    o = Vector(out).normalized()
    if abs(o.z) > .9:
        place(g.objs, c, 0, math.pi / 2)
    else:
        place(g.objs, c, math.atan2(-o.x, o.y))


def fan(c, r, out=(0, 0, 1), blades=7, mat=None):
    """A fan in a ring behind a wire guard."""
    c, o = Vector(c), Vector(out).normalized()
    along(c, c + o, [(-.02, r * 1.02), (-.02, r * 1.16), (.10, r * 1.12), (.12, r * 1.06), (.12, r * 1.0), (-.02, r * .98)], [mat or grey()], 32)
    along(c, c + o, [(-.015, r), (-.015, 0)][::-1] if False else [(-.012, r), (-.010, 0)], [dark()], 24)
    if Q.level == 2:
        return
    along(c, c + o, [(-.01, r * .24), (.07, r * .22), (.09, r * .12), (.09, 0)], [iron()], 16)
    s, t = frame(o)
    base = Matrix.Translation(c) @ Matrix((s, t, o)).transposed().to_4x4()
    for i in range(blades):
        b = sheet("Blade", lambda u, v: (r * (.2 + .76 * u), (v - .5) * r * (.30 + .22 * u), .035 + (v - .5) * .07 * (1.3 - u * .6)), 3, 2, iron(), .004)
        b.matrix_world = base @ Matrix.Rotation(TAU * i / blades, 4, "Z")
    if Q.level == 0:
        for q in (.3, .5, .7, .9):
            k = 24
            sweep([base @ Vector((r * q * math.cos(TAU * i / k), r * q * math.sin(TAU * i / k), .125)) for i in range(k + 1)], .004, steel(), 4, False)
        for i in range(6):
            a = TAU * i / 6
            tube("Guard", base @ Vector((0, 0, .13)), base @ Vector((r * 1.04 * math.cos(a), r * 1.04 * math.sin(a), .12)), .005, steel(), 5)


def crate(c, size, mat, turn=0.0, tag=None):
    """A sturdy transport case: ribbed shell, lid line, corner guards, catches and handles."""
    w, d, h = size
    e = min(1, min(size) / .8)          # fittings get smaller on small cases
    with Group() as g:
        box("Case", (0, 0, h * .37), (w * .95, d * .95, h * .72), mat, .025 * e)
        box("Lid", (0, 0, h * .865), (w * .97, d * .97, h * .25), mat, .03 * e)
        box("Seal", (0, 0, h * .735), (w * .93, d * .93, .012), dark(), 0)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for z in (.045 * e, h - .045 * e):
                    box("Corner guard", (sx * w * .455, sy * d * .455, z), (.10 * e, .10 * e, .09 * e), iron(), .012 * e)
                box("Edge guard", (sx * w * .47, sy * d * .47, h / 2), (.045 * e, .045 * e, h * .84), alu(), .006 * e)
            for z in (.03, h - .02):
                box("Rail", (sx * w * .47, 0, z), (.045 * e, d * .84, .035 * e), alu(), .006)
                box("Rail", (0, sx * d * .47, z), (w * .84, .045 * e, .035 * e), alu(), .006)
            if Q.level == 0:
                for q in (-.28, .28):
                    box("Catch", (q * w, sx * d * .485, h * .74), (.07 * e, .03 * e, .13 * e), steel(), .006 * e)
                    box("Catch base", (q * w, sx * d * .48, h * .66), (.09 * e, .02 * e, .05 * e), iron(), .004 * e)
                handle((sx * w * .475, 0, h * .55), (sx, 0, 0), min(.3, d * .4), (0, 1, 0), iron(), .011 * e, .05 * e)
                for q in (-.3, 0, .3):
                    box("Case rib", (q * w, sx * d * .478, h * .33), (.05 * e, .02 * e, h * .5), mat, .005)
        for sx in (-1, 1):
            box("Skid", (sx * w * .3, 0, .0), (.09 * e, d * .9, .06 * e), dark())
        if tag:
            decal((0, d * .49, h * .45), (0, 1, 0), tag, min(.22, h * .25))
            decal((0, -d * .49, h * .45), (0, -1, 0), tag, min(.22, h * .25))
        decal((w * .28, d * .493, h * .25), (0, 1, 0), "code1", min(.12, h * .15))
    place(g.objs, c, turn)


def container(c, size, mat, turn=0.0, stripe=None, tag=None, plate="plate1"):
    """A cargo box with folded steel sides, corner castings, and doors with locking bars on its +Y end."""
    w, d, h = size
    with Group() as g:
        def wave(length, y0, z0, z1, side):
            """Folded wall: flat, slope, flat, slope."""
            n = max(2, round(length / .27))
            p, x = [], -length / 2
            q = length / n
            for i in range(n):
                p += [(x, 0), (x + q * .32, 0), (x + q * .5, -.036), (x + q * .82, -.036)]
                x += q
            p.append((length / 2, 0))
            if Q.level:
                p = [p[0], p[-1]]
            v = [(a, b, z) for z in (z0, z1) for a, b in p]
            m = len(p)
            o = mesh("Side wall", v, [(i, i + 1, m + i + 1, m + i)[::-1] for i in range(m - 1)], [mat], angle=25)
            return o
        for s in (-1, 1):
            wave(d - .3, 0, .16, h - .11, s).matrix_world = Matrix.Translation((s * (w / 2 - .02), 0, 0)) @ Matrix.Rotation(-s * math.pi / 2, 4, "Z")
        wave(w - .3, 0, .16, h - .11, 0).matrix_world = Matrix.Translation((0, -d / 2 + .02, 0)) @ Matrix.Rotation(math.pi, 4, "Z")
        n = 1 if Q.level else round(d / .55)
        for i in range(n):              # roof sheets with shallow ribs
            box("Roof", (0, -d / 2 + (i + .5) * d / n, h - .05), (w - .12, d / n * (1 if n == 1 else .84), .035), mat, .012)
        box("Roof base", (0, 0, h - .065), (w - .08, d - .08, .03), mat, 0)
        box("Floor", (0, 0, .11), (w - .1, d - .1, .06), iron(), 0)
        for sx in (-1, 1):
            for sy in (-1, 1):
                box("Post", (sx * (w / 2 - .07), sy * (d / 2 - .07), h / 2), (.14, .14, h - .24), mat, .012)
                for z in (.06, h - .06):
                    x, y = sx * (w / 2 - .085), sy * (d / 2 - .085)
                    box("Corner casting", (x, y, z), (.18, .18, .12), iron(), .012)
                    if Q.level == 0:
                        for a, b in ((Vector((sx, 0, 0)), Vector((0, 1, 0))), (Vector((0, sy, 0)), Vector((1, 0, 0)))):
                            p = Vector((x, y, z)) + a * .0905
                            mesh("Casting hole", [p + b * u + Vector((0, 0, t)) for u, t in ((-.045, -.022), (.045, -.022), (.045, .022), (-.045, .022))],
                                 [(0, 1, 2, 3)] if b.cross(Vector((0, 0, 1))).dot(a) > 0 else [(3, 2, 1, 0)], [dark()])
            for z in (.08, h - .06):
                box("Side beam", (sx * (w / 2 - .05), 0, z), (.09, d - .3, .11), mat, .012)
        for z in (.08, h - .06):
            for sy in (-1, 1):
                box("End beam", (0, sy * (d / 2 - .05), z), (w - .3, .09, .11), mat, .012)
        for s in (-1, 1):               # doors
            box("Door", (s * w * .222, d / 2 - .03, h * .5), (w * .415, .045, h - .25), mat, .01)
            if Q.level == 0:
                for z in np.linspace(.35, h - .35, 5):
                    box("Door rib", (s * w * .222, d / 2 - .004, z), (w * .36, .016, .11), mat, .006)
                    along((s * w * .435, d / 2 + .012, z - .06), (s * w * .435, d / 2 + .012, z + .06), [(0, 0), (0, .02), (.12, .02), (.12, 0)], [iron()], 8)
            for q in (.10, .31):
                tube("Door bar", (s * w * q, d / 2 + .035, .13), (s * w * q, d / 2 + .035, h - .12), .017, steel(), 8)
                if Q.level == 0:
                    for z in (.16, h * .3, h * .62, h - .16):
                        box("Bar guide", (s * w * q, d / 2 + .02, z), (.08, .05, .05), iron(), .006)
                    box("Bar handle", (s * w * (q - .055), d / 2 + .05, h * .42), (w * .11, .015, .035), steel(), .004)
        if stripe:
            for s in (-1, 1):
                box("Stripe", (s * (w / 2 - .012), d * .27, h * .5), (.014, d * .13, h - .30), stripe, 0)
        for s in (-1, 1):
            if tag:
                box("Label board", (s * (w / 2 - .008), -d * .16, h * .70), (.02, min(1.9, d * .4), .55), white(), .004)
                decal((s * (w / 2 + .003), -d * .16, h * .70), (s, 0, 0), tag, .40)
            decal((s * (w / 2 - .018), -d * .38, h * .3), (s, 0, 0), "code2", .3, lift=.02)
        decal((w * .22, d / 2 - .004, h * .56), (0, 1, 0), plate, .16, lift=.016)
        decal((-w * .22, d / 2 - .004, h * .56), (0, 1, 0), "danger", .16, lift=.016)
    place(g.objs, c, turn)


def light_mast(at, h=6.0, out=(0, 1)):
    """A lamp post: bolted foot, tapered pole, cable, and two finned floodlights."""
    x, y, z = at
    o = Vector((*out, 0)).normalized()
    s = Vector((-o.y, o.x, 0))
    p = Vector(at)
    box("Mast base", (x, y, z + .03), (.52, .52, .06), pale())
    for a in (-1, 1):
        for b in (-1, 1):
            bolt((x + a * .19, y + b * .19, z + .06), (0, 0, 1), .022)
            if Q.level == 0:
                mesh("Gusset", [(x + a * .06, y + b * .06, z + .06), (x + a * .19, y + b * .19, z + .06), (x + a * .06, y + b * .06, z + .34)], [(0, 1, 2), (2, 1, 0)], [pale()], smooth=False)
    tube("Mast", p, p + Vector((0, 0, h)), .085, pale(), 16, .05)
    box("Mast hatch", p + o * .082 + Vector((0, 0, .75)), (.11, .02, .26) if abs(o.y) > .7 else (.02, .11, .26), grey())
    hose(p - o * .1 + Vector((0, 0, h - .2)), p - o * .1 + Vector((0, 0, .2)), .012, dark(), 0, 6, 6)
    tube("Cross arm", p + s * .62 + Vector((0, 0, h)), p - s * .62 + Vector((0, 0, h)), .035, pale(), 10)
    ang = math.atan2(-o.x, o.y)
    for q in (-1, 1):
        with Group() as g:
            box("Lamp body", (0, 0, 0), (.44, .14, .34), grey(), .02)
            if Q.level == 0:
                for i in range(9):
                    box("Cooling fin", (-.18 + i * .045, -.10, 0), (.008, .09, .30), grey(), 0)
            box("Lamp rim", (0, .075, 0), (.42, .03, .32), iron(), .008)
            for i in range(3):
                for j in range(2):
                    box("Lamp", (-.125 + i * .125, .092, -.07 + j * .14), (.10, .01, .11), lamp(), .004)
            box("Hood", (0, .13, .165), (.44, .14, .012), grey(), 0)
            for k in (-1, 1):
                box("Yoke", (k * .235, 0, -.05), (.016, .05, .26), steel(), .003)
        place(g.objs, p + s * q * .44 + o * .06 + Vector((0, 0, h - .22)), ang, -.62)
    tube("Lightning rod", p + Vector((0, 0, h)), p + Vector((0, 0, h + .5)), .008, steel(), 6)


def dish(at, r=.8, turn=0.0, tilt=0.9):
    """A dish aerial with ribs behind it, a three-legged feed and a turning mount."""
    at = Vector(at)
    with Group() as g:
        n = 10
        prof = [(max(r * i / n, .002), .30 * r * (i / n) ** 2) for i in range(n + 1)]
        lathe("Dish", prof, [shell()], 40, angle=80)
        for p in PARTS[-1:]:
            p.f = [q[::1] for q in p.f]
        lathe("Dish back", [(q, z - .018) for q, z in reversed(prof)], [pale()], 40, angle=80)
        lathe("Dish rim", [(r * .995, .30 * r - .025), (r * 1.015, .30 * r - .02), (r * 1.015, .30 * r + .008), (r * .985, .30 * r + .004)], [pale()], 40)
        for i in range(12 if Q.level == 0 else 0):
            a = TAU * i / 12
            pts = [(q * math.cos(a), q * math.sin(a), z - .035) for q, z in prof[1::3]]
            sweep(pts, .010, grey(), 5)
        for i in range(3):
            a = TAU * i / 3 + .5
            tube("Feed leg", (r * .82 * math.cos(a), r * .82 * math.sin(a), .22 * r), (0, 0, r * .86), .009, grey(), 6)
        along((0, 0, r * .74), (0, 0, r), [(0, 0), (0, r * .10), (r * .05, r * .12), (r * .16, r * .06), (r * .16, 0)], [iron()], 18)
        along((0, 0, -.22), (0, 0, 0), [(0, 0), (0, .07), (.12, .09), (.2, .14), (.23, .14)], [grey()], 18)
    place(g.objs, at, turn, tilt)
    d = Matrix.Rotation(turn, 3, "Z") @ Matrix.Rotation(tilt, 3, "X") @ Vector((0, 0, -.2))
    tube("Dish mount", at + d + Vector((0, 0, .08)), at + d - Vector((0, 0, .28)), .075, grey(), 14)
    tube("Dish pivot", at + d - Vector((.13, 0, 0)), at + d + Vector((.13, 0, 0)), .055, steel(), 14)


def valve(x, y, z, r, mat, axis=(0, 1, 0), wheel=True):
    """A shut-off valve with flanges, bonnet and a hand wheel."""
    with Group() as g:
        along((0, -r * 2.4, 0), (0, r * 2.4, 0), [(0, 0), (0, r * 1.7), (r * .5, r * 1.7), (r * .55, r * 1.05), (r * 1.3, r * 1.15), (r * 1.9, r * 1.6), (r * 2.4, r * 1.75), (r * 2.9, r * 1.6), (r * 3.5, r * 1.15), (r * 4.25, r * 1.05), (r * 4.3, r * 1.7), (r * 4.8, r * 1.7), (r * 4.8, 0)], [mat], 24)
        for q in (-2.15, 2.15):
            bolts((0, r * q, 0), (0, 1, 0), r * 1.42, 8, r * .13, r * .42, iron())
        along((0, 0, r), (0, 0, r * 5), [(0, r * .95), (r * 1.1, r * .8), (r * 1.1, r * 1.25), (r * 1.5, r * 1.25), (r * 1.5, r * .5), (r * 2.6, r * .42), (r * 2.6, r * .2), (r * 3.9, r * .2), (r * 3.9, 0)], [mat, steel()], 18)
        if wheel and Q.level < 2:
            n, w = 20, r * 1.9
            sweep([(w * math.cos(TAU * i / n), w * math.sin(TAU * i / n), r * 4.5) for i in range(n + 1)], r * .17, red(), 8, False)
            for i in range(4):
                a = TAU * i / 4
                tube("Wheel spoke", (0, 0, r * 4.6), (w * math.cos(a), w * math.sin(a), r * 4.5), r * .10, red(), 6)
    a = Vector(axis).normalized()
    m = Matrix.Rotation(math.pi / 2, 4, "X") if abs(a.z) > .7 else Matrix.Rotation(math.atan2(-a.x, a.y), 4, "Z")
    move(g.objs, Matrix.Translation((x, y, z)) @ m)


def gauge(c, out=(0, 1, 0), r=.07, stem=True):
    """A round pressure dial."""
    c, o = Vector(c), Vector(out).normalized()
    if small(r * 4):
        return
    if stem:
        tube("Gauge stem", c - Vector((0, 0, r * 2)), c, r * .16, brass(), 8)
    along(c - o * r * .35, c + o * r * .35, [(0, 0), (0, r * 1.05), (r * .7, r * 1.05), (r * .7, r * .94), (r * .6, r * .92), (r * .6, 0)], [steel()], 24)
    decal(c + o * r * .26, o, "gauge", r * 1.8)


def cabinet(c, size, mat, turn=0.0, sign="volts", lit=True):
    """An equipment cabinet: two doors, hinges, handles, vents, roof, plinth and labels. Its doors face +Y."""
    w, d, h = size
    with Group() as g:
        box("Plinth", (0, 0, .05), (w + .06, d + .06, .10), iron())
        box("Cabinet", (0, 0, .10 + h / 2), (w, d, h), mat, .02)
        box("Roof", (0, .02, .13 + h), (w + .10, d + .14, .05), pale(), .012)
        f = d / 2
        n = 2 if w > .8 else 1
        for i in range(n):
            x = (i - (n - 1) / 2) * w / n
            box("Door", (x, f + .008, .10 + h * .5), (w / n - .05, .03, h * .93), mat, .008)
            s = 1 if i == 0 else -1
            for q in (.15, .5, .85):
                tube("Hinge", (x - s * (w / n / 2 - .02), f + .03, .1 + h * q - .05), (x - s * (w / n / 2 - .02), f + .03, .1 + h * q + .05), .012, steel(), 8)
            box("Latch plate", (x + s * (w / n / 2 - .09), f + .027, .1 + h * .52), (.05, .012, .20), iron(), .004)
            handle((x + s * (w / n / 2 - .09), f + .03, .1 + h * .52), (0, 1, 0), .12, (0, 0, 1), steel(), .008, .04)
            louvre((x, f + .024, .1 + h * .16), (w / n * .55, h * .13), 6, (0, 1, 0), mat)
        decal((-(n - 1) * w / 4, f + .024, .1 + h * .74), (0, 1, 0), sign, min(.24, h * .2))
        decal(((n - 1) * w / 4 + (.0 if n == 2 else w * .0), f + .024, .1 + h * (.80 if n == 2 else .52)), (0, 1, 0), "plate2", min(.12, h * .1))
        if lit:
            decal((((n - 1) * w / 4), f + .026, .1 + h * .64), (0, 1, 0), "screen1", min(.16, h * .14), mat=screen())
        for s in (-1, 1):
            for q in (-1, 1):
                lathe("Lifting eye", [(.016, 0), (.034, .02), (.034, .035), (.016, .055), (.008, .035), (.008, .02), (.016, 0)], [steel()], 14).matrix_world = Matrix.Translation((s * w * .42, q * d * .36 + .01, .155 + h))
    place(g.objs, c, turn)


def cable_run(points, n=3, r=.018, mats=None, gap=None):
    """Cables lying side by side along a path, held by clips."""
    gap = gap or r * 2.3
    mats = mats or [rubber(), look("Blue cable", (.02, .07, .22), "rubber"), look("Orange cable", (.55, .16, .02), "rubber")]
    p = [Vector(q) for q in points]
    d = (p[-1] - p[0])
    side = Vector((-d.y, d.x, 0))
    side = side.normalized() if side.length > .01 else Vector((1, 0, 0))
    for i in range(n if Q.level == 0 else 1):
        sweep(rounded([q + side * (i - (n - 1) / 2) * gap for q in p], r * 6), r if Q.level == 0 else r * n * .7, mats[i % len(mats)], 7)
    if Q.level == 0:
        for a, b in zip(p, p[1:]):
            k = int((b - a).length / .8)
            for i in range(k):
                c = a.lerp(b, (i + .5) / k)
                o = box("Clip", (0, 0, 0), (gap * n + .03, .03, r * 2.8), steel(), .003)
                t = (b - a).normalized()
                if abs(t.z) < .8:
                    o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(math.atan2(-t.x, t.y), 4, "Z")
                else:
                    o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(math.atan2(side.y, side.x), 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X")


def antenna(at, h=1.2, mat=None):
    at = Vector(at)
    along(at, at + Vector((0, 0, 1)), [(0, .045), (.03, .045), (.05, .025), (.12, .018), (.12, .010), (h, .005), (h, 0)], [mat or dark()], 8)


def camera(at, turn=0.0, tilt=0.0, size=1.0):
    """A pair of camera eyes in a small housing with a sun hood."""
    with Group() as g:
        box("Camera body", (0, 0, 0), (.30, .16, .13), shell(), .018)
        box("Camera hood", (0, .06, .072), (.32, .20, .010), shell(), .003)
        box("Camera face", (0, .082, 0), (.27, .012, .10), dark(), .004)
        for s in (-1, 1):
            along((s * .08, .08, 0), (s * .08, .13, 0), [(0, .038), (.034, .036), (.036, .030), (.026, .028), (.024, 0)], [iron(), glass()], 20, lambda k, i: 1 if k >= 3 else 0)
        along((0, .08, .02), (0, .1, .02), [(0, .012), (.012, .010), (.012, 0)], [glass()], 10)
    for o in g.objs:
        o.v = o.v * size
    for o in g.objs:
        o.matrix_world = Matrix.Translation(o.matrix_world.translation * size) @ o.matrix_world.to_3x3().to_4x4()
    place(g.objs, at, turn, tilt)


def rock(c, r, seed, mat=None):
    """One stone: a rough ball with a few flat broken faces, partly buried."""
    rnd = random.Random(seed)
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3 if r > .22 and Q.level == 0 else 2 if Q.level < 2 else 1, radius=1)
    g = lambda: Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
    cuts = [(g(), rnd.uniform(.55, .85)) for _ in range(9)]
    lumps = [(g(), rnd.uniform(-.12, .16)) for _ in range(10)]
    sx, sy, sz = rnd.uniform(.8, 1.3), rnd.uniform(.7, 1.0), rnd.uniform(.5, .8)
    v = []
    for p in bm.verts:
        p = p.co.normalized()
        q = 1 + sum(a * max(0, p.dot(d)) ** 5 for d, a in lumps)
        for d, a in cuts:
            if p.dot(d) > 0:
                q = min(q, a / p.dot(d))
        q += rnd.uniform(-.012, .012)
        v.append((p.x * q * sx * r, p.y * q * sy * r, p.z * q * sz * r))
    f = [tuple(q.index for q in t.verts) for t in bm.faces]
    bm.free()
    o = mesh("Rock", v, f, [mat or (look("Rock", (.235, .115, .068), "soil") if seed % 3 else look("Rock dark", (.13, .078, .055), "soil"))], angle=26)
    o.matrix_world = Matrix.Translation((c[0], c[1], c[2] + r * sz * .3)) @ Matrix.Rotation(rnd.uniform(0, TAU), 4, "Z")
    return o


def smoothstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bumps(seed):
    """Smooth random hills and dips, about -1 to 1, for ground shapes."""
    r = random.Random(seed)
    w = [(r.uniform(0, TAU), r.uniform(0, TAU), 2 ** (i / 3) * .22) for i in range(18)]
    return lambda x, y: sum(math.sin((x * math.cos(a) + y * math.sin(a)) * k * TAU / 2 + p) / (1 + i * .35) for i, (a, p, k) in enumerate(w)) / 3.2


def mound(w, d, top=0.25, seed=1, spread=1.25, corner=3.0, tracks=(), stones=46):
    """Levelled ground: flat on top with drive marks, and loose soil sloping down so that it meets uneven terrain."""
    rnd = random.Random(seed)
    hill = bumps(seed)
    step = (.62, 1.5, 3.2)[Q.level]
    base = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(7):
            a = math.radians(a0 + i * 15)
            base.append((sx * (w / 2 - corner) + corner * math.cos(a), sy * (d / 2 - corner) + corner * math.sin(a)))
    pts = []
    for (x, y), (x2, y2) in zip(base, base[1:] + base[:1]):
        n = max(1, round(math.hypot(x2 - x, y2 - y) / (step * 1.4)))
        pts += [(x + (x2 - x) * i / n, y + (y2 - y) * i / n) for i in range(n)]
    n = len(pts)
    # The top: rings that shrink towards the middle, with small rises, and ruts where vehicles drive.
    rows = max(3, round(min(w, d) / 2 / (step * 1.3)))
    v, f = [], []

    def flat(x, y, edge):
        z = top + hill(x, y) * .022
        for x0, y0, x1, y1 in tracks:
            l2 = (x1 - x0) ** 2 + (y1 - y0) ** 2
            t = max(0, min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / l2))
            q = math.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0))
            z -= .035 * math.exp(-((q - 1.1) / .33) ** 2)
        return z
    for k in range(rows + 1):
        s = 1 - k / rows
        for x, y in pts:
            v.append((x * s, y * s, flat(x * s, y * s, s)))
    for k in range(rows):
        a, b = k * n, (k + 1) * n
        f += [(a + i, a + (i + 1) % n, b + (i + 1) % n, b + i) for i in range(n)]
    tops = len(f)
    # A soft shoulder, then about 33 degrees, which is as steep as loose soil stays.
    levels = [(.4, top - .05), (.9, top - .24), (1.5, top - .62), (2.2, top - 1.15), (3.0, top - 1.8), (4.0, top - 2.6), (5.2, top - 3.6), (6.6, top - 4.8), (8.4, top - 6.4), (11.4, -9)]
    if Q.level:
        levels = levels[1::2]
    last = 0
    for k, (out, z) in enumerate(levels):
        m = len(v)
        for x, y in pts:
            r = math.hypot(x, y)
            soft = min(1, out / 1.5)
            q = out * spread + hill(x * .8 + 40, y * .8) * .9 * soft + hill(x * 2.1 + 40, y * 2.1) * .3 * soft
            v.append((x + x / r * q, y + y / r * q, z + (hill(x * 1.6, y * 1.6 + 9 + k * .5) * .2 * soft if out < 9 else 0)))
        f += [(last + i, m + i, m + (i + 1) % n, last + (i + 1) % n) for i in range(n)]
        last = m
    mesh("Levelled ground", v, f, [soil2(), soil()], lambda i, c: 0 if i < tops else 1, angle=70, uv=[[(v[j][0], v[j][1]) for j in q] for q in f])
    for i in range(stones if Q.level == 0 else stones // 4 if Q.level == 1 else 0):   # loose stones pushed to the edge
        x, y = rnd.choice(pts)
        r, out = math.hypot(x, y), rnd.uniform(-.8, 2.2)
        soft = max(0, min(1, out / 1.5))        # the same shape as the slope, so that no stone floats
        q = out * spread + (hill(x * .8 + 40, y * .8) * .9 + hill(x * 2.1 + 40, y * 2.1) * .3) * soft
        z = float(np.interp(out, [0] + [a for a, _ in levels], [top] + [b for _, b in levels])) + hill(x * 1.6, y * 1.6 + 9) * .2 * soft
        size = rnd.choice((.05, .07, .08, .11, .16, .26))
        rock((x + x / r * q, y + y / r * q, z - .04 - size * .15), size, seed * 100 + i)


# ------------------------------------------------------------ Finishing
def corners(part, cut, shift, out):
    """Adds one part's triangles to out, with smooth normals and texture places."""
    pts, flip = part.points(), part.flip
    sizes = {}
    for i, q in enumerate(part.f):
        sizes.setdefault(len(q), []).append(i)
    groups, cv, cf, fns = [], [], [], np.zeros((len(part.f), 3))
    for k, ids in sizes.items():
        F = np.array([part.f[i] for i in ids])
        ids = np.array(ids)
        a = pts[F]
        fn = np.cross(a, np.roll(a, -1, 1)).sum(1)
        fns[ids] = -fn if flip else fn
        groups.append((k, ids, F))
        cv.append(F.ravel()); cf.append(np.repeat(ids, k))
    area = np.linalg.norm(fns, axis=1)
    unit = fns / np.maximum(area, 1e-12)[:, None]
    cv, cf = np.concatenate(cv), np.concatenate(cf)
    if part.smooth:                     # average the neighbours within the smoothing angle, larger faces count more
        order = np.argsort(cv, kind="stable")
        vs, u, w = cv[order], unit[cf[order]], fns[cf[order]]
        acc, lim = w.copy(), math.cos(math.radians(part.angle))
        for s in range(1, 48):
            same = vs[s:] == vs[:-s]
            if not same.any():
                break
            m = same & ((u[s:] * u[:-s]).sum(1) > lim)
            acc[s:][m] += w[:-s][m]
            acc[:-s][m] += w[s:][m]
        acc /= np.maximum(np.linalg.norm(acc, axis=1), 1e-12)[:, None]
        nor = np.empty_like(acc)
        nor[order] = acc
    else:
        nor = unit[cf]
    look_of = np.array(part.m if part.m else [0] * len(part.f))
    kinds = [m.kind for m in part.mats]
    base = 0

    def emit(p, n, uv, ids):
        """Triangles as arrays of (count, 3, ...)."""
        if flip:
            p, n, uv = p[:, ::-1], n[:, ::-1], uv[:, ::-1]
        out["mul"].append(part.shade(p.reshape(-1, 3)) if part.shade else np.ones(len(p) * 3)); out["p"].append(p.reshape(-1, 3)); out["n"].append(n.reshape(-1, 3)); out["uv"].append(uv.reshape(-1, 2))
        out["wear"].append(np.array(part.wear, np.float32)[ids] if part.wear else np.zeros(len(ids), np.float32))
        for i, m in enumerate(part.mats):
            if id(m) not in out["index"]:
                out["index"][id(m)] = len(out["looks"])
                out["looks"].append(m)
        table = np.array([out["index"][id(m)] for m in part.mats])
        out["look"].append(table[look_of[ids]])
    for k, ids, F in groups:
        m = len(ids)
        n = nor[base:base + m * k].reshape(m, k, 3)
        base += m * k
        p = pts[F]
        fixed = np.array([q in ("decal", "screen", "leaf") for q in kinds])[look_of[ids]]
        if part.uv:
            uv = np.array([part.uv[i] for i in ids], float)
        else:                           # project along the part's own axes
            a = part.v[F]
            ax = np.abs(np.cross(a, np.roll(a, -1, 1)).sum(1)).argmax(1)
            e, g = np.array([1, 0, 0])[ax], np.array([2, 2, 1])[ax]
            r = np.arange(m)
            uv = np.stack([np.stack([a[r, j, e], a[r, j, g]], 1) for j in range(k)], 1)
        uv = np.where(fixed[:, None, None], uv, uv + np.array(shift))
        if fixed.any() and any(q == "leaf" for q in kinds):
            n = np.where((np.array([q == "leaf" for q in kinds])[look_of[ids]])[:, None, None], np.array([0.0, 0, 1]), n)
        ok = area[ids] > 1e-10
        if k == 3:
            emit(p[ok], n[ok], uv[ok], ids[ok])
        elif k == 4:
            la = np.maximum(np.linalg.norm(p[:, 1] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 3], axis=1))
            lb = np.maximum(np.linalg.norm(p[:, 3] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 1], axis=1))
            still = fixed | np.array([q == "glow" for q in kinds])[look_of[ids]]
            na = np.where(still, 1, np.clip(np.ceil(la / cut), 1, 12)).astype(int)
            nb = np.where(still, 1, np.clip(np.ceil(lb / cut), 1, 12)).astype(int)
            for x, y in {(int(i), int(j)) for i, j in zip(na[ok], nb[ok])}:
                c = ok & (na == x) & (nb == y)
                P_, N_, U_, I_ = p[c], n[c], uv[c], ids[c]
                at = lambda A, s, t: (A[:, 0] * (1 - s) + A[:, 1] * s) * (1 - t) + (A[:, 3] * (1 - s) + A[:, 2] * s) * t
                for i in range(x):      # big flat faces are divided, so that soft shadows have somewhere to land
                    for j in range(y):
                        co = ((i / x, j / y), ((i + 1) / x, j / y), ((i + 1) / x, (j + 1) / y), (i / x, (j + 1) / y))
                        q = [np.stack([at(A, *t) for t in co], 1) for A in (P_, N_, U_)] if x * y > 1 else [P_, N_, U_]
                        short = np.linalg.norm(q[0][:, 0] - q[0][:, 2], axis=1) <= np.linalg.norm(q[0][:, 1] - q[0][:, 3], axis=1) + 1e-9
                        for sel, ts in ((short, ((0, 1, 2), (0, 2, 3))), (~short, ((0, 1, 3), (1, 2, 3)))):
                            if sel.any():
                                for t in ts:
                                    emit(*(A[sel][:, list(t)] for A in q), I_[sel])
        else:
            for i in np.nonzero(ok)[0]:
                u = fns[ids[i]] * (-1 if flip else 1)
                ts = []
                for t in tessellate_polygon([[Vector(q) for q in p[i]]]):
                    c = np.cross(p[i][t[1]] - p[i][t[0]], p[i][t[2]] - p[i][t[0]])
                    ts.append(t if c @ u > 0 else t[::-1])
                ts = np.array(ts)
                if len(ts):
                    emit(p[i][ts], n[i][ts], uv[i][ts], np.full(len(ts), ids[i]))


def gather(floor, reach, dusty=1.0):
    """Turns all parts into triangle corners with normals, colours and baked light."""
    rnd = random.Random(11)
    cut = (1.1, 2.6, 9e9)[Q.level] * max(.12, min(1.6, Q.size))
    out = {"p": [], "mul": [], "n": [], "uv": [], "wear": [], "look": [], "index": {}, "looks": []}
    for part in PARTS:
        corners(part, cut, (0, 0) if part.still else (rnd.uniform(0, 7), rnd.uniform(0, 7)), out)
    looks = out["looks"]
    which = np.concatenate(out["look"])
    P = np.concatenate(out["p"]).astype(np.float32)
    N = np.concatenate(out["n"]).astype(np.float32)
    U = np.concatenate(out["uv"]).astype(np.float32)
    # Slivers without any area only cost memory.
    t = P.reshape(-1, 3, 3)
    keep = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-9
    c = np.repeat(keep, 3)
    P, N, U, which = P[c], N[c], U[c], which[keep]
    wear = np.repeat(np.concatenate(out["wear"])[keep], 3)
    rgb = np.repeat(np.array([L.rgb for L in looks], np.float32)[which], 3, 0) * np.concatenate(out["mul"]).astype(np.float32)[c][:, None]
    kind = np.array([L.kind for L in looks])[which]
    glow = np.repeat(np.array([L.glow for L in looks], np.float32)[which], 3)
    ao, lit = light(P, N, kind, rgb, glow, floor, reach)
    high = float(P[:, 2].max())
    low = min(1.6, high * .32) * (1 if Q.size > .3 else .8)
    z = np.clip((low - P[:, 2]) / max(low, 1e-3), 0, 1)
    z = z * z * (3 - 2 * z)
    corner = np.clip(1.15 - ao * 1.5, 0, 1)
    dust = np.clip((.62 * z + .42 * corner) * dusty, 0, 1)
    return dict(p=P, n=N, uv=U, rgb=rgb, wear=wear, kind=kind, glow=glow, ao=ao, dust=dust, lit=lit)


def devices():
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"
    p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    s.cycles.device = "GPU"
    s.render.use_persistent_data = False


def as_mesh(name, P, N, mats, index):
    n = len(P)
    me = bpy.data.meshes.new(name)
    me.vertices.add(n); me.loops.add(n); me.polygons.add(n // 3)
    me.vertices.foreach_set("co", P.ravel())
    me.loops.foreach_set("vertex_index", np.arange(n, dtype=np.int32))
    me.polygons.foreach_set("loop_start", np.arange(0, n, 3, dtype=np.int32))
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", index.astype(np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(n // 3, bool))
    me.update()
    me.normals_split_custom_set(N.tolist())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def light(P, N, kind, rgb, glow, floor, reach):
    """Bakes two things into every corner: how much sky it sees, and how much light its own lamps give it at night."""
    devices()
    s = bpy.context.scene
    s.world = bpy.data.worlds.new("Sky")
    s.world.light_settings.distance = reach
    s.render.bake.use_clear = True
    plain = bpy.data.materials.new("plain")
    shine = {}
    thin = np.isin(kind, list(SKY))
    out = [np.ones(len(P), np.float32), np.zeros(len(P), np.float32)]
    objs = []
    glows = np.repeat(kind == "glow", 3)
    for sel, name in ((~thin, "solid"), (thin, "thin")):
        c = np.repeat(sel, 3)
        if not sel.any():
            continue
        mats, idx = [plain], np.zeros(sel.sum(), np.int32)
        if name == "solid" and glows.any():
            g = glow[c][::3]
            col = rgb[c][::3]
            for k in np.unique(np.round(g[g > 0], 2)):
                m = bpy.data.materials.new(f"glow {k}")
                m.use_nodes = True
                b = m.node_tree.nodes["Principled BSDF"]
                b.inputs["Emission Color"].default_value = (1, 1, 1, 1)
                b.inputs["Emission Strength"].default_value = float(k) * 3
                mats.append(m)
                idx[np.round(g, 2) == k] = len(mats) - 1
        o = as_mesh(name, P[c], N[c], mats, idx)
        a = o.data.color_attributes.new("bake", "FLOAT_COLOR", "CORNER")
        o.data.color_attributes.active_color = a
        objs.append((o, c))
    ground = None
    if floor is not None:
        bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, floor))
        ground = bpy.context.object
        ground.data.materials.append(plain)
    for o, c in objs:
        for other, _ in objs:           # labels and leaves cast nothing, but still receive
            other.hide_render = other.name.startswith("thin") and other is not o
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for i, (kind_, n) in enumerate((("AO", 96), ("DIFFUSE", 384))):
            if i and (Q.level == 2 or not glows.any()):
                continue
            s.cycles.samples = n
            args = dict(pass_filter={"DIRECT", "INDIRECT"}) if i else {}
            bpy.ops.object.bake(type=kind_, target="VERTEX_COLORS", **args)
            v = np.empty(len(o.data.loops) * 4, np.float32)
            o.data.color_attributes["bake"].data.foreach_get("color", v)
            out[i][c] = v.reshape(-1, 4)[:, 0]
    for o, _ in objs:
        bpy.data.objects.remove(o)
    if ground:
        bpy.data.objects.remove(ground)
    ao, lit = out
    if thin.any():                      # both sides of a leaf see the sky
        c = np.repeat(kind == "leaf", 3)
        ao[c] = np.maximum(ao[c], .35)
    # Corners at the same place that face the same way share their light, which also removes speckles.
    key = np.concatenate([np.round(P * 500), np.round(N * 3)], 1).astype(np.int32)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    cnt = np.bincount(inv)
    return tuple((np.bincount(inv, a) / cnt)[inv].astype(np.float32) for a in (ao, np.clip(np.sqrt(np.clip(lit, 0, 1)), 0, 1)))


FAR_KIND = {"hull", "metal", "foil", "grate", "visor"}


def zigzag(a):
    """Small differences up and down become small whole numbers."""
    a = np.asarray(a, np.int64)
    return np.where(a >= 0, a * 2, -a * 2 - 1)


def planes(a, size):
    """Differences from one point to the next, with all low bytes first. This packs far better."""
    a = np.asarray(a, np.int64)
    bits = 8 * size
    d = np.diff(a, axis=0, prepend=0)
    d = (d + (1 << (bits - 1))) % (1 << bits) - (1 << (bits - 1))
    z = zigzag(d)
    return b"".join(((z[:, c] >> (8 * k)) & 255).astype(np.uint8).tobytes() for c in range(a.shape[1]) for k in range(size))


def write(path, nodes):
    """Writes a packed model, which src/plan/models/library.ts reads. Each node is (name, corners).

    The file is gzip. Inside: the length of the header, the header as JSON, then for each piece its places (int16 x 3),
    normals (int8 x 3), texture places (int16 x 2), colours (uint8 x 3), extras (uint8 x 4) and triangles."""
    import gzip
    blob, out_nodes = bytearray(), []
    total = 0
    for name, g in nodes:
        P = g["p"]
        lo, hi = P.min(0), P.max(0)
        mid, half = (lo + hi) / 2, float((hi - lo).max()) / 2
        prims = []
        kinds = g["kind"].copy()
        rgb = g["rgb"].copy()
        if Q.level == 2:
            for k in np.unique(kinds):
                if k in ("glow", "film"):
                    continue
                if k == "cell":
                    rgb[np.repeat(kinds == k, 3)] = (.016, .034, .09)
                kinds[kinds == k] = "FM" if k in FAR_KIND else "F"
            kinds = np.array([{"F": "far", "FM": "farmetal"}.get(k, k) for k in kinds])
        for k in np.unique(kinds):
            c = np.repeat(kinds == k, 3)
            # Blender's z is up. In the file y is up, and the front faces -z.
            flip = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
            q = np.round(flip((P[c] - mid) / half) * 32767).astype(np.int16)
            n = np.round(flip(g["n"][c]) * 127).astype(np.int8)
            uv = g["uv"][c] / (SURFACES[k]["metres"])
            if k not in ("decal", "screen", "leaf") and SURFACES[k]["map"]:
                t = uv.reshape(-1, 3, 2)        # whole repeats can be taken off without any change
                t -= np.floor(np.median(uv, 0))
                far = np.floor(t.min(1, keepdims=True) / 7) * 7
                far[np.abs(t).max((1, 2)) < 15] = 0
                uv = (t - far).reshape(-1, 2)
            elif not SURFACES[k]["map"]:
                uv = uv * 0
            uv = np.clip(np.round(uv * 2048), -32767, 32767).astype(np.int16)
            uv[:, 1] = (2048 - uv[:, 1].astype(np.int32)).clip(-32767, 32767)
            f = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
            col = f(np.sqrt(rgb[c]))
            fx = np.stack([f(g["ao"][c]), f(g["glow"][c] / 4 if k in ("glow", "screen") else g["dust"][c]), f(g["wear"][c]), f(g["lit"][c])], 1)
            row = np.concatenate([a.view(np.uint8).reshape(len(q), -1) for a in (q, n, uv)] + [col, fx], 1)
            row = np.ascontiguousarray(row).view(np.dtype((np.void, 20))).ravel()
            _, first, inv = np.unique(row, return_index=True, return_inverse=True)
            # Keep points in the order they are used, which graphics cards like and which packs well.
            order = np.argsort(first)
            rank = np.empty_like(order)
            rank[order] = np.arange(len(order))
            idx = rank[inv.ravel()].reshape(-1, 3)
            idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])].ravel()
            use = np.unique(idx)                # points of dropped slivers go too, and the rest stay in order of use
            swap = np.full(len(order), -1)
            _, seen = np.unique(idx, return_index=True)
            use = use[np.argsort(seen)]
            swap[use] = np.arange(len(use))
            idx, keep = swap[idx], first[order][use]
            top = np.maximum.accumulate(np.concatenate([[-1], idx[:-1]])) + 1
            for a, size in ((q, 2), (n, 1), (uv, 2), (col, 1), (fx, 1)):
                blob += planes(a[keep], size)
            back = (top - idx).astype(np.uint32)        # 0 is a new point, 1 the one before it
            blob += b"".join(((back >> (8 * i)) & 255).astype(np.uint8).tobytes() for i in range(3))
            total += len(idx) // 3
            prims.append([str(k), len(keep), len(idx)])
        out_nodes.append({"name": name, "mid": [round(float(x), 5) for x in (mid[0], mid[2], -mid[1])], "half": round(half, 6), "pieces": prims})
    j = json.dumps(out_nodes, separators=(",", ":")).encode()
    path.write_bytes(gzip.compress(struct.pack("<I", len(j)) + j + bytes(blob), 9, mtime=0))
    return total, len(blob)


# ------------------------------------------------------------ Pictures
def surface(kind):
    """The same surface as in the app, for pictures made in Blender."""
    q = bpy.data.materials.get(f"see {kind}")
    if q:
        return q
    s = SURFACES[kind]
    q = bpy.data.materials.new(f"see {kind}")
    q.use_nodes = True
    t = q.node_tree
    p = t.nodes["Principled BSDF"]

    def node(typ, **kw):
        n = t.nodes.new(typ)
        for a, b in kw.items():
            setattr(n, a, b)
        return n

    def math_(op, a, b):
        n = node("ShaderNodeMath", operation=op, use_clamp=True)
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)): n.inputs[i].default_value = x
            else: t.links.new(x, n.inputs[i])
        return n.outputs[0]

    def mix(f, a, b, typ="RGBA", blend="MIX"):
        n = node("ShaderNodeMix", data_type=typ, blend_type=blend) if typ == "RGBA" else node("ShaderNodeMix", data_type=typ)
        k = {"RGBA": (0, 6, 7, 2), "FLOAT": (0, 2, 3, 0)}[typ]
        for i, x in zip(k[:3], (f, a, b)):
            if isinstance(x, (int, float, tuple)): n.inputs[i].default_value = x
            else: t.links.new(x, n.inputs[i])
        return n.outputs[k[3]]
    col, fx = node("ShaderNodeAttribute", attribute_name="tint"), node("ShaderNodeAttribute", attribute_name="fx")
    sep = node("ShaderNodeSeparateColor"); t.links.new(fx.outputs["Color"], sep.inputs[0])
    if s.get("glow"):
        p.inputs["Emission Strength"].default_value = 1.6
        t.links.new(col.outputs["Color"], p.inputs["Emission Color"])
        p.inputs["Base Color"].default_value = (.05, .05, .05, 1)
        if kind == "glow":
            t.links.new(math_("MULTIPLY", sep.outputs[1], 1.0), p.inputs["Emission Strength"])
            t.nodes[-1].use_clamp = False
            t.nodes[-1].inputs[1].default_value = 4
            return q
    tex = lambda f, space: node("ShaderNodeTexImage", image=pic(f, space))
    colour, a = col.outputs["Color"], None
    if s["map"]:
        c = tex(f"{s['map']}-c", "sRGB")
        a = c.outputs["Alpha"]
        d = mix(1.0, colour, c.outputs["Color"], blend="MULTIPLY")
        colour = mix(1.0, d, (2, 2, 2, 1), blend="MULTIPLY")
        if kind == "screen":
            t.links.new(c.outputs["Color"], p.inputs["Emission Color"])
            return q
    rough, metal = s["rough"], s["metal"]
    if s["map"] and s["map"] != "decal":
        n = tex(f"{s['map']}-n", "Non-Color")
        k = node("ShaderNodeSeparateColor"); t.links.new(n.outputs["Color"], k.inputs[0])
        rough = math_("MULTIPLY", k.outputs[2], s["rough"])
        nm = node("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = s["bump"]
        z = node("ShaderNodeCombineColor"); z.inputs[2].default_value = 1
        t.links.new(k.outputs[0], z.inputs[0]); t.links.new(k.outputs[1], z.inputs[1]); t.links.new(z.outputs[0], nm.inputs["Color"])
        t.links.new(nm.outputs[0], p.inputs["Normal"])
    if s["dust"]:
        g = node("ShaderNodeTexNoise"); g.inputs["Scale"].default_value = 2.2; g.inputs["Detail"].default_value = 8
        geo = node("ShaderNodeNewGeometry"); xyz = node("ShaderNodeSeparateXYZ"); t.links.new(geo.outputs["Normal"], xyz.inputs[0])
        up = math_("MULTIPLY", math_("SUBTRACT", xyz.outputs[2], .3), .5)
        amt = math_("MULTIPLY", math_("ADD", sep.outputs[1], up), s["dust"])
        amt = math_("MULTIPLY", amt, math_("ADD", g.outputs[0], .35))
        colour = mix(amt, colour, (*DUST, 1))
        rough = mix(amt, rough, .95, "FLOAT")
        metal = mix(amt, metal, 0.0, "FLOAT")
    for x, i in ((colour, "Base Color"), (rough, "Roughness"), (metal, "Metallic")):
        if isinstance(x, (int, float)): p.inputs[i].default_value = x
        else: t.links.new(x, p.inputs[i])
    if s.get("holes") or s.get("label"):
        t.links.new(a, p.inputs["Alpha"])
    if s.get("see"):
        p.inputs["Alpha"].default_value = s["see"] + .1
    return q


def pic(name, space):
    k = bpy.data.images.get(f"{name}.webp") or bpy.data.images.load(str(ROOT / f"src/plan/models/surfaces/{name}.webp"))
    k.colorspace_settings.name = space
    return k


def show(name, g, at=None):
    """Puts finished corners in the scene for a picture."""
    kinds = np.unique(g["kind"])
    o = as_mesh(name, g["p"], g["n"], [surface(k) for k in kinds], np.searchsorted(kinds, g["kind"]))
    n = len(g["p"])
    per = np.array([SURFACES[k]["metres"] for k in kinds])[np.searchsorted(kinds, g["kind"])]
    o.data.uv_layers.new(name="uv").data.foreach_set("uv", (g["uv"] / np.repeat(per, 3)[:, None]).astype(np.float32).ravel())
    for key, val in (("tint", g["rgb"]), ("fx", np.stack([g["ao"], np.where(g["glow"] > 0, g["glow"] / 4, g["dust"]), g["wear"]], 1))):
        a = o.data.color_attributes.new(key, "FLOAT_COLOR", "CORNER")
        a.data.foreach_set("color", np.concatenate([val, np.ones((n, 1))], 1).astype(np.float32).ravel())
    if at is not None:
        o.matrix_world = at
    return o


def studio(clear=True):
    """Mars-like light: a warm sun, a dusty sky, and red ground below."""
    devices()
    s = bpy.context.scene
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.view_settings.exposure = .35
    s.render.film_transparent = clear
    s.render.image_settings.color_mode = "RGBA" if clear else "RGB"
    s.cycles.samples = 48
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.cycles.transparent_max_bounces = 24
    w = bpy.data.worlds.new("Mars sky")
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = t.nodes["Background"]
    ramp, co, xyz = t.nodes.new("ShaderNodeValToRGB"), t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ")
    m = t.nodes.new("ShaderNodeMapRange"); m.inputs[1].default_value = -1
    t.links.new(co.outputs["Generated"], xyz.inputs[0]); t.links.new(xyz.outputs[2], m.inputs[0]); t.links.new(m.outputs[0], ramp.inputs[0]); t.links.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .0, (.10, .045, .025, 1)
    e[1].position, e[1].color = 1.0, (.30, .19, .12, 1)
    for p, c in ((.485, (.22, .10, .055, 1)), (.51, (.85, .62, .42, 1)), (.62, (.62, .42, .27, 1))):
        k = e.new(p); k.color = c
    bg.inputs[1].default_value = .9
    # Metal mirrors a paler, brighter sky than the one that lights the rest, as in the app. See mirror in surfaces.ts.
    path, grey_, lift, mix = (t.nodes.new(f"ShaderNode{n}") for n in ("LightPath", "RGBToBW", "Math", "MixRGB"))
    lift.operation = "MULTIPLY_ADD"
    lift.inputs[1].default_value, lift.inputs[2].default_value = .85, .27
    t.links.new(ramp.outputs[0], grey_.inputs[0]); t.links.new(grey_.outputs[0], lift.inputs[0])
    t.links.new(path.outputs["Is Glossy Ray"], mix.inputs[0]); t.links.new(ramp.outputs[0], mix.inputs[1]); t.links.new(lift.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], bg.inputs[0])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.data.color = 4.6, .009, (1, .92, .82)
    sun.rotation_euler = (math.radians(52), 0, math.radians(142))
    s.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.clip_end = 3000
    return cam


def shoot(file, aim, back, far, size=(960, 720), lens=50):
    s = bpy.context.scene
    cam = s.camera
    cam.data.lens = lens
    s.render.resolution_x, s.render.resolution_y = size
    aim = Vector(aim)
    cam.location = aim + Vector(back).normalized() * far
    cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
    s.render.filepath = str(file)
    bpy.ops.render.render(write_still=True)


# ------------------------------------------------------------ Moulded covers
def skin_of(rings, power=.8):
    """A smooth closed body through (z, half width, half depth, middle x, middle y) rings, as a function of angle and height."""
    q = np.array(rings, float)
    q = q[np.argsort(q[:, 0])]
    slope = np.gradient(q[:, 1:], q[:, 0], axis=0)

    def at(a, z, out=0.0):
        z = min(max(z, q[0, 0]), q[-1, 0])
        i = min(max(int(np.searchsorted(q[:, 0], z)) - 1, 0), len(q) - 2)
        h = q[i + 1, 0] - q[i, 0]
        t = (z - q[i, 0]) / h
        w, d, x, y = ((2 * t ** 3 - 3 * t * t + 1) * q[i, 1:] + (t ** 3 - 2 * t * t + t) * h * slope[i] + (3 * t * t - 2 * t ** 3) * q[i + 1, 1:] + (t ** 3 - t * t) * h * slope[i + 1])
        c, s = math.cos(a), math.sin(a)
        r = (abs(c) ** (2 / power) + abs(s) ** (2 / power)) ** (-power / 2)
        return Vector((x + (w + out) * r * c, y + (d + out) * r * s, z))
    at.low, at.high = q[0, 0], q[-1, 0]
    return at


def cover(at, a0, a1, z0, z1, mat, out=.004, thick=.004, nu=16, nv=10, edge=0.0, trim=None):
    """A moulded plate over part of a body, from angle a0 to a1 (degrees, 90 is the front) and height z0 to z1.
    edge rounds the plate off towards its rim. trim(u, v) may move its edges and gives new (u, v)."""
    def point(u, v):
        # Rows close to the rim make a soft rolled edge.
        k = lambda t: (.0 if t <= 0 else 1.0 if t >= 1 else t)
        d = min(u * (abs(a1 - a0) / 60), (1 - u) * (abs(a1 - a0) / 60), v * 1.0, (1 - v) * 1.0)
        drop = edge * max(0, 1 - d / .10) ** 2 if edge else 0
        if trim:
            u, v = trim(u, v)
        return at(math.radians(a0 + (a1 - a0) * k(u)), z0 + (z1 - z0) * k(v), out - drop)
    return sheet("Cover", point, nu, nv, mat, thick, 55, False)
