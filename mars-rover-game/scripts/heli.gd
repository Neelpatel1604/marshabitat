class_name Heli extends RigidBody3D
## A scout helicopter with six rotors. Every rotor pushes with what the thin air gives it, and a small computer keeps it upright.
## Forward is -z, right is +x, and the origin is on the ground under its middle. docs/heli.md says where the numbers come from.

enum { OFF, SPOOL, FLY, LAND }

const G := 3.71
const AIR := 0.017              # kg/m3
const SOUND := 233.0            # m/s in cold carbon dioxide
const RADIUS := 0.64            # of one rotor, m
const AREA := PI * RADIUS * RADIUS
const TIP := 0.80 * SOUND       # the blade tips never go faster
const FAST := TIP / RADIUS      # rad/s
const EMPTY := 31.0             # kg
const LIFTS := 5.0              # most it carries, kg
const BATTERY := 0.9            # kWh that may be used
const STANDING := 15.0          # W for computer and heating
const PANEL := 0.85             # m2 of solar cells
const LEAN := deg_to_rad(20.0)  # most it tilts
const PACE := 20.0              # m/s, the computer goes no faster
const CLIMB := 3.0              # m/s
const SINK := 2.0
const TURN := deg_to_rad(40.0)  # per second
const LAG := 0.12               # s until a rotor follows an order
const SPRING := 2200.0          # one leg, N/m
const DAMP := 200.0
const TRAVEL := 0.12            # m, then the leg hits its stop
const BREAKS := 2.5             # m/s: a leg folds when it lands harder
const GRIP := 0.6
const FOLD := 1.0               # rad that a broken leg swings up
const WASH := 1.57              # one disc as big as all six together, for the ground effect

var title := "Scout helicopter"
var keys: Array = [["F", "Take off, land"], ["W S", "Tilt forward, back"], ["A D", "Turn"], ["Shift", "Up"], ["X or Ctrl", "Down"], ["Space", "Stop and hold still"], ["G", "Grab or drop a tool box"], ["L", "Lights"], ["R", "Put it upright"], ["]", "Half an hour later: the sun charges it"]]
var gap := 7.0
var aim := 0.9
var views: Array = []
var hint := ""
var ground: Object
var tracks: Tracks
var dust: Dust
var world: Object
var speed := 0.0
var lamps := false

var stage := OFF
var charge := 1.0
var power := 0.0                # W from the battery, less than 0 when the sun charges it
var above := 0.0                # feet over the ground, m
var broken := false
var spin := PackedFloat32Array()        # rad/s of each rotor
var push := PackedFloat32Array()        # N of each rotor
var foot := PackedFloat32Array()        # N on each leg
var travel := PackedFloat32Array()
var folded := PackedByteArray()
var held: RigidBody3D           # the box it carries
var rotors: Array[Vector3] = []
var feet: Array[Vector3] = []
var hips: Array[Vector3] = []
var hook := Vector3(0, 0.43, 0)
var _in := PackedFloat32Array()         # m/s, air that each rotor pulls through itself
var _bend := PackedVector3Array()
var _go := 0.0
var _side := 0.0
var _stop := 0.0
var _up := false
var _down := false
var _height := 0.0              # that it holds
var _held_height := false
var _anchor := Vector3.INF      # place that it holds
var _timer := 0.0
var _hour := -1.0
var _half := 0.2                # half the height of the box
var _mean := 4600.0             # W in flight, smoothed
var _from := {}
var _to := {}
var _shown := Transform3D()
var _model: Node3D
var _parts: Parts
var _blades: Array[MeshInstance3D] = []
var _blurs: Array[MeshInstance3D] = []
var _legs: Array[MeshInstance3D] = []
var _eye: MeshInstance3D
var _lamp: SpotLight3D
var _angles := PackedFloat32Array()

const BLUR := """
shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_never, shadows_disabled;
uniform float strong = 0.0;
void fragment() {
	vec2 q = UV * 2.0 - 1.0; float r = length(q);
	float ring = smoothstep(0.895, 0.90, r) * smoothstep(0.96, 0.955, r);
	ALBEDO = mix(vec3(0.03), vec3(0.45, 0.13, 0.03), ring); ROUGHNESS = 0.6;
	ALPHA = strong * smoothstep(1.0, 0.985, r) * smoothstep(0.05, 0.09, r) * mix(0.55, 0.30, r);
}
"""

