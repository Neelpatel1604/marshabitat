# The digger

It follows NASA's RASSOR: two hollow drums that turn against each other. On Mars a 500 kg machine weighs as little as 190 kg does on Earth, so it has little grip. When both drums bite, their pushes cancel. When only one bites, the machine gets pushed along.

Its parts come from the planner's own model, `models/objects/digger.py`. `tools/digger.py` splits it into the body, two rocking beams, two pairs of arms, two drums and a wheel.

## Keys

| Key | What it does |
|---|---|
| W S, A D | Drive, turn (also on the spot) |
| Z, X | Drums down, up |
| F or click | Dig on or off |
| G | Empty the drums on or off: a heap in the work area, or a truck under the drum |
| E | Charge, within 9 m of the crew rover |

## Numbers

S is a source, E is our estimate.

| What | Value | | Where from |
|---|---|---|---|
| Speed while digging | 0.3 m/s | S | NASA's IPEx |
| Speed on the way | 1.0 m/s | E | Faster, so that driving isn't dull |
| Mass, empty | 500 kg | E | Scaled from RASSOR 2.0, 66 kg |
| Load | 700 kg, 350 in each drum | E | Scaled from the 25 kg in each RASSOR drum |
| Energy to dig | 4 Wh for each kg | S | RASSOR 2.0: 4 W for each kg an hour |
| Battery | 16 kWh | E | Our choice, as in the planner |
| Loose soil | 1,500 kg/m3 | E | |
| Digging rate | up to 10 kg/s for each drum | E | **Not real.** About 1,300 kg an hour is our estimate for this size. The game is about 50 times faster |
| Push of the soil on one drum | about 1,100 N | E | Not measured |
| Drag of a drum in soil | 500 N for each m/s | E | Not measured |
| Springs, motors, brakes | see `scripts/digger.gd` | E | |

The battery pays the real energy for each kg, so a full load costs about 2.8 kWh. Because digging is sped up, the power on the display (up to about 3 kW for the drums) is much lower than what the battery loses.

## Simplified

- Springs at each wheel stand in for the rocking beams. The beams still move in the picture.
- Both pairs of arms move together.
- Soil that is dug and soil that is dumped have the same density, so a heap fills its trench exactly.
- The drums only touch soil. They pass through other machines and rocks.
- The arms can't lift a drum clear of the truck's side: about 0.7 m is missing in our test. The soil goes in, but the drum passes through the side. A ramp, or a truck with a lower bed, would fix that honestly.

## Test

`godot --headless --fixed-fps 120 --path . --script test/digger.gd`

With a window and a folder it takes pictures: `godot --path . --script test/digger.gd -- <folder>`
