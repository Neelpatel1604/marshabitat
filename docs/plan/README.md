# Build plan

One file per step of version 1. Each step is split into phases, and a phase is ticked in the same commit that finishes it.

Version 1 is a first base at Erebus Montes, planned on real Mars terrain. Robots build it and prove that it works, then people come: a small crew first, growing to about 12.

| Step | What you get | Status |
|---|---|---|
| [1. Mars map](step-1-mars-map.md) | A 3D globe that zooms to detailed ground | Done |
| [2. First buildings](step-2-first-buildings.md) | Place a Starship, landing pad and habitat | Done |
| [3. Full base](step-3-full-base.md) | Everything a crew of 12 needs, with robots | Done |
| [4. Supply checks](step-4-supply-checks.md) | Is there enough power, water, air, food and fuel? | Done |
| [5. Growth over time](step-5-growth.md) | Deliveries at each launch window | Done |
| [6. Robots first](step-6-robots-first.md) | What must work before people can go | Done |
| [7. Save, compare, polish](step-7-save-compare-polish.md) | Keep and compare plans, on any device | Done |
| [8. Real photos](step-8-real-photos.md) | Sharper ground round the base and real sky colours | Done |
| [9. Rover paths](step-9-rover-paths.md) | Every rover's path, stops and pictures | Done |
| [10. Clear ground](step-10-clear-ground.md) | Sharp, real ground from every height | In progress |
| [11. Explore](step-11-explore.md) | Find and open everything on the map, with search and layers | Checks pending |
| [12. Walk and routes](step-12-walk-and-routes.md) | Walk on the ground, find safe routes, finer heights everywhere | Done |

Work that is paused is listed in [PENDING.md](PENDING.md).

The sources behind the numbers are in [research.md](../research.md).

## How we work

1. Pull `main` and start a new branch for the step.
2. Commit every small change.
3. Test when the step is finished, tick its phases here, and push.
4. Review and merge into `main`.

What is known about putting it online is in [going online](../going-online.md).
