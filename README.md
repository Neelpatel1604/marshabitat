# Mars Habitat Simulator

A browser-based tool for planning a Mars city on real Martian terrain, and checking whether the plan works.

**Status:** steps 1, 2 and half of step 3 of version 1 are built: a 3D globe of Mars that zooms to detailed ground at Erebus Montes, where you can place 14 kinds of buildings, vehicles and robots and get warnings about bad spots.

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

Then open http://localhost:5173. The map also needs the generated tiles in `public/tiles`, which are too large for this repository. The scripts in `pipeline/` build them from raw spacecraft files in `data/raw`.

- `npm test` runs the unit tests.
- `node scripts/controls.mjs http://localhost:5173` checks the controls in Chrome.
- `node scripts/drag.mjs http://localhost:5173` checks that dragging holds the ground and touchpad zoom is steady.
- `node scripts/plan.mjs http://localhost:5173 phone` checks placing objects, at `laptop` or `phone` size.

The 3D objects are made by `models/build_models.py` in Blender 5.1. The command is at the top of that file.

## Plan

See [docs/plan](docs/plan/README.md) for every step, its phases, and what is done.

## Research

See [docs/research.md](docs/research.md) for findings, sources and open questions.