func _init(seen := true) -> void:
	for k in 6:
		var a := TAU * k / 6
		rotors.append(Vector3(cos(a) * 1.36, 1.055, -sin(a) * 1.36))
	for k in 4:
		var a := TAU * (k + 0.5) / 4
		feet.append(Vector3(cos(a) * 0.92, 0, -sin(a) * 0.92)); hips.append(Vector3(cos(a) * 0.2, 0.7, -sin(a) * 0.2))
	spin.resize(6); push.resize(6); _in.resize(6); _angles.resize(6)
	foot.resize(4); travel.resize(4); folded.resize(4); _bend.resize(4)
	mass = EMPTY
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM; center_of_mass = Vector3(0, 0.75, 0)
	inertia = Vector3(7, 12, 7)
	can_sleep = false; collision_layer = 3
	linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	linear_damp = 0.0; angular_damp = 0.0
	var m := PhysicsMaterial.new(); m.friction = 0.6; physics_material_override = m
	_solid(Vector3(0, 0.68, 0), Vector3(0.40, 0.34, 0.48)); _solid(Vector3(0, 1.17, 0), Vector3(0.9, 0.04, 0.9))
	for r in rotors: _solid(r - Vector3(0, 0.1, 0), Vector3(0.14, 0.2, 0.14))
	views = [["Camera ball", Transform3D(Basis(Vector3.RIGHT, -0.15), Vector3(0, 0.56, -0.42)), 70.0, false],
		["Camera ball, down", Transform3D(Basis(Vector3.RIGHT, -1.35), Vector3(0, 0.50, -0.40)), 70.0, false]]
	if seen: _build()

func _solid(at: Vector3, size: Vector3) -> void:
	var c := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = size; c.shape = s; c.position = at; add_child(c)

func _part(what: String, at: Vector3) -> MeshInstance3D:
	var n := MeshInstance3D.new(); n.mesh = _parts.meshes[what]; n.position = at; _model.add_child(n); return n

func _build() -> void:
	_parts = Parts.new("res://heli/heli.bin")
	_model = Node3D.new(); _model.top_level = true; add_child(_model)
	_part("body", Vector3.ZERO)
	var e: Array = _parts.head.eye; _eye = _part("eye", Vector3(e[0], e[1], e[2])); _eye.rotation.x = -0.3
	for k in 4: _legs.append(_part("leg%d" % k, hips[k]))
	var shader := Shader.new(); shader.code = BLUR
	var disc := PlaneMesh.new(); disc.size = Vector2.ONE * RADIUS * 2.0
	var cap := CylinderMesh.new(); cap.top_radius = 0.026; cap.bottom_radius = 0.034; cap.height = 0.055
	var metal := StandardMaterial3D.new(); metal.albedo_color = Color(0.5, 0.5, 0.52); metal.metallic = 0.8; metal.roughness = 0.4; cap.material = metal
	for k in 6:
		_blades.append(_part("rotor" if k % 2 == 0 else "rotorb", rotors[k]))
		var hub := MeshInstance3D.new(); hub.mesh = cap; hub.position = rotors[k]; _model.add_child(hub)
		var b := MeshInstance3D.new(); b.mesh = disc; b.position = rotors[k] + Vector3(0, 0.012, 0); b.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var mat := ShaderMaterial.new(); mat.shader = shader; b.material_override = mat; _model.add_child(b); _blurs.append(b)
	_lamp = SpotLight3D.new(); _lamp.position = Vector3(0, 0.7, -0.27); _lamp.rotation.x = -0.6; _lamp.spot_range = 45.0; _lamp.spot_angle = 38.0; _lamp.light_energy = 2.0; _lamp.visible = false; _model.add_child(_lamp)
	lights(false)

# ------------------------------------------------------------ Flying

## Lift per rotor for a rotor speed and the air that comes through it. Blades bite less when more air already moves down.
func _bite(w: float, through: float) -> float:
	return clampf(0.0667 - 0.25 * through / maxf(w * RADIUS, 20.0), 0.0, 0.05)

