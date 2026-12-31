class_name Robot extends CharacterBody3D
## A humanoid robot, 1.73 m tall. Forward is -z and the origin is on the ground between its feet.
## Its feet stand still on the ground while the body moves over them. In the air nothing can steer it: only gravity acts.
## When it falls, every limb becomes a loose body with joints, until it gets up again.
## S = a source, E = our estimate (see docs/robot.md).

enum { GROUND, AIR, LOOSE, RISE }

const G := 3.71
const MASS := 63.0              # S  73 kg in 2022, and 10 kg less for the 2023 version
const BATTERY := 2.3            # S  kWh
const WALK := 1.2               # m/s. Above this a walk leaves the ground: v2 = g x leg / 2
const RUN := 3.2                # E
const HOP_HIGH := 3.2           # E  m/s at take-off. The same push would lift it 30 cm on Earth
const HOP_LOW := 1.5            # E
const GRIP := 0.6               # E  soles on firm soil
const LOAD := 9.0               # S  what it should carry, kg
const HARD := 4.8               # E  landing faster than this, its legs give way, m/s
const PARTS: Array[String] = ["pelvis", "chest", "head", "thighL", "shinL", "footL", "thighR", "shinR", "footR", "upperL", "foreL", "handL", "upperR", "foreR", "handR"]
const HIP := 0.887
const THIGH := 0.415
const SHIN := 0.385
const SOLE := 0.087
const STANCE := 0.24            # s on one foot while running

var title := "Robot"
var keys: Array = [["W A S D", "Walk where the camera looks"], ["Shift", "Run"], ["Space", "Jump. Hold longer to jump higher"], ["F", "Throw what it carries"], ["G", "Fall over"], ["R", "Get up, or start again here"]]
var gap := 4.2
var aim := 0.8
var views: Array = [["Eyes", Transform3D(Basis(), Vector3(0, 1.62, -0.17)), 75.0, true]]
var hint := ""
var world: Node
var ground: Object
var tracks: Tracks
var dust: Dust
var speed := 0.0
var charge := 1.0
var power := 150.0
var travelled := 0.0
var held: RigidBody3D
var aboard: Node3D

var mode_now := GROUND
var pace := Vector3.ZERO        # level speed, m/s
var climb := 0.0                # upwards, m/s
var face := 0.0                 # heading, radians about up
var highest := 0.0              # best jump
var longest := 0.0
var last_high := 0.0
var last_long := 0.0

var _want := Vector3.ZERO
var _fast := false
var _press := 0.0               # how long Space is held
var _was_pressed := false
var _saved := 0.0
var _look := 0.0
var _feet: Array = []           # each: at, yaw, down, from, to, t, time
var _next := 0                  # the foot that steps or lands next
var _still := 0.0               # time with both feet down
var _on := 0.0                  # time on this foot while running
var _squat := 0.0
var _squat_v := 0.0
var _lean := Vector2.ZERO
var _from_air := Vector3.ZERO
var _peak := 0.0
var _skid := 0.0
var _time := 0.0                # in this state
var _jumped := false
var _parts: Parts
var _nodes: Array[MeshInstance3D] = []
var _a: Array = []              # part places at the last two physics steps
var _b: Array = []
var _start: Array = []          # part places when it starts to get up
var _bodies := {}
var _prints: MultiMesh
var _printed := 0
var _seen := true

func _init(seen := true) -> void:
	_seen = seen
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	collision_layer = 0; collision_mask = 2
	var c := CollisionShape3D.new(); var s := CapsuleShape3D.new(); s.radius = 0.24; s.height = 1.25; c.shape = s; c.position.y = 1.08; add_child(c)
	for i in 2: _feet.append({at = Vector3.ZERO, yaw = 0.0, down = true, from = Vector3.ZERO, to = Vector3.ZERO, t = 0.0, time = 0.5, lift = 0.1})
	if not seen: return
	_parts = Parts.new("res://robot/robot.bin")
	for p in PARTS:
		var m := MeshInstance3D.new(); m.mesh = _parts.meshes[p]; m.top_level = true; add_child(m); _nodes.append(m)
	_footprints()

# ------------------------------------------------------------ Orders

func stand(x: float, z: float, heading: float) -> void:
	_drop(); _unloose()
	face = -deg_to_rad(heading); pace = Vector3.ZERO; climb = 0.0; mode_now = GROUND; _squat = 0.1; _squat_v = 0.0; _lean = Vector2.ZERO
	global_position = Vector3(x, 0, z); global_position.y = _floor(x, z, 1e4); rotation = Vector3(0, face, 0)
	_plant_both(); _b = _pose(); _a = _b

