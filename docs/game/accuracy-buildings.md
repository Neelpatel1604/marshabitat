# How accurate are the buildings?

Checked on 29 December 2026. The numbers are in `src/game/specs/buildings.ts`. Volumes and dimensions were worked out from the Blender scripts in `models/objects`, not measured on the finished models.

## Most important findings

1. **The soil on the habitat is too thin.** The planner says 2 m. The drawing has 0.5 m on top of the outer half of each side module, close to the 30 to 40 cm where radiation is at its worst. The half next to the core has none on top, and the front has none anywhere.
2. **The habitat is much larger than its mass allows.** 19.3 t is NASA's figure for 172 m³. Ours holds about 668 m³, which would be nearer 30 t.
3. **The greenhouse power is probably too low.** We count only grow lights: about 43 kW on average at the first base. A test greenhouse in Antarctica used 0.8 kW for each m², which would be 228 kW here. That test was in a much smaller greenhouse on Earth, so it may not carry over.
4. **The storage mass is too low for steel boxes.** Six of them weigh about 13 t empty, and we count 5 t for everything.

## What we have and what the sources say

"Sum" means we worked it out. "Guess" means we found no source.

### Habitat, 4 people

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Mass | 19.3 t | 19.3 t for four people in 172 m³ | [NASA comparison](https://ntrs.nasa.gov/api/citations/20180006797/downloads/20180006797.pdf) | Too low for our size. Sum: 19.3 + 496 m³ × 21.1 kg = about 30 t |
| Mass of a fabric shell | Not counted apart | 21.1 kg per m³ without radiation cover | [NASA BVAD](https://ntrs.nasa.gov/api/citations/20210024855/downloads/BVAD_2.15.22-final.pdf), after table 3-11 | Used in the sum above |
| Space with air | 668 m³, 167 per person (sum) | At least 25 m³ of free space per person, or 29 for a crew of four | [NASA panel](https://ntrs.nasa.gov/api/citations/20140016951/downloads/20140016951.pdf), BVAD table 3-8 | Plenty, even if machines and stores fill half |
| Power | 12.1 kW | 12.1 kW for four people | [Rucker 2015](https://ntrs.nasa.gov/api/citations/20150000526/downloads/20150000526.pdf) | Good, but for a smaller habitat |
| Power in a storm | 54%, 6.5 kW | 8.0 of 14.9 kW | [NASA 2016](https://ntrs.nasa.gov/api/citations/20160011275/downloads/20160011275.pdf) | Good |
| Air pressure | Not set | 101, 70.3 or 56.5 kPa | BVAD table 4-1 | We use 56.5 |
| Air leaks | Not counted | 0.02 kg a day per module, up to 0.09 | BVAD table 4-1 | 0.08 kg a day for four modules. The airlock loses far more |
| Airlock size | 21 m³ (sum) | 4.25 m³ for two people. The space station's crew lock is 5.6 | BVAD, spacewalk section, [Maryland course](https://spacecraft.ssl.umd.edu/academics/697S23/697S23L22.airlocksx.pdf) | Large. Fine as a suit room, but it wastes air |
| Air lost per use | Not counted | 10% of the airlock's air, or 5% with slower pumping | BVAD, spacewalk section | About 1.4 kg each time (sum). A 4.25 m³ lock would lose 0.3 |
| Door | 1.5 m wide, 2.2 m high | At least 0.89 m across for a space suit | Maryland course | Good |
| Ways out | One airlock | Flight rules normally ask for two | BVAD, spacewalk section | Missing, see fix 4 |
| Soil cover | 2 m in the settings, 0 to 0.5 m drawn | Worst at 30 to 40 cm. 1.55 m gives 100 mSv a year, 2.15 m gives 50 | [Zhang 2022](https://doi.org/10.1029/2021JE007157) | The drawing is wrong, see fix 1 |

### Greenhouse, three tunnels

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Beds | 285 m² | 12 trays of 1.12 × 21.1 m = 284 m² (sum) | `greenhouse.py` | Good |
| Mass | 28.9 t | 101.5 kg per m², equipment only, from 1999 | BVAD table 4-88 | Too low: covers, frames, work room and airlock are missing |
| People fed | 2.7 | 107 m² per person, scaled from a menu with 61% of the energy | BVAD | Good. Other studies say 46 to 155 m² |
| Fresh food | Not counted | 268 kg from 12.5 m² in 9.5 months, so 21 kg a day here (sum) | [DLR](https://www.dlr.de/en/latest/news/2019/03/20190823_project-eden-iss-presents-results) | For salad, cucumbers and tomatoes. It can't be turned into people fed |
| Power | Lights only: 43 kW on average, 57 in winter (run at 39.89° N), and switched off in a storm | 0.8 kW per m² measured, 2.6 in BVAD | DLR, BVAD table 4-88 | Probably too low. Pumps and air alone are 0.44 kW per m² in BVAD, or 125 kW |
| Water given off | 4 kg per m² a day | 1.2 to 11.8, depending on the crop | BVAD table 4-91 | Fair |
| Work | 13.1 hours per m² a year | The same | BVAD table 4-88 | Good: 10 hours a day |
| Air pressure | Not set | Plants probably grow at 10 kPa and below | [Corey 2002](https://ntrs.nasa.gov/citations/20030002467) | People need suits that low. The walls need far more strength at 56.5 |
| Air leaks | Not counted | No figure found for clear covers | | Guess: 0.36 kg a day |
| Light through the cover | 70% | Not found | | Guess |
| Radiation cover | None | | | Fine for plants. People should stay only for work |

### Storage

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Box size | 2.45 × 6.1 × 2.6 m | 2.438 × 6.058 × 2.591 m | [Wikipedia](https://en.wikipedia.org/wiki/Intermodal_container) | Good |
| Empty mass | 5 t with shelves and roof | About 2.2 t for one steel box, so 13.2 t for six | Same | Too low, unless the boxes are a light design |
| Room inside | 199 m³ (sum) | 33.1 m³ each | Same | Good |
| Packed food | 15 t, or 1,570 days for four | 2.39 kg per person a day | BVAD | Good |
| Power | 1 kW | Not found | | Guess |

### Garage

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Mass | 8 t | Not found. A brochure for army shelters prints 1,200 kg for a packed container, which can't be right, as an empty one weighs more | [Rubb](https://www.militarysystems-tech.com/sites/militarysystems/files/supplier_docs/Brochure%20for%20EFASS.pdf) | Guess |
| Shelter size | 13.2 × 15 m | Such shelters come 11.1, 20.4 and 25 m wide | Same | Believable |
| Room for rovers | Two bays, 3.1 m from the middle | Our rover is 5.2 m wide | `garage.py`, `rover.py` | Fits, with about 0.1 m to spare at the roof edge (sum, as if the roof had square corners). See fix 6 |
| Power | 1 kW, and 4.85 for each rover charging | 4.85 kW | [NASA](https://ntrs.nasa.gov/api/citations/20210022250/downloads/MarsSurfacePowerOps_IEEE_final.pdf) | Charger good, the rest is a guess |

### Antenna

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Mass | 1.5 t | Dish 363 kg and stand 363 kg for a 4.8 m antenna on Earth | [CPI](https://www.cpii.com/docs/datasheets/498/4.8%20Meter%20Cassegrain%20Antenna%2004-2023.pdf) | Believable with the mast, frame and cabinets |
| Data to Earth | Not set | A 3 m dish with 100 W sends 6 megabits a second at the closest and 0.6 at the farthest | [IEEE Spectrum](https://spectrum.ieee.org/mars-gets-broadband-connection) | 16.7 and 1.7 for 5 m (sum) |
| Signal delay | Not set | 55.7 to 401.3 million km, so 3.1 to 22.3 minutes one way (sum) | Same, and [NASA](https://ntrs.nasa.gov/api/citations/20220013418/downloads/ASCEND-Communication%20Delays%2C%20Disruptions%2C%20and%20Blackouts%20for%20Crewed%20Mars%20Missions.pdf) | Use these |
| Silence behind the Sun | Not set | About two weeks, every two years | [NASA](https://www.nasa.gov/solar-system/nasas-mars-fleet-lies-low-with-sun-between-earth-and-red-planet) | Could be a game event |
| Power | 2 kW | Not found. The radio itself sends 100 W | | Guess, probably generous |
| Range round the base | Not set | 7.6 km to flat ground from 8.6 m up (sum) | | Good for one base |

### Days between faults

All guesses: habitat 120, greenhouse 90, antenna 500, garage 400, storage 1,000. A [NASA paper](https://ntrs.nasa.gov/api/citations/20200002558/downloads/20200002558.pdf) on space station spares says single parts often last years on average, and that the figures are still very uncertain. Another [NASA paper](https://ntrs.nasa.gov/api/citations/20140011165/downloads/20140011165.pdf) charts unplanned repairs on the station, on a scale that runs to 30 a year for each module. We couldn't read exact values from the chart, but small repairs are clearly much more common than our figures. So a fault here means one big enough to stop the building. The Antarctic greenhouse had trouble with pumps now and then.

## Numbers to change in the planner

These files belong to the lead. Nothing was changed.

1. `growth.ts`: habitat from 19.3 to about 30 t, or say that 19.3 is for a smaller one.
2. `growth.ts`: `SHELF` from 5 to about 15 t, or describe the boxes as a light design.
3. `supply.ts`: add power for greenhouse pumps and air. BVAD gives 0.44 kW per m², but it is old. The Antarctic figure is newer.
4. `growth.ts`: say that greenhouse mass leaves out the building, as `settings.ts` already does.

## 3D model fixes, for Blender later

The designs stay as they are. Metres throughout. Where no source is named, the size is our own engineering estimate.

### First: wrong, and easy to see

1. **`habitat.py`, `pile()` and `regolith()`: 2 m of soil on the side modules.** The module tops are at z 5.20. Raising `CREST` alone isn't enough, because the soil climbs slowly from the core and would reach 2 m only near x 11. We ran the sums without the small bumps. All of these are needed:
   - `CREST` from 5.72 to 7.20.
   - A wall of soil bags beside the core at x ±4.9, from the ground to z 7.2 behind the modules and from z 5.2 to 7.2 on top of them. Between x 4.9 and 11, `up` is then `CREST` instead of the ramp. This leaves 0.9 free beside the core. The upper side windows will look at the wall. The front windows and the radiators stay clear.
   - The cut face at `EDGE` becomes about 2 m high: "Soil lip" from 1.3 to 2.1 deep, and about 8 rows of bags instead of 2. Keep the limits in `lerp(5.1, 2.4, …)`, as they follow the module and not the soil.
   - The soil then reaches y -10.0 (now -8.2) and x ±18.5 (now ±17). Check `foot` and `radius` in `catalog.ts`, now 31 × 19 and 18.
   - The front of each module stays open for its windows, so bedrooms belong at the back.
2. **`habitat.py`, "Radiator" in `habitat()`: too small.** Five panels of 1.02 × 2.3 are 11.7 m². Getting rid of 12 kW at about 17 °C takes roughly 50 m² (sum: about 250 W per m²). Keep the five, and add two upright panels of 6.0 × 1.7, open on both sides (41 m²), on posts behind the core and above the soil.
3. **`storage.py`, `shelter()`: remove the gutter**, the `pipe` at y 2.8, z 4.5. It doesn't rain on Mars. The roof stays, against dust and sunlight.

### Second: would not work as drawn

4. **`habitat.py`: add a second way out.** A round docking port for the rover on the outer end of one module: hatch 1.0 across, ring 1.5 across, centre at z 1.9, with a 4.0 long tunnel to x 17.2. After fix 1 the soil at that height ends at 16.8.
5. **`greenhouse.py`, `tunnel()`: hold the tunnels together.** At only 10 kPa the air lifts each metre of a 7.2 m wide tunnel with 72 kN. Add a cross beam of 0.15 × 0.20 under the floor at every hoop, 7.2 long, joined to both "Hoop shoe" parts, and make the shoes 0.25 × 0.30 × 0.40.
6. **`garage.py`, `floor()`, `prints()` and the `mound` tracks: move both bays from 3.1 to 2.9 from the middle.** This leaves about 0.3 between a rover's roof edge and the frame, and 0.6 between two rovers. The bay signs can stay.
7. **`shared.py`, `airlock()`: the door should seal by air pressure.** Air pushes this door outwards with about 180 kN. Make it open inwards. Let the "Door frame" overlap the edge of the "Door" by 0.06 on the outside, all the way round. Move the three hinges and their leaves to the inside, and put clamps in their place.
8. **`habitat.py` `life_support()`, and the heater in `garage.py` `outside()`: fewer fans.** Mars air is about 1% as dense as ours, so fans carry away little heat. Turn the two 0.42 fans on "Heat unit" into a flat pump cover of 2.0 × 1.1 × 0.15, and join its pipes to the radiators. Replace the garage's fat air hoses with four heating panels of 1.8 × 0.6 under the arches, at z 4.8.

### Third: small details

9. **`greenhouse.py`: a rolled blanket for the night** along one side of each tunnel: 0.35 across and 22.5 long, on the "Kerb". A clear cover loses a lot of heat after dark.
10. **`greenhouse.py`, `tunnel()`: end walls.** A flat wall 7.2 wide bulges under pressure. Curve both "End wall" parts outwards by 0.5 in the middle.
11. **`storage.py`: boxes for medicine and food need warmth.** Add a cable and a 0.4 × 0.2 × 0.5 heater box to the closed end of the "MEDICAL" box and both "FOOD" boxes.
12. **`garage.py`, `inside()`: swap the two extinguishers** for spare suit air bottles of the same size. Things don't burn in Mars air, which is nearly all carbon dioxide.
13. **`habitat.py`, `dome()`: the wind cups.** They hardly turn in such thin air. Use a plain post of 0.03 × 0.35 with a small sensor head.
14. **`antenna.py`: add a cover of 0.5 across** over the "Tilt axle" and "Tilt ram" against dust.

The antenna's dish, stand, mast and cabinets, the storage boxes, the greenhouse trays and the garage frame need no change in size.
