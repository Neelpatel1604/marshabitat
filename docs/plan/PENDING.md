# Pending: start here next time

Updated on 27 December 2026. Branch `feat/finish-models-and-ground`. The app runs and all 201 unit tests pass.

## 1. 3D models: done

All 14 objects, roads, cables and pipes are detailed models now, and the old `.glb` files are gone. The user has seen them and likes them, so keep the designs. How to build one is in [models/README.md](../../models/README.md).

Small faults, none urgent:

- On rough ground some rover and digger wheels hang in the air.
- On the ice well, orange heater cables stand up out of their cabinet.
- At night, soil on the objects looks brighter and more orange than the ground.
- Engine soot on the landing pad hardly shows.
- Seen on a phone: habitat and garage only. Seen at night: garage, ice well, Starship, tanks, roads and pipes only.
- Frame rate not measured. A view of the base draws up to 4 million triangles.

## 2. Clear ground: paused

Much of this list may be done already: read `git log` and step 10 first. A half-written test for matching photo brightness is in `data/ground-brightness-test.patch` (not in git).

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

## 4. Online

The site is ready to go online: [hosting.md](../hosting.md). Map files go to the private bucket `mars-tiles`.

- `node scripts/upload-tiles.mjs` shows what is still to send, and `--go` sends it. It carries on after a stop.
- The user picks a free `workers.dev` name in the Cloudflare dashboard.
- With the user's OK: `npm run deploy`, then test the link, caching and `VITE_TILES=cloud`.
- Esri's terms for a public site are not confirmed.
- `public/tiles/start` (41 MB) makes the first views fast. Rerun `pipeline/build_start.py` after rebuilding heights or detail, and check the 256 MB limit of the phone version.
- A low view towards the horizon still takes about 13 s at 20 Mbit/s.

## 5. Last checks

- Run every script in `scripts/`, on laptop and phone. `safety.mjs` was unsteady on phone.
- Build the phone version (256 MB at most) and update the phone link.
- Back up `public/tiles` and `../mars-data`. They are only on one laptop.

## Done

- One plan following SpaceX, no more three views.
- Rover data checked against Mars Trek: [verify-trek.md](../verify-trek.md).
- Where data is stored and how to grow: [data.md](../data.md).
