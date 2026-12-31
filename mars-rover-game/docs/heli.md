# Scout helicopter

Our own design. The idea of six rotors on arms comes from published studies for a bigger helicopter after Ingenuity.
**S** = from a source, **E** = our estimate or worked out from other numbers.

| What | Value | | Where from |
|---|---|---|---|
| Mass | 31 kg | S | six-rotor study, 31 kg [1] |
| Most it carries | 5 kg | S | same study [1] |
| Rotors | 6, radius 0.64 m | S | study [2]; four blades each is our choice (E) |
| Hover time in the study, with 5 kg | 10 min [1], another paper says 6.5 min [3] | S | the papers differ |
| Range in the study | 5 km [1], another paper says 13.3 km [3] | S | the papers differ |
| Air density | 0.017 kg/m3 | E | about 1 % of Earth's (S) [4]. It changes with season and hour |
| Speed of sound | 233 m/s | E | worked out for carbon dioxide at about -50 C |
| Fastest blade tip | 0.80 of the speed of sound, 2,780 rpm | E | higher than that the drag grows fast. Ingenuity turned at about 2,400 rpm (S) [4] |
| Lift of the blades | 0.034 x air x disc x tip speed squared in hover, less while it climbs | E | set so that it hovers at 2,390 rpm |
| Battery that can be used | 0.9 kWh | E | gives about 9 to 12 minutes, in line with the 10 minutes above |
| Motors and blades | 85 % motors, induced power x 1.3, blade drag 0.0015 | E | common values for small rotors |
| Ground effect | near-ground formula with one disc of radius 1.57 m | E | same area as the six rotors |
| Solar panel | 0.85 m2, 28 %, sun 590 W/m2, 70 % through dust | E | about 80 W at noon, less 15 W for the computer |
| Lean, speed | 20 degrees, 20 m/s | E | limits we set for the computer; no source found for the study's speed |
| Climb, sink | 3 and 2 m/s | E | the thin air leaves little more with a load |
| Legs | give 12 cm, fold when they land harder than 2.5 m/s | E | |

Ingenuity for comparison: 1.8 kg, rotors 1.2 m across, about 350 W in flight (S) [4].

[1] https://ntrs.nasa.gov/citations/20200002139 and https://rotorcraft.arc.nasa.gov/Publications/files/MarsHeliCapabilities_Final_Update.pdf
[2] https://ntrs.nasa.gov/citations/20205008552
[3] https://arxiv.org/pdf/2203.03704.pdf
[4] https://www.jpl.nasa.gov/news/press_kits/ingenuity/landing/quick_facts/ and https://www.jpl.nasa.gov/news/press_kits/ingenuity/landing/mission/spacecraft

The numbers were read from search summaries of these pages, not from the full papers. Which paper of [1] and [2] holds which number still needs a check.

## How it flies

Each rotor has its own speed, lift, turning force and power. A small computer wants a lean, a turn and a climb, and shares them over the six rotors. A rotor needs 0.12 s to follow. Staying upright goes before height when the rotors reach their limit.

- There is almost no drag, so it glides on when W is let go. Space leans it back; from top speed it needs about 150 m or more.
- Flying forwards costs less power than hovering.
- Over 2 m/s a radar looks ahead and climbs over rising ground. A steep wall is still too much for it.
- At 3 % battery it lands by itself.
- A full charge takes three to four days of sun. The ] key skips half an hour and also charges it, only while it stands.

## Making it again

`blender --background --factory-startup --python-exit-code 1 --python tools/heli.py` writes `heli/heli.bin`.
Test: `godot --headless --fixed-fps 120 --path . --script test/heli.gd`. Pictures: the same script with a window and `-- <folder>`.
