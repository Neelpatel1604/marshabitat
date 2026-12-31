class_name Wheeled extends RigidBody3D
## How any machine on wheels drives. Rover, Digger and Truck set the numbers in their _init and then call build().
## Forward is -z, right is +x, and the origin is on the ground under its middle.
## Wheels go from front to back, left before right.

enum Mode { NORMAL, CRAB, SPIN }

const G := 3.71
var mass_empty := 1000.0        # kg
var cargo := 0.0                # kg on board, already counted in mass
var top := 4.0                  # m/s
var slow := 1.4                 # m/s while crabbing or turning on the spot
var radius := 0.5               # wheel with its treads, m
var width := 0.3
var battery := 10.0             # kWh
var motors := 10000.0           # most power all motors take together, W
var torque := 500.0             # most at one wheel, N m
var stopper := 700.0            # brake at one wheel, N m
var standing := 100.0           # W for computers and heating
var grip := 0.65                # firm Mars soil with metal treads
var slide := 0.55               # once the wheel slips
var roll := 0.10                # how much soil holds back a rolling wheel, part of the weight
var spring := 10000.0           # N/m at one wheel
var damp_in := 2000.0
var damp_out := 3000.0
var reach := 0.3                # wheel travel up or down, m
var bump_stop := 100000.0       # rubber stop at the end of the travel, N/m
var shear := 40000.0            # how far soil gives under a tread before it holds, N/m
var spin_mass := 10.0           # turning inertia of a wheel and its motor, kg m2
var tightest := 5.0             # smallest turn, middle of the machine, m
var lock := 0.73                # most any wheel steers, rad
var crab := 0.31                # wheel angle in crab steering, rad
var turn_rate := 0.7            # how fast wheels steer, rad/s
var middle_at := Vector3(0, 1, 0)       # middle of the weight
var hubs: Array[Vector3] = []           # wheel middles at rest
var axle := 0.0                 # z of the line it turns round. Put it at the fixed wheels if some don't steer
var pivot := 0.0                        # how far out the steering post stands. 0 puts it in the wheel's middle
var steers: Array[bool] = []            # which wheels steer
var modes: Array = [0, 1, 2]            # kinds of steering it has
const ARC: Array[float] = [-0.95, -0.6, -0.3, 0.0, 0.3, 0.6, 0.95]
const ACROSS: Array[float] = [-0.42, 0.0, 0.42]    # of the width

var title := ""
var keys: Array = []            # [key, what it does], for the help panel
var gap := 13.0                 # how far the camera stays away
var aim := 2.3                  # how high it looks
var views: Array = []           # more cameras: [name, place on the machine, opening in degrees, whether it is inside]
var hint := ""                  # what E would do now
var lamps := false
var _from := {}
var _to := {}
var _shown := Transform3D()
var tracks: Tracks
var dust: Dust

var ground: Object              # anything with height(x, z) and normal(x, z)
var throttle := 0.0             # -1 .. 1
var steering := 0.0             # -1 .. 1, right is positive
var brake := 0.0                # 0 .. 1
var mode := Mode.NORMAL
var assist := true

var charge := 1.0
var power := 0.0                # W from the battery now, less than 0 when it charges
var per_km := 2.4               # kWh, smoothed
var speed := 0.0                # forwards, m/s
var travelled := 0.0
var count := 0
var travel := PackedFloat32Array()
var steer := PackedFloat32Array()
var spin := PackedFloat32Array()
var turn := PackedFloat32Array()        # rad/s, forwards positive
var load := PackedFloat32Array()        # N
var used := PackedFloat32Array()        # part of the grip in use
var slip := PackedFloat32Array()        # m/s of the tread over the soil
var touch := PackedVector3Array()
var faces := PackedVector3Array()
var _bend := PackedVector2Array()
var _sag := 0.0
var _pull := 0.0
var _wheel := 0.0
var _parked := true

## Call this at the end of _init. boxes: [middle, size] pairs that the machine bumps into things with.
func build(boxes: Array, turning: Vector3) -> void:
	count = hubs.size()
	travel.resize(count); steer.resize(count); spin.resize(count); turn.resize(count); load.resize(count); used.resize(count); slip.resize(count)
	touch.resize(count); faces.resize(count); faces.fill(Vector3.UP); _bend.resize(count)
	while steers.size() < count: steers.append(true)
	mass = mass_empty
	_sag = mass * G / count / spring
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = middle_at
	inertia = turning
	can_sleep = false
	collision_layer = 3                             # 2 is for things that a robot can stand on
	linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	linear_damp = 0.0; angular_damp = 0.0           # the air is too thin to matter
	var m := PhysicsMaterial.new(); m.friction = 0.5; physics_material_override = m
	for b: Array in boxes:
		var c := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = b[1]; c.shape = s; c.position = b[0]; add_child(c)