func drive(go: float, side: float, stop: float, look: float, fast: bool) -> void:
	_look = look; _fast = fast
	_want = Basis(Vector3.UP, look) * Vector3(side, 0, -go).limit_length(1.0)
	var on := stop > 0.5
	if world and world.machine() != self: on = false
	if on and mode_now < LOOSE: _press += get_physics_process_delta_time() if Engine.is_in_physics_frame() else get_process_delta_time()
	elif _was_pressed and not on and _press > 0.0:
		var hard := clampf(_press / 0.45, 0.0, 1.0)
		if mode_now == GROUND: jump(hard)
		elif mode_now == AIR and not _jumped: _saved = hard        # between two strides: jump from the next one
	if not on: _press = 0.0
	_was_pressed = on

func jump(hard: float) -> void:
	climb = lerpf(HOP_LOW, HOP_HIGH, hard) * (1.0 - 0.02 * (held.mass if held else 0.0)); _jumped = true; _press = 0.0
	power += 0.5 * MASS * climb * climb / 0.2
	_leave()

func press(key: int) -> String:
	match key:
		KEY_E:
			if held: _put_down(); return ""
			var b := _near_box()
			if b: _pick_up(b); return ""
			var m := _near_machine()
			if m: aboard = m; _show(false); world.take(world.machines.find(m)); return "You are driving the %s. Tab to come back" % m.title.to_lower()
		KEY_F:
			if held: _throw()
		KEY_G: fall(pace + Vector3(0, 0.4, 0) - Basis(Vector3.UP, face).z * 0.6)
		KEY_R:
			if mode_now == LOOSE: _rise()
			else: stand(global_position.x, global_position.z, -rad_to_deg(face))
	return ""

func release(_key: int) -> void: pass
func lights(_on: bool) -> void: pass

# ------------------------------------------------------------ Movement

## Height of what is under a place: the ground, or a machine to stand on.
func _floor(x: float, z: float, from: float) -> float:
	var h: float = ground.height(x, z)
	if from > 1e3 or not is_inside_tree(): return h
	var q := PhysicsRayQueryParameters3D.create(Vector3(x, from + 0.6, z), Vector3(x, h - 0.1, z), 2)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	return maxf(h, hit.position.y) if hit else h

func _faces(x: float, z: float, y: float) -> Vector3:
	return ground.normal(x, z) if absf(ground.height(x, z) - y) < 0.12 else Vector3.UP

func _physics_process(dt: float) -> void:
	if ground == null: return
	_time += dt; power = lerpf(power, 150.0, minf(dt * 3.0, 1.0))        # E  computers and standing
	if aboard:
		global_position = aboard.global_position
		if world.machine() == self: _step_out()
		return
	match mode_now:
		LOOSE: _loose(dt)
		RISE:
			_squat = lerpf(0.36, 0.0, smoothstep(0.35, 1.0, _time / 1.7)); power = maxf(power, 500.0)
			if _time > 1.7: mode_now = GROUND
		_: _move(dt)
	charge = maxf(charge - power * dt / 3.6e6 / BATTERY, 0.0)
	_hints()

