"""Films the 3D objects in a dark studio, as numbered pictures.

Run: blender --background --factory-startup --python-exit-code 1 --python video/blender/showcase.py -- <folder> <name> [frame numbers, or "all"]
"""
import importlib
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "models"))
sys.dont_write_bytecode = True
import kit  # noqa: E402
from kit import Q  # noqa: E402

# Frames, then where the camera looks, its direction in degrees (0 is the front, right is positive), its height angle, its distance and its lens. Each goes from the first value to the second.
SHOTS = {
    "starship": (84, ((0, 0, 9), (0, 0, 27)), (52, 24), (3, 5), (62, 122), 40),
    "robot": (143, ((0, 0, 1.25), (0, -.2, .98)), (34, 8), (4, 7), (2.7, 5.4), 50),
    "digger": (119, ((0, .5, .8), (0, 0, .85)), (62, 30), (9, 16), (5.0, 6.6), 50),
    "rover": (119, ((0, .6, 1.9), (0, 0, 1.75)), (-64, -30), (6, 11), (9.5, 12.5), 50),
    "well": (119, ((-2, 0, 4.2), (0, 0, 3.2)), (48, 16), (12, 18), (30, 37), 50),
    "habitat": (143, ((2, 0, 3.6), (0, 0, 3.0)), (44, 10), (10, 15), (34, 47), 50),
    "truck": (95, ((0, .6, 1.9), (0, 0, 1.7)), (58, 26), (6, 11), (10, 14), 50),
    "reactor": (95, ((0, 0, 7.4), (0, 0, 7)), (50, 18), (6, 10), (40, 49), 50),
    "solar": (95, ((0, 0, 1.4), (0, 0, 1.2)), (158, 198), (20, 30), (24, 29), 50),
    "fuel": (95, ((3, 0, 3), (0, 0, 2.6)), (48, 16), (12, 18), (32, 43), 50),
    "tanks": (95, ((1, 0, 6.4), (0, 0, 6)), (44, 14), (7, 11), (50, 62), 50),
    "antenna": (95, ((0, 0, 3.6), (0, 0, 3.4)), (44, 14), (4, 8), (17, 22), 50),
    "garage": (95, ((0, 0, 2.6), (0, 0, 2.2)), (46, 16), (10, 15), (28, 37), 50),
    "storage": (95, ((0, 0, 2), (0, 0, 1.6)), (46, 16), (12, 18), (22, 30), 50),
    "greenhouse": (143, ((3, 2, 1.5), (0, -2, 1)), (46, 14), (16, 27), (34, 54), 50),
}
SCALE = {"truck": (.35, .8), "reactor": (.6, 1.4), "solar": (1.0, 2), "fuel": (1.0, 2), "tanks": (1.0, 2), "antenna": (.35, .8), "garage": (1.0, 2), "storage": (.8, 1.6), "starship": (1.7, 5), "habitat": (1.0, 2.5), "greenhouse": (1.0, 2), "well": (1.0, 2), "rover": (.35, .8), "digger": (.18, .4), "robot": (.12, .16)}
STANDING = ("rover", "truck", "digger", "robot", "starship")

args = sys.argv[sys.argv.index("--") + 1:]
OUT, name, want = Path(args[0]).resolve(), args[1], args[2:] or ["all"]
OUT.mkdir(parents=True, exist_ok=True)
frames, aims, sides, highs, fars, lens = SHOTS[name]

kit.reset()
Q.level, (Q.size, reach) = 0, SCALE[name]
module = importlib.import_module(f"objects.{name}")
made = getattr(module, name)()
parts = [("v0", list(kit.PARTS))] if made is None else made
nodes = []
for tag, some in parts:
    kit.PARTS[:] = some
    nodes.append((tag, kit.gather(0 if name in STANDING else -9, reach, 1.0)))
bpy.ops.wm.read_factory_settings(use_empty=True)
spots = getattr(module, "SPOTS", {})
for tag, g in nodes:
    if name in ("starship", "robot"):       # fresh from the factory, as in the photos they were compared with
        g["dust"] = g["dust"] * (.12 if name == "starship" else .2)
    kit.show(tag, g, Matrix.Translation(spots.get(tag, (0, 0, 0))))
cam = kit.studio(clear=False)
s = bpy.context.scene
s.render.resolution_x, s.render.resolution_y = 1920, 1080
s.render.image_settings.file_format = "JPEG"
s.render.image_settings.quality = 95
s.render.use_persistent_data = True
s.cycles.samples, s.cycles.max_bounces = 28, 4
s.cycles.use_adaptive_sampling, s.cycles.adaptive_threshold = True, .04
s.view_settings.exposure = 0
if "fast" in args:
    want = [w for w in want if w != "fast"] or ["all"]
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.taa_render_samples = 24
    s.eevee.use_raytracing = True
