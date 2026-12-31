class_name Rover extends RigidBody3D
## How the rover drives. Forward is -z, right is +x, and the origin is on the ground under its middle.
## Wheel order: front left, front right, middle left, middle right, rear left, rear right.
##
## Where the numbers come from: S = a source (see docs/rover.md), E = our estimate.

enum Mode { NORMAL, CRAB, SPIN }

const G := 3.71                 # S
const MASS := 15000.0           # S  loaded crew rover
const TOP := 4.2                # S  15 km/h
const RADIUS := 0.87            # wheel with its treads
const WIDTH := 0.72
const BATTERY := 200.0          # kWh, the same as in the web game
const POWER := 70000.0          # E  most the six motors take together, W
const TORQUE := 4300.0          # E  most at one wheel, N m. Enough for a 20 degree climb
const BRAKE := 5500.0           # E  N m at one wheel
const STANDING := 1850.0        # W for life support and computers, the same as in the web game
const GRIP := 0.65              # E  firm Mars soil with metal treads
const SLIDE := 0.55             # E  once the wheel slips
const ROLL := 0.10              # E  how much soil holds back a rolling wheel. Gives about 20 kW at 8 km/h
const SPRING := 40000.0         # E  N/m at one wheel
const DAMP_IN := 9000.0         # E
const DAMP_OUT := 14000.0       # E
const TRAVEL := 0.30            # S  bumps up to 30 cm
const STOP := 500000.0          # rubber stop at the end of the travel, N/m
const SHEAR := 150000.0         # E  how far soil gives under a tread before it holds, N/m
const SPIN_MASS := 120.0        # E  turning inertia of a wheel and its motor, kg m2
const SAG := MASS * G / 6.0 / SPRING
const HUBS: Array[Vector3] = [Vector3(-2.2, 0.87, -2), Vector3(2.2, 0.87, -2), Vector3(-2.2, 0.87, 0), Vector3(2.2, 0.87, 0), Vector3(-2.2, 0.87, 2), Vector3(2.2, 0.87, 2)]
const PIVOT := 1.70             # the steering post, inside the wheel
const TIGHTEST := 6.5           # smallest turn, middle of the rover, m. Tighter, the wheel guards would hit the body
const LOCK := deg_to_rad(42.0)
const ARC: Array[float] = [-0.95, -0.6, -0.3, 0.0, 0.3, 0.6, 0.95]
const ACROSS: Array[float] = [-0.3, 0.0, 0.3]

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
var travel := PackedFloat32Array([0, 0, 0, 0, 0, 0])
var steer := PackedFloat32Array([0, 0, 0, 0, 0, 0])
var spin := PackedFloat32Array([0, 0, 0, 0, 0, 0])
var turn := PackedFloat32Array([0, 0, 0, 0, 0, 0])      # rad/s, forwards positive
var load := PackedFloat32Array([0, 0, 0, 0, 0, 0])      # N
var used := PackedFloat32Array([0, 0, 0, 0, 0, 0])      # part of the grip in use
var slip := PackedFloat32Array([0, 0, 0, 0, 0, 0])      # m/s of the tread over the soil
var touch := PackedVector3Array([Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO])
var faces := PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP])
var _bend := PackedVector2Array([Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO, Vector2.ZERO])
var _pull := 0.0
var _wheel := 0.0
var _parked := true

func _init() -> void:
	mass = MASS
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, 1.45, 0)            # E  battery and frame are low, the cabin is high
	inertia = Vector3(56000, 68000, 34000)          # E  pitch, yaw, roll
	can_sleep = false
	linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	linear_damp = 0.0; angular_damp = 0.0           # the air is too thin to matter
	var m := PhysicsMaterial.new(); m.friction = 0.5; physics_material_override = m
	for b: Array in [[Vector3(0, 2.45, 0), Vector3(3.0, 2.0, 5.7)], [Vector3(0, 1.05, 0), Vector3(1.4, 0.4, 5.0)], [Vector3(-2.2, 1.45, 0), Vector3(0.7, 0.8, 5.0)], [Vector3(2.2, 1.45, 0), Vector3(0.7, 0.8, 5.0)]]:
		var c := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = b[1]; c.shape = s; c.position = b[0]; add_child(c)

## Stands the rover on the ground, facing a compass heading in degrees.
func stand(x: float, z: float, heading: float) -> void:
	var n: Vector3 = ground.normal(x, z)
	var f := Vector3.FORWARD.rotated(Vector3.UP, -deg_to_rad(heading)).slide(n).normalized()
	var top := -INF
	var b := Basis(f.cross(n), n, -f)
	for h in HUBS: top = maxf(top, _reach(Transform3D(b, Vector3(x, 0, z)), h, 0.0).y)
	global_transform = Transform3D(b, Vector3(x, top + 0.05, z))
	linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO
	# The physics engine keeps its own copy, which would win otherwise.
	var id := get_rid()
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_TRANSFORM, global_transform)
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_LINEAR_VELOCITY, Vector3.ZERO)
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_ANGULAR_VELOCITY, Vector3.ZERO)
	for i in 6: turn[i] = 0.0; travel[i] = 0.0; _bend[i] = Vector2.ZERO
	_parked = true

## Where the middle of the wheel is after steering: the wheel swings round its post.
static func hub(i: int, angle: float) -> Vector3:
	var h := HUBS[i]; var post := Vector3(signf(h.x) * PIVOT, h.y, h.z)
	return post + Vector3(h.x - post.x, 0, 0).rotated(Vector3.UP, angle)

