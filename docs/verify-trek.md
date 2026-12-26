# Is this really Mars Trek's data?

Checked on 26 December 2026 by asking NASA's servers again, not by trusting our own notes. Repeat it any time, in about 80 seconds:

    data/venv/Scripts/python.exe scripts/verify_trek.py             add --seed 5 to check other pictures

## Verdict

**The places are right, but most of what you see is not from Mars Trek.** Of Trek's 75 dots at landing sites, 66 are in the app, all within 18 m of a stop, 57 of them within 5 m. The other 9 are not places a rover or lander stood. Trek only has 75 dots and old paths, so nearly all stops and pictures come from NASA's newer and bigger archives. Only 10 of Trek's 81 working pop-up pictures are also in the app; the rest are other real NASA pictures of these places.

## Where each part comes from

| | What | How much | Checked against |
|---|---|---|---|
| **From Mars Trek** | Positions of Phoenix, Pathfinder, both Vikings, their dropped parts, and Opportunity's backshell. Trek also fixes where Opportunity's and Spirit's paths start | 20 stops | Mars Trek, live |
| **From other NASA archives** | Curiosity 1,400 stops, Opportunity 1,244, Perseverance 712, Spirit 383, Pathfinder's rover 136, Ingenuity 73, and every picture | All stops except Trek's own dots. 7,690 picture entries: 4,289 inside the app, 3,401 as links | NASA archive tables and labels, live |
| **From papers and captions** | InSight's lander, instruments and impacts, and the 7 small craft below | 19 stops | InSight's lander and two parts match Trek within 2.1 m. The rest were not checked again |
| **On Trek, missing from the app** | 7 Jezero landforms, the centre of Perseverance's landing ellipse, InSight's planned target | 9 dots | See below |
| **Different** | Names, pictures, texts, five positions on Curiosity's and Spirit's paths | See below | |

Mars Trek has **no dots for 8 of our 17 missions**: Ingenuity, Beagle 2, Schiaparelli, Zhurong, Mars 2, Mars 3, Mars 6 and Mars Polar Lander. Mars 2, 3, 6 and Polar Lander are rough or aim points, not finds, and the app says so.

## Stops against NASA's own position tables

| Mission | Stops found in the table | Usual gap | Biggest gap | Table |
|---|---|---|---|---|
| Curiosity | 1,366 of 1,400 | 0.0 m | 2.1 m | PLACES, JPL archive, to day 4966 |
| Perseverance | 705 of 712 | 0.0 m | 0.0 m | PLACES, Washington University, to day 2009 |
| Opportunity | 1,231 of 1,245 | 0.0 m | 1.0 m | Analyst's Notebook |
| Spirit | 383 of 383 | 0.0 m | 1.3 m | Analyst's Notebook, after our fit |

- The 34 Curiosity stops and 7 Perseverance stops not in the tables are nearly all too new for the archive. They match the copy we saved of NASA's live rover map, but that map's server refuses programs, so we couldn't ask it again.
- 14 Opportunity stops are missing from the table (mostly days 639 to 755). Their places were worked out from picture labels.
- **Spirit's check is partly circular.** NASA's table and Trek disagree by about 150 to 360 m, so we shifted the table onto Trek's path. This shows we shifted it consistently, not that Trek is right on the ground.
- Ingenuity was only compared with our saved copy of NASA's file. Pathfinder's rover was checked through its picture labels.

## Paths against Mars Trek's paths

Metres from each point of Trek's path to ours.

| Trek path | Trek's length | Usual gap | 95% under | Biggest |
|---|---|---|---|---|
| Curiosity | 18.8 km, ours goes on to 38.9 km | 0.2 m | 1.6 m | 10 m |
| Perseverance | 27.2 km, ours goes on to 45.3 km | 0.5 m | 2.1 m | 3.1 m |
| Opportunity, newest of four | 45.1 km | 0.1 m | 1.5 m | 4.2 m |
| Opportunity, older ones | 42.3, 41.5 and 13.6 km | 0.1 to 15.5 m | 1.6 to 49 m | 58 m |
| Spirit | 6.5 km, stops early | 1.0 m | 3.3 m | 5.0 m |

Two of Opportunity's older lines were drawn roughly by hand. We follow the newest.

## Random pictures against their own records

280 random picks in three runs, across 10 missions. For each, the script opens the picture's own archive label and compares site, drive, Mars day and position with the stop.

| Result | Pictures |
|---|---|
| Place and day agree (34 of them only by the numbers in the file name) | 240 |
| NASA's title agrees, but its caption gives no day | 31 |
| Not the same day or spot, and the app says so | 4 |
| No record the script could read | 5 |
| **Wrong** | **0** |

