# Accuracy: robots and vehicles

Checked 29 December 2026. The numbers live in `src/game/specs/movers.ts`. "Our sum" means we worked it out, and the working is below.

**Mars gravity in one line:** weight, soil drag, climbing effort and wheel grip fall to 38% of the Earth number, an easy walk falls to about 62%, stopping takes about 2.6 times as far, and mass, size and battery stay the same.

## What matters most

1. **The rover's mass and size come from two different vehicles.** The 5.2 t in `growth.ts` is NASA's study rover. The 6.0 × 5.2 × 3.8 m is Toyota and JAXA's, which has a limit of 18 t with 3 t of cargo. Ours should be about 15 t.
2. **The digger's rate is for a much smaller robot.** 2.7 t a day is the least NASA expects from a 66 kg robot. Ours is about 500 kg, and might dig 20 t a day with about 5.3 kW. That is our estimate, so 2.7 stays the safe number.
3. **Driving the rover takes far more power than charging it.** It draws about 20 kW from its battery while driving, and takes 4.85 kW from the base while charging.
4. **Tesla has published no full list of numbers for its newest robot.** We use what it said in 2021 to 2023.
5. **The models are close.** The only clear mistakes are the number of scoops on the digger's drums, and lengths that are slightly over.

## Numbers

| What | What we have | What sources say | Source | Verdict |
|---|---|---|---|---|
| Robot: height | 1.73 m | 173 cm, planned in 2021 | [Wikipedia](https://en.wikipedia.org/wiki/Optimus_(robot)) | Good |
| | | 180 cm for "Gen 3", without a source | [humanoid.guide](https://humanoid.guide/product/optimus-gen-3/) | Not reliable. Keep 1.73 |
| Robot: mass | 0.3 t for four | 57 kg planned in 2021 (Wikipedia). 73 kg (160 pounds) in 2022 | [TechCrunch](https://techcrunch.com/2022/09/30/teslas-robot-is-a-real-robot-now-not-just-a-guy-in-a-suit) | Good. Four are 0.23 to 0.29 t. The game uses 0.25 |
| | | The 2023 version is 10 kg lighter | [Electrek](https://electrek.co/2023/12/13/tesla-unveils-optimus-gen-2-next-generation-humanoid-robot/) | |
| Robot: battery | Not in the planner | 2.3 kWh, "about a full day's worth of work" | TechCrunch | Use 2.3 each |
| Robot: power | 1 kW a team | No figure we could confirm | | Fair. Our sum gives 1.2 kW |
| Robot: load | Not in the planner | A 20-pound bag (9 kg), as a goal | TechCrunch | Use 9 kg each |
| Robot: speed | Not in the planner | 5 km/h, without a source | humanoid.guide | Our estimate for Mars is 0.85 m/s |
| Robot: work | 4 hours a day | Nothing | | A guess, and marked as one |
| Digger: rate | 2.7 t a day | At least 2.7 t a day, by a 66 kg robot | [RASSOR 2.0](https://ntrs.nasa.gov/citations/20210011366) | Safe, but low for our size |
| | | 42 kg an hour by the 30 kg IPEx, 10 t in 11 days | [IPEx](https://ntrs.nasa.gov/api/citations/20240008162/downloads/ASCEND24_IPEx%20TRL%205%20Design%20Overview.pdf) | Smaller robot, lower rate |
| Digger: power | 1 kW | 4 W for each kg dug in an hour | RASSOR 2.0 | Good at 2.7 t a day. 20 t a day needs 5.3 kW |
| Digger: mass | 0.5 t | 65 to 66 kg for a robot with much smaller drums | [Drum study](https://ntrs.nasa.gov/api/citations/20210025846/downloads/ASCE%20E%26S%202022-%20ISRU%20Pilot%20Excavator%20BD%20scaling.pdf) | Fair. Our sum gives 0.47 to 0.77 t |
| Digger: load | Not in the planner | 25 kg in each of four drums | Drum study, table 3 | About 700 kg for ours |
| Digger: speed | Not in the planner | 0.3 m/s, slopes to 15°, rocks to 7.5 cm | IPEx | Use 0.3 m/s |
| Truck: mass | 3 t | A 1 t chassis carries 3 t on the Moon | [Wikipedia, chassis](https://en.wikipedia.org/wiki/Space_Exploration_Vehicle) | A guess. Reasonable |
| Truck: load | One cargo box, no mass given | The 3 t above. The FLEX rover carries up to 1 t | [FLEX guide](https://science.nasa.gov/wp-content/uploads/2024/03/mathews.pdf) | We use 4 t. See the note below |
| Truck: length | "6 m" | The model is about 6.2 m | `truck.py` | Fix the text or the model |
| Rover: size | 6 × 5.2 × 3.8 m | 6.0 × 5.2 × 3.8 m, 13 m³ inside, 2 people or 4 in an emergency | [JAXA 2019](https://global.jaxa.jp/press/2019/03/20190312a.html) | Good. The design was updated in 2025, but no new size was found |
| Rover: mass | 5.2 t | 5,193 kg with 60 kWh of batteries | [NASA Mars study](https://ntrs.nasa.gov/api/citations/20210022250/downloads/MarsSurfacePowerOps_IEEE_final.pdf), table 1 | Wrong rover for this size |
| | | 18 t at most, with 3 t of cargo | [JAXA appendix](https://humans-in-space.jaxa.jp/en/biz-lab/news/item/004354/Appendix.pdf), page 4 | Use about 15 t |
| Rover: charging | 4.85 kW, 1.85 of it to run it | The same | NASA Mars study | Good |
| Rover: battery | Not in the planner | 60 kWh, or 200 for long trips | NASA Mars study | Use 200 |
| Rover: speed | Not in the planner | 8 km/h average (NASA). 15 km/h at most and 26 km a day (JAXA) | Both | Use 2.2 m/s, 4.2 at most |
| All: days between faults | Not in the planner | Nothing published | | Guesses: 90, 100, 200, 200 |

NASA's 2011 fact sheet gives its older test rover as 6,600 pounds (3 t), 14.7 feet long and 10 feet tall, at about 10 km/h ([PDF](https://www.nasa.gov/wp-content/uploads/2015/08/464826main_sev_factsheet_508.pdf)). It is much smaller than ours, which also shows why a low mass doesn't fit our rover.

**A box full of food is too heavy.** The planner says 70 t would fill the six boxes in storage, or nearly 12 t a box. Our truck carries 4 t at a time, so heavy boxes must travel part full.

## Working

- **Digger, hours.** NASA gives 0.38 kg of robot for each kg dug in an hour. 66 / 0.38 = 174 kg an hour, so 2.7 t takes 15.5 hours. 174 × 4 W = 0.7 kW.
- **Digger, scaled rate.** 500 / 0.38 = 1,316 kg an hour. Over 15.5 hours that is 20 t. 1,316 × 4 W = 5.3 kW.
- **Digger, mass and load.** A RASSOR 2.0 drum is 437 mm across and 353 mm wide, and it has four. Ours has two drums, each 1.40 m wide and 0.83 m across, or 1.06 m with the scoops. That is 7.2 to 11.6 times the volume, so 470 to 770 kg of robot and 715 to 1,160 kg of soil. We use the low end.
- **Driving power.** NASA's study uses 0.15 × mass × gravity × speed on flat ground. Rover: 0.15 × 15,000 × 3.71 × 2.22 = 18.5 kW, plus 1.85 to run it. Truck: 0.15 × 7,000 × 3.71 × 1.4 = 5.5 kW, plus our guess of 0.5.
- **Range.** Rover: 200 kWh / 20.4 kW × 8 km/h = 78 km. Truck: 60 / 6 × 5 km/h = 50 km. Hills and soft sand make both shorter.
- **Rover, full charge.** 200 kWh / 3 kW = 67 hours. NASA's study says 64.
- **Robot, power.** 2.3 kWh in 8 hours is 0.29 kW, or 1.2 kW for four.
- **Robot, speed.** A comfortable walk changes with the square root of gravity: √0.38 = 0.62, and 0.62 × 1.39 m/s = 0.86.

## Model fixes, most useful first

Lengths come from the scripts and from an older phone build, so measure again in Blender before and after. Nothing here changes a design. Units are metres, and +y is the front.

1. **`digger.py`, `drum()`: two scoops on each ring, not three.** NASA's drum has two openings in each slice. Change `n, rows = 3, 4` to `2, 4`. Then change `turn` to `TAU / n * k / rows + .3`, so that the four rings stay evenly staggered, 45° apart. Without that, rings 1 and 3 line up. Four rings is right already, and so is the scoop height: 0.118 is 11% of the full 1.06 drum, the same as NASA's.
2. **`digger.py`, the first line.** It says 3.2 m between the drums. `OUT = 1.95` puts them 3.9 m apart, and the whole robot is 5.0 m long. Correct the text, not the model.
3. **`rover.py`, length: about 6.25 to 6.0.** The body itself is 5.83 and fine. These parts stick out:
   - Back, in `rover()`: the steps, `y = -3.0 - …` to `-2.86 - …`, and `Step frame` depth from .24 to .16, with the `Step` corners from ±.11 to ±.07 and the stripes from `y - .121` to `y - .081`. `Step side` from -2.98 to -2.84.
   - Back: the yellow step rails, `y = -3.14` to -3.00 and `-3.08` to -2.97.
   - Back, in `hatch()`: the red wheel, `y = .205` to .135, and shorten `Wheel hub` and `Spoke` to match.
   - Back: `Air bottle`, neck, valve and clamps, .03 forwards.
   - Front: headlights, `y = 3.015` to 2.965. Check that they still stand clear of the lamp housing at 2.995.
4. **`rover.py`, `roof()`, height: about 3.9 to 3.8.** Lower the camera from 3.835 to 3.725 and its mast by the same .11. Shorten the two whips at the back from .46 to .36. Check the top of the dish afterwards, and lower it to match.
5. **`truck.py`, length.** It is 6.2 with the tow hooks. The easy fix is the text in `catalog.ts`: "about 6.2 m long". Otherwise move `Bumper` from 3.06 to 2.93 and its stripes from 3.132 to 3.002, end the tow hooks at 3.0, and check that the bumper doesn't cut through the nose, which ends at 3.0.
6. **`robot.py`: no change of size.** Height is right at 1.73, and each hand has four fingers and a thumb. Tesla hasn't published limb lengths, so there is nothing to correct them against.

### Real differences we suggest keeping

These are choices of design, not mistakes.

- NASA's digging robots have two drums at each end, one on either side of a single arm. Ours has one wide drum between two arms.
- IPEx has no suspension. Ours has a rocking beam, which suits a larger robot.
- JAXA's rover unfolds a solar array when it parks. Ours has none. A folded one on the roof would be the most useful addition later, but it must stay under 3.8.

## Not found

- An official size, mass or running time for Tesla's newest robot.
- The full RASSOR 2.0 paper, so its battery, speed and outside size are missing.
- Any published time between faults.
- Any truck designed to carry cargo on Mars with a mass and load we could check.