func _integrate_forces(s: PhysicsDirectBodyState3D) -> void:
	if ground == null: return
	var dt := s.step; var t := s.transform; var up := t.basis.y; var v := s.linear_velocity
	var level := Basis(Vector3.UP, atan2(t.basis.z.x, t.basis.z.z))
	var ahead := -level.z; var right := level.x
	speed = v.dot(ahead)
	above = t.origin.y - float(ground.height(t.origin.x, t.origin.z))
	var on := _legs_push(s, t)
	_stages(dt, t, v, on)
	# What the computer wants: a push, a lean and a turn.
	var want := PackedFloat32Array(); want.resize(6)
	if stage == FLY or stage == LAND:
		var flat := Vector3(v.x, 0, v.z); var pull := Vector3.ZERO
		var most := G * tan(LEAN)
		var still := _stop > 0.1 or stage == LAND or (_go == 0.0 and flat.length() < 1.0)
		if still:
			if flat.length() < 0.5 and _anchor == Vector3.INF: _anchor = t.origin
			pull = -flat * 1.1
			if _anchor != Vector3.INF: pull += Vector3(_anchor.x - t.origin.x, 0, _anchor.z - t.origin.z).limit_length(2.0) * 0.5
		else:
			_anchor = Vector3.INF
			var a := _go * most * clampf((PACE - speed * signf(_go)) / 2.0, 0.0, 1.0)
			pull = ahead * a - right * v.dot(right) * 0.8        # leans into a turn, so it does not slide sideways
		pull = pull.limit_length(most)
		var goal := (Vector3.UP * G + pull).normalized()
		var rise := clampf((_height - t.origin.y) * 1.2, -SINK, CLIMB) if _held_height else 0.0
		if stage == LAND: rise = -clampf(above * 0.5, 0.35, SINK) if flat.length() < 1.5 else 0.0
		elif _up: rise = CLIMB
		elif _down: rise = -minf(SINK, maxf(above * 0.7, 0.5))
		var lift := mass * (G + clampf((rise - v.y) * 3.0, -2.0, 2.0)) / maxf(up.y, 0.6)
		var turn := t.basis.inverse() * s.angular_velocity
		var err := t.basis.inverse() * up.cross(goal)
		var yaw := -_side * TURN
		var twist := Vector3((err.x * 3.0 - turn.x) * 7.0 * inertia.x, (yaw - turn.y) * 2.0 * inertia.y, (err.z * 3.0 - turn.z) * 7.0 * inertia.z)
		twist = Vector3(clampf(twist.x, -30, 30), clampf(twist.y, -3.5, 3.5), clampf(twist.z, -30, 30))
		var peak := 0.0; var extra := PackedFloat32Array(); extra.resize(6)
		for k in 6:
			var r := rotors[k]
			extra[k] = (-r.z * twist.x + r.x * twist.z) / (3.0 * 1.36 * 1.36) - _way(k) * twist.y / (6.0 * 0.13)
			peak = maxf(peak, extra[k])
		var top := AIR * AREA * TIP * TIP * _bite(FAST, _in[0] + v.dot(up))
		var each := minf(lift / 6.0, maxf(top - peak, top * 0.5))      # staying upright goes before height
		for k in 6: want[k] = maxf(each + extra[k], 0.5)
	# What the rotors do.
	var watts := 0.0; var force := 0.0
	for k in 6:
		var at := t.basis * rotors[k]
		var air := v + s.angular_velocity.cross(at - t.basis * center_of_mass)
		var through := air.dot(up); var across := (air - up * through).length()
		var order := 0.0
		if stage == SPOOL: order = FAST * 0.5
		elif want[k] > 0.0: order = minf(sqrt(want[k] / (AIR * AREA * maxf(_bite(spin[k], _in[k] + through), 0.012))) / RADIUS, FAST)
		if charge <= 0.0 or broken: order = 0.0
		spin[k] += (order - spin[k]) * (1.0 - exp(-dt / (LAG if stage >= FLY and order > 0.0 else 1.3)))
		var tip := spin[k] * RADIUS
		push[k] = AIR * AREA * tip * tip * _bite(spin[k], _in[k] + through)
		# Air is pushed down slower near the ground and when it flies forwards, and then the same lift costs less.
		var high := maxf(t.origin.y + at.y - float(ground.height(t.origin.x + at.x, t.origin.z + at.z)), 0.9)
		var near := 1.0 - pow(WASH / (4.0 * high), 2.0)
		var aim_in := push[k] / (2.0 * AIR * AREA * maxf(sqrt(across * across + pow(_in[k] + through, 2.0)), 3.0)) * near
		_in[k] = lerpf(_in[k], aim_in, 1.0 - exp(-dt * 12.0))
		var mu := across / maxf(tip, 20.0)
		var shaft := push[k] * maxf(_in[k] * 1.3 + through, 0.0) + AIR * AREA * tip * tip * tip * 0.0015 * (1.0 + 4.65 * minf(mu * mu, 1.0))
		watts += shaft / 0.85; force += push[k]
		s.apply_force(up * push[k], at)
		if spin[k] > 30.0: s.apply_torque(-up * _way(k) * shaft / spin[k])
		# Blades that hit the ground break.
		var edge := t * (rotors[k] + Vector3(rotors[k].x, 0, rotors[k].z).normalized() * RADIUS)
		if spin[k] > 60.0 and edge.y < float(ground.height(edge.x, edge.z)): _crash()
	s.apply_central_force(-v * v.length() * 0.5 * AIR * 0.35)
	var sun := _sunlight() * clampf(up.y, 0, 1)
	power = watts + STANDING - sun
	if stage >= FLY: _mean = lerpf(_mean, maxf(power, 500.0), dt * 0.1)
	charge = clampf(charge - power * dt / 3.6e6 / BATTERY, 0.0, 1.0)

