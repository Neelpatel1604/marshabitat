# Step 9: rover paths and pictures

Status: in progress.

Shows what NASA's Mars Trek shows when you add a landing site, and more: the path a rover drove, every stop on it with its exact position, and the pictures taken from there.

## Phases

- [x] **Study Mars Trek.** Every dot on its landing site layers was opened and noted down.
- [x] **Collect.** Path, stops, positions, dates and pictures for every mission, from NASA's own archives.
- [x] **Show it.** "Rovers and landers" lists the missions. Pick one to see its path, tap a dot or follow the journey stop by stop, look at the pictures and copy the position.
- [x] **Look around.** Wide pictures open full screen and are dragged sideways. Where NASA gives the angles, a label says which way you are looking.
- [ ] **Sharp ground.** The sharpest orbital photos and 1 m height maps along every path.
- [ ] **Phone version and checks.**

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
- The website mars.nasa.gov limits how often scripts may ask for pictures and refused ours. So some stops only have a link to NASA, or no picture.

## Build the data again

The raw files stay in `../mars-data`, outside this project.

```
sh ../mars-data/scripts/get_heights.sh usgs
sh ../mars-data/scripts/get_heights.sh hirise
python pipeline/get_jezero_west.py
python pipeline/build_missions.py
python pipeline/build_sites.py
```