func _move(dt: float) -> void:
	var p := global_position; var y := p.y
	var under := _floor(p.x, p.z, y); var n := _faces(p.x, p.z, under)
	var runs := _fast and _want.length() > 0.3 and pace.length() > 0.8 and charge > 0.0
	if mode_now == GROUND:
		var most := (RUN if _fast else WALK) * (1.0 if held == null else 0.75)
		var goal := _want * most * (1.0 if charge > 0.0 else 0.0)
		if _press > 0.0: goal *= 0.7
		var up_hill := -(goal.normalized().x * n.x + goal.normalized().z * n.z) / n.y
		goal *= clampf(1.0 - 1.1 * maxf(up_hill, 0.0), 0.25, 1.0)
		# The soles can only push as hard as they grip. In a run they do all of it in the short time on the ground.
		var share := 1.0 if _on <= 0.0 else 2.6
		var pull := Vector3(n.x, 0, n.z) * n.y * G
		var need := (goal - pace) * (7.0 if share > 1.0 else 5.0) - pull
		var can := GRIP * G * n.y * share
		# It loses its feet where the slope pulls harder than the soles hold, or when it goes too fast to keep up.
		_skid = maxf(_skid + (dt if pull.length() > GRIP * G * n.y or pace.length() > RUN + 1.0 else -dt * 2.0), 0.0)
		pace += (need.limit_length(can) + pull) * dt
		var push := need.limit_length(can)
		_lean = _lean.lerp(Vector2(push.x, push.z) / G * 0.8 + Vector2(pace.x, pace.z) * 0.03, minf(dt * 6.0, 1.0))
		if _want.length() > 0.1: face = rotate_toward(face, atan2(-_want.x, -_want.z), dt * (3.0 if runs else 4.5))
		power = maxf(power, 150.0 + 0.8 * MASS * G * pace.length() + (0.5 * held.mass * G * pace.length() if held else 0.0))
		if _skid > 0.6: fall(pace); return
	velocity = Vector3(pace.x, climb if mode_now == AIR else 0.0, pace.z)
	move_and_slide()
	for i in get_slide_collision_count():
		var hit := get_slide_collision(i); var at := hit.get_collider_velocity()
		if (at - velocity).dot(hit.get_normal()) > 1.5 or (mode_now != AIR and pace.dot(hit.get_normal()) < -2.2):
			fall(pace + at * 1.1 + Vector3(0, 0.5, 0)); return
	var moved := global_position - p; pace = Vector3(moved.x, 0, moved.z) / dt
	travelled += pace.length() * dt; speed = pace.length()
	p = global_position; under = _floor(p.x, p.z, y)
	if mode_now == AIR:
		climb -= G * dt; _peak = maxf(_peak, p.y)
		if p.y <= under and climb < 0.6: _land(under)
	else:
		if under < y - 0.16 - pace.length() * dt * 0.5:      # over an edge
			climb = 0.0; _leave()
		else: global_position.y = lerpf(y, under, minf(dt * 14.0, 1.0))
	_spring(dt); rotation = Vector3(0, face, 0)
	if mode_now == GROUND: _step(dt, runs)
	else: _swing_all(dt)

func _leave() -> void:
	mode_now = AIR; _time = 0.0; _from_air = global_position; _peak = global_position.y; _on = 0.0
	for f: Dictionary in _feet:
		if f.down: f.down = false; f.from = f.at; f.t = 0.0; f.time = 0.35

func _land(under: float) -> void:
	var hit := -climb; var n := _faces(global_position.x, global_position.z, under)
	global_position.y = under; mode_now = GROUND; climb = 0.0; _time = 0.0
	if _jumped:
		last_high = _peak - _from_air.y; var d := global_position - _from_air; last_long = Vector2(d.x, d.z).length()
		highest = maxf(highest, last_high); longest = maxf(longest, last_long)
	_squat_v += hit * 0.85
	power += hit * 200.0
	for i in 2: dust.kick(i, _feet[i].at, pace * 0.4 + Vector3.UP * hit * 0.25, clampf(hit * 0.22, 0.0, 1.0)) if dust else null
	if hit + maxf(pace.length() - 3.4, 0.0) > HARD or n.y < cos(deg_to_rad(38.0)): fall(pace + Vector3.DOWN * hit * 0.3); return
	if _jumped or not _fast or _want.length() < 0.3:
		_jumped = false; _plant_both()
	else:
		_plant(_next); _next = 1 - _next; _on = 0.001
	if _saved > 0.0: jump(_saved); _saved = 0.0

func _spring(dt: float) -> void:
	var goal := 0.27 * clampf(_press / 0.45, 0.0, 1.0)
	_squat_v += ((goal - _squat) * 130.0 - _squat_v * 15.0) * dt
	_squat += _squat_v * dt
	if _squat > 0.42: _squat = 0.42; _squat_v = 0.0
	if _squat < -0.015: _squat = -0.015; _squat_v = 0.0

# ------------------------------------------------------------ Feet

func _home(i: int, ahead := 0.0) -> Vector3:
	var p := global_position + pace * ahead + Basis(Vector3.UP, face) * Vector3(-0.1 if i == 0 else 0.1, 0, 0.0)
	p.y = _floor(p.x, p.z, global_position.y); return p

func _plant(i: int) -> void:
	var f: Dictionary = _feet[i]; var p: Vector3 = f.to if f.t > 0.0 else _home(i)
	p.y = _floor(p.x, p.z, global_position.y); f.at = p; f.down = true; f.yaw = face; f.t = 0.0
	if absf(p.y - ground.height(p.x, p.z)) < 0.05: _print(p, face, i)
	if dust and pace.length() > 0.5: dust.kick(i, p, pace * 0.3 + Vector3.UP * 0.4, clampf(pace.length() * 0.05, 0.0, 0.3))

func _plant_both() -> void:
	for i in 2: _feet[i].t = 0.0; _plant(i)
	_on = 0.0; _still = 0.0