func _way(k: int) -> float: return 1.0 if k % 2 == 0 else -1.0

func _sunlight() -> float:
	if world == null or not "hour" in world: return 0.0
	return 590.0 * 0.7 * 0.28 * PANEL * maxf(cos((float(world.hour) - 12.0) / 24.0 * TAU) * cos(deg_to_rad(35.2)), 0.0)

func _stages(dt: float, t: Transform3D, v: Vector3, on: int) -> void:
	if not broken and stage != OFF and t.basis.y.y < 0.4: _crash()
	match stage:
		SPOOL:
			_timer += dt
			if _timer > 3.0: stage = FLY; _height = t.origin.y + 3.0; _held_height = true; _anchor = t.origin; _timer = 0.0
		FLY, LAND:
			_timer += dt
			if _timer > 1.5 and on >= 2 and (stage == LAND or _down) and absf(v.y) < 0.6: stage = OFF; return
			if charge < 0.03: stage = LAND
			if stage == LAND: return
			if _up or _down: _held_height = false
			elif not _held_height: _height = t.origin.y + v.y * 0.35; _held_height = true
			# The radar looks ahead and keeps it off rising ground.
			if Vector2(v.x, v.z).length() > 2.0:
				var most := -INF
				for q: float in [0.0, 0.7, 1.5, 2.5, 4.0]: most = maxf(most, ground.height(t.origin.x + v.x * q, t.origin.z + v.z * q))
				if most + 2.5 > _height or (_down and most + 2.5 > t.origin.y): _height = maxf(most + 2.5, _height if _held_height else -INF); _held_height = true; _down = false

## Four springy legs. Gives how many stand on the ground.
func _legs_push(s: PhysicsDirectBodyState3D, t: Transform3D) -> int:
	var on := 0; var middle := t * center_of_mass; var sag := mass * G / 4.0 / SPRING
	for i in 4:
		var place := feet[i]
		if folded[i]: place = hips[i] + (feet[i] - hips[i]).rotated(_hinge(i), FOLD)
		var p := t * place
		var deep: float = float(ground.height(p.x, p.z)) - p.y
		travel[i] = clampf(deep, -sag, TRAVEL)
		foot[i] = 0.0
		if deep < -sag: _bend[i] = Vector3.ZERO; continue
		on += 1
		var n: Vector3 = ground.normal(p.x, p.z)
		var v := s.linear_velocity + s.angular_velocity.cross(p - middle)
		var hit := -v.dot(n)
		if hit > BREAKS and not broken:             # two legs give way, so it falls over
			folded[i] = 1; folded[(i + 1) % 4] = 1; _crash(); continue
		var f := clampf(SPRING * (deep + sag) + DAMP * hit + 20000.0 * maxf(deep - TRAVEL, 0.0), 0.0, 3000.0)
		foot[i] = f
		var slide := v.slide(n)
		_bend[i] = (_bend[i].slide(n) + slide * s.step).limit_length(GRIP * f / 6000.0)
		s.apply_force(n * f + (-_bend[i] * 6000.0 - slide * 60.0).limit_length(GRIP * f), p - t.origin)
	return on