## Puts a load on board, or takes it off. The springs then sag, and it stops and climbs worse.
func carry(kg: float) -> void:
	cargo = maxf(kg, 0.0); mass = mass_empty + cargo

## Stands the machine on the ground, facing a compass heading in degrees.
func stand(x: float, z: float, heading: float) -> void:
	var n: Vector3 = ground.normal(x, z)
	var f := Vector3.FORWARD.rotated(Vector3.UP, -deg_to_rad(heading)).slide(n).normalized()
	var top := -INF
	var b := Basis(f.cross(n), n, -f)
	for h in hubs: top = maxf(top, _reach(Transform3D(b, Vector3(x, 0, z)), h, 0.0).y)
	global_transform = Transform3D(b, Vector3(x, top + 0.05, z))
	linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO
	# The physics engine keeps its own copy, which would win otherwise.
	var id := get_rid()
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_TRANSFORM, global_transform)
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_LINEAR_VELOCITY, Vector3.ZERO)
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_ANGULAR_VELOCITY, Vector3.ZERO)
	for i in count: turn[i] = 0.0; travel[i] = 0.0; _bend[i] = Vector2.ZERO
	_parked = true

## Where the middle of the wheel is after steering: the wheel swings round its post.
func hub(i: int, angle: float) -> Vector3:
	var h := hubs[i]; var post := Vector3(signf(h.x) * pivot if pivot > 0.0 else h.x, h.y, h.z)
	return post + Vector3(h.x - post.x, 0, 0).rotated(Vector3.UP, angle)

## Finds how far the ground pushes a wheel up. y is that distance along the rover's own up, x and z the place under the wheel.
func _reach(t: Transform3D, at: Vector3, angle: float) -> Vector3:
	var c := t * at
	var f := t.basis * Vector3.FORWARD.rotated(Vector3.UP, angle)
	var s := t.basis * Vector3.RIGHT.rotated(Vector3.UP, angle)
	var up := t.basis.y
	var best := -INF; var place := c
	for a in ARC:
		var rim := c + f * (sin(a) * radius) - up * (cos(a) * radius)
		for w in ACROSS:
			var p := rim + s * (w * width)
			var d: float = (ground.height(p.x, p.z) - p.y) / maxf(up.y, 0.3)
			if d > best: best = d; place = p
	return Vector3(place.x, best, place.z)

func _aim(dt: float) -> void:
	_wheel = move_toward(_wheel, steering, dt * 1.3)
	var k := _wheel
	if assist and mode == Mode.NORMAL:              # no tighter than the ground can hold at this speed
		var most := 0.3 * G / maxf(speed * speed, 0.01) * tightest
		k = clampf(k, -most, most)
	for i in count:
		var h := hubs[i]; var goal := 0.0
		match mode:
			Mode.NORMAL:
				if absf(k) > 0.001: goal = -atan((axle - h.z) / (tightest / k - h.x))
			Mode.CRAB: goal = -k * crab
			Mode.SPIN: goal = atan(-h.z / h.x)
		steer[i] = move_toward(steer[i], clampf(goal, -lock, lock) if steers[i] else 0.0, dt * turn_rate)

