# How accurate are the Starship and the landing pad?

Checked on 29 December 2026. The numbers are in `src/game/specs/landing.ts`. "Guess" means that no source was found.

SpaceX's own pages came back empty or with errors when read by a script, so most Starship numbers are second-hand (Wikipedia, launch trackers, news). Nobody has published a finished Mars version, so its legs, cargo door and lift are unknown.

**In short:** the ship's height, width, engines and tile count are right, and so are the launch dates. The main faults are the front flaps, the leg spacing, a cargo floor that is probably too low, a steel plate in a pad that should be only Mars soil, an old fuel figure, and a 180-day flight that doesn't fit the launch date shown.

## Starship

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Version | Not said | Version 3 has flown since 22 May 2026. Flight 16 on 21 December 2026 was the first with both parts caught | [Launch list](https://en.wikipedia.org/wiki/List_of_Starship_launches) | Name it version 3 in notes |
| Height | 52.1 m, on 2.2 m legs | 52.1 m for version 3. One Wikipedia table says 61 m, but 124.4 m in total less a 72.3 m booster is 52.1 m. The 61 m belongs to a later, 142 m rocket | [Tracker](https://spacelaunchnow.app/vehicle/spacecraft/46/), [Wikipedia](https://en.wikipedia.org/wiki/SpaceX_Starship), [later rocket](https://universemagazine.com/en/bigger-heavier-more-powerful-elon-musk-reveals-details-about-the-new-starship-and-plans-to-conquer-mars/) | Right |
| Width | 9 m | 9 m | Same tracker | Right |
| Empty mass | Not in the plan | About 100 t (Musk, 2021), 85 t listed for version 2 with a weak source, about 210 t worked out for a ship with crew | [Wikipedia](https://en.wikipedia.org/wiki/SpaceX_Starship_(spacecraft)), [2024 study](https://elib.dlr.de/204394/1/Maiwald_et_al-2024-Scientific_Reports.pdf) | Uncertain. We use 100 t |
| Propellant | 1,200 t for a full ship (`supply.ts` SHIP_FUEL and a fact in `settings.ts`) | 1,600 t for version 3, 1,500 t for version 2. The 2024 study used SpaceX's older 1,200 t | [Wikipedia](https://en.wikipedia.org/wiki/SpaceX_Starship) | **Out of date** for a full ship |
| Cargo to Mars | 100 t (`settings.ts` payload) | SpaceX's goal is over 100 t. The study's most is 114 t in 2028–29, 179 t in 2033 and 170 t in 2035, using its nominal ship. Flights in 2026 carried about 34 to 44 t to space, partly estimated | [Guide report](https://www.universetoday.com/articles/want-to-buy-flights-on-starship-heres-the-new-spacex-payload-users-guide-no-prices-unfortunately), 2024 study, launch list | Fair as a goal, not yet shown |
| Most cargo allowed | 300 t (`growth.ts` MAX_PAYLOAD) | We found nothing that supports 300 t to Mars | – | Fine as a slider limit only |
| Engines | 3 small, 3 large | The same | [Wikipedia](https://en.wikipedia.org/wiki/SpaceX_Starship) | Right |
| Small engine bell | 1.3 m wide | 1.3 m | [Raptor](https://en.wikipedia.org/wiki/SpaceX_Raptor) | Right |
| Large engine bell | 2.3 m wide | No size found | – | Unchecked |
| Heat tiles | About 18,000 | About 18,000 | [Wikipedia](https://en.wikipedia.org/wiki/SpaceX_Starship_(spacecraft)) | Right |
| Front flaps | Opposite each other, 180° apart | About 140° apart since version 2, moved towards the side without tiles, and thinner | Same page | **Wrong, fix 1** |
| Docking parts | None | Four docking drogues and fuel connections on version 3 | [Report](https://tech.slashdot.org/story/26/05/15/0225226/) | Missing, fix 5 |
| Cargo space | Hold 5.5 m wide and 4.2 m high | 614 m³ listed for the ship, version not given | Wikipedia | Hold is only part of it. Fine |
| Cargo floor | 31.3 m above the ground | Not published. Our sum below gives about 34 m or more | – | Probably too low, fix 3 |
| Cargo door | 5.5 by 4.2 m, swings up | Today's ship only has a slot for satellites. No Mars door size found | – | Our own design |
| Legs | 6, feet on a 12.7 m circle | Early test ships had six. The Moon lander has legs, and one was drop-tested at full size. Musk said Mars-type ground needs a wider stance and legs that level themselves | [Inverse](https://inverse.com/innovation/spacex-starship-new-video-shows-spider-like-legs-that-will-land-on-mars), [Moon lander](https://www.nextbigfuture.com/2025/10/spacex-has-faster-safer-and-simpler-plan-for-returning-astronauts-to-the-moon.html) | Number is fair, spacing is poor: fix 2 |
| Legs on the first ships | Yes | A search summary of a 2025 Space.com story quotes SpaceX saying the first ones land on the skirt with no legs. We didn't open it, as that site refuses scripts | – | Not confirmed. Keep the legs |
| Lift | Open platform, 5.2 by 6.3 m, on four ropes | The Moon lander has a basket with a gate and a fold-down ramp that runs on upright rails | [NASA 2023](https://www.nasa.gov/image-article/nasa-astronauts-test-spacex-elevator-concept-for-artemis-lunar-lander), [NASA 2024](https://www.nasa.gov/directorates/esdmd/artemis-campaign-development-division/human-landing-system-program/nasa-astronauts-practice-next-giant-leap-for-artemis) | Our own design. Needs gates for people, fix 4 |
| Crew space | Windows only | Moon lander: over 600 m³ and two airlocks of about 13 m³ each, with the airlock below the cabin | [Moon lander](https://www.nextbigfuture.com/2025/10/spacex-has-faster-safer-and-simpler-plan-for-returning-astronauts-to-the-moon.html), NASA 2024 | Nothing shown for Mars |
| Footprint in the plan | 11 m circle, 8 m radius (`catalog.ts`) | Our own model's feet reach 15 m across | `starship.py`, `leg()` | `foot` should be 15 by 15 |

## Pad and blast

| What | We have | Sources say | Link | Verdict |
|---|---|---|---|---|
| Safe distance | 1,000 m (`checks.ts`) | NASA draws a 1,000 m radius round each landing spot. The plume study also says at least 1 km, plus a margin | [NASA sites](https://ntrs.nasa.gov/api/citations/20160002370/downloads/20160002370.pdf), [Plume study](https://arxiv.org/pdf/2104.06248) | Right |
| Why | "A landing can throw rocks that far" | 3 mm grains fly farthest, about 700 m at 43 m/s. Rocks up to about 7 cm are thrown, but less far. This is for a 40 t lander | Plume study | Change to "A landing can throw grit almost that far, and rocks part of the way" |
| Slope limit | 5° | Avoid 5° slopes and 30 cm hazards | NASA sites | Right |
| Size | 44 m of slabs, 60 m with the bank | Landing spot 100 m across, for landing accuracy of 100 m. The same slides hope for a few metres | NASA sites | Small, but fine with a very exact landing |
| Slab thickness | No thickness shown | 0.36 m for a 50 t lander on the Moon with 1 m feet | [Purdue study](https://ntrs.nasa.gov/api/citations/20250011152/downloads/Lunar%20Landing%20Pad_2025-12-06.pdf) | Use at least 0.36 m. A Starship probably needs more |
| Material | Slabs of fused soil | Pressed soil heated to 1,000–1,200 °C, by microwaves, laser or sunlight. Paving blocks and plastic binders are other ways | Purdue study, [UCF](https://www.ucf.edu/news/methods-for-building-lunar-landing-pads-may-involve-microwaving-moon-soil/) | Right idea, tested with Moon soil only |
| Middle | A bare steel plate, 6.3 m across | A 45 t Moon lander's exhaust may heat the surface to about 3,400 °C | Purdue study, table 2 | **Doesn't fit our own rule** that the pad is only Mars soil, fix 6. That heat would be too much for fused soil too, so the middle will wear and need repair |
| Bank | 2.6 m high | The plume study suggests a bank to block debris, but gives no height | Plume study | Our own design |

## Flight time and launch dates

All nine dates in `growth.ts` match tables 3 to 11 of [NASA's handbook](https://ntrs.nasa.gov/api/citations/20100037210/downloads/20100037210.pdf). They are the lowest-energy dates. Later dates are our own steps of 779.94 days and are marked as guesses, which is right.

| Leaves | Arrives | Days |
|---|---|---|
| 2 Dec 2028 | 16 Oct 2029 | 318 |
| 23 Feb 2031 | 9 Jan 2032 | 320 |
| 28 Apr 2033 | 27 Jan 2034 | 274 |
| 21 Apr 2035 | 3 Nov 2035 | 196 |
| 18 Jun 2037 | 19 Jul 2038 | 396 |
| 15 Jul 2039 | 9 Jul 2040 | 360 |
| 19 Oct 2041 | 31 Aug 2042 | 316 |
| 15 Nov 2043 | 16 Sep 2044 | 306 |
| 22 Jan 2046 | 18 Dec 2046 | 330 |

**The mismatch:** `settings.ts` has a 180-day flight, but the date we show goes with a flight of about 10 months. In the first window the 2024 study's fastest trip is 177 days, leaving on 27 January 2029. So keep 180 days, and either say "leaves around January 2029" for fast ships, or say that the date shown is for the slow, easy route. The study's fastest trips are 122 days in 2033 and 112 in 2035, which agrees with our note.

Search summaries of SpaceX's site say that Mars cargo flights start "no earlier than 2028", as in `growth.ts`. We could not open the page itself.

## What can go wrong when landing

- **A hole under the engines.** For a 40 t lander on bare ground: more than 2 m deep, falling in to about 11.6 m wide, which could tilt the ship. Our feet are centred on a 12.7 m circle and reach in to about 10.4 m, so they would partly stand on the loose edge. ([Plume study](https://arxiv.org/pdf/2104.06248))
- **Stones hitting the ship.** The hole turns the exhaust, and the stones in it, back up at the engines. (Same study)
- **Stones hitting the base.** Curiosity probably lost a wind sensor to gravel from its own landing. ([Planetary Society](https://www.planetary.org/articles/08211411-curiosity-sol-15-wheel-wiggle)) InSight's engines dug two pits. ([JPL](https://www.jpl.nasa.gov/images/pia23301-pits-under-insight-lander/))
- **Tipping over.** A 52 m ship is tall and thin, and there is no flat pad for the first one. ([Aerospace America](https://aerospaceamerica.aiaa.org/features/a-closer-look-at-spacexs-mars-plan/))
- **Worn heat tiles.** Oxygen made from Mars air during entry can eat into them. (Same article)

## Our own sums

- **Cargo floor.** 1,600 t split like version 2 is about 1,248 t of oxygen and 352 t of methane. At about 1.2 and 0.44 t per m³ (from memory, not looked up) that is about 1,840 m³, or 29 m of a 9 m tube. Above an engine bay that ends 5.2 m up, the tanks reach about 34 m, before counting domes.
- **Leg spacing.** The support is narrowest halfway across the widest gap: 6.35 × cos(gap ÷ 2). Now the widest gap is 90°, which gives 4.5 m. With fix 2 it is 78° and 4.9 m.
- **Slab.** 44 m wide and 0.36 m thick is 547 m³. At 2 t per m³ and about 1.1 MJ per kg to heat it, that is 335 MWh: about 350 days of one 40 kW reactor, with no losses.

## Fixes for the 3D models, most important first

Heights are the model's own, with the ground at 0. The belly faces −Y, and the door and lift face +Y (90°).

1. **Front flaps** (`starship.py`, `starship()`, second `flap(...)` in the loop). Turn each one 20° round the ship's axis towards +Y, so that they are 140° apart (at 20° and 160°). Keep the outline. Make them thinner: `thick` from 0.24 to about 0.18 (guess). Turn the hinge cover with the flap. Then check the pods at 12° and 168° (height `STRAIGHT + 1.0`), which will need to move to about 40° and 140°.
2. **Leg spacing** (`starship.py`, last line of `starship()`). From 28, 54, 126, 152, 225, 315° to **54, 126, 204, 248, 292, 336°**. Still six, clear of the lift and, by our sum, about 0.1 m clear of the rear flap hinges (don't go closer to 0° or 180°). This is our judgement about tipping, not a sourced error. Optional: feet out from 6.35 to 7.5 m (guess), which puts them fully outside the 11.6 m hole. Then `foot` in `catalog.ts` becomes 17.3 m and `radius` about 9.
3. **Cargo floor** (`starship.py`, `doorway()` and the same `lo, hi` in `skin()`). Raise the hold by 3 m: `lo = STRAIGHT − 6.5` (34.3 m) and `hi = STRAIGHT − 2.3` (38.5 m). Door size stays. Move the three flat aerials (now at `STRAIGHT − 3.4`) and check the vents at 60° and 120°, the "RESCUE" and "NO STEP" signs and the arm stays, which end 2.4 m above `hi`. Any code that moves the lift needs the new height. This rests on our own sum, so do it after 1 and 2.
4. **Lift gates** (`lift.py`, `lift()`). Both short ends are open. Add a 1.1 m high double gate at each end (`y0` and `y1`), two leaves of 2.5 m, yellow like the rails, shown shut at `y0` and folded back at `y1`. Make the outer ramp (1.7 m long) hinge at `y1`, so that it can fold up on the way.
5. **Docking parts** (`starship.py`, `fittings()`). Add four round docking sockets on the bare side, as on version 3. Size and place are guesses: 0.5 m across, 0.15 m deep, at 28° and 152°, at heights 16 m and 27 m. That misses the pipe covers at 41° and 139° and the vents near 25° and 155°.
6. **Pad middle** (`pad.py`, "Centre plate" and its 24 bolts). Remove the bolts and swap `iron()` for the darkest fused-soil look (`tone[2]`). Keep the 3.16 m radius and height.
7. **Pad joints** (`pad.py`, `slab()`). `gap` from 0.035 to 0.005 m, so joints are 1 cm rather than 7 cm: hot gas in an open joint could lift a slab (our judgement). Show 0.36 m thick slabs at the outer edge: a line round "Slab side" at `TOP − 0.36`.
8. **Leave as they are:** height, width, rings, tiles, engines, catch pins, rear flaps, pad size, bank and `cargo.py`. The cargo box (2.6 × 4.2 × 2.4 m) fits the door and the lift.

## Changes for files we don't own

- `src/plan/catalog.ts`: Starship `foot` to 15 by 15.
- `src/plan/checks.ts`: the words for the 1 km rule, as above. The distance is right.
- `src/plan/supply.ts` SHIP_FUEL and the fact in `settings.ts`: a full version 3 ship holds 1,600 t, not 1,200 t. This makes flying home a third harder in the plan, so the lead should decide. Or keep 1,200 t and call it the amount in the 2024 study, not a full ship.
- `src/plan/settings.ts` and the launch date text: the flight time mismatch above.
