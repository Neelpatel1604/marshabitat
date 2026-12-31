# The robot

A humanoid robot, 1.73 m tall. `scripts/robot.gd` moves it, `tools/robot.py` splits the planner's model into limbs.

| What | Value | Where from |
|---|---|---|
| Mass | 63 kg | Source: 73 kg in 2022, and 10 kg less for the 2023 version |
| Battery | 2.3 kWh | Source |
| Load | 9 kg | Source, a goal of its maker |
| Walking | 1.2 m/s at most | Worked out: a walk leaves the ground when speed squared is more than half of gravity times leg length |
| Running | 3.2 m/s, two thirds of the time in the air | Our estimate |
| Jump | 1.4 m high, 5 m far from a run | Our estimate. The same push gives about 50 cm on Earth |
| Grip of the soles | 0.6 | Our estimate for firm soil |
| Landing too hard | 4.8 m/s | Our estimate |
| Power | 150 W standing, about 370 W walking | Our estimate |

Balance is not simulated. The feet are planted, the hips follow, and the push on the ground is limited by grip.
When it falls, each limb is a loose body with joints until it gets up.

Tests: `test/robot.gd` measures, `test/robot_shots.gd` plays with the keys and saves pictures.