func _step(dt: float, runs: bool) -> void:
	var v := pace.length()
	if _on > 0.0:                               # running: a short time on one foot, then off again
		_on += dt; _swing_all(dt)
		if _on > STANCE:
			if runs:
				climb = 0.62 + 0.10 * v; _jumped = false; var foot := 1 - _next; _leave()
				var air := 2.0 * climb / G
				_feet[foot].time = air * 2.0 + STANCE; _feet[_next].time = maxf(_feet[_next].t + air, 0.1)
			else: _on = 0.0
		return
	if runs and v > 1.0 and _feet[0].down and _feet[1].down:
		_next = 0 if (_feet[0].at - global_position).dot(pace) < (_feet[1].at - global_position).dot(pace) else 1
		_feet[_next].down = false; _feet[_next].from = _feet[_next].at; _feet[_next].t = 0.0; _feet[_next].time = 0.6; _on = 0.001; return
	var beat := 1.0 / lerpf(1.25, 2.1, clampf(v / WALK, 0.0, 1.0))      # s for each step. Low gravity makes for a slow walk
	if v > WALK: beat = 0.4
	var busy := -1
	for i in 2: if not _feet[i].down: busy = i
	if busy >= 0:
		var f: Dictionary = _feet[busy]
		f.t += dt
		if f.t < f.time * 0.85: f.to = _home(busy, f.time - f.t + beat * 0.5)
		if f.t >= f.time: _plant(busy); _still = 0.0
		return
	_still += dt
	if _still < beat * 0.15: return
	var far := [(_feet[0].at - _home(0)).length(), (_feet[1].at - _home(1)).length()]
	var turned := absf(angle_difference(_feet[0].yaw, face)) > 0.4 or absf(angle_difference(_feet[1].yaw, face)) > 0.4
	if v < 0.08 and maxf(far[0], far[1]) < 0.09 and not turned: return
	var i := 1 - _next if v > 0.3 else (0 if far[0] + absf(angle_difference(_feet[0].yaw, face)) > far[1] + absf(angle_difference(_feet[1].yaw, face)) else 1)
	_next = i
	var g: Dictionary = _feet[i]; g.down = false; g.from = g.at; g.t = 0.0; g.time = beat * 0.85; g.lift = 0.07 + 0.05 * v; g.to = _home(i, beat)

## Feet that are in the air while it runs, jumps or falls.
func _swing_all(dt: float) -> void:
	var long := STANCE * 0.5
	var down_in := (climb + sqrt(maxf(climb * climb + 2.0 * G * maxf(global_position.y - _floor(global_position.x, global_position.z, global_position.y), 0.0), 0.0))) / G if mode_now == AIR else STANCE - _on + 2.0 * (0.62 + 0.10 * pace.length()) / G
	for i in 2:
		var f: Dictionary = _feet[i]
		if f.down: continue
		f.t += dt; f.lift = 0.2 + 0.05 * pace.length()
		f.to = _home(i, down_in + long) if not _jumped else _home(i, down_in)

# ------------------------------------------------------------ Looks

static func _along(up: Vector3, ahead: Vector3) -> Basis:
	var z := -(ahead - up * ahead.dot(up)).normalized()
	return Basis(up.cross(z), up, z)

