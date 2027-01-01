# Mars machines

Drive, walk, dig, haul, fly and land on measured Mars ground, in Mars gravity. Made with Godot 4.8 for Windows.

- Play: open `build/MarsRover.exe`, or run `godot --path .`
- M goes to the other place: PM-1, or Jezero's crater rim with ground that comes in around you (`docs/ground.md`).
- Tab chooses a machine. H shows the keys of the one you control. A gamepad works for most of it.

| Machine | What you do | Notes and sources |
|---|---|---|
| Robot | Walk, run, jump, fall, carry and throw boxes, get in the rover | `docs/robot.md` |
| Crew rover | Explore | `docs/rover.md` |
| Digger | Dig soil and fill the truck | `docs/digger.md` |
| Truck | Haul soil and tip it out | `docs/truck.md` |
| Scout helicopter | Fly, lift a box | `docs/heli.md` |
| Starship | Fly the end of a landing | `docs/starship.md` |

Soil can be dug in one marked work area of 128 by 128 m, where all but the Starship stand.

- Measure one machine: `godot --headless --fixed-fps 120 --path . --script test/drive.gd` (or robot, digger, truck, heli, starship)
- Use every machine with the keys and save pictures: `godot --path . --script test/all.gd -- <folder>`

The models come from the Mars base planner (`../models`), split into moving parts by the scripts in `tools/`.
Heights and 6 m photos from MESA: Mitchell and others (2026), Planetary DEMs, MIT, CC BY 4.0.