func _integrate_forces(s: PhysicsDirectBodyState3D) -> void:
	if ground == null: return
	var dt := s.step
	var t := s.transform; var up := t.basis.y
	var middle := t * center_of_mass
	speed = -s.linear_velocity.dot(t.basis.z)
	travelled += s.linear_velocity.length() * dt
	_aim(dt)
	var ask := throttle if charge > 0.0 else 0.0
	if mode == Mode.SPIN: ask = steering
	_pull = move_toward(_pull, ask, dt * (1.2 if absf(ask) > absf(_pull) else 3.0))
	var idle := absf(ask) < 0.02
	var moving := s.linear_velocity.length() > 0.15 or s.angular_velocity.length() > 0.08
	_parked = idle and (_parked or not moving)
	var watts := 0.0
	for i in count:
		var angle := steer[i]
		var at := hub(i, angle)
		var r := _reach(t, at, angle)
		var was := travel[i]
		var now := maxf(r.y, was - 1.6 * dt)        # an unloaded wheel drops at most this fast
		now = maxf(now, -reach)
		var on := r.y >= now - 0.0005
		var deep := maxf(now - (reach * 0.8), 0.0)
		var rate := clampf((now - was) / dt, -4.0, 4.0)
		travel[i] = minf(now, reach * 1.07)
		var n: Vector3 = ground.normal(r.x, r.z)
		var point := Vector3(r.x, ground.height(r.x, r.z), r.z)
		var press := 0.0
		if on:
			press = spring * (now + _sag) + rate * (damp_in if rate > 0 else damp_out) + bump_stop * deep + (damp_in * 2.0 * rate if deep > 0 and rate > 0 else 0.0)
			press = clampf(press, 0.0, mass * G * 3.0)
		load[i] = press; touch[i] = point; faces[i] = n
		# Motor and brake.
		var w := turn[i]
		var way := signf(hubs[i].x) * -1.0 if mode == Mode.SPIN else 1.0
		var pull := _pull * way
		var most := minf(torque, motors / count / maxf(absf(w), 0.5))
		var limit := (top if mode == Mode.NORMAL else slow) / radius
		var drive := pull * most
		if pull != 0.0: drive *= clampf((limit - w * signf(pull)) / 0.35, -1.0, 1.0)      # holds the top speed, also downhill
		elif not _parked: drive = clampf(-w * torque * 0.12, -torque * 0.15, torque * 0.15)                      # lifting off slows it gently and charges the battery
		if assist and slip[i] > 0.35 and drive * w > 0.0: drive *= clampf(1.0 - (slip[i] - 0.35) * 1.6, 0.15, 1.0)
		var hold := brake * stopper
		if assist and slip[i] > 0.6 and speed > 0.6: hold *= 0.35
		if _parked: hold = stopper
		hold += roll * press * radius
		var fx := 0.0; var fy := 0.0
		if on and press > 0.5:
			var f := (t.basis * Vector3.FORWARD.rotated(Vector3.UP, angle)).slide(n).normalized()
			var side := f.cross(n)
			var v := s.linear_velocity + s.angular_velocity.cross(point - middle)
			var vf := v.dot(f); var vs := v.dot(side)
			var c := shear * 0.08; var h := dt / 4.0; var b := _bend[i]
			var sum := Vector2.ZERO
			for q in 4:
				var over := Vector2(vf - w * radius, vs)
				slip[i] = over.length()
				var holds := lerpf(grip, slide, clampf(slip[i] / 0.8, 0, 1)) * press
				b = (b + over * h).limit_length(holds / shear)
				var force := (-b * shear - over * c).limit_length(holds)
				sum += force * 0.25; used[i] = force.length() / maxf(grip * press, 1.0)
				w += (drive - force.x * radius) / spin_mass * h
				w = move_toward(w, 0.0, hold / spin_mass * h)
			_bend[i] = b; fx = sum.x; fy = sum.y
			s.apply_force(n * press / maxf(n.dot(up), 0.5) + f * fx + side * fy, point - t.origin)
		else:
			_bend[i] = Vector2.ZERO; used[i] = 0.0; slip[i] = 0.0
			w += drive / spin_mass * dt; w = move_toward(w, 0.0, (hold + 20.0) / spin_mass * dt)
		turn[i] = w; spin[i] = fposmod(spin[i] + w * dt, TAU)
		var p := drive * w
		watts += p / 0.85 if p > 0 else p * 0.6
	power = watts + standing
	charge = clampf(charge - power * dt / 3.6e6 / battery, 0.0, 1.0)
	if speed > 0.5: per_km = lerpf(per_km, maxf(power / speed / 3600.0, 0.3), dt * 0.02)

# ------------------------------------------------------------ What main.gd asks of every machine

## go: -1 back .. 1 forward. side: -1 left .. 1 right. stop: 0 .. 1. look: the camera's heading in radians. fast: Shift.
func drive(go: float, side: float, stop: float, _look: float, _fast: bool) -> void:
	# Pressing against the way it rolls brakes first, then drives the other way.
	if go * speed < -0.3 and mode != Mode.SPIN: stop = maxf(stop, absf(go) * 0.7); go = 0.0
	throttle = go; steering = side; brake = stop