The four: a panorama from day 155 at a Perseverance stop of days 157 to 168, an Opportunity picture taken 19 m from its stop, and two pictures the rover took of Ingenuity after its last flight. About 50 were also looked at by eye, and none looked out of place.

## What is different, and why

- **Five Trek dots are far from where the rover did the work.** Pot of Gold is 238 m off, Husband Hill 230 m from the summit, and Comanche 296 m (all Spirit). Vera Rubin Ridge is 86 m and Marias Pass 72 m from our stop of that name. We use the day the rover was there, from NASA's tables. Every one of these dots still has one of our stops close by.
- **Names.** 15 of the 66 Trek dots in the app have no nearby stop with the same name. Nine are "POI 1" to "POI 9", which are not real names. Most others fall on an unnamed drive stop, or have a more exact name in the app: Trek's "Bagnold Dunes" is our "High Dune".
- **Pictures.** Many of Trek's are drawings: the Vikings, Phoenix, Spirit and parachutes in the sky. We use only real photos there. Six Trek links are dead, and Trek shows a selfie from Namib Dune at Marias Pass.
- **Texts** are written by us, not copied from Trek.

## Missing from the app

- **Jezero landforms** (7): Jezero Crater, the western and northern deltas, Western Breach, the western and northern inflow channels and the outflow channel. They describe the land, not a stop.
- **Perseverance landing ellipse** and **InSight Landing Site**: planned targets. InSight's is 10.7 km from the heat shield.
- Trek's landing ellipses as shapes, its Perseverance camera-tour texts, *The Martian* route (a novel) and its 8 Major Features.

## Errors found and fixed

1. Curiosity's path joined its stops with straight lines and cut corners by up to 33 m. It now follows NASA's real drive line.
2. One picture note said "azimuth -8888", the archive's code for "not known".
3. Zhurong landed well, but its stop was called "Where it came down". It is now "Landing point".

## Every Mars Trek dot

"Nearest" is the closest stop in the app. "Same" means the same photo is in the app; it was measured by comparing the pictures, then looked at by eye.