func _hinge(i: int) -> Vector3: return Vector3(feet[i].x, 0, feet[i].z).normalized().cross(Vector3.UP)

func _crash() -> void:
	broken = true; stage = OFF; _drop()

# ------------------------------------------------------------ What main.gd asks of every machine

func stand(x: float, z: float, heading: float) -> void:
	var n: Vector3 = ground.normal(x, z)
	var f := Vector3.FORWARD.rotated(Vector3.UP, -deg_to_rad(heading)).slide(n).normalized()
	var b := Basis(f.cross(n), n, -f); var top := -INF
	for q in feet:
		var p := b * q
		top = maxf(top, float(ground.height(x + p.x, z + p.z)) - p.y)
	_drop(); broken = false; stage = OFF; folded.fill(0); spin.fill(0.0); push.fill(0.0); _in.fill(0.0); _bend.fill(Vector3.ZERO); _anchor = Vector3.INF
	global_transform = Transform3D(b, Vector3(x, top + 0.02, z)); linear_velocity = Vector3.ZERO; angular_velocity = Vector3.ZERO
	var id := get_rid()
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_TRANSFORM, global_transform)
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_LINEAR_VELOCITY, Vector3.ZERO)
	PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_ANGULAR_VELOCITY, Vector3.ZERO)

func drive(go: float, side: float, stop: float, _look: float, fast: bool) -> void:
	_go = go; _side = side; _stop = stop; _up = fast
	if fast and stage == OFF and not broken and charge > 0.05: _start()

func _start() -> void: stage = SPOOL; _timer = 0.0

func press(key: int) -> String:
	match key:
		KEY_F:
			if broken: return "Broken: press R"
			match stage:
				OFF:
					if charge < 0.05: return "Battery too low to take off"
					_start(); return "Rotors starting"
				SPOOL: stage = OFF; return "Rotors stopping"
				FLY: stage = LAND; _anchor = Vector3.INF; return "Landing"
				LAND:
					if charge < 0.05: return "Battery too low"
					stage = FLY; _height = global_position.y; _held_height = true; return "Landing stopped"
		KEY_X, KEY_CTRL: _down = true
		KEY_G: return _grab()
		KEY_L: lights(not lamps)
		KEY_R:
			if stage != OFF and not broken: return "Land first"
			var f := -global_basis.z; var flat := Vector2(f.x, f.z)
			stand(global_position.x, global_position.z, rad_to_deg(atan2(f.x, -f.z)) if flat.length() > 0.1 else 0.0); keep(0.0); keep(0.0)
	return ""

func release(key: int) -> void:
	if key in [KEY_X, KEY_CTRL]: _down = false

func lights(on: bool) -> void:
	lamps = on
	if _parts: _parts.set_all("lamps", 1.0 if on else 0.0); _lamp.visible = on

## The box that the hook can reach, or null.
func _near() -> RigidBody3D:
	if world == null or not "boxes" in world: return null
	var best: RigidBody3D = null; var least := 0.9; var h := global_transform * hook
	for b in world.boxes:
		if not is_instance_valid(b) or b.freeze: continue
		var d: Vector3 = b.global_position - h
		if Vector2(d.x, d.z).length() < 0.6 and d.length() < least: least = d.length(); best = b
	return best

func _grab() -> String:
	if held: _drop(); return "Box dropped"
	var b := _near()
	if b == null: return "No box under the hook"
	if b.mass > LIFTS: return "Too heavy: it lifts %d kg" % int(LIFTS)
	held = b; b.freeze = true; add_collision_exception_with(b); mass = EMPTY + b.mass; _half = 0.2
	for c in b.get_children():
		if c is CollisionShape3D and c.shape is BoxShape3D: _half = c.shape.size.y / 2.0
	_carry(global_transform)
	return "Box on the hook"

func _carry(t: Transform3D) -> void:
	held.global_transform = Transform3D(t.basis, t * (hook - Vector3(0, _half + 0.03, 0)))

func _drop() -> void:
	if held == null: return
	if is_instance_valid(held):
		held.freeze = false; held.linear_velocity = linear_velocity; remove_collision_exception_with(held)
	held = null; mass = EMPTY