## Finds how far the ground pushes a wheel up. y is that distance along the rover's own up, x and z the place under the wheel.
func _reach(t: Transform3D, at: Vector3, angle: float) -> Vector3:
	var c := t * at
	var f := t.basis * Vector3.FORWARD.rotated(Vector3.UP, angle)
	var s := t.basis * Vector3.RIGHT.rotated(Vector3.UP, angle)
	var up := t.basis.y
	var best := -INF; var place := c
	for a in ARC:
		var rim := c + f * (sin(a) * RADIUS) - up * (cos(a) * RADIUS)
		for w in ACROSS:
			var p := rim + s * w
			var d: float = (ground.height(p.x, p.z) - p.y) / maxf(up.y, 0.3)
			if d > best: best = d; place = p
	return Vector3(place.x, best, place.z)

func _aim(dt: float) -> void:
	_wheel = move_toward(_wheel, steering, dt * 1.3)
	var k := _wheel
	if assist and mode == Mode.NORMAL:              # no tighter than the ground can hold at this speed
		var most := 0.3 * G / maxf(speed * speed, 0.01) * TIGHTEST
		k = clampf(k, -most, most)
	for i in 6:
		var h := HUBS[i]; var goal := 0.0
		match mode:
			Mode.NORMAL:
				if absf(k) > 0.001: goal = -atan(-h.z / (TIGHTEST / k - h.x))
			Mode.CRAB: goal = -k * deg_to_rad(18.0)
			Mode.SPIN: goal = atan(-h.z / h.x)
		steer[i] = move_toward(steer[i], clampf(goal, -LOCK, LOCK), dt * 0.7)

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
	for i in 6:
		var angle := steer[i]
		var at := hub(i, angle)
		var r := _reach(t, at, angle)
		var was := travel[i]
		var now := maxf(r.y, was - 1.6 * dt)        # an unloaded wheel drops at most this fast
		now = maxf(now, -TRAVEL)
		var on := r.y >= now - 0.0005
		var deep := maxf(now - (TRAVEL - 0.06), 0.0)
		var rate := clampf((now - was) / dt, -4.0, 4.0)
		travel[i] = minf(now, TRAVEL + 0.02)
		var n: Vector3 = ground.normal(r.x, r.z)
		var point := Vector3(r.x, ground.height(r.x, r.z), r.z)
		var press := 0.0
		if on:
			press = SPRING * (now + SAG) + rate * (DAMP_IN if rate > 0 else DAMP_OUT) + STOP * deep + (20000.0 * rate if deep > 0 and rate > 0 else 0.0)
			press = clampf(press, 0.0, 160000.0)
		load[i] = press; touch[i] = point; faces[i] = n
		# Motor and brake.
		var w := turn[i]
		var way := signf(HUBS[i].x) * -1.0 if mode == Mode.SPIN else 1.0
		var pull := _pull * way
		var most := minf(TORQUE, POWER / 6.0 / maxf(absf(w), 0.5))
		var limit := (TOP if mode == Mode.NORMAL else 1.4) / RADIUS
		var drive := pull * most
		if pull != 0.0: drive *= clampf((limit - w * signf(pull)) / 0.35, -1.0, 1.0)      # holds the top speed, also downhill
		elif not _parked: drive = clampf(-w * 500.0, -650.0, 650.0)                      # lifting off slows it gently and charges the battery
		if assist and slip[i] > 0.35 and drive * w > 0.0: drive *= clampf(1.0 - (slip[i] - 0.35) * 1.6, 0.15, 1.0)
		var hold := brake * BRAKE
		if assist and slip[i] > 0.6 and speed > 0.6: hold *= 0.35
		if _parked: hold = BRAKE
		hold += ROLL * press * RADIUS
		var fx := 0.0; var fy := 0.0
		if on and press > 1.0:
			var f := (t.basis * Vector3.FORWARD.rotated(Vector3.UP, angle)).slide(n).normalized()
			var side := f.cross(n)
			var v := s.linear_velocity + s.angular_velocity.cross(point - middle)
			var vf := v.dot(f); var vs := v.dot(side)
			var c := 12000.0; var h := dt / 4.0; var b := _bend[i]
			var sum := Vector2.ZERO
			for q in 4:
				var over := Vector2(vf - w * RADIUS, vs)
				slip[i] = over.length()
				var grip := lerpf(GRIP, SLIDE, clampf(slip[i] / 0.8, 0, 1)) * press
				b = (b + over * h).limit_length(grip / SHEAR)
				var force := (-b * SHEAR - over * c).limit_length(grip)
				sum += force * 0.25; used[i] = force.length() / maxf(GRIP * press, 1.0)
				w += (drive - force.x * RADIUS) / SPIN_MASS * h
				w = move_toward(w, 0.0, hold / SPIN_MASS * h)
			_bend[i] = b; fx = sum.x; fy = sum.y
			s.apply_force(n * press / maxf(n.dot(up), 0.5) + f * fx + side * fy, point - t.origin)
		else:
			_bend[i] = Vector2.ZERO; used[i] = 0.0; slip[i] = 0.0
			w += drive / SPIN_MASS * dt; w = move_toward(w, 0.0, (hold + 20.0) / SPIN_MASS * dt)
		turn[i] = w; spin[i] = fposmod(spin[i] + w * dt, TAU)
		var p := drive * w
		watts += p / 0.85 if p > 0 else p * 0.6
	power = watts + STANDING
	charge = clampf(charge - power * dt / 3.6e6 / BATTERY, 0.0, 1.0)
	if speed > 0.5: per_km = lerpf(per_km, maxf(power / speed / 3600.0, 0.3), dt * 0.02)
