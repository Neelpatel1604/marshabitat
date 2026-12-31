class_name Digger extends Wheeled
## The digging robot, after NASA's RASSOR: two hollow drums that turn against each other, so that a light machine is not
## pushed along while it digs. Four wheels on rocking beams. It turns by driving its two sides differently.
## Where the numbers come from: S = a source, E = our estimate. See docs/digger.md.

const CUT := 0.50               # m from the middle of a drum to where the scoops bite
const FULL := 350.0             # E  kg in one drum, scaled from NASA's 25 kg drums
const SOIL := 1500.0            # E  kg in a cubic metre of loose soil
const PER_KG := 14400.0         # S  J to dig one kg: RASSOR 2.0 uses 4 W for each kg an hour
const RATE := 10.0              # E  kg/s for each drum, much faster than the study so that it's fun
const POUR := 25.0              # E  kg/s for each drum
const PUSH := 1100.0            # E  N that the soil pushes back on one drum that bites fully
const DRAG := 500.0              # E  N for each m/s that a drum is pulled through soil
const LOW := deg_to_rad(-30.0)
const HIGH := deg_to_rad(75.0)          # as far as the drum still reaches over a truck's side
const DIG_SPEED := 0.30         # S  NASA's IPEx, m/s
const ROAD_SPEED := 1.0         # E

var world: Node
var loads := PackedFloat32Array([0, 0])         # kg in the front and rear drum
var dug_today := 0.0                            # kg
var poured := 0.0                               # kg put down on the ground
var given := 0.0                                # kg put into a truck
var digging := false
var pouring := false
var arms := 0.0                                 # rad, 0 is the resting place just above the ground
var deep := PackedFloat32Array([0, 0])          # how far each drum is in the ground, m
var _roll := PackedFloat32Array([0, 0])         # how far each drum has turned
var _going := PackedFloat32Array([0, 0])        # how fast, rad/s, digging is positive
var _raise := 0.0                               # what the player asks of the arms
var _skid := 0.0
var _bite := PackedFloat32Array([0, 0])
var _work := 0.0                                # W for the drums
var _tick := 0
var _blocked := false
var _to_truck := false
var _charging := false
var _parts: Parts
var _nodes := {}
var _wheels: Array[Node3D] = []
var _lights: Array[SpotLight3D] = []

func _init(seen := true) -> void:
	title = "Digger"
	gap = 8.5; aim = 1.2
	mass_empty = 500.0              # E  scaled from NASA's 66 kg robot
	top = ROAD_SPEED; slow = 0.8
	radius = 0.52; width = 0.33
	battery = 16.0                  # the same as in the web game
	motors = 3000.0; torque = 260.0; stopper = 350.0        # E
	standing = 200.0                # E
	spring = 10000.0; damp_in = 900.0; damp_out = 1300.0    # E  stands in for the rocking beams
	reach = 0.16; bump_stop = 60000.0; shear = 30000.0; spin_mass = 6.0
	middle_at = Vector3(0, 0.85, 0)
	hubs = [Vector3(-0.905, 0.52, -0.6), Vector3(0.905, 0.52, -0.6), Vector3(-0.905, 0.52, 0.6), Vector3(0.905, 0.52, 0.6)]
	steers = [false, false, false, false]
	modes = []
	per_km = 0.2
	keys = [["W  S", "Drive, reverse"], ["A  D", "Turn, also on the spot"], ["Space", "Brake"], ["Z  X", "Drums down, up"], ["F, click", "Dig on or off"], ["G", "Empty the drums on or off"],
		["E", "Charge, next to the crew rover"], ["R", "Put it upright"]]
	build([[Vector3(0, 1.05, 0), Vector3(1.2, 0.5, 1.9)], [Vector3(0, 1.45, 0), Vector3(1.0, 0.3, 1.6)]], _turning())
	if seen: _draw_parts()

func _turning() -> Vector3:
	var far := (loads[0] + loads[1]) * 1.95 * 1.95      # the loads sit far out, so a full digger is slow to turn
	return Vector3(900 + far, 950 + far, 200 + (loads[0] + loads[1]) * 0.2)