bpy.data.objects.remove(bpy.data.objects["sun"])

# A nearly black room. Metal still needs something pale to mirror, so only mirrors see a brighter wall.
t = s.world.node_tree
t.nodes.clear()
out, mix, path = t.nodes.new("ShaderNodeOutputWorld"), t.nodes.new("ShaderNodeMixShader"), t.nodes.new("ShaderNodeLightPath")
dark, wall = t.nodes.new("ShaderNodeBackground"), t.nodes.new("ShaderNodeBackground")
dark.inputs[0].default_value, dark.inputs[1].default_value = (.0012, .0008, .0007, 1), 1
wall.inputs[0].default_value, wall.inputs[1].default_value = (.30, .20, .15, 1) if name != "starship" else (.42, .47, .56, 1), .30 if name != "starship" else .62
if name == "starship":                       # bright and dark bands, so that the steel looks like a mirror
    co, xyz, ramp, part = (t.nodes.new(f"ShaderNode{n}") for n in ("TexCoord", "SeparateXYZ", "ValToRGB", "MapRange"))
    part.inputs[1].default_value = -1
    t.links.new(co.outputs["Generated"], xyz.inputs[0]); t.links.new(xyz.outputs[0], part.inputs[0]); t.links.new(part.outputs[0], ramp.inputs[0]); t.links.new(ramp.outputs[0], wall.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0, (.02, .02, .03, 1), 1, (.03, .02, .02, 1)
    for p, c in ((.14, (.9, .95, 1.1, 1)), (.24, (.10, .11, .14, 1)), (.40, (.45, .5, .6, 1)), (.50, (1.3, 1.25, 1.2, 1)), (.58, (.12, .12, .14, 1)), (.74, (.65, .62, .6, 1)), (.84, (.08, .07, .07, 1)), (.93, (1.0, .55, .35, 1))):
        k = e.new(p); k.color = c
    wall.inputs[1].default_value = 1.1
t.links.new(path.outputs["Is Glossy Ray"], mix.inputs[0]); t.links.new(dark.outputs[0], mix.inputs[1]); t.links.new(wall.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], out.inputs[0])

far = fars[1]
m = bpy.data.materials.new("Floor")
m.use_nodes = True
b = m.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (.012, .009, .008, 1), .75
b.inputs["Specular IOR Level"].default_value = .15
bpy.ops.mesh.primitive_plane_add(size=far * 40)
bpy.context.object.data.materials.append(m)
bpy.context.object.location.z = .02 if name not in STANDING else 0


def lamp(spot, colour, watts, size):
    """A soft lamp. Places and sizes are parts of the camera distance, so every object is lit alike."""
    d = bpy.data.lights.new("lamp", "AREA")
    d.color, d.size, d.energy = colour, size * far, watts * far * far
    o = bpy.data.objects.new("lamp", d)
    s.collection.objects.link(o)
    aim = Vector(aims[1])
    o.location = aim + Vector(spot) * far
    o.rotation_euler = (aim - o.location).to_track_quat("-Z", "Y").to_euler()


k = 1 if sides[1] >= 0 else -1
ship = name == "starship"
lamp((-.55 * k, .75, .62), (1, .95, .90) if ship else (1, .86, .70), 15 if ship else 11, .5 if ship else .22)       # main light, warm
lamp((.85 * k, -.65, .42), (1, .42, .20), 20, .25)       # Mars-red edge from behind
lamp((-.75 * k, -.75, .60), (.55, .78, 1), 13, .30)      # cool edge on the other side

ease = lambda x: x * x * (3 - 2 * x) * .5 + x * .5
for f in range(frames) if want == ["all"] else map(int, want):
    file = OUT / f"{name}-{f:04d}.jpg"
    if want == ["all"] and file.exists() and file.stat().st_size > 20000:
        continue
    k = ease(f / (frames - 1))
    mid = lambda p: p[0] + (p[1] - p[0]) * k
    a, h, d = math.radians(mid(sides)), math.radians(mid(highs)), mid(fars)
    aim = Vector(aims[0]).lerp(Vector(aims[1]), k)
    cam.location = aim + Vector((math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h))) * d
    cam.location.z = max(cam.location.z, .12)
    cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    s.render.filepath = str(file)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"FRAME {name} {f} {time.time() - t0:.1f} s", flush=True)
