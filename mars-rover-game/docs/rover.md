# How the rover drives

All numbers are at the top of `scripts/rover.gd`. **S** means a source, **E** means our own estimate, to be tuned by driving.

| What | Value | Kind |
|---|---|---|
| Gravity | 3.71 m/s² | S |
| Mass, loaded | 15 t | S, NASA pressurised rover studies, as in the web game |
| Top speed | 15 km/h | S, Toyota and JAXA crewed rover |
| Slope it is made for | 20° | S, the same |
| Bumps it is made for, wheel travel | 30 cm | S, the same |
| Battery | 200 kWh | as in the web game |
| Life support and computers | 1.85 kW | as in the web game |
| Grip, and grip once a wheel slips | 0.65 and 0.55 | E |
| Soil holding a rolling wheel back | 0.10 of the weight | E, gives about 20 kW at 8 km/h |
| Most motor power, most torque at a wheel | 70 kW, 4,300 N m | E, enough for a slow 20° climb |
| Springs and dampers | 40 kN/m, 9 to 14 kN s/m | E |
| Middle of the weight | 1.45 m up | E |

Each wheel is worked out on its own, 120 times a second: where the ground touches the wheel, how far the spring is pushed in,
what the motor and brake do, and how the soil holds the tread until it slips.

Not there yet: loose sand and sinking, motor heat, cold, dust on the solar panels, storms, damage.

## The ground

2 × 2 km at PM-1 (35.2° N, 164° E), one of SpaceX's candidate landing sites. Heights are measured about every metre from orbit
(HiRISE stereo pair ESP_059507_2155 and ESP_058795_2155), and the photo has a dot every 25 cm (NASA/JPL/University of Arizona).
Nothing is made up, so rocks and ripples smaller than about a metre are missing, and the ground looks soft close up.
`tools/ground.py` makes the files in `ground/`.
