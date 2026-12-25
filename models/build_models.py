"""Makes the 3D objects for the planner, at real size in metres.

Run: blender --background --factory-startup --python models/build_models.py -- src/plan/models [preview folder]
Each object stands on z = 0, faces +Y (north on the map), and reaches below zero
so that it still meets the ground on a slope.
"""
import math
import random
import sys
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(args[0]).resolve()
PREVIEW = Path(args[1]).resolve() if len(args) > 1 else None
OUT.mkdir(parents=True, exist_ok=True)
TAU = math.tau


def material(name, rgb, metal=0.0, rough=0.7, glow=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    if glow:
        p.inputs["Emission Color"].default_value = (*rgb, 1)
        p.inputs["Emission Strength"].default_value = glow
    m.diffuse_color = (*rgb, 1)
    return m


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh(name, verts, faces, mats, pick=None, smooth=True, angle=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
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
    f = []
    for k in range(len(profile) - 1):
        for i in range(seg):
            j = (i + 1) % cols
            f.append((k * cols + i, k * cols + j, (k + 1) * cols + j, (k + 1) * cols + i))
    return mesh(name, v, f, mats, pick, angle=angle)


def tube(name, a, b, r, mat, seg=12, r2=None, caps=True):
    """A straight round bar from a to b."""
    from mathutils import Vector
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    s = d.orthogonal().normalized()
    t = d.cross(s)
    v = []
    for p, q in ((a, r), (b, r if r2 is None else r2)):
        v += [tuple(p + (s * math.cos(TAU * i / seg) + t * math.sin(TAU * i / seg)) * q) for i in range(seg)]
    f = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
    if caps:
        f += [tuple(reversed(range(seg))), tuple(range(seg, 2 * seg))]
    return mesh(name, v, f, [mat])


def prism(name, outline, y0, y1, mat, place=lambda p: p):
    """Pushes a flat (x, z) outline from y0 to y1."""
    n = len(outline)
    v = [place((x, y0, z)) for x, z in outline] + [place((x, y1, z)) for x, z in outline]
    f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    f += [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = mesh(name, v, f, [mat], smooth=False)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    return o


def box(name, c, size, mat):
    x, y, z = c
    a, b, d = (s / 2 for s in size)
    return prism(name, [(x - a, z - d), (x + a, z - d), (x + a, z + d), (x - a, z + d)], y - b, y + b, mat)


# ---------------------------------------------------------------- Starship
def starship():
    """Published size: 52.1 m tall, 9 m wide. The legs are our own design."""
    steel = material("Steel", (0.60, 0.61, 0.63), 0.9, 0.30)
    steel2 = material("Steel band", (0.55, 0.56, 0.58), 0.9, 0.38)
    tile = material("Heat tiles", (0.025, 0.025, 0.03), 0.0, 0.55)
    dark = material("Engine metal", (0.10, 0.095, 0.09), 0.7, 0.45)
    glass = material("Glass", (0.03, 0.06, 0.09), 0.1, 0.08)
    leg = material("Leg", (0.30, 0.30, 0.31), 0.6, 0.45)
    r, base, top = 4.5, 2.2, 2.2 + 52.1
    nose = 13.5
    straight = top - nose
    rings = [base + (straight - base) * i / 21 for i in range(22)]
    prof = [(r, z) for z in rings]
    rho = (r * r + nose * nose) / (2 * r)
    for i in range(1, 15):
        h = nose * math.sin(i / 14 * math.pi / 2)
        prof.append((max(0.02, math.sqrt(rho * rho - h * h) + r - rho), straight + h))

    def skin(i, c):
        ring = i // 64
        a = abs(math.degrees(math.atan2(c.x, -c.y)))            # 0 faces the belly
        if a < (88 if c.z < straight else 100):
            return 2
        return ring % 2
    lathe("Hull", prof, [steel, steel2, tile], 64, skin)
    lathe("Skirt inside", [(4.2, base + 3.2), (4.38, base)], [dark], 48)
    lathe("Skirt rim", [(4.38, base), (4.5, base)], [dark], 48)
    lathe("Bulkhead", [(0.01, base + 3.2), (4.2, base + 3.2)], [dark], 48)
    for i in range(3):
        a = TAU * i / 3
        for rad, bell, at in ((1.25, 0.65, 0.0), (2.95, 1.12, TAU / 6)):
            x, y = rad * math.cos(a + at), rad * math.sin(a + at)
            o = lathe("Engine", [(bell, base + 0.35), (bell * 0.86, base + 1.1), (bell * 0.55, base + 2.0),
                                 (bell * 0.25, base + 2.7), (bell * 0.3, base + 3.2)], [dark], 24)
            o.location = (x, y, 0)
    # Flaps: hinged at the sides, tiles on the belly side.
    for s in (-1, 1):
        aft = [(4.3, base + 0.6), (8.4, base + 1.3), (8.5, base + 7.0), (4.3, base + 12.5)]
        fwd = [(3.6, straight + 2.2), (6.7, straight + 3.0), (6.4, straight + 6.4), (2.7, straight + 9.0)]
        for o in (aft, fwd):
            pts = [(s * x, z) for x, z in o]
            prism("Flap belly", pts, -0.42, -0.12, tile)
            prism("Flap back", pts, -0.12, 0.22, steel2)
        tube("Hinge", (s * 4.35, 0, base + 0.6), (s * 4.35, 0, base + 12.4), 0.42, tile)
    # Crew windows and cargo door on the lee side.
    for row, (z, n, rad) in enumerate(((straight + 2.2, 9, 4.47), (straight + 4.6, 7, 4.12))):
        for i in range(n):
            a = math.radians(90 + (i - (n - 1) / 2) * 11)
            c = (rad * math.cos(a), rad * math.sin(a))
            tube("Window", (c[0] * 0.95, c[1] * 0.95, z), (c[0] * 1.012, c[1] * 1.012, z + 0.02), 0.36, glass, 16)
    lathe("Door", [(4.53, straight - 9.5), (4.53, straight - 3.5)], [steel2], 10, arc=(math.radians(66), math.radians(114)))
    for z in (straight - 9.5, straight - 3.5):
        lathe("Door edge", [(4.55, z - .07), (4.55, z + .07)], [dark], 10, arc=(math.radians(66), math.radians(114)))
    # Six legs. Each foot sits at ground level and its post runs deeper for uneven ground.
    for i in range(6):
        a = TAU * (i + 0.5) / 6
        c, s = math.cos(a), math.sin(a)
        tube("Leg strut", (4.3 * c, 4.3 * s, base + 3.4), (6.2 * c, 6.2 * s, 0.5), 0.26, leg)
        tube("Leg brace", (4.3 * c, 4.3 * s, base + 0.3), (6.1 * c, 6.1 * s, 0.7), 0.17, leg)
        tube("Foot", (6.2 * c, 6.2 * s, 0.0), (6.2 * c, 6.2 * s, 0.35), 0.95, leg, 16)
        tube("Foot post", (6.2 * c, 6.2 * s, -3.0), (6.2 * c, 6.2 * s, 0.1), 0.45, leg)


# ------------------------------------------------------------- Landing pad
def pad():
    """Our own design: a hardened slab with a debris wall and a gap for vehicles."""
    slab = material("Sintered ground", (0.23, 0.155, 0.115), 0, 0.85)
    slab2 = material("Sintered ground 2", (0.19, 0.125, 0.092), 0, 0.85)
    paint = material("Pad paint", (0.78, 0.74, 0.66), 0, 0.7)
    soil = material("Piled soil", (0.40, 0.20, 0.11), 0, 0.95)
    post = material("Post", (0.35, 0.35, 0.36), 0.5, 0.5)
    lamp = material("Lamp", (1.0, 0.72, 0.35), 0, 0.5, 3.0)
    top = 0.6
    lathe("Slab side", [(22, -9), (22, top)], [slab2], 72)
    rs = [0.01, 4, 8, 12, 16, 19, 22]
    lathe("Slab top", [(q, top) for q in reversed(rs)], [slab, slab2], 72, lambda i, c: ((i // 72) + (i % 72) // 6) % 2)
    for a, b in ((10.2, 10.9), (19.4, 20.0)):
        lathe("Ring", [(b, top + 0.05), (a, top + 0.05)], [paint], 72)
    for i in range(4):
        a = TAU * i / 4
        c, s = math.cos(a), math.sin(a)
        p = lambda d, w: (d * c - w * s, d * s + w * c, top + 0.05)
        mesh("Mark", [p(11.5, -.35), p(18.8, -.35), p(18.8, .35), p(11.5, .35)], [(0, 1, 2, 3)], [paint], smooth=False)
    rnd = random.Random(4)
    bump = [[(rnd.uniform(-.35, .35), rnd.uniform(-.28, .28)) for _ in range(121)] for _ in range(6)]
    gap = math.radians(13)
    # The gap faces +Y.
    lathe("Debris wall", [(30, -9), (30, 0.1), (28.4, 1.6), (27.2, 2.6), (26.0, 2.5), (23.2, 0.3), (23.0, -9)][::1], [soil], 120,
          arc=(math.pi / 2 + gap, math.pi / 2 + TAU - gap), wobble=lambda k, i: bump[k % 6][i] if 1 <= k <= 5 else (0, 0), angle=80)
    for sgn in (-1, 1):
        a = math.pi / 2 + sgn * gap
        prof = [(30, -9), (30, 0.1), (28.4, 1.6), (27.2, 2.6), (26.0, 2.5), (23.2, 0.3), (23.0, -9)]
        v = [(q * math.cos(a), q * math.sin(a), z) for q, z in prof]
        f = tuple(range(7))
        mesh("Wall end", v, [f if sgn > 0 else f[::-1]], [soil], smooth=False)
    w = 5.2
    prism("Ramp", [(-w, -9), (w, -9), (w, top - 0.02), (-w, top - 0.02)], 21, 31, slab2)
    for i in range(12):
        a = math.pi / 2 + TAU * (i + 0.5) / 12
        c, s = 21.3 * math.cos(a), 21.3 * math.sin(a)
        tube("Lamp post", (c, s, top), (c, s, top + 0.8), 0.12, post, 8)
        tube("Lamp", (c, s, top + 0.8), (c, s, top + 1.1), 0.2, lamp, 8)


# ----------------------------------------------------------------- Habitat
def habitat():
    """Our own design: a two-floor core with two side modules, partly buried for radiation cover."""
    white = material("Habitat skin", (0.72, 0.71, 0.68), 0.05, 0.6)
    band = material("Habitat band", (0.55, 0.23, 0.12), 0.05, 0.65)
    frame = material("Frame", (0.28, 0.29, 0.30), 0.6, 0.45)
    glass = material("Window", (1.0, 0.78, 0.48), 0, 0.2, 1.1)
    soil = material("Soil cover", (0.40, 0.20, 0.11), 0, 0.95)
    deck = material("Deck", (0.30, 0.25, 0.22), 0.2, 0.8)
    # Deck, cut at the corners, on a deep base.
    a, b, k = 14.0, 6.6, 3.0
    o = [(-a + k, -b), (a - k, -b), (a, -b + k), (a, b - k), (a - k, b), (-a + k, b), (-a, b - k), (-a, -b + k)]
    n = len(o)
    v = [(x, y, -9) for x, y in o] + [(x, y, 0.4) for x, y in o]
    mesh("Deck", v, [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], [deck], smooth=False)
    dome = [(4.0 * math.cos(t), 6.6 + 1.9 * math.sin(t)) for t in [i / 8 * math.pi / 2 for i in range(1, 9)]]
    dome[-1] = (0.01, 8.5)
    lathe("Core", [(4, 0.4), (4, 3.2), (4, 3.8), (4, 6.6)] + dome, [white, band], 48, lambda i, c: 1 if i // 48 == 1 else 0)
    lathe("Hatch ring", [(1.3, 8.2), (1.3, 8.9), (0.01, 8.95)], [frame], 24)
    for z, cnt, off in ((2.2, 12, 0), (5.2, 12, 0.5)):
        for i in range(cnt):
            t = TAU * (i + off) / cnt
            c, s = math.cos(t), math.sin(t)
            if z < 3 and (abs(s) < 0.6 or s > 0.9):
                continue
            tube("Window rim", (3.9 * c, 3.9 * s, z), (4.08 * c, 4.08 * s, z), 0.52, frame, 20)
            tube("Window", (3.9 * c, 3.9 * s, z), (4.12 * c, 4.12 * s, z), 0.4, glass, 20)
    rnd = random.Random(9)
    for s in (-1, 1):
        # Side module lying on its side, with rounded end.
        seg, rad, zc = 32, 2.6, 2.7
        xs = [(3.4, 1), (5.2, 1), (5.4, 1), (8.6, 1), (8.8, 1), (11.0, 1)]
        xs += [(11.0 + 1.6 * math.sin(t), math.cos(t)) for t in [i / 6 * math.pi / 2 for i in range(1, 7)]]
        xs[-1] = (12.6, 0.004)
        v = [(s * x, q * rad * math.cos(TAU * i / seg), zc + q * rad * math.sin(TAU * i / seg)) for x, q in xs for i in range(seg)]
        f = []
        for m in range(len(xs) - 1):
            for i in range(seg):
                j = (i + 1) % seg
                q = (m * seg + i, m * seg + j, (m + 1) * seg + j, (m + 1) * seg + i)
                f.append(q if s > 0 else q[::-1])
        mesh("Side module", v, f, [white, band], lambda i, c: 1 if i // seg in (1, 3) else 0)
        for x in (6.2, 7.8):
            tube("Side window rim", (s * x, 2.4, 3.6), (s * x, 2.52, 3.66), 0.5, frame, 20)
            tube("Side window", (s * x, 2.4, 3.6), (s * x, 2.56, 3.68), 0.38, glass, 20)
        # Soil heaped over the back and top of the side module.
        nx, ny = 14, 9
        v, f = [], []
        for i in range(nx + 1):
            x = 4.4 + 8.9 * i / nx
            e = min(1, (x - 4.1) / 0.8, max(0.0, (13.5 - x) / 2.4)) ** 0.5
            for j in range(ny + 1):
                t = j / ny
                y = -6.3 + 6.9 * t
                h = (0.35 + 5.45 * math.sin(min(1, t * 1.12) * math.pi / 2) ** 0.9) * e
                edge = i in (0, nx) or j in (0, ny)
                v.append((s * x, y, h + (0 if edge else rnd.uniform(-.13, .13))))
        for i in range(nx):
            for j in range(ny):
                c0 = i * (ny + 1) + j
                q = (c0, c0 + ny + 1, c0 + ny + 2, c0 + 1)
                f.append(q if s > 0 else q[::-1])
        mesh("Soil cover", v, f, [soil], angle=80)
        # Front lip of the soil cover, so it looks thick.
        lip = [i * (ny + 1) + ny for i in range(nx + 1)]
        w = [v[i] for i in lip] + [(v[i][0], v[i][1] + 0.05, max(0.3, v[i][2] - 0.6)) for i in lip]
        q = [(i, i + 1, nx + 2 + i, nx + 1 + i) for i in range(nx)]
        mesh("Soil lip", w, [t[::-1] if s < 0 else t for t in q], [soil], smooth=False)
    # Airlock on the front, facing +Y.
    prism("Airlock", [(-1.5, 0.4), (1.5, 0.4), (1.5, 2.7), (1.0, 3.2), (-1.0, 3.2), (-1.5, 2.7)], 3.4, 6.0, white)
    prism("Airlock door", [(-0.75, 0.55), (0.75, 0.55), (0.75, 2.35), (0.5, 2.65), (-0.5, 2.65), (-0.75, 2.35)], 6.0, 6.07, frame)
    tube("Door light", (0, 6.0, 2.92), (0, 6.12, 2.92), 0.14, glass, 12)
    prism("Ramp", [(-1.3, -9), (1.3, -9), (1.3, 0.38), (-1.3, 0.38)], 6.0, 8.6, deck)
    tube("Mast", (2.4, -1.5, 7.2), (2.4, -1.5, 12.0), 0.09, frame, 8)
    tube("Dish", (2.4, -1.5, 11.0), (2.75, -0.9, 11.35), 0.12, white, 20, 0.8)


def finish(name):
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply()
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    lo = [min(v.co[i] for v in o.data.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in o.data.vertices) for i in range(3)]
    reach = max(math.hypot(v.co.x, v.co.y) for v in o.data.vertices)
    p = OUT / f"{name}.glb"
    bpy.ops.export_scene.gltf(filepath=str(p), export_format="GLB", export_yup=True, export_texcoords=False,
                              export_draco_mesh_compression_enable=False, export_animations=False)
    tris = sum(len(f.vertices) - 2 for f in o.data.polygons)
    print(f"MODEL {name} low {[round(x, 1) for x in lo]} high {[round(x, 1) for x in hi]} reach {reach:.1f} m, "
          f"{tris} triangles, {p.stat().st_size / 1000:.0f} KB")
    if PREVIEW:
        preview(name, hi[2], reach)


def preview(name, high, reach):
    from mathutils import Vector
    s = bpy.context.scene
    s.render.engine = "BLENDER_WORKBENCH"
    s.display.shading.color_type = "MATERIAL"
    s.display.shading.light = "STUDIO"
    s.display.shading.show_cavity = True
    s.render.resolution_x, s.render.resolution_y = 700, 700
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    d = max(high, reach * 2) * 1.75
    for tag, a in (("front", 55), ("back", 235)):
        look = Vector((0, 0, high * 0.45))
        cam.location = look + Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0.38)).normalized() * d
        cam.rotation_euler = (look - cam.location).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = str(PREVIEW / f"{name}-{tag}.png")
        bpy.ops.render.render(write_still=True)


for name, make in (("starship", starship), ("pad", pad), ("habitat", habitat)):
    reset()
    make()
    finish(name)