func drive(go: float, side: float, stop: float, look: float, fast: bool) -> void:
	mode = Mode.SPIN if absf(go) < 0.05 and absf(side) > 0.05 and absf(speed) < 0.4 else Mode.NORMAL
	super.drive(go, side, stop, look, fast)
	_skid = side if mode == Mode.NORMAL else 0.0
	raise(float(Input.is_physical_key_pressed(KEY_X)) - float(Input.is_physical_key_pressed(KEY_Z)))

## up: -1 lowers both drums, 1 raises them.
func raise(up: float) -> void: _raise = up

func press(key: int) -> String:
	match key:
		KEY_F:
			digging = not digging; pouring = false
			if digging and arms > 0.0: return "Hold Z to lower the drums into the ground"
			return ""
		KEY_G:
			pouring = not pouring; digging = false
			if pouring and loads[0] + loads[1] < 1.0: pouring = false; return "The drums are empty"
			return ""
		KEY_E:
			_charging = _rover() != null and charge < 0.98
			return ""
		KEY_1, KEY_2, KEY_3: return ""
	return super.press(key)

## Where the middle of a drum is on the machine. end: 0 front, 1 rear.
func _drum(end: int) -> Vector3:
	var s := -1.0 if end == 0 else 1.0
	return Vector3(0, 1.18, s * 0.92) + Vector3(0, -0.46, s * 1.03).rotated(Vector3.RIGHT, -s * arms)

func _integrate_forces(s: PhysicsDirectBodyState3D) -> void:
	if ground == null: return
	var dt := s.step
	top = DIG_SPEED if digging and maxf(deep[0], deep[1]) > 0.0 else ROAD_SPEED
	if absf(_skid) > 0.05 and charge > 0.0:             # one side pulls, the other holds back
		var ease := clampf(1.0 - absf(s.angular_velocity.dot(s.transform.basis.y)) / 0.6, 0.0, 1.0)
		for i in count: turn[i] -= _skid * signf(hubs[i].x) * torque * 0.9 * ease / spin_mass * dt
	super._integrate_forces(s)
	arms = clampf(arms + _raise * dt * 0.35, LOW, HIGH)
	_tick += 1
	var step := _tick % 4 == 0                          # soil moves 30 times a second
	var t := s.transform; _work = 0.0; var out := false
	if step: _blocked = false; _to_truck = false
	for e in 2:
		var at := t * _drum(e)
		var level: float = maxf(ground.height(at.x, at.z), maxf(ground.height(at.x + t.basis.x.x * 0.45, at.z + t.basis.x.z * 0.45), ground.height(at.x - t.basis.x.x * 0.45, at.z - t.basis.x.z * 0.45)))
		deep[e] = level - (at.y - CUT)
		var inside: bool = ground.in_site(at.x, at.z)
		var bites := digging and inside and loads[e] < FULL and charge > 0.0
		var goal := 0.0
		if digging: goal = 2.2 if loads[e] < FULL else 0.0
		elif pouring and loads[e] > 0.0: goal = -2.6
		_going[e] = move_toward(_going[e], goal, dt * 4.0)
		_roll[e] = fposmod(_roll[e] + _going[e] * dt, TAU)
		var bite := clampf(deep[e] / 0.10, 0.0, 1.0) if bites else 0.0
		_bite[e] = bite
		if deep[e] > 0.0:
			# The ground holds the drum up. Teeth that turn sink in more easily. A light machine lifts itself if you push harder.
			var down := s.linear_velocity.y + s.angular_velocity.cross(at - t * center_of_mass).y
			var up := (2500.0 if bites else 14000.0) * minf(deep[e], 0.4) - (900.0 if down < 0.0 else 250.0) * down
			s.apply_force(Vector3.UP * clampf(up, 0.0, mass * G), at - Vector3(0, CUT, 0) - t.origin)
		if bite > 0.0:
			# The scoops pull soil towards the machine, so the soil pushes this end outwards. The other drum pushes the other way.
			var way := t.basis.z * (-1.0 if e == 0 else 1.0)
			# It fades as the machine moves along with the scoops, and the soil also drags on a drum that is pulled through it.
			way = way.slide(Vector3.UP).normalized()
			var along := s.linear_velocity.dot(way); var pace := maxf(absf(_going[e]) * CUT, 0.1)
			var push := PUSH * (0.85 + 0.3 * absf(sin(_roll[e] * 4.0))) * clampf(1.0 - along / pace, 0.0, 1.5) - DRAG * along
			s.apply_force(way * push * bite, at - Vector3(0, CUT, 0) - t.origin)
			_work += 1500.0 * bite
			if step: _dig(e, at, t.basis.x, bite, dt * 4.0)
		if pouring and loads[e] > 0.0 and step: _pour(e, at, t.basis.x, inside, dt * 4.0)
		if digging and not inside and deep[e] > -0.1: out = true
	_outside = out
	power += _work + absf(_raise) * 300.0
	charge = clampf(charge - (_work + absf(_raise) * 300.0) * dt / 3.6e6 / battery, 0.0, 1.0)
	if pouring and loads[0] + loads[1] <= 0.0: pouring = false
	if step:
		carry(loads[0] + loads[1]); inertia = _turning()
		if _charging:
			var r := _rover()
			if r == null or charge >= 0.999: _charging = false
			else: charge = minf(charge + dt * 4.0 * 0.05, 1.0); r.charge = maxf(r.charge - dt * 4.0 * 0.05 * battery / r.battery, 0.0)