## Where every part is, for the way it stands now.
func _pose() -> Array:
	var out := []; out.resize(PARTS.size())
	var turn := Basis(Vector3.UP, face); var o := global_position; var ahead := -turn.z
	var local := turn.inverse() * Vector3(_lean.x, 0, _lean.y)
	var v := pace.length(); var air := mode_now == AIR
	# Feet first.
	var ankles: Array[Vector3] = []; var soles: Array[Basis] = []
	for i in 2:
		var f: Dictionary = _feet[i]; var at: Vector3 = f.at; var b := Basis(Vector3.UP, f.yaw)
		if f.down:
			var n := _faces(at.x, at.z, at.y); b = _along(n, -b.z)
		else:
			var s := clampf(f.t / f.time, 0.0, 1.0); var e := s * s * (3.0 - 2.0 * s)
			var tip := 0.0
			if _jumped and air:                  # both legs hang under it, a little tucked up
				var tuck := 0.13 * smoothstep(0.0, 0.3, _time) * clampf(0.5 + climb * 0.5, 0.0, 1.0)
				at = o + turn * Vector3(-0.11 if i == 0 else 0.11, 0.03 + tuck, 0.05 if i == 0 else -0.12); tip = -0.35
				at = (f.from as Vector3).lerp(at, smoothstep(0.0, 0.22, _time))
			else:
				at = (f.from as Vector3).lerp(f.to, e); at.y = lerpf(f.from.y, f.to.y, e) + f.lift * sin(PI * minf(s * 1.02, 1.0)) * (1.0 + 0.5 * (1.0 - s))
				if air: at.y = maxf(at.y, o.y + 0.02) if s > 0.5 else at.y
				tip = lerpf(-0.75, 0.22, smoothstep(0.1, 0.8, s)) * smoothstep(0.0, 0.12, s) * clampf(v, 0.2, 1.0)
			b = Basis(Vector3.UP, lerp_angle(f.yaw, face, e)) * Basis(Vector3.RIGHT, tip)
		ankles.append(at + b.y * SOLE); soles.append(b)
	# The hips go as low as the feet on the ground need them.
	var high := HIP - 0.018 - _squat
	for i in 2:
		if _feet[i].down:
			var h := o + turn * Vector3(-0.098 if i == 0 else 0.098, 0, 0) + Vector3(local.x, 0, local.z).rotated(Vector3.UP, face) * 0.0
			var d := ankles[i] - h; high = minf(high, d.y + sqrt(maxf(0.794 * 0.794 - d.x * d.x - d.z * d.z, 0.04)))
	high = maxf(high, 0.42)
	var sway := 0.0
	if _feet[0].down != _feet[1].down and mode_now == GROUND: sway = (0.025 if _feet[1].down else -0.025) * clampf(1.4 - v * 0.4, 0.3, 1.0)
	_sway = lerpf(_sway, sway, 0.08)
	var steps := (turn.inverse() * (ankles[0] - ankles[1])).z          # more than 0: the left foot is behind
	_twist = lerpf(_twist, clampf(steps * 0.28, -0.3, 0.3), 0.2)
	var hips := turn * Basis(Vector3.UP, -_twist * 0.5) * Basis(Vector3.RIGHT, local.z * 0.35 - _squat * 0.5) * Basis(Vector3.BACK, -local.x * 0.35)
	var pelvis := Transform3D(hips, o + Vector3.UP * high + turn * Vector3(_sway, 0, local.z * 0.05 + _squat * 0.22))
	out[0] = pelvis
	var bent := clampf(local.z * 0.75, -0.45, 0.35) - _squat * 1.1 - (0.05 if v > 0.2 else 0.0)
	if held: bent += 0.06
	var body := turn * Basis(Vector3.UP, _twist) * Basis(Vector3.RIGHT, bent) * Basis(Vector3.BACK, clampf(-local.x * 0.7, -0.35, 0.35))
	var chest := Transform3D(body, pelvis * Vector3(0, 0.06, 0)); out[1] = chest
	var gaze := clampf(angle_difference(face, _look), -1.1, 1.1) if world == null or world.machine() == self else 0.0
	_gaze = lerpf(_gaze, gaze, 0.06)
	out[2] = Transform3D(turn * Basis(Vector3.UP, _gaze) * Basis(Vector3.RIGHT, bent * 0.25), chest * Vector3(0, 0.545, 0))
	for i in 2:
		var hip: Vector3 = pelvis * Vector3(-0.098 if i == 0 else 0.098, 0, 0)
		var d := ankles[i] - hip; var long := clampf(d.length(), 0.25, 0.7985); d = d.normalized()
		var fore := (ahead + soles[i].z * -0.5).normalized(); var bow := (fore - d * fore.dot(d)).normalized()
		var c := clampf((THIGH * THIGH + long * long - SHIN * SHIN) / (2.0 * THIGH * long), -1.0, 1.0)
		var knee := hip + d * THIGH * c + bow * THIGH * sqrt(1.0 - c * c); var ankle := hip + d * long
		out[3 + i * 3] = Transform3D(_along((hip - knee).normalized(), bow), hip)
		out[4 + i * 3] = Transform3D(_along((knee - ankle).normalized(), bow), knee)
		out[5 + i * 3] = Transform3D(soles[i], ankle)
	# Arms swing against the legs, spread out in the air, or hold a box.
	_spread = lerpf(_spread, clampf(_time * 2.5, 0.0, 1.0) if air and _jumped else 0.0, 0.08)
	_hold = lerpf(_hold, 1.0 if held else 0.0, 0.1)
	for i in 2:
		var s := -1.0 if i == 0 else 1.0; var swing := -steps * s * (0.75 if v < 1.5 else 0.6)
		var elbow := lerpf(0.22, 1.2, smoothstep(1.2, 2.6, v)) + maxf(swing, 0.0) * 0.2
		var out_by := 0.10 + 0.95 * _spread; swing = lerpf(swing + _squat * -1.6, 0.35, _spread); elbow = lerpf(elbow, 0.55, _spread)
		swing = lerpf(swing, 0.38, _hold); elbow = lerpf(elbow, 1.08, _hold); out_by = lerpf(out_by, -0.02, _hold)
		var arm := body * Basis(Vector3.BACK, s * out_by) * Basis(Vector3.RIGHT, swing)
		var a := Transform3D(arm, chest * Vector3(s * 0.205, 0.423, 0.004)); out[9 + i * 3] = a
		var l := Transform3D(arm * Basis(Vector3.RIGHT, elbow), a * Vector3(0, -0.285, 0)); out[10 + i * 3] = l
		out[11 + i * 3] = Transform3D(l.basis, l * Vector3(0, -0.256, 0))
	return out

