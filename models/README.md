# 3D models

Every object is a Python function that builds real parts in Blender. The app loads the packed files it writes.

## Add or change an object

1. Write `models/objects/<name>.py` with `from kit import *` and a function called `<name>()`. `habitat.py` is a good example.
2. Add `VIEWS = [(tag, aim point, direction to the camera, distance), ...]` for close-up checks, and `BUTTON = ("", aim, direction, distance)` for the small picture.
3. Its scale is in `SCALE` in `build_models.py`: rough size of its parts, and how far soft corner shading reaches, in metres.
4. An object with several poses returns `[("v0", parts), ("v1", parts)]`, see `robot.py`. Otherwise it returns nothing.

Rules: metres, the front faces +Y, standing on z = 0. Fixed objects reach below zero so that they meet a slope. Keep inside the footprint in `src/plan/catalog.ts`.
Small helpers for one object belong in its own file. `objects/shared.py` has `airlock`, `frame_tower`, `saddle`, `bag`, `bottles` and `inflated`.

## Build and look

```
"C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup --python-exit-code 1 ^
  --python models/build_models.py -- src/plan/models <picture folder or -> <name> [quick]
```

`quick` makes only the close-up version and its pictures, and writes nothing for the app. Without it you get `<name>.full.bin`, `.mid.bin` and `.far.bin`.
Then look in the app: `node scripts/base.mjs <url> laptop <folder> <name>@<metres>@<heading>@<tilt>`. Add `night=` before the names for lamps in the dark.
Blender shows both sides of a face, but the app only the front. Anything that is black or missing in the app is wound the wrong way round.
Once the `.bin` files work, delete the old `<name>.glb`.

## Kit

- Shapes: `box`, `prism` (a flat x, z outline pushed along y), `tube`, `along` and `lathe` (round profiles), `ball`, `vessel`, `loft`, `sheet`, `skin_of` and `cover` (moulded plates), `sweep`, `hose`, `pipe(flanges=True)`, `mesh`.
- Details: `bolt`, `bolt_row`, `bolts`, `flange`, `handle`, `railing`, `ladder(cage=True)`, `walkway`, `stairs`, `porthole`, `louvre`, `fan`, `valve`, `gauge`, `cabinet`, `crate`, `container`, `light_mast`, `camera`, `antenna`, `dish`, `cable_run`, `rock`, `mound`, `leafy`.
- Labels: `decal`, `decal_round`, `number`. The names are in `atlas.py`. No real logos.
- Placing: `with Group() as g: ...` and then `place(g.objs, at, turn, tilt)`. Also `copies` and `mirror`.
- `part.shade = f(points)` darkens a part, for soot and stains.

## Materials

`look(name, colour, kind)` gives a colour on a kind of surface. Ready ones: `white()`, `sand()`, `pale()`, `grey()`, `dark()`, `steel()`, `alu()`, `iron()`, `brass()`, `gold()`, `rubber()`, `cloth()`, `quilt()`, `yellow()`, `red()`, `blue()`, `rust()`, `glass()`, `pane()`, `grate()`, `soil()`, `lamp()`, `led()`, `screen()`.
Kinds are listed in `src/plan/models/surfaces.json`: hull, tiles, metal, paint, shell, cloth, quilt, foil, rubber, cell, soil, sinter, grate, knit, leaf, gloss, visor, glass, film, decal, screen, glow.
Colours are linear and textures add the pattern. Dust, worn edges, soft corner shade and lamp light at night are baked for you.
`textures.py` makes the shared pictures: `python models/textures.py src/plan/models/surfaces [names]`.

## Detail levels and budgets

`Q.level` is 0 close up, 1 for the middle distance and phones, 2 far away. Small parts and round sides drop out on their own. Use `if Q.level == 0:` for loops of tiny things.

| Version | Triangles | Packed size |
|---|---|---|
| full | 100,000 to 220,000 | up to 3 MB |
| mid | up to 45,000 | up to 600 KB |
| far | up to 15,000 | up to 200 KB |

All full versions together stay under 45 MB. The phone holds only mid, far and the small pictures, at most 12 MB.

## Roads, cables and pipes

`src/plan/LinkView.ts` first looks for `src/plan/lines/<kind>.bin`, then for the old `<kind>.glb`. Write the packed file with `kit.write(path, [("span", corners), ("span_lo", corners), ...])`, where corners comes from `kit.gather(floor, reach)`. The names of the parts stay the same.

## Still to do

- Pad, greenhouse and storage: the code is done, but the packed files are not built, so the app still shows the old `.glb`. Look at the bank ends of the pad and the greenhouse film after the last fixes.
- Check in the app that soil mounds match the ground. They were too dark before the last change to `surfaces.ts`.
- Check phone, night, frame rate, and the phone build with `npm run build:phone`.
- New Build button pictures, except for the robot.
- Delete the old `.glb` files, and `readOld` in `library.ts`, once every object has `.bin` files.
