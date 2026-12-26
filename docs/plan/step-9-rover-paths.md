# Step 9: rover paths and pictures

Status: built, waiting to be merged.

Shows what NASA's Mars Trek shows when you add a landing site, and more: the path a rover drove, every stop on it with its exact position, and the pictures taken from there.

## Phases

- [x] **Study Mars Trek.** Every dot on its landing site layers was opened and noted down.
- [x] **Collect.** Path, stops, positions, dates and pictures for every mission, from NASA's own archives.
- [x] **Show it.** "Rovers and landers" lists the missions. Pick one to see its path, tap a dot or follow the journey stop by stop, look at the pictures and copy the position.
- [x] **Look around.** Wide pictures open full screen and are dragged sideways. Where NASA gives the angles, a label says which way you are looking.
- [x] **Sharp ground.** The sharpest orbital photos and 1 m height maps along every path. The ground matches the rovers' own heights to about 4 cm at all 1,400 Curiosity stops and all 712 Perseverance stops.
- [x] **Phone version and checks.** The phone version carries every path, stop and picture. Its link holds 256 MB in all, so the pictures are smaller there and the mission sites have a height every 40 m instead of 2.5 m.

## What is in it

| Mission | Stops | Named places |
|---|---|---|
| Curiosity | 1,400 | 153 |
| Opportunity | 1,245 | 91 |
| Perseverance | 712 | 80 |
| Spirit | 383 | 46 |
| Pathfinder and Sojourner | 141 | 17 |
| Ingenuity helicopter | 73 | 47 |
| InSight | 12 | 12 |
| Phoenix | 7 | 7 |
| Viking 1 and 2 | 7 | 7 |
| Seven others | 7 | 7 |

InSight's list includes seven craters far away whose impacts it felt. One of them, 299 km from the base at Erebus Montes, dug up nearly pure water ice. It is at 35.11° N, 170.17° W.

## What we do that Mars Trek doesn't

| Mars Trek | Here |
|---|---|
| Dots have no position, date or order | Each stop shows latitude, longitude, Mars day, date, and distance driven where it is known |
| No way to walk along the path | Previous and Next follow the drive in order |
| Curiosity's path stops at Mars day 1,944 | The full path NASA has published |
| Dots only at a few places | Every place where a rover stopped for the night |

## Things to know

- **Positions are where the rover stood**, not the rock it looked at.
- Mars 2, Mars 3, Mars 6 and Mars Polar Lander were never found for certain. Their position is a rough area, and the app says so.
- Pathfinder's own dot on Mars Trek differs from the rover's log by a few metres. We use the log for Sojourner, measured from the lander.
- Mars Trek's height map for Curiosity is up to 22 m off the rover's own heights. We use the USGS map, which agrees to about 2 cm.
- Opportunity has no 1 m height map for part of the drive between Victoria and Endeavour. The planet map fills that gap.
- Viking, Phoenix and Pathfinder stand on 1 m height maps, which may sit a few metres higher or lower than the planet map around them.
- The website mars.nasa.gov limits how often scripts may ask for pictures and refused ours. So some stops only have a link to NASA, or no picture. Curiosity's 32 newest stops have none, because the archive ends at Mars day 4,967.
- Link addresses were not all opened one by one.
- The map server the development version runs on is slower, so the slider speed check in `safety.mjs` can fail there on a phone. The built version takes about 100 ms a step.

## Build the data again

The raw files stay in `../mars-data`, outside this project.

```
sh ../mars-data/scripts/get_heights.sh usgs
sh ../mars-data/scripts/get_heights.sh hirise
python pipeline/get_jezero_west.py
python pipeline/build_missions.py
python pipeline/build_sites.py
```
