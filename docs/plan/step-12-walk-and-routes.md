# Step 12: Walk and routes

Stand on Mars, find a safe way between two spots, and walk it.

- [x] **Walk:** eye height 1.8 m. Drag to look, tap the ground or use W A S D to walk. Buildings stop you. The view starts where the map looks, or by the base when that place is blurry.
- [x] **Small map:** photo, buildings, roads and route within 220 m. Tap it to jump.
- [x] **Compare switch:** "Mars data only" or "Add made-up detail". The second adds sand, ripples, small bumps up to about 5 cm and rocks near the walker, all from `src/walk/extra.ts` and the `made` shader. It is off at first, is labelled as made up, and heights, slopes and routes never read it.
- [x] **Hill shadows:** worked out from the heights on the map (`src/mars/hills.ts`), out to about 10 km, in both modes. **Low sun** shows late afternoon, when they are longest.
- [x] **Soft dark edges** under the made-up rocks.
- [x] **Shapes from photos:** looked at, not built. MESA already gets its small shapes from the light and dark in the same photos, and our detailed places have measured heights.
- [x] **Safe route:** A* search adapted from [Marswalk](https://github.com/NASASpaceHacks/NASASpaceHacks2026), Apache License 2.0.
- [x] **MESA heights** outside our own data: about every 20 m, or 40 m on a phone, where it was 163 m.

## How a route is found

1. Heights go into a grid. Ground over 20° and building footprints are blocked.
2. A* finds the shortest way through. Corners that aren't needed are left out.
3. The path is measured again with the finest heights in a strip around it. Steep places found there are blocked, and it searches again.
4. Walks over about 1.6 km are worked out in legs of 900 m, so a long route may be a little longer than the very shortest.

| Limit | Value | Source |
|---|---|---|
| Slope | 20° | [NASA, Artemis III landing requirements](https://ntrs.nasa.gov/citations/20230005904) |
| Distance from a lander | 2 km, as a warning | [NASA, Tenets of Lunar EVA for Artemis III](https://ntrs.nasa.gov/citations/20230008183) |
| Pace | 0.56 m/s | Used by Marswalk, which credits NASA's spacewalk plans. We didn't check the original |

Loose sand, large rocks, oxygen use and daylight are not checked.

## How good MESA is

Compared with heights measured by HiRISE at seven places. Average error in metres:

| Place | 200 m map | MESA |
|---|---|---|
| Our base | 9.6 | 5.4 |
| Phlegra Montes | 17.7 | 3.9 |
| Jezero | 13.6 | 7.2 |
| Pathfinder | 16.6 | 9.3 |
| Viking 1 | 7.2 | 6.1 |
| Gale | 9.6 | 9.9 |
| Phoenix | 1.8 | 1.9 |

It smooths small bumps and can sit up to about 300 m sideways, so routes on it say "An estimate only". It loads about 3 to 7 MB more for each new view on a computer.

Check it with `node scripts/walk.mjs <url> [laptop|phone]`.