var _outside := false

func _dig(e: int, at: Vector3, right: Vector3, bite: float, dt: float) -> void:
	var by := -RATE * bite * dt / SOIL / 3.0 / 0.212           # 0.212: the volume of a spot 45 cm wide and 1 m high
	var cubic := 0.0
	for x: float in [-0.46, 0.0, 0.46]: cubic += ground.change(at.x + right.x * x, at.z + right.z * x, 0.45, by, 2.0)
	var kg := cubic * SOIL
	loads[e] += kg; dug_today += kg
	charge = maxf(charge - kg * PER_KG / 3.6e6 / battery, 0.0)
	if _tick % 24 == 0: ground.settle(at.x, at.z, 1.3)
	if dust: dust.kick(4 + e, Vector3(at.x, at.y - CUT + deep[e], at.z), Vector3.UP * 0.9 + global_basis.z * (-0.5 if e == 0 else 0.5), 0.35 * bite)

func _pour(e: int, at: Vector3, right: Vector3, inside: bool, dt: float) -> void:
	var kg := minf(POUR * dt, loads[e])
	if world:
		for m: Node in world.machines:
			if m == self or not m.has_method("take_soil"): continue
			var took: float = m.take_soil(kg, at)
			if took > 0.0: loads[e] -= took; given += took; _to_truck = true; return
	if not inside: _blocked = true; return
	if deep[e] > 0.02: _blocked = true; return                 # the heap has reached the drum
	var by := kg / SOIL / 3.0 / 0.212; var cubic := 0.0
	for x: float in [-0.46, 0.0, 0.46]: cubic += ground.change(at.x + right.x * x, at.z + right.z * x, 0.45, by, 2.0)
	var put := cubic * SOIL
	poured += put; loads[e] = maxf(loads[e] - put, 0.0)
	if _tick % 12 == 0: ground.settle(at.x, at.z, 1.8)
	if dust: dust.kick(4 + e, at - Vector3(0, CUT, 0), Vector3.DOWN * 0.3, 0.5)

func _rover() -> Node:
	if world == null or linear_velocity.length() > 0.2: return null
	for m: Node in world.machines:
		if m is Rover and m.global_position.distance_to(global_position) < 9.0: return m
	return null

func keep(dt: float) -> void:
	super.keep(dt)
	_to.arms = arms; _to.roll = _roll.duplicate()
	if not _from.has("arms"): _from.arms = arms; _from.roll = _roll.duplicate()
	hint = ""
	if _charging: hint = "Charging from the crew rover"
	elif charge < 0.6 and _rover() != null: hint = "E: charge from the crew rover"
	elif _to_truck: hint = "Filling the truck"
	elif digging and maxf(deep[0], deep[1]) <= 0.0: hint = "Hold Z to lower the drums"
	elif loads[0] + loads[1] > FULL * 1.9 and not pouring: hint = "G: empty the drums here, or over a truck"

func warning() -> String:
	if pouring and _blocked: return "Raise the drums (X), the heap is in the way" if ground.in_site(global_position.x, global_position.z) else "Outside the work area"
	if _outside: return "Outside the work area"
	if digging and loads[0] >= FULL and loads[1] >= FULL: return "Drums are full"
	if digging and absf(_bite[0] - _bite[1]) > 0.6: return "Only one drum bites, so it gets pushed"
	return super.warning()

