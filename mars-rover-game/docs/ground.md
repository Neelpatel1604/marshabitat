# Ground from anywhere on Mars

The first test is Jezero's crater rim, where Perseverance drove. Press **M** to go there and back, and **V** to compare sources.

## Where the heights come from

The best source that covers a spot wins. The display always says which one you are on: a green dot for measured, a yellow one for estimated.

| Source | Detail | How it was made | Where |
|---|---|---|---|
| HiRISE, by USGS | 1 m | Measured from pairs of photos | 3 by 3 km of Jezero's rim, in the game |
| CTX, by USGS | 20 m | Measured from pairs of photos | 32 by 30 km, in the game |
| [MESA](https://registry.opendata.aws/mesa-mars-dem/), by MIT, CC BY 4.0 | 18 m | **Estimated** by a trained model from single photos, fitted to laser heights | Nearly all of Mars, from the internet |
| [MOLA and HRSC](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m), by USGS | 200 m | Laser and stereo | 120 by 120 km, in the game |

**V** goes through: 1 m then MESA (what most of Mars will be like), best everywhere, measured only, MESA only.

## How far off they are here

Compared with the 1 m heights over the 3 by 3 km, on average: **MESA 14.4 m, the 20 m map 5.5 m**. This is steep ground. MESA's makers give 8.5 m as typical for the planet.

The game's ground is within 1 cm of the measured points on average (5 cm at most, 441 points checked).

## What is changed

- Measured heights are not moved. The ground **outside** them is moved to meet them, fully at the edge and not at all 600 m away (2.5 km for the 20 m map).
- In the last 16 m inside an edge the two are mixed.
- Smooth curves are drawn between points. No bumps, rocks or sand are added, so MESA ground looks smooth up close.
- The photos are black and white, with one average ground colour over them. Sunlight in the photos is not taken out yet, so slopes can look shaded twice.
- The photo is 6 m a point, and 0.5 m along Perseverance's path.
- Far land sinks behind the horizon, as Mars is round.

## How it works

`scripts/planet.gd` cuts the land into squares, 128 m wide near you and up to 33 km wide far away. Six threads fill them.
`scripts/mesa.gd` reads only the pieces of MESA that are needed. The first visit takes about 13 MB. Pieces are kept in the game's data folder, so later visits work without the internet.
Without the internet the measured 20 m map stands in.

- Pack a place again: `python tools/place.py jezero` (needs `../../mars-data/heights`)
- Check the ground: `godot --headless --path . --script test/planet.gd`, and with `-- cut` as if there were no internet
- Play it with the keys: `godot --path . --script test/jezero.gd -- <folder> place=jezero`

## Not done yet

- Choosing any spot on a globe. Now it is two places, and Jezero reaches about 65 km each way.
- Moving the middle of the world along on long trips.
- A limit on how much is kept on the computer.
- Showing which bits of MESA are filled gaps (2.4 % of Mars) and how sure it is.
