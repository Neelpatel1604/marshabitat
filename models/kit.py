"""Shared parts for the 3D objects. Sizes are metres, z is up, and the front faces +Y."""
import math
import random

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.tau
SOIL = (0.56, 0.262, 0.185)
# Colours are stored in the mesh, so a whole object needs only a few materials.
KINDS = {  # metalness, roughness
    "matte": (0.0, 0.82), "metal": (0.85, 0.36), "gloss": (0.25, 0.16), "clear": (0.0, 0.08),
}
LOOK = {}


def look(name, rgb, kind="matte", glow=0.0):
    """A colour with a surface kind. Glowing colours keep a material of their own."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    LOOK[name] = (rgb, kind, glow)
    return m


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    LOOK.clear()


def white(): return look("White skin", (0.74, 0.73, 0.70))
def cloth(): return look("Cloth", (0.60, 0.58, 0.53))
def rust(): return look("Band", (0.55, 0.20, 0.09))
def grey(): return look("Grey", (0.30, 0.31, 0.32))
def dark(): return look("Dark", (0.055, 0.055, 0.06))
def steel(): return look("Steel", (0.60, 0.61, 0.63), "metal")
def alu(): return look("Aluminium", (0.72, 0.73, 0.74), "metal")
def iron(): return look("Dark metal", (0.16, 0.16, 0.17), "metal")
def gold(): return look("Foil", (0.80, 0.52, 0.18), "metal")
def glass(): return look("Glass", (0.02, 0.045, 0.07), "gloss")
def soil(): return look("Soil", SOIL)
def soil2(): return look("Soil dark", (0.46, 0.21, 0.145))
def yellow(): return look("Yellow", (0.75, 0.42, 0.04))
def blue(): return look("Blue", (0.06, 0.20, 0.42))
def warm(): return look("Warm light", (1.0, 0.78, 0.48), glow=1.2)
def lamp(): return look("Lamp", (1.0, 0.86, 0.66), glow=2.6)


def mesh(name, verts, faces, mats, pick=None, smooth=True, angle=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        me.materials.append(m)
    for i, f in enumerate(me.polygons):
        f.use_smooth = smooth
        if pick:
            f.material_index = pick(i, f.center)
    me.validate()
    if smooth:
        me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lathe(name, profile, mats, seg=48, pick=None, arc=(0, TAU), wobble=None, angle=35):
    """Spins (radius, z) points, listed from bottom to top, around the z axis."""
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
    return mesh(name, v, f, mats, pick, angle=angle)


def along(a, b, profile, mats, seg=24, pick=None, angle=35):
    """Like lathe, but around the line from a to b. Profile points are (distance from a, radius)."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s = d.orthogonal().normalized()
    t = d.cross(s)
    v = [a + d * q + (s * math.cos(TAU * i / seg) + t * math.sin(TAU * i / seg)) * max(r, 0.002) for q, r in profile for i in range(seg)]
    f = [(k * seg + i, k * seg + (i + 1) % seg, (k + 1) * seg + (i + 1) % seg, (k + 1) * seg + i)
         for k in range(len(profile) - 1) for i in range(seg)]
    return mesh("Round", v, f, mats, pick and (lambda i, c: pick(i // seg, i % seg)), angle=angle)


def tube(name, a, b, r, mat, seg=10, r2=None, caps=True):
    n = (Vector(b) - Vector(a)).length
    p = [(0, r), (n, r if r2 is None else r2)]
    return along(a, b, [(0, 0)] + p + [(n, 0)] if caps else p, [mat], seg)


def vessel(a, b, r, mats, seg=28, bands=(), dome=0.55, rib=0.0):
    """A pressure vessel with rounded ends. bands are (from, to) shares of the length in the second colour."""
    n = (Vector(b) - Vector(a)).length
    e = r * dome
    marks = sorted({e, n - e, *[e + (n - 2 * e) * q for w in bands for q in w]})
    prof = [(e - e * math.cos(i / 5 * math.pi / 2), r * math.sin(i / 5 * math.pi / 2)) for i in range(5)]
    for q in marks:
        if rib and e < q < n - e:
            prof += [(q - 0.06, r), (q - 0.05, r + rib), (q + 0.05, r + rib), (q + 0.06, r)]
        else:
            prof.append((q, r))
    prof += [(n - q, w) for q, w in reversed(prof[:5])]

    def pick(k, i):
        mid = (prof[k][0] + prof[k + 1][0]) / 2
        return 1 if any(e + (n - 2 * e) * u <= mid <= e + (n - 2 * e) * w for u, w in bands) else 0
    return along(a, b, prof, mats, seg, pick if bands else None)


def pipe(points, r, mat, seg=8):
    for a, b in zip(points, points[1:]):
        tube("Pipe", a, b, r, mat, seg, caps=False)
    for p in points[1:-1]:
        p = Vector(p)
        along(p - Vector((0, 0, r)), p + Vector((0, 0, r)), [(0, 0), (r * .3, r * .8), (r, r * 1.08), (r * 1.7, r * .8), (2 * r, 0)], [mat], seg)


def fix_normals(o):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def prism(name, outline, y0, y1, mat, bevel=0.0):
    """Pushes a flat (x, z) outline from y0 to y1."""
    n = len(outline)
    v = [(x, y0, z) for x, z in outline] + [(x, y1, z) for x, z in outline]
    f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = fix_normals(mesh(name, v, f, [mat], smooth=False))
    if bevel:
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES")
        bm.to_mesh(o.data)
        bm.free()
    return o


def box(name, c, size, mat, bevel=0.0):
    x, y, z = c
    a, b, d = (s / 2 for s in size)
    return prism(name, [(x - a, z - d), (x + a, z - d), (x + a, z + d), (x - a, z + d)], y - b, y + b, mat, bevel)


def place(objs, at=(0, 0, 0), turn=0.0, tilt=0.0):
    """Moves parts together: tilt around x first, then turn around z, then move."""
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
    for o in objs:
        o.matrix_world = m @ o.matrix_world


class Group:
    """Collects everything made inside a with block, so that it can be placed as one."""
    def __enter__(self):
        self.before = set(bpy.context.scene.objects)
        return self

    def __exit__(self, *_):
        self.objs = [o for o in bpy.context.scene.objects if o not in self.before]


def mound(w, d, top=0.25, seed=1, spread=1.25, corner=3.0):
    """Levelled ground: flat on top, with loose soil sloping down so it meets uneven terrain."""
    rnd = random.Random(seed)
    base = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(5):
            a = math.radians(a0 + i * 22.5)
            base.append((sx * (w / 2 - corner) + corner * math.cos(a), sy * (d / 2 - corner) + corner * math.sin(a)))
    pts = []
    for (x, y), (x2, y2) in zip(base, base[1:] + base[:1]):
        n = max(1, round(math.hypot(x2 - x, y2 - y) / 2.6))
        pts += [(x + (x2 - x) * i / n, y + (y2 - y) * i / n) for i in range(n)]
    n = len(pts)
    v, f = [(0, 0, top)], []
    v += [(x * .94, y * .94, top) for x, y in pts]
    levels = [(0, top - 0.02), (0.6, top - .4), (1.5, top - 1.1), (2.4, top - 1.8), (3.4, top - 2.6), (4.7, top - 3.7), (6.2, top - 5.0), (9 * spread, -9)]
    for out, z in levels:
        for x, y in pts:
            r = math.hypot(x, y)
            q = out * (spread if out < 9 else 1) + (rnd.uniform(-.5, .5) if out else 0)
            v.append((x + x / r * q, y + y / r * q, z + (rnd.uniform(-.24, .24) if 0 < out < 9 else 0)))
    f += [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    for k in range(len(levels)):
        a, b = 1 + k * n, 1 + (k + 1) * n
        f += [(a + i, b + i, b + (i + 1) % n, a + (i + 1) % n) for i in range(n)]
    return mesh("Levelled ground", v, f, [soil2(), soil()], lambda i, c: 0 if i < 2 * n else 1, angle=60)


def railing(points, h=1.05, mat=None):
    mat = mat or yellow()
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        n = max(1, round((b - a).length / 1.6))
        for q in (h, h * .55):
            tube("Rail", a + Vector((0, 0, q)), b + Vector((0, 0, q)), .028, mat, 5, caps=False)
        for i in range(n + 1):
            p = a.lerp(b, i / n)
            tube("Rail post", p, p + Vector((0, 0, h)), .03, mat, 5, caps=False)


def ladder(foot, h, out=(0, 1), mat=None):
    mat = mat or grey()
    sx, sy = -out[1] * .24, out[0] * .24
    x, y, z = foot
    for s in (-1, 1):
        tube("Ladder side", (x + s * sx, y + s * sy, z), (x + s * sx, y + s * sy, z + h), .03, mat, 5)
    for i in range(1, int(h / .33)):
        tube("Rung", (x - sx, y - sy, z + i * .33), (x + sx, y + sy, z + i * .33), .018, mat, 4, caps=False)


def porthole(c, out, r=0.42, light=True):
    c, out = Vector(c), Vector(out).normalized()
    along(c - out * .06, c + out * .1, [(0, r * 1.3), (.13, r * 1.3), (.16, r * 1.2), (.16, r), (.10, r)], [grey()], 20)
    along(c, c + out, [(.09, r), (.11, 0)], [warm() if light else glass()], 20)


def crate(c, size, mat, turn=0.0):
    with Group() as g:
        w, d, h = size
        box("Crate", (0, 0, h / 2), (w * .96, d * .96, h * .94), mat, .03)
        for sx in (-1, 1):
            for sy in (-1, 1):
                box("Corner", (sx * w * .47, sy * d * .47, h / 2), (.09, .09, h), grey())
        for z in (.06, h - .06):
            for s in (-1, 1):
                box("Edge", (s * w * .47, 0, z), (.09, d, .09), grey())
                box("Edge", (0, s * d * .47, z), (w, .09, .09), grey())
    place(g.objs, c, turn)


def container(c, size, mat, turn=0.0, stripe=None):
    """A cargo box with ribbed sides and doors on its +Y end."""
    with Group() as g:
        w, d, h = size
        box("Box", (0, 0, h / 2), (w * .95, d * .98, h * .96), mat)
        n = int(d / .42)
        for s in (-1, 1):
            for i in range(n):
                box("Side rib", (s * w * .478, -d * .46 + (i + .5) * d * .92 / n, h / 2), (.07, .17, h * .84), mat)
            if stripe:
                box("Stripe", (s * w * .497, d * .25, h * .72), (.03, d * .28, h * .16), stripe)
        for sx in (-1, 1):
            for sy in (-1, 1):
                box("Post", (sx * (w / 2 - .07), sy * (d / 2 - .07), h / 2), (.16, .16, h), grey())
            box("Edge", (sx * (w / 2 - .06), 0, h - .06), (.13, d, .13), grey())
            box("Edge", (sx * (w / 2 - .06), 0, .06), (.13, d, .13), grey())
            box("Door", (sx * w * .225, d / 2, h * .5), (w * .42, .06, h * .84), mat, .02)
            for q in (.12, .34):
                tube("Door bar", (sx * w * q, d / 2 + .06, .15), (sx * w * q, d / 2 + .06, h - .15), .025, steel(), 6)
    place(g.objs, c, turn)


def light_mast(at, h=6.0, out=(0, 1)):
    x, y, z = at
    tube("Mast foot", (x, y, z), (x, y, z + .3), .22, grey(), 10)
    tube("Mast", (x, y, z), (x, y, z + h), .07, grey(), 8, .045)
    for s in (-1, 1):
        cx, cy = x - out[1] * s * .32, y + out[0] * s * .32
        box("Lamp head", (cx, cy, z + h), (.42, .42, .16), dark(), .03)
        box("Lamp", (cx + out[0] * .05, cy + out[1] * .05, z + h - .09), (.32, .32, .03), lamp())


def dish(at, r=.8, turn=0.0, tilt=0.9):
    with Group() as g:
        prof = [(r * i / 6, .32 * r * (i / 6) ** 2) for i in range(7)]
        lathe("Dish", [(max(q, .002), z) for q, z in reversed(prof)], [white()], 24)
        lathe("Dish back", [(max(q, .002), z - .03) for q, z in prof], [grey()], 24)
        tube("Feed", (0, 0, 0), (0, 0, r * .75), .02, grey(), 5)
        tube("Horn", (0, 0, r * .7), (0, 0, r * .85), .06, grey(), 8)
    place(g.objs, at, turn, tilt)


def wheel(c, r, w, spokes=6):
    """Metal wheel with treads, turning around the x axis."""
    x, y, z = c
    along((x - w / 2, y, z), (x + w / 2, y, z), [(.04, r * .55), (0, r * .88), (.03, r * .95), (w - .03, r * .95), (w, r * .88), (w - .04, r * .55)], [iron()], 28)
    along((x - w / 2, y, z), (x + w / 2, y, z), [(.06, 0), (.06, r * .56)], [grey()], 20)
    along((x - w / 2, y, z), (x + w / 2, y, z), [(w - .06, r * .56), (w - .06, 0)], [grey()], 20)
    tube("Hub", (x - w * .55, y, z), (x + w * .55, y, z), r * .2, steel(), 12)
    n = 22
    with Group() as g:
        for i in range(n):
            a = TAU * i / n
            o = box("Tread", (0, 0, r * .96), (w * .98, r * .07, r * .09), dark())
            o.matrix_world = Matrix.Rotation(a, 4, "X")
        for i in range(spokes):
            for s in (-1, 1):
                o = box("Spoke", (s * (w / 2 - .05), 0, r * .36), (.04, r * .12, r * .42), steel())
                o.matrix_world = Matrix.Rotation(TAU * i / spokes, 4, "X")
    place(g.objs, c)


def smoothstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bake(o, floor):
    """Stores colour, dust and soft corner shading in the mesh, then swaps to a few shared materials."""
    me = o.data
    me.calc_loop_triangles()
    co = [v.co.copy() for v in me.vertices]
    tris = [tuple(t.vertices) for t in me.loop_triangles]
    clear = {i for i, m in enumerate(me.materials) if LOOK[m.name.split(".")[0]][1] == "clear"}
    solid = [tuple(p.vertices) for p in me.polygons if p.material_index not in clear]
    high = max(v.z for v in co)
    n = len(co)
    ground = [Vector((x, y, floor)) for x, y in ((-200, -200), (200, -200), (200, 200), (-200, 200))]
    tree = BVHTree.FromPolygons(co + ground, solid + [(n, n + 1, n + 2, n + 3)])
    size = max(high, 1.2)
    far = min(5.0, size * .5)
    rays = []
    count = 20
    for i in range(count):
        u, a = (i + .5) / count, i * 2.39996
        rays.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
    lift = size * .004 + .004
    groups = {}
    normals = [Vector(c.vector) for c in me.corner_normals]
    for p in me.polygons:
        mid = p.center
        for li in p.loop_indices:
            nv, vi = normals[li], me.loops[li].vertex_index
            key = (vi, round(nv.x, 1), round(nv.y, 1), round(nv.z, 1), p.material_index)
            s = nv.orthogonal().normalized()
            t = nv.cross(s)
            at = co[vi].lerp(mid, .22) + p.normal * lift
            hit = 0.0
            for x, y, z in rays:
                r = tree.ray_cast(at, s * x + t * y + nv * z, far)
                if r[0] is not None:
                    hit += 1 - .6 * r[3] / far
            groups.setdefault(key, []).append((li, hit / count))
    low = min(1.5, high * .32)
    col = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    out = [0.0] * (4 * len(me.loops))
    for (vi, _, _, nz, mi), found in groups.items():
        name = me.materials[mi].name.split(".")[0]
        rgb, kind, glow = LOOK[name]
        shade = 1 - .72 * sum(q for _, q in found) / len(found)
        dust = 0 if glow or name.startswith("Soil") else (.5 * smoothstep(low, 0, co[vi].z) + .16 * max(0, nz)) * (.35 if kind in ("gloss", "clear") else 1)
        if glow:
            shade = 1
        c = [(q * (1 - dust) + d * dust) * shade for q, d in zip(rgb, SOIL)]
        for li, _ in found:
            out[4 * li:4 * li + 4] = [*c, 1]
    col.data.foreach_set("color", out)
    me.color_attributes.active_color = col
    # Shared materials.
    final, index = [], {}
    slots = []
    for m in me.materials:
        rgb, kind, glow = LOOK[m.name.split(".")[0]]
        key = m.name.split(".")[0] if glow else kind
        if key not in index:
            index[key] = len(final)
            q = bpy.data.materials.new(f"baked {key}")
            q.use_nodes = True
            p = next(z for z in q.node_tree.nodes if z.type == "BSDF_PRINCIPLED")
            metal, rough = KINDS[kind] if not glow else (0, .5)
            p.inputs["Metallic"].default_value = metal
            p.inputs["Roughness"].default_value = rough
            p.inputs["Base Color"].default_value = (1, 1, 1, 1)
            if glow:
                p.inputs["Emission Color"].default_value = (*rgb, 1)
                p.inputs["Emission Strength"].default_value = glow
            if kind == "clear":
                p.inputs["Alpha"].default_value = .22
                q.surface_render_method = "BLENDED"
            q.use_backface_culling = True
            final.append(q)
        slots.append(index[key])
    want = [slots[p.material_index] for p in me.polygons]
    me.materials.clear()
    for m in final:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", want)
    return len(tris)