| Mission | Trek dot | Nearest | Our stop with that name | Trek's pictures |
|---|---|---|---|---|
| Curiosity | Bradbury Landing | 0.0 m | Bradbury Landing | different |
| Curiosity | The Rocknest | 0.7 m | Rocknest | different |
| Curiosity | Glenelg | 0.7 m | no stop with this name | different |
| Curiosity | Darwin Outcrop | 0.0 m | Darwin outcrop (Waypoint 1) | different |
| Curiosity | The Kimberly | 0.3 m | Tilted sandstone near the Kimberley | different, different |
| Curiosity | Pahrump Hills | 0.1 m | Confidence Hills (drill 4), Pahrump Hills | different |
| Curiosity | Marias Pass | 6.2 m | Marias Pass, 72 m away | same |
| Curiosity | Bagnold Dunes | 8.7 m | no stop with this name | same |
| Curiosity | Bagnold Dunes West End | 6.8 m | no stop with this name | same |
| Curiosity | Murray Buttes | 11.9 m | Murray Buttes, farewell, 38 m away | different |
| Curiosity | Bagnold Dunes South | 2.2 m | no stop with this name | different |
| Curiosity | Vera Rubin Ridge | 8.5 m | Below Vera Rubin Ridge, 86 m away | different |
| Curiosity | Top of Vera Rubin Ridge | 1.5 m | Vera Rubin Ridge, iron test site | different, different |
| Curiosity | Hematite Hotspot | 0.5 m | no stop with this name | different |
| Perseverance | Jezero Crater | **not in the app** |  | different |
| Perseverance | Perseverance Landing Ellipse | **not in the app** |  | none on Trek |
| Perseverance | Western Delta Deposit | **not in the app** |  | different, different |
| Perseverance | Northern Delta Deposit | **not in the app** |  | different |
| Perseverance | Western Breach | **not in the app** |  | different |
| Perseverance | Western Inflow Channel | **not in the app** |  | different |
| Perseverance | Northern Inflow Channel | **not in the app** |  | different |
| Perseverance | Outflow Channel | **not in the app** |  | different |
| Perseverance | Point of Interest (POI) 1 | 17.7 m | no stop with this name | different |
| Perseverance | POI 2 | 3.8 m | no stop with this name | different |
| Perseverance | POI 3 | 3.0 m | no stop with this name | different |
| Perseverance | POI 4 | 0.6 m | no stop with this name | different |
| Perseverance | POI 5 | 0.8 m | no stop with this name | different |
| Perseverance | POI 6 | 2.4 m | no stop with this name | different |
| Perseverance | POI 7 | 2.2 m | no stop with this name | different |
| Perseverance | POI 8 | 0.7 m | no stop with this name | different |
| Perseverance | POI 9 | 1.3 m | no stop with this name | different |
| Opportunity | Landing Site | 0.0 m | no stop with this name | different, different |
| Opportunity | Eagle Crater | 1.0 m | Eagle Crater rim (Lion King panorama) | different |
| Opportunity | Endurance Crater | 0.0 m | Endurance Crater, west rim | different |
| Opportunity | Heat Shield | 2.4 m | Heat Shield Rock (iron meteorite) | different, same |
| Opportunity | Victoria Crater | 0.0 m | Victoria Crater, inside Duck Bay | different |
| Opportunity | Endeavour Crater | 0.2 m | Spirit Point, arrival at Endeavour Crater, 246 m away | different, different |
| Opportunity | Homestake | 0.4 m | Homestake vein | different |
| Opportunity | Matijevic Hill | 0.4 m | Whitewater Lake, Matijevic Hill | dead link |
| Opportunity | Ulysses Crater | 3.6 m | Ulysses crater | dead link |
| Opportunity | Marathon Valley | 12.2 m | Marathon Valley | same |
| Opportunity | Spirit Mound | 0.4 m | Spirit Mound | different |
| Opportunity | Rocheport | 6.5 m | Rocheport | different |
| Opportunity | Cape Byron | 0.5 m | Cape Byron, head of Perseverance Valley, 30 m away | different, different |
| Opportunity | La Bajada | 0.3 m | La Bajada, Perseverance Valley | different, dead link |
| Opportunity | The Island | 0.1 m | The Island, Perseverance Valley | different |
| Opportunity | Backshell and Parachute | 0.0 m | Backshell and parachute (seen, never visited) | same |
| Spirit | Columbia Memorial Station | 1.4 m | Columbia Memorial Station (landing site) | different |
| Spirit | Bonneville Crater | 1.2 m | Bonneville crater rim | same |
| Spirit | Pot of Gold | 0.3 m | Pot of Gold, 238 m away | different, different |
| Spirit | Husband Hill | 0.3 m | Husband Hill summit, 230 m away | same |
| Spirit | Comanche Outcrop | 0.4 m | Comanche (Comanche Spur), 296 m away | different |
| Spirit | Silica Valley | 3.8 m | Silica Valley | same |
| Spirit | Home Plate | 5.1 m | Home Plate, north-west edge (Barnhill) | different |
| Spirit | Troy | 1.7 m | Troy | different |
| InSight | InSight Landing Site | **not in the app** |  | different, different, different |
| InSight | InSight Lander | 1.0 m | InSight lander | different, different |
| InSight | InSight Heat Shield | 2.1 m | InSight heat shield | different, different |
| InSight | InSight Backshell with Parachute | 1.2 m | InSight backshell and parachute | different, different |
| Phoenix | Heat Shield | 0.0 m | Phoenix heat shield | none on Trek |
| Phoenix | Phoenix Lander | 0.0 m | Phoenix lander | different |
| Phoenix | Parachute | 0.0 m | Phoenix parachute | same |
| Phoenix | Backshell | 0.0 m | Phoenix backshell | different |
| Pathfinder | Pathfinder Lander | 0.0 m | Pathfinder lander (Carl Sagan Memorial Station) | different |
| Pathfinder | Parachute | 0.0 m | Parachute | different |
| Pathfinder | Backshell | 0.0 m | Backshell | different |
| Pathfinder | Heat Shield Debris | 0.0 m | Heat Shield Debris | different |
| Pathfinder | Sojourner Rover | 0.0 m | Sojourner rover (Mars Trek dot) | different |
| Viking 1 | Backshell | 0.0 m | Backshell | different |
| Viking 1 | Parachute | 0.0 m | Parachute | different |
| Viking 1 | Lander | 0.0 m | Viking 1 lander (Thomas Mutch Memorial Station) | different |
| Viking 1 | Heat Shield | 0.0 m | Heat shield | different |
| Viking 2 | Backshell | 0.0 m | Backshell | dead link |
| Viking 2 | Lander | 0.0 m | Viking 2 lander (Gerald Soffen Memorial Station) | dead link |
| Viking 2 | Heat Shield | 0.0 m | Heat shield | dead link |