var _sway := 0.0
var _twist := 0.0
var _gaze := 0.0
var _spread := 0.0
var _hold := 0.0

func keep(_dt: float) -> void:
	if ground == null: return
	_a = _b
	if mode_now == LOOSE: _b = _limbs()
	else:
		_b = _pose()
		if mode_now == RISE:
			var k := smoothstep(0.0, 1.0, clampf(_time / 1.1, 0.0, 1.0))
			for i in _b.size(): _b[i] = (_start[i] as Transform3D).interpolate_with(_b[i], k)
	if _a.is_empty(): _a = _b
	if held: held.global_transform = Transform3D((_b[1] as Transform3D).basis, (_b[1] as Transform3D) * Vector3(0, 0.0, -0.40))

func show_at(k: float) -> void:
	for i in _nodes.size(): _nodes[i].global_transform = (_a[i] as Transform3D).interpolate_with(_b[i], k)
	var p := (_a[0] as Transform3D).origin.lerp((_b[0] as Transform3D).origin, k)
	var y := p.y - HIP + 0.02 if mode_now != LOOSE else maxf(p.y - 0.6, ground.height(p.x, p.z) - 0.3)
	# The camera follows the body, but calmly.
	_eye.x = p.x; _eye.z = p.z; _eye.y = y if absf(_eye.y - y) > 3.0 else lerpf(_eye.y, y, 0.12)

var _eye := Vector3(0, -1e6, 0)
func shown() -> Transform3D: return Transform3D(Basis(Vector3.UP, face), _eye)

func _show(on: bool) -> void:
	for n in _nodes: n.visible = on

# ------------------------------------------------------------ Falling, and getting up

const LIMBS := {                # middle, size (length and radius, or a box) and mass
	pelvis = [Vector3(0, 0.02, 0), Vector3(0.26, 0.12, 0.13), 9.0], chest = [Vector3(0, 0.23, 0), Vector3(0.30, 0.42, 0.19), 22.0], head = [Vector3(0, 0.12, 0), Vector3(0.14, 0.22, 0.17), 3.0],
	thigh = [Vector3(0, -0.2075, 0), Vector2(0.40, 0.058), 6.0], shin = [Vector3(0, -0.19, 0), Vector2(0.37, 0.045), 3.5], foot = [Vector3(0, -0.045, -0.048), Vector3(0.09, 0.08, 0.25), 1.3],
	upper = [Vector3(0, -0.14, 0), Vector2(0.28, 0.048), 2.5], fore = [Vector3(0, -0.20, 0), Vector2(0.42, 0.040), 2.2]}
const LINKS := [["chest", "pelvis", 0.35, 0.3], ["head", "chest", 0.5, 0.6], ["thighL", "pelvis", 0.9, 0.3], ["thighR", "pelvis", 0.9, 0.3], ["shinL", "thighL"], ["shinR", "thighR"], ["footL", "shinL"], ["footR", "shinR"],
	["upperL", "chest", 1.3, 0.8], ["upperR", "chest", 1.3, 0.8], ["foreL", "upperL"], ["foreR", "upperR"]]