func state() -> Dictionary:
	var s := super.state()
	s.mode = "Side by side"
	var all := loads[0] + loads[1]
	s.job = [["In the drums", "%d of %d kg" % [roundi(all), roundi(FULL * 2)], all / FULL / 2], ["Drums", "digging" if digging else "emptying" if pouring else "stopped", -1.0],
		["Depth", "%d cm" % roundi(maxf(maxf(deep[0], deep[1]), 0.0) * 100), -1.0], ["Dug today", "%.2f t" % (dug_today / 1000.0), -1.0]]
	return s

func noise() -> Array:
	var n := super.noise()
	var busy := maxf(absf(_going[0]), absf(_going[1])) / 2.6
	return [maxf(clampf(n[0], 0, 1), busy * (0.35 + 0.4 * maxf(_bite[0], _bite[1]))), maxf(n[1], busy * 30.0), maxf(n[2], 0.6 * maxf(_bite[0], _bite[1]))]

# ------------------------------------------------------------ Looks
func _draw_parts() -> void:
	_parts = Parts.new("res://digger/digger.bin")
	for part: String in _parts.head.groups:
		for i in (4 if part == "wheel" else 1):
			var node := MeshInstance3D.new(); node.mesh = _parts.meshes[part]; node.top_level = true; add_child(node)
			if part == "wheel": _wheels.append(node)
			else: _nodes[part] = node
	for z: float in [-1.0, 1.0]:
		for x: float in [-0.32, 0.32]:
			var l := SpotLight3D.new()
			l.position = Vector3(x, 1.06, z); l.rotation = Vector3(deg_to_rad(-12), 0.0 if z < 0 else PI, 0)
			l.spot_range = 28.0; l.spot_angle = 38.0; l.light_energy = 6.0; l.light_color = Color(1.0, 0.93, 0.82)
			l.shadow_enabled = x > 0.0; l.visible = false
			add_child(l); _lights.append(l)
	views = [["Mast", Transform3D(Basis(Vector3.RIGHT, -0.35), Vector3(0.30, 2.12, -0.66)), 74.0, false], ["Front drum", Transform3D(Basis(), Vector3(2.6, 1.25, -3.1)).looking_at(Vector3(0.2, 0.35, -1.8)), 55.0, false]]

func lights(on: bool) -> void:
	lamps = on; _parts.set_all("lamps", 1.0 if on else 0.0)
	for l in _lights: l.visible = on

func show_at(k: float) -> void:
	_angle = lerpf(_from.arms, _to.arms, k)
	for e in 2: _spun[e] = lerp_angle(_from.roll[e], _to.roll[e], k)
	super.show_at(k)

var _angle := 0.0
var _spun := PackedFloat32Array([0, 0])

func pose(t: Transform3D, up: PackedFloat32Array, _st: PackedFloat32Array, sp: PackedFloat32Array) -> void:
	if _parts == null: return
	var j: Dictionary = _parts.head.joints
	_nodes.body.global_transform = t
	for side in 2:
		# The beam rocks so that both of its wheels stand on the ground.
		var name := "rockerL" if side == 0 else "rockerR"
		var a := Vector3(0, up[side], -0.6); var b := Vector3(0, up[side + 2], 0.6)
		_nodes[name].global_transform = t * Transform3D(Basis(Vector3.RIGHT, atan2(a.y - b.y, 1.2)), _at(j[name]) + Vector3(0, (a.y + b.y) * 0.5, 0))
	for i in 4:
		var w := Transform3D(Basis(Vector3.RIGHT, -sp[i]), Vector3(hubs[i].x, 0.5 + up[i], hubs[i].z))
		if hubs[i].x < 0: w.basis = w.basis * Basis(Vector3.UP, PI)
		_wheels[i].global_transform = t * w
	for e in 2:
		var s := -1.0 if e == 0 else 1.0; var k := "F" if e == 0 else "B"
		var turned := Basis(Vector3.RIGHT, -s * _angle)
		var from := _at(j["arm" + k])
		var arm := Transform3D(turned, from)
		_nodes["arm" + k].global_transform = t * arm
		_nodes["drum" + k].global_transform = t * arm * Transform3D(Basis(Vector3.RIGHT, s * _spun[e]), _at(j["drum" + k]) - from)

func _at(p: Array) -> Vector3: return Vector3(p[0], p[1], p[2])
