# Mars Habitat Simulator

A browser-based tool for planning a Mars city on real Martian terrain, and checking whether the plan works.

**Status:** steps 1 to 6 of version 1 are built: a 3D globe of Mars that zooms to detailed ground at Erebus Montes, where you can place 14 kinds of buildings, vehicles and robots and get warnings about bad spots. You can join them with roads, power cables and pipes, and see where there are signs of buried ice. A supply check says whether the base has enough room, oxygen, power, water, food and fuel. You can also plan which Starship brings each thing, and step through the launch windows to watch the base grow. Robots go first: six safety checks say what still has to work before people can leave Earth, and in which year that could be.

## Purpose

SpaceX's stated goal is a self-sufficient city on Mars. This project aims to help people plan how such a place could start and grow, assuming regular Starship deliveries and robots doing most of the early work.

Intended first users are students, architects, space enthusiasts and Mars city contest teams. It is not a substitute for professional engineering.

## Proposed version 1

1. Explore real terrain near Erebus Montes, one of the landing areas shortlisted in a 2021 study with SpaceX.
2. Place landing pads, power, ice mining, fuel plants, habitats and greenhouses.
3. Get warnings about steep ground, unsafe distances, and shortages of power or water.
4. Schedule Starship deliveries and robot work for each launch window, and watch the base grow.

Uncertain inputs, such as robot productivity and cargo per ship, will be adjustable assumptions.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173. The map also needs the generated tiles in `public/tiles`, which are too large for this repository. The scripts in `pipeline/` build them from raw spacecraft files in `data/raw`. The tiles can also come from online storage: see [docs/r2.md](docs/r2.md).

- `npm test` runs the unit tests.
- `node scripts/controls.mjs http://localhost:5173` checks the controls in Chrome.
- `node scripts/drag.mjs http://localhost:5173` checks that dragging holds the ground and touchpad zoom is steady.
- `node scripts/plan.mjs http://localhost:5173 phone` checks placing objects, at `laptop` or `phone` size.

- `node scripts/lines.mjs http://localhost:5173 phone` checks roads, cables, pipes and the ice view.
- `node scripts/supply.mjs http://localhost:5173 phone` checks the supply check.
- `node scripts/growth.mjs http://localhost:5173 phone` checks launch windows and ships.
- `node scripts/safety.mjs http://localhost:5173 phone` checks the safety panel and example base.
- `node scripts/plans.mjs http://localhost:5173 phone` checks saving, opening and comparing plans.
- `node scripts/light.mjs http://localhost:5173 phone` checks the time of day, night and dust.
- `node scripts/missions.mjs http://localhost:5173 phone` checks the rover paths, stops and pictures.
- `node scripts/explore.mjs http://localhost:5173 small` checks Explore, search, markers and layers, at `laptop`, `phone` or `small` size.

The 3D objects are made by `models/build_models.py` and `models/build_lines.py` in Blender 5.1. The command is at the top of each file. `pipeline/build_ice.py` packs the ice map. `pipeline/build_photos.py` packs the 5 m photo round the base, which it reads from `../mars-data/landing-site`. `pipeline/build_missions.py` and `pipeline/build_sites.py` pack the rover paths, pictures and ground from `../mars-data`.

## Plan

See [docs/plan](docs/plan/README.md) for every step, its phases, and what is done.

## Research

See [docs/research.md](docs/research.md) for findings, sources and open questions.