func fall(with: Vector3) -> void:
	if mode_now == LOOSE: return
	_drop(); mode_now = LOOSE; _time = 0.0; _on = 0.0; _skid = 0.0; _press = 0.0; _jumped = false
	if _b.is_empty(): _b = _pose()
	for i in PARTS.size():
		var name_ := PARTS[i]; if name_.begins_with("hand"): continue
		var spec: Array = LIMBS[name_.trim_suffix("L").trim_suffix("R")]
		var b := RigidBody3D.new(); b.mass = spec[2]; b.collision_layer = 4; b.collision_mask = 3; b.top_level = true
		b.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; b.linear_damp = 0.0; b.angular_damp = 2.5        # stiff joint motors
		var m := PhysicsMaterial.new(); m.friction = 0.7; m.bounce = 0.08; b.physics_material_override = m
		var c := CollisionShape3D.new()
		if spec[1] is Vector2: var s := CapsuleShape3D.new(); s.height = spec[1].x; s.radius = spec[1].y; c.shape = s
		else: var s := BoxShape3D.new(); s.size = spec[1]; c.shape = s
		c.position = spec[0]; b.add_child(c)
		b.transform = _b[i]; add_child(b); b.global_transform = _b[i]
		b.linear_velocity = with * (1.0 + 0.25 * ((_b[i] as Transform3D).origin.y - global_position.y - 0.9)); _bodies[name_] = b
	for l: Array in LINKS:
		var a: RigidBody3D = _bodies[l[1]]; var b: RigidBody3D = _bodies[l[0]]; var j: Joint3D
		var t := b.global_transform
		if l.size() > 2:
			var q := ConeTwistJoint3D.new(); q.swing_span = l[2]; q.twist_span = l[3]; j = q
			j.transform = Transform3D(a.global_basis * Basis(Vector3.BACK, PI / 2), t.origin)
		else:
			var q := HingeJoint3D.new(); q.set_flag(HingeJoint3D.FLAG_USE_LIMIT, true); j = q
			var way := -1.0 if l[0].begins_with("shin") else 1.0
			# Now is the zero of a hinge, so its limits count from the bend it has.
			var bend := (a.global_basis.inverse() * b.global_basis).get_euler().x
			var lim := [-2.3, 0.0] if way < 0 else ([-0.05, 2.3] if l[0].begins_with("fore") else [-0.7, 0.5])
			q.set_param(HingeJoint3D.PARAM_LIMIT_LOWER, minf(-(lim[1] - bend), 0.0)); q.set_param(HingeJoint3D.PARAM_LIMIT_UPPER, maxf(-(lim[0] - bend), 0.0))
			j.transform = Transform3D(a.global_basis * Basis(Vector3.UP, PI / 2), t.origin)
		j.top_level = true; var place := j.transform; add_child(j); j.global_transform = place
		j.node_a = a.get_path(); j.node_b = b.get_path(); _bodies["joint" + l[0]] = j

func _limbs() -> Array:
	var out := []
	for i in PARTS.size():
		if PARTS[i].begins_with("hand"): out.append((out[i - 1] as Transform3D) * Transform3D(Basis(), Vector3(0, -0.256, 0)))
		else: out.append((_bodies[PARTS[i]] as RigidBody3D).global_transform)
	return out

func _loose(_dt: float) -> void:
	var p: RigidBody3D = _bodies.pelvis; global_position = Vector3(p.global_position.x, ground.height(p.global_position.x, p.global_position.z), p.global_position.z)
	speed = p.linear_velocity.length(); pace = Vector3(p.linear_velocity.x, 0, p.linear_velocity.z)
	if _time > 1.6 and speed < 0.25 and charge > 0.0 or _time > 12.0: _rise()

func _rise() -> void:
	_start = _limbs(); var c: Transform3D = _start[1]
	var f := -c.basis.z if absf(c.basis.z.y) < 0.75 else (c.basis.y if c.basis.z.y > 0 else -c.basis.y)
	face = atan2(-f.x, -f.z); pace = Vector3.ZERO; climb = 0.0; speed = 0.0; _lean = Vector2.ZERO
	var p := (_start[0] as Transform3D).origin; global_position = Vector3(p.x, _floor(p.x, p.z, p.y), p.z)
	_unloose(); mode_now = RISE; _time = 0.0; _squat = 0.36; _squat_v = 0.0; _plant_both(); velocity = Vector3.ZERO; rotation = Vector3(0, face, 0)

func _unloose() -> void:
	for n: Node in _bodies.values(): n.queue_free()
	_bodies.clear()

# ------------------------------------------------------------ Boxes and machines

func _near_box() -> RigidBody3D:
	if world == null or not "boxes" in world or mode_now != GROUND: return null
	var best: RigidBody3D = null; var near := 1.25
	for b: RigidBody3D in world.boxes:
		var d := b.global_position.distance_to(global_position + Vector3.UP * 0.2)
		if d < near and not b.freeze: near = d; best = b
	return best

func _near_machine() -> Node3D:
	if world == null or mode_now != GROUND: return null
	for m: Node3D in world.machines:
		if m is Rover and m.global_position.distance_to(global_position) < 5.5 and m.linear_velocity.length() < 0.5: return m
	return null

func _pick_up(b: RigidBody3D) -> void: held = b; b.freeze = true; b.collision_layer = 0; b.collision_mask = 0; _squat_v += 2.4

func _let_go(v: Vector3) -> void:
	var b := held; held = null; b.collision_layer = 4; b.collision_mask = 7; b.freeze = false; b.linear_velocity = v; b.sleeping = false