func keep(dt: float) -> void:
	_from = _to
	for k in 6: _angles[k] = fposmod(_angles[k] + _way(k) * spin[k] * dt, TAU)
	_to = {at = global_transform, spin = _angles.duplicate(), travel = travel.duplicate()}
	if _from.is_empty(): _from = _to
	hint = ""
	if held:
		_carry(global_transform)
		var p := held.global_position
		if p.y - _half < float(ground.height(p.x, p.z)) + 0.01: _drop()
		else: hint = "G: drop the box"
	elif _near(): hint = "G: grab the box"
	# Time that is skipped with the ] key also charges it.
	if world != null and "hour" in world:
		if _hour >= 0.0 and stage == OFF:
			var gone := fposmod(float(world.hour) - _hour, 24.0)
			if gone > 0.1 and gone < 1.0: charge = clampf(charge + (_sunlight() - STANDING) * gone * 3699.0 / 3.6e6 / BATTERY, 0.0, 1.0)
		_hour = world.hour
	if dust == null or dt == 0.0 or above > 5.0: return
	var blow := 0.0
	for k in 6: blow += push[k] / 20.0 / 6.0
	blow *= clampf(1.0 - above / 5.0, 0.0, 1.0)
	if blow < 0.05: return
	for k in 6:
		var a := randf() * TAU; var out := Vector3(cos(a), 0, sin(a)); var p := global_position + out * randf_range(0.8, 2.4)
		p.y = ground.height(p.x, p.z)
		dust.kick(k, p, out * 5.0 * blow + Vector3(0, 0.8 * blow, 0), blow * 0.9)

func show_at(k: float) -> void:
	_shown = (_from.at as Transform3D).interpolate_with(_to.at, k)
	if held: _carry(_shown)
	if _model == null: return
	_model.global_transform = _shown
	for i in 6:
		var fast := smoothstep(25.0, 90.0, spin[i])          # too fast for the eye: a grey disc instead of blades
		_blades[i].visible = fast < 0.9; _blades[i].rotation.y = lerp_angle(_from.spin[i], _to.spin[i], k)
		_blurs[i].visible = fast > 0.02; (_blurs[i].material_override as ShaderMaterial).set_shader_parameter("strong", fast)
	for i in 4:
		var a := FOLD if folded[i] else lerpf(_from.travel[i], _to.travel[i], k) / 0.72
		_legs[i].basis = Basis(_hinge(i), a)

func shown() -> Transform3D: return _shown

func warning() -> String:
	if broken: return "Broken: press R"
	if charge <= 0.0: return "Battery empty"
	if stage == LAND and charge < 0.03: return "Battery empty soon: landing by itself"
	if stage >= FLY and charge < 0.15: return "Battery low: land"
	if stage == FLY and _down and above < 6.0 and Vector2(linear_velocity.x, linear_velocity.z).length() > 3.0: return "Slow down before you land"
	return ""

func left() -> float: return charge * BATTERY * 3.6e6 / _mean         # s of flight

func state() -> Dictionary:
	var b := global_basis; var f := -b.z; var s := left()
	var jobs := [["Height above ground", "%.1f m" % maxf(above, 0.0), -1], ["Flight time left", "%d:%02d" % [int(s / 60.0), int(s) % 60], charge], ["Climb", "%+.1f m/s" % (linear_velocity.y if absf(linear_velocity.y) > 0.05 else 0.0), -1]]
	if held: jobs.append(["On the hook", "%.1f kg" % held.mass, held.mass / LIFTS])
	return {speed = linear_velocity.length() * (signf(speed) if absf(speed) > 0.05 else 1.0), pitch = rad_to_deg(asin(clampf(f.y, -1, 1))), roll = rad_to_deg(asin(clampf(-b.x.y, -1, 1))),
		heading = fposmod(rad_to_deg(atan2(f.x, -f.z)), 360.0), battery = charge, range_km = s * 15.0 / 1000.0, power_kw = power / 1000.0,
		mode = ["Standing", "Starting", "Flying", "Landing"][stage], assist = true, wheels = [], job = jobs}

func noise() -> Array:
	var fast := 0.0
	for w in spin: fast += w / FAST / 6.0
	return [clampf(power / 7000.0, 0, 1), fast * 60.0, fast * 0.4]
