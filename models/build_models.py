"""Makes the 3D objects for the planner, at real size in metres.

Run: blender --background --factory-startup --python-exit-code 1 --python models/build_models.py -- src/plan/models <picture folder or -> [names]
Add "quick" as a name to make only the close-up version and its pictures, without writing files for the app.
Each object stands on z = 0 and faces +Y (north on the map). Fixed objects reach below zero, so that they
still meet the ground on a slope. Each one is a function in models/objects/, and is written three times:
<name>.full.bin for close up, <name>.mid.bin for the middle distance and for phones, <name>.far.bin for far away.
"""
import importlib
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Matrix

sys.path.insert(0, str(Path(__file__).parent))
sys.dont_write_bytecode = True
import kit  # noqa: E402
from kit import Q  # noqa: E402

# Rough scale (what counts as a small part), and how far soft corner shading reaches in metres.
SCALE = {"starship": (1.7, 5), "pad": (1.5, 3), "habitat": (1.0, 2.5), "greenhouse": (1.0, 2), "storage": (1.0, 2), "solar": (.7, 1.5), "reactor": (.8, 1.5),
         "well": (1.0, 2), "fuel": (1.1, 2.5), "tanks": (1.1, 2.5), "garage": (1.0, 3), "rover": (.35, .8), "digger": (.18, .4), "robot": (.12, .16),
         "truck": (.4, .9), "antenna": (.6, 1.5), "lift": (.5, 1.2), "cargo": (.6, 1.2)}
STANDING = ("rover", "digger", "robot", "starship", "truck", "lift", "cargo")

args = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(args[0]).resolve()
PICTURES = Path(args[1]).resolve() if len(args) > 1 and args[1] != "-" else None
names = [n for n in args[2:] if n != "quick"] or list(SCALE)
QUICK = "quick" in args

for name in names:
    module = importlib.import_module(f"objects.{name}")
    nodes0 = None
    for level in (0,) if QUICK else (0, 1, 2):
        t = time.time()
        kit.reset()
        Q.level, (Q.size, reach) = level, SCALE[name]
        made = getattr(module, name)()
        parts = [("v0", list(kit.PARTS))] if made is None else made      # several poses come back as (name, parts)
        nodes, count = [], 0
        for tag, some in parts:
            count += len(some)
            kit.PARTS[:] = some
            nodes.append((tag, kit.gather(0 if name in STANDING else -9, reach, 1.0)))
        if not QUICK:
            p = OUT / f"{name}.{('full', 'mid', 'far')[level]}.bin"
            tris, size = kit.write(p, nodes)
            print(f"MODEL {name} {level}: {tris} triangles, {count} parts, {p.stat().st_size / 1000:.0f} KB, {time.time() - t:.0f} s", flush=True)
        else:
            print(f"MODEL {name} quick: {sum(len(g['p']) for _, g in nodes) // 3} triangles, {count} parts, {time.time() - t:.0f} s", flush=True)
        if level == 0:
            nodes0 = nodes
    if PICTURES:
        t = time.time()
        PICTURES.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        spots = getattr(module, "SPOTS", {})        # where each pose stands in the picture
        for tag, g in nodes0:
            kit.show(tag, g, Matrix.Translation(spots.get(tag, (0, 0, 0))))
        cam = kit.studio()
        bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0))
        ground = bpy.context.object
        ground.visible_glossy = False
        ground.data.materials.append(kit.surface("soil"))
        a = ground.data.color_attributes.new("tint", "FLOAT_COLOR", "CORNER")
        a.data.foreach_set("color", [*kit.SOIL, 1] * 4)
        f = ground.data.color_attributes.new("fx", "FLOAT_COLOR", "CORNER")
        f.data.foreach_set("color", [1, 0, 0, 1] * 4)
        for q in ground.data.uv_layers[0].data:
            q.uv *= 75
        if name not in STANDING:
            ground.location.z = .02 if name != "pad" else -.6
        for i, (tag, aim, back, far) in enumerate(module.VIEWS):
            kit.shoot(PICTURES / f"{name}-{tag}.png", aim, back, far, (960, 720))
        if not QUICK:                   # the small picture for the Build buttons, on a clear background
            ground.is_shadow_catcher = True     # hides what is under the ground
            tag, aim, back, far = getattr(module, "BUTTON", ("", *module.VIEWS[0][1:]))
            kit.shoot(PICTURES / f"button-{name}.png", aim, back, far, (576, 420))
        print(f"PICTURES {name}: {time.time() - t:.0f} s", flush=True)