func _drop() -> void:
	if held: _let_go(pace)

func _put_down() -> void:
	var p := global_position - Basis(Vector3.UP, face).z * 0.55; p.y = _floor(p.x, p.z, global_position.y) + 0.16
	held.global_position = p; held.global_basis = Basis(Vector3.UP, face); _squat_v += 2.4; _let_go(Vector3.ZERO)

func _throw() -> void:
	# E  the same push as a 5 kg throw of about 4 m on Earth goes much farther here.
	_let_go(pace + Vector3.UP * (3.0 + climb) - Basis(Vector3.UP, face).z * 4.2); held = null; _squat_v += 1.2; power += 400.0

func _step_out() -> void:
	var m := aboard; aboard = null; _show(true)
	var p: Vector3 = m.global_transform * Vector3(0, 0, 4.4); var f := m.global_basis.z
	stand(p.x, p.z, rad_to_deg(atan2(f.x, -f.z))); world.facing = face

func _hints() -> void:
	hint = ""
	if world == null: return
	if held: hint = "E: put down   ·   F: throw"
	elif _near_box(): hint = "E: pick up the box"
	else:
		var m := _near_machine()
		if m: hint = "E: get in the %s" % m.title.to_lower()

func warning() -> String:
	if mode_now == LOOSE: return "Fallen over"
	if charge <= 0.0: return "Battery empty"
	return "Slipping" if _skid > 0.1 else ""

func state() -> Dictionary:
	var n: Vector3 = _faces(global_position.x, global_position.z, global_position.y) if ground else Vector3.UP
	var l := Basis(Vector3.UP, face).inverse() * n
	return {speed = speed, pitch = rad_to_deg(atan2(l.z, l.y)), roll = rad_to_deg(atan2(l.x, l.y)), heading = fposmod(-rad_to_deg(face), 360.0), battery = charge, range_km = charge * BATTERY * 3600.0 / (150.0 / 1.0 + 0.8 * MASS * G), power_kw = power / 1000.0, wheels = [],
		job = [["Last jump", "%.1f m high, %.1f m far" % [last_high, last_long], -1.0], ["Best jump", "%.1f m high, %.1f m far" % [highest, longest], -1.0], ["Carrying", "%d kg tool box" % held.mass if held else "Nothing", -1.0]]}

func noise() -> Array: return [clampf(speed / 6.0, 0.0, 0.5), speed * 5.0, clampf(speed / 5.0, 0.0, 0.4)]

# ------------------------------------------------------------ Footprints

func _footprints() -> void:
	var q := PlaneMesh.new(); q.size = Vector2(0.104, 0.268)
	var s := Shader.new(); s.code = """
shader_type spatial;
render_mode depth_draw_never, shadows_disabled, blend_mul, unshaded;
varying float shade;
void vertex() { shade = COLOR.r; }
void fragment() {
	vec2 p = UV * 2.0 - 1.0; float w = mix(0.78, 1.0, smoothstep(0.35, -0.55, p.y)) - 0.16 * exp(-pow((p.y - 0.25) * 4.0, 2.0));
	float d = 1.0 - smoothstep(0.80, 1.0, length(vec2(pow(abs(p.x / w), 1.0), pow(abs(p.y), 2.2))));
	float bars = smoothstep(0.35, 0.65, abs(fract(UV.y * 10.0) - 0.5) * 2.0);
	ALBEDO = vec3(1.0) - vec3(0.42, 0.46, 0.48) * d * mix(0.55, 1.0, bars) * shade;
}"""
	var m := ShaderMaterial.new(); m.shader = s; q.material = m
	_prints = MultiMesh.new(); _prints.transform_format = MultiMesh.TRANSFORM_3D; _prints.use_colors = true; _prints.mesh = q; _prints.instance_count = 3000; _prints.visible_instance_count = 0
	var n := MultiMeshInstance3D.new(); n.multimesh = _prints; n.top_level = true; n.custom_aabb = AABB(Vector3(-1100, -500, -1100), Vector3(2200, 1000, 2200)); n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; add_child(n)

func _print(p: Vector3, yaw: float, _i: int) -> void:
	if _prints == null: return
	var n: Vector3 = ground.normal(p.x, p.z); var b := _along(n, -Basis(Vector3.UP, yaw).z)
	var k := _printed % 3000; _printed += 1
	_prints.set_instance_transform(k, Transform3D(b, p + n * 0.012 - b.z * 0.048)); _prints.set_instance_color(k, Color(1, 1, 1))
	_prints.visible_instance_count = mini(_printed, 3000)
