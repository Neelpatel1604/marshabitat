# Pending: start here next time

Paused on 26 December 2026. Branch `feat/detail-and-explore`. The app runs and all 187 unit tests pass.

## 1. 3D models

How to build one is in [models/README.md](../../models/README.md). Limit: 220,000 triangles per object.

| Object | State | Next |
|---|---|---|
| Starship, robots, habitat | New, seen in the app on a laptop | Look at the last habitat build in the app |
| Solar field | New, seen in the app on a laptop | Check on a phone and at night |
| Power cables | New, seen in the app by day and night | |
| Reactor | New, seen in the app on a laptop | Check on a phone and at night |
| Ice well | New, seen in the app on a laptop | Orange heater cables stand up out of their cabinet. Check on a phone and at night |
| Landing pad | New, seen in the app on a laptop | Engine soot in the middle hardly shows |
| Greenhouse, storage, rover, digger | New, seen in the app by day on a laptop | Look at night and on a phone. Drag the rover and digger once. On rough ground some of their wheels hang in the air |
| Ice well | Code written | Build and check |
| Fuel plant, tanks | Built (218k, 169k) and in the app | Check tanks by day, both at night and on a phone; run `scripts/lines.mjs` once more |
| Garage | Built (206k), new button picture | Check in the app: close, far, phone, night |
| Roads, water and gas pipes | New, seen in the app by day and night | Soil lumps look brighter than the ground at night |

After that: delete the old `.glb` files, check night, frame rate and the lighter phone set.

## 2. Clear ground

Details in [step 10](step-10-clear-ground.md).

- Finish `pipeline/build_close.py`: sharp photos and real colour for the base and the landing places. They are downloaded.
- Rebuild the mission heights, so no step shows at their edges. Check the rover heights again.
- The 200 km view loads slower than before (4 to 7 seconds).
- The app still says "a height every 1.9 km" for the planet. It is 163 m now where loaded.

## 3. Explore

Details in [step 11](step-11-explore.md).

- `explore.mjs` passes on phone size. The small phone size needs another run.
- Run the 10 other browser scripts again, since the controls changed.
- One place picture (EM-15) is black.

## 4. Before merging

- Run every script in `scripts/`, on laptop and phone. `safety.mjs` was unsteady on phone.
- Build the phone version (256 MB at most) and update the phone link.
- Back up `public/tiles` and `../mars-data`. They are only on one laptop.

## Done

- One plan following SpaceX, no more three views.
- Rover data checked against Mars Trek: [verify-trek.md](../verify-trek.md).
- Where data is stored and how to grow: [data.md](../data.md).
