class_name Rover extends Wheeled
## The crew rover. Wheel order: front left, front right, middle left, middle right, rear left, rear right.
## Where the numbers come from: S = a source (see docs/rover.md), E = our estimate.

const HALF := deg_to_rad(18.0)
var model: RoverModel

func _init(seen := true) -> void:
	title = "Crew rover"
	mass_empty = 15000.0        # S  loaded crew rover
	top = 4.2                   # S  15 km/h
	radius = 0.87; width = 0.72
	battery = 200.0             # the same as in the web game
	motors = 70000.0            # E
	torque = 4300.0             # E  enough for a 20 degree climb
	stopper = 5500.0            # E
	standing = 1850.0           # life support and computers, the same as in the web game
	roll = 0.10                 # E  gives about 20 kW at 8 km/h
	spring = 40000.0; damp_in = 9000.0; damp_out = 14000.0      # E
	reach = 0.30                # S  bumps up to 30 cm
	bump_stop = 500000.0; shear = 150000.0; spin_mass = 120.0   # E
	tightest = 6.5              # tighter, the wheel guards would hit the body
	crab = HALF
	middle_at = Vector3(0, 1.45, 0)     # E  battery and frame are low, the cabin is high
	hubs = [Vector3(-2.2, 0.87, -2), Vector3(2.2, 0.87, -2), Vector3(-2.2, 0.87, 0), Vector3(2.2, 0.87, 0), Vector3(-2.2, 0.87, 2), Vector3(2.2, 0.87, 2)]
	pivot = 1.70
	keys = [["W  S", "Drive, reverse"], ["A  D", "Steer"], ["Space", "Brake"], ["1  2  3", "Steering: normal, crab, turn on the spot"], ["T", "Driving help on or off"], ["R", "Put the rover upright"]]
	build([[Vector3(0, 2.45, 0), Vector3(3.0, 2.0, 5.7)], [Vector3(0, 1.05, 0), Vector3(1.4, 0.4, 5.0)], [Vector3(-2.2, 1.45, 0), Vector3(0.7, 0.8, 5.0)], [Vector3(2.2, 1.45, 0), Vector3(0.7, 0.8, 5.0)]],
		Vector3(56000, 68000, 34000))   # E  pitch, yaw, roll
	if seen:
		model = RoverModel.new(); model.top_level = true; add_child(model)
		views = [["Cabin", Transform3D(Basis(), model.cabin_eye), 72.0, true], ["Wheel", Transform3D(Basis(), Vector3(-4.6, 2.1, -4.6)).looking_at(Vector3(-1.9, 0.9, -0.6)), 55.0, false]]

func pose(t: Transform3D, up: PackedFloat32Array, st: PackedFloat32Array, sp: PackedFloat32Array) -> void:
	model.global_transform = t; model.pose(up, st, sp)

func lights(on: bool) -> void:
	lamps = on; model.lights(on)
