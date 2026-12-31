# Mars Rover

A test drive of a six-wheel crew rover on measured Mars ground, in Mars gravity. Made with Godot 4.8 for Windows.

- Play: open `build/MarsRover.exe`, or run `godot --path .`
- Drive W/S, steer A/D, brake Space, steering kinds 1 2 3, camera C, all keys H. A gamepad works too.
- Check the driving: `godot --headless --fixed-fps 120 --path . --script test/drive.gd`
- Make pictures: `godot --path . --script test/shots.gd -- <folder>`
- How it drives and where the numbers come from: `docs/rover.md`

The rover model comes from the Mars base planner (`../mars-habitat-simulator/models`), split up by `tools/rover.py`.
