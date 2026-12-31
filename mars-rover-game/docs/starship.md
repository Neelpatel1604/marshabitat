# The Starship

You fly the last 40 seconds of a landing, by hand or with the landing computer. `scripts/starship.gd` flies it, `tools/starship.py` splits the planner's model.

| What | Value | Where from |
|---|---|---|
| Empty mass | 100 t | Source: said in 2021. Nothing newer is published |
| Cargo | 100 t | Source: a goal |
| Fuel kept for landing | 90 t | Our estimate |
| Engine push | 2.75 MN each, three used | Source: the 280 t goal for Raptor 3 ([SlashGear](https://www.slashgear.com/1658725/space-x-raptor-3-engine-details-everything-we-know)). It has flown at about 250 t ([Wikipedia](https://en.wikipedia.org/wiki/SpaceX_Raptor)) |
| Lowest engine power | 40% | Source: [Wikiwand](https://www.wikiwand.com/en/Raptor_rocket_engine) |
| Fuel use | 800 kg/s for each engine | Worked out from 2.75 MN and 350 s. One source lists 650 kg/s for the engine family |
| Air | 0.017 kg/m3 | Typical for low ground on Mars |
| Start | 6.2 km up, 4.4 km away, 430 m/s | Our estimate |
| Legs hold | up to 5 m/s | Our estimate. No Mars legs have been shown |
| Turning speed, flaps, thrusters | | Our estimate |

One engine at its lowest still pushes harder than the ship weighs once fuel is burnt, so it can't hover. The computer
plans one curve to 45 m above the mark and then brakes evenly to the ground.

The landing place is more than 1 km from the other machines, because a landing throws grit up to about 700 m.
The hole that the engines would blow in the ground is not shown yet.

Tests: `test/starship.gd` measures, `test/starship_shots.gd` saves pictures of a landing.