## A key went down. Gives a short message, or an empty text.
func press(key: int) -> String:
	match key:
		KEY_1, KEY_2, KEY_3:
			if not (key - KEY_1) in modes: return ""
			if linear_velocity.length() > 0.8: return "Stop before you change the steering"
			mode = (key - KEY_1) as Mode
		KEY_T: assist = not assist
		KEY_L: lights(not lamps)
		KEY_R:
			var f := -global_basis.z
			stand(global_position.x, global_position.z, rad_to_deg(atan2(f.x, -f.z))); keep(0.0); keep(0.0)
	return ""

func release(_key: int) -> void: pass

func lights(on: bool) -> void: lamps = on

## The looks of the moving parts. up, st and sp are travel, steer and spin between two physics steps.
func pose(_t: Transform3D, _up: PackedFloat32Array, _st: PackedFloat32Array, _sp: PackedFloat32Array) -> void: pass

## Called after each physics step, also for machines that nobody drives.
func keep(dt: float) -> void:
	_from = _to
	_to = {at = global_transform, travel = travel.duplicate(), steer = steer.duplicate(), spin = spin.duplicate()}
	if _from.is_empty(): _from = _to
	if tracks == null or dt == 0.0: return
	for i in count:
		var on := load[i] > mass * G / count * 0.02
		var right := global_basis * Vector3.RIGHT.rotated(Vector3.UP, steer[i])
		var under := to_global(hub(i, steer[i])); under.y = ground.height(under.x, under.z)
		tracks.press(i, under, faces[i], right, width, on)
		var w := absf(turn[i]) * radius
		var amount := clampf((w - 0.4) * 0.09 + slip[i] * 0.45, 0.0, 1.0) * clampf(width / 0.7, 0.3, 1.0) if on else 0.0
		if amount > 0.01:
			var f := global_basis * Vector3.FORWARD.rotated(Vector3.UP, steer[i])
			dust.kick(i, touch[i], f * -signf(turn[i]) * w * 0.55 + Vector3.UP * w * 0.5, amount)

## Moves the looks to a moment between two physics steps.
func show_at(k: float) -> void:
	_shown = (_from.at as Transform3D).interpolate_with(_to.at, k)
	var up := PackedFloat32Array(); var st := PackedFloat32Array(); var sp := PackedFloat32Array()
	for i in count:
		up.append(lerpf(_from.travel[i], _to.travel[i], k)); st.append(lerpf(_from.steer[i], _to.steer[i], k)); sp.append(lerp_angle(_from.spin[i], _to.spin[i], k))
	pose(_shown, up, st, sp)

func shown() -> Transform3D: return _shown

func warning() -> String:
	var up := global_basis.y.y; var skids := 0
	for i in count: skids += int(slip[i] > 0.5)
	if up < 0.5: return "Tipped over: press R"
	if charge <= 0.0: return "Battery empty"
	if up < cos(deg_to_rad(20.0)): return "Steeper than it is made for"
	return "Wheels are slipping" if skids > 1 else ""

## What the display shows. Machines add job lines: [[name, text, how full 0..1 or -1], ...]
func state() -> Dictionary:
	var b := global_basis; var f := -b.z; var wheels := []
	for i in count: wheels.append({load = load[i] / (mass * G / count), grip_used = used[i], slip = slip[i] > 0.5, ground = load[i] > mass * G / count * 0.02})
	return {speed = linear_velocity.length() * (signf(speed) if absf(speed) > 0.05 else 1.0), pitch = rad_to_deg(asin(clampf(f.y, -1, 1))), roll = rad_to_deg(asin(clampf(-b.x.y, -1, 1))),
		heading = fposmod(rad_to_deg(atan2(f.x, -f.z)), 360.0), battery = charge, range_km = charge * battery / per_km, power_kw = power / 1000.0,
		mode = ["Normal", "Crab", "Spin"][mode], assist = assist, wheels = wheels, job = []}

## For the sound: how hard the motors work, wheel turns a minute, and how much it rumbles.
func noise() -> Array:
	var fast := 0.0
	for w in turn: fast = maxf(fast, absf(w))
	return [clampf(absf(power - standing) / motors, 0, 1), fast * radius / 0.87 * 9.55, clampf(linear_velocity.length() / top, 0, 1)]
