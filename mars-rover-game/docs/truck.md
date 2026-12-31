# The truck

An open truck with nobody on board. It hauls loose soil and tips it out at the back. `scripts/truck.gd` drives it, `tools/truck.py` makes `truck/truck.bin` from the planner's model, and `test/truck.gd` measures it.

The planner's truck has a flat deck for cargo boxes. Here that deck is replaced by a tub with a gate, two lifting rams, a hinge and a pump. Everything else is the planner's model.

## Keys

| Key | What it does |
|---|---|
| W S, A D, Space | Drive, steer, brake |
| G, F or click | Tip the bed up, or put it down |
| 1, 2 | Normal steering, crab. It can't turn on the spot: the wheel arches allow 20 degrees |
| T, L, R | Driving help, lamps, put it upright |

## Numbers

| What | Value | From |
|---|---|---|
| Mass, load | 3 t, 4 t | Planner, both are estimates there |
| Top speed | 1.4 m/s, 0.5 with the bed up | Planner, estimate |
| Battery | 60 kWh | Planner |
| Power on flat ground, full | 5.7 kW measured in the game | Planner says 6 |
| Loose soil | 1,500 kg/m³ | Estimate, the same as the digger |
| Bed | 2.4 to 2.8 m wide, 4.5 m long, 0.5 m deep | Our design |
| Bed tips | to 45 degrees at 6 degrees a second | Estimate |
| Soil starts to slide | at 29 degrees | Estimate |
| Brakes, motors, springs, how the weight resists turning | see `_init` | Estimates |

A full load only reaches about half way up the sides: 4 t of soil is 2.7 m³, and the bed holds more.

## How the soil works

- `take_soil(kg, at)` takes soil that falls at a place in the world. It gives back how many kg went in: 0 beside the bed, with the bed up, or when it is full.
- The soil lies on a grid of 14 by 26 squares and slides until no side is too steep. The load's weight sits where the soil lies, so an uneven load leans the truck.
- What slides out falls for a moment, then goes on the ground with `change()` and `settle()`. The mass stays the same.
- Outside the work area the ground can't change. The soil is lost there, and the display says so.
- The bed won't go up when the truck leans more than 8 degrees to a side.
- If the heap reaches the bed, the soil stops until you drive forward.
- The bed is hollow for the physics too, so a box thrown in stays there while it drives, and slides out when it tips.

## Left out

- It can't load itself. A truck has no scoop, so the digger has to fill it.
- Weight that shifts when soil slides on a slope is not worked out while driving.
