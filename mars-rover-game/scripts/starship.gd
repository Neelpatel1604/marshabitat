class_name Starship extends RigidBody3D
## Starship, 52 m tall, for flying the last minute of a Mars landing. Its nose is +y, the door faces -z and the heat tiles face +z.
## One engine can't be turned down far enough to hover, so a landing is one long braking that has to end just at the ground.
## S = a source, E = our estimate (see docs/starship.md).

const G := 3.71
const EMPTY := 100000.0         # S  kg
const CARGO := 100000.0         # S  a goal
const FUEL := 90000.0           # E  kept for the landing
const PUSH := 2.75e6            # S  N for each engine
const LEAST := 0.4              # S  an engine can't go lower than this
const BURN := 800.0             # S  kg/s for each engine: push / (350 s x 9.81)
const AIR := 0.017              # S  kg/m3
const TALL := 52.0
const LEG_HOLDS := 5.0          # E  m/s
const MIDDLE := 20.0            # E  height of the middle of the mass
const FROM := Vector3(3600, 6200, 2600)       # start of the landing, seen from the landing place
const V0 := Vector3(-260, -290, -190)

var title := "Starship"
var keys: Array = [["Shift", "More engine power"], ["X", "Less engine power"], ["W A S D", "Tilt it"], ["Space", "Engines off"], ["T", "Landing computer on or off"], ["G", "Legs, or the cargo door on the ground"], ["R", "Start the landing again"]]
var gap := 95.0
var aim := 13.0
var views: Array = [["Down", Transform3D(Basis.from_euler(Vector3(deg_to_rad(-80), 0, 0)), Vector3(0, 15, -6.5)), 80.0, true], ["Nose", Transform3D(Basis.from_euler(Vector3(deg_to_rad(-55), 0, 0)), Vector3(0, 47, -5.2)), 75.0, true]]
var hint := ""
var world: Node
var ground: Object
var tracks: Tracks
var dust: Dust
var speed := 0.0
var fuel := FUEL
var throttle := 0.0             # 0..1 of three engines, what is asked for
var lit := 0                    # engines burning
var level := 0.0                # how hard each of them burns
var computer := true
var landed := true
var broken := false
var legs := 1.0                 # 1 is out
var door := 0.0
var spot := Vector3.ZERO        # where it should land
var report := ""

var _legs_out := true
var _door_open := false
var _want := Vector2.ZERO       # tilt asked for, east and south
var _look := 0.0
var _go_time := 0.0             # seconds until touchdown, by the computer's plan
var _burning := false
var _settled := 0.0
var _hit := 0.0
var _cut := false               # it is down: engines off
var _flying := false
var _parts: Parts
var _nodes := {}
var _from := Transform3D()
var _to := Transform3D()
var _shown := Transform3D()
var _flames: Array[MeshInstance3D] = []
var _flame_mat: Array[ShaderMaterial] = []
var _glow: OmniLight3D
var _swing := Vector2.ZERO      # how the engines are turned
var _blast: MultiMesh
var _blast_mat: ShaderMaterial
var _bi := 0
var _owe := 0.0
var _now := 0.0
var _feet: Array[CollisionShape3D] = []

func _init(seen := true) -> void:
	mass = EMPTY + CARGO + FUEL; collision_layer = 3; collision_mask = 1; can_sleep = false
	center_of_mass_mode = CENTER_OF_MASS_MODE_CUSTOM; center_of_mass = Vector3(0, MIDDLE, 0); continuous_cd = true
	linear_damp_mode = DAMP_MODE_REPLACE; linear_damp = 0.0; angular_damp_mode = DAMP_MODE_REPLACE; angular_damp = 0.02
	var m := PhysicsMaterial.new(); m.friction = 0.7; m.bounce = 0.0; physics_material_override = m
	_shape(CylinderShape3D.new(), Vector3(0, 2.3 + 19.2, 0), 4.5, 38.4)
	var nose := ConvexPolygonShape3D.new(); var pts := PackedVector3Array()
	for r in [[4.5, 40.6], [3.4, 47.0], [1.6, 52.0], [0.2, 54.2]]:
		for i in 12: pts.append(Vector3(r[0] * cos(TAU * i / 12), r[1], r[0] * sin(TAU * i / 12)))
	nose.points = pts; var c := CollisionShape3D.new(); c.shape = nose; add_child(c)
	for a: float in [54.0, 126.0, 204.0, 248.0, 292.0, 336.0]:
		var s := CylinderShape3D.new(); s.radius = 1.1; s.height = 0.5; var f := CollisionShape3D.new(); f.shape = s
		f.position = Vector3(7.5 * cos(deg_to_rad(a)), 0.19, -7.5 * sin(deg_to_rad(a))); add_child(f); _feet.append(f)
	contact_monitor = true; max_contacts_reported = 8
	if seen: _looks()

func _shape(s: CylinderShape3D, at: Vector3, r: float, h: float) -> void:
	s.radius = r; s.height = h; var c := CollisionShape3D.new(); c.shape = s; c.position = at; add_child(c)

# ------------------------------------------------------------ Orders

## Stands it on the ground. Later landings aim for this place.
func stand(x: float, z: float, heading: float) -> void:
	spot = Vector3(x, ground.height(x, z), z)
	_put(Transform3D(Basis(Vector3.UP, -deg_to_rad(heading)), spot + Vector3(0, 0.07, 0)), Vector3.ZERO)
	fuel = FUEL; legs = 1.0; _legs_out = true; landed = true; _flying = false; broken = false; throttle = 0.0; lit = 0; report = ""; door = 0.0; _door_open = false

## The start of a landing: 6 km up, about 440 m/s, heat tiles first.
func begin() -> void:
	var v := V0; var z := (-v).normalized()                # the tiles, +z, face where it flies
	var tiles := -z; var side := Vector3.UP.cross(tiles).normalized(); var b := Basis(side, tiles.cross(side), tiles)
	_put(Transform3D(b, spot + FROM), v)
	fuel = FUEL; legs = 0.0; _legs_out = false; landed = false; _flying = true; broken = false; throttle = 0.0; lit = 0; _burning = false; report = ""; _door_open = false; door = 0.0; _settled = 0.0; _hit = 0.0; _cut = false

func _put(t: Transform3D, v: Vector3) -> void:
	mass = EMPTY + CARGO + FUEL; transform = t; linear_velocity = v; angular_velocity = Vector3.ZERO; _from = t; _to = t; _shown = t
	if is_inside_tree():
		var id := get_rid()
		PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_TRANSFORM, t); PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_LINEAR_VELOCITY, v); PhysicsServer3D.body_set_state(id, PhysicsServer3D.BODY_STATE_ANGULAR_VELOCITY, Vector3.ZERO)

func drive(go: float, side: float, stop: float, look: float, fast: bool) -> void:
	_look = look
	var w := Basis(Vector3.UP, look) * Vector3(side, 0, -go); _want = Vector2(w.x, w.z).limit_length(1.0)
	if world and world.machine() != self or broken: return
	var dt := get_process_delta_time()
	var less := Input.is_physical_key_pressed(KEY_X) or Input.is_physical_key_pressed(KEY_CTRL)
	if stop > 0.5: throttle = 0.0; if _flying: computer = false
	if fast or less:
		if _flying: computer = false
		throttle = clampf(throttle + (0.45 if fast else -0.45) * dt, 0.0, 1.0)
	if _want.length() > 0.2 and _flying: computer = false

func press(key: int) -> String:
	match key:
		KEY_E, KEY_R:
			if landed or key == KEY_R: begin(); return "The computer lands it. Touch the controls to fly it yourself"
		KEY_T:
			computer = not computer; return "Landing computer " + ("on" if computer else "off")
		KEY_G:
			if landed: _door_open = not _door_open
			else: _legs_out = not _legs_out
	return ""

func release(_key: int) -> void: pass
func lights(_on: bool) -> void: pass

# ------------------------------------------------------------ Flight

func height() -> float: return global_position.y - ground.height(global_position.x, global_position.z)

## Turns a wanted push into a number of engines and how hard they burn. Below one engine's lowest, nothing burns.
func _engines(push: float) -> void:
	lit = 0; level = 0.0
	if push < PUSH * LEAST * 0.7 or fuel <= 0.0: return
	lit = clampi(ceili(push / (PUSH * 0.92)), 1, 3); level = clampf(push / (PUSH * lit), LEAST, 1.0)
	if lit > 1 and push / (PUSH * lit) < LEAST: lit -= 1; level = clampf(push / (PUSH * lit), LEAST, 1.0)

func _physics_process(dt: float) -> void:
	if ground == null: return
	mass = EMPTY + CARGO + fuel; inertia = Vector3(mass * 215.0, mass * 11.0, mass * 215.0)
	angular_damp = 0.02 if _flying else 2.0               # on the ground, the legs level it and take up its rocking
	var up := global_basis.y; var v := linear_velocity; var h := height(); speed = v.length()
	if h > 0.5 and throttle > 0.0 and not _flying and lit > 0: _flying = true; landed = false; computer = false; _settled = 0.0
	var aimed := up                                      # where the nose should point
	if broken: throttle = 0.0; _engines(0.0)
	elif _flying:
		if computer: aimed = _compute(h, v, dt)
		else:
			aimed = Vector3(_want.x * 0.5, 1.0, _want.y * 0.5).normalized(); _engines(throttle * 3.0 * PUSH)
	else: _engines(throttle * 3.0 * PUSH)
	if lit > 0:
		apply_central_force(up * lit * level * PUSH); fuel = maxf(fuel - BURN * lit * level * dt, 0.0)
	# Thin air still brakes a falling ship: broadside it has seven times the area.
	var along := up * v.dot(up); var across := v - along
	apply_central_force(-0.5 * AIR * v.length() * (along * 64.0 * 0.9 + across * 470.0 * 1.2))
	if _flying or (lit > 0 and h > 0.3): _steer(aimed, dt)
	legs = move_toward(legs, float(_legs_out), dt / 4.0); door = move_toward(door, float(_door_open and landed), dt / 8.0)
	for f in _feet: f.disabled = legs < 0.9 or broken
	_touch(h, dt)
	if h < 90.0 and lit > 0: _blow(h, dt)

## Swings the nose towards a direction. Burning engines turn it well, small thrusters and flaps only slowly.
func _steer(aimed: Vector3, dt: float) -> void:
	var up := global_basis.y; var w := angular_velocity
	var most := 0.06 + 0.24 * clampf(lit * level, 0.0, 1.0)     # E  rad/s2
	var turn := up.cross(aimed); var s := turn.length(); var a := atan2(s, up.dot(aimed))
	turn = turn / s if s > 1e-4 else global_basis.x
	var fastest := minf(sqrt(1.1 * most * a), 0.55)
	var need := (turn * fastest - (w - up * w.dot(up))) * 2.2
	need = need.limit_length(most) - up * w.dot(up) * 0.4
	apply_torque(global_basis * ((global_basis.inverse() * need) * inertia))
	var l := global_basis.inverse() * need; _swing = _swing.lerp(Vector2(l.x, l.z) / 0.3, minf(dt * 8.0, 1.0))

## The landing computer. High up it waits, then plans one curve that ends just above the landing place, then comes straight down.
func _compute(h: float, v: Vector3, dt: float) -> Vector3:
	var m := mass; var top := 3.0 * PUSH / m
	var p := global_position; var level_v := Vector3(v.x, 0, v.z); var off := Vector3(spot.x - p.x, 0, spot.z - p.z)
	if h < 420.0: _legs_out = true
	if _cut or h < 0.25: _cut = true; _engines(0.0); return Vector3.UP
	var need := Vector3.ZERO
	const GATE := 45.0; const RATE := 2.1                  # height where it comes straight down, and how it brakes there
	if h > GATE + 4.0 and not (_burning and _go_time < 1.2):
		var goal := spot + Vector3(0, GATE, 0); var end := Vector3(0, -sqrt(2.0 * RATE * GATE), 0)
		if not _burning:
			var best := 1e9; var way := Vector3.UP
			for i in 60:
				var t := 8.0 + i; var c := _curve(goal - p, v, end, t); var a := maxf(c.length(), _late(goal - p, v, end, t).length())
				if a < best: best = a; _go_time = t; way = c.normalized()
			if best < 0.62 * top and h > 700.0:           # not yet: fall with the tiles in front
				lit = 0; level = 0.0
				var side := v.cross(Vector3.UP).normalized()
				return side.cross(v).normalized() if best < 0.42 * top else way      # turn round in time
			_burning = true
		_go_time -= dt; need = _curve(goal - p, v, end, maxf(_go_time, 1.0))
		var hard := maxf(need.length(), _late(goal - p, v, end, maxf(_go_time, 1.0)).length())
		if hard > 0.8 * top:                              # more than it should push: take longer, if that helps
			var other := maxf(_curve(goal - p, v, end, _go_time + 0.2).length(), _late(goal - p, v, end, _go_time + 0.2).length())
			if other < hard: _go_time += 2.0 * dt
	else:
		var goal_v := -sqrt(2.0 * RATE * maxf(h - 0.2, 0.0) + 0.6)
		need = Vector3(0, G + RATE + (goal_v - v.y) * 1.6, 0)
		var a := (off * 0.10 - level_v * 0.65).limit_length(1.0 if h > 8.0 else 0.5); need += a
	need.y = maxf(need.y, 0.5)
	var aimed := need.normalized()
	if h < 60.0: aimed = Vector3(aimed.x, maxf(aimed.y, 0.0), aimed.z).normalized()
	var fits := maxf(global_basis.y.dot(aimed), 0.0)
	_engines(need.length() * m * fits if fits > 0.75 else (PUSH * LEAST if fits > 0.2 else 0.0))
	throttle = lit * level / 3.0
	return aimed

## The push needed now, gravity included, to be at a place with a speed after t seconds.
func _curve(way: Vector3, v: Vector3, end: Vector3, t: float) -> Vector3:
	return (way - v * t) * 6.0 / (t * t) - (end - v) * 2.0 / t + Vector3(0, G, 0)

## And the push at the end of that same curve.
func _late(way: Vector3, v: Vector3, end: Vector3, t: float) -> Vector3:
	return (way - v * t) * -6.0 / (t * t) + (end - v) * 4.0 / t + Vector3(0, G, 0)

func _touch(h: float, dt: float) -> void:
	if not _flying: return
	if get_contact_count() == 0 or h > 60.0: _hit = linear_velocity.length() if h < 60 else 0.0; _settled = 0.0; return
	if not broken and (_hit > LEG_HOLDS or legs < 0.9 or global_basis.y.y < 0.85):
		broken = true; computer = false; report = "Crashed at %.0f km/h. R: try again" % (_hit * 3.6); apply_torque_impulse(global_basis.x * mass * 60.0)
	if broken: return
	if computer: _cut = true
	if computer or throttle < 0.12: throttle = 0.0; lit = 0; level = 0.0
	if lit == 0: _settled += dt
	if _settled > 1.5:
		_flying = false; landed = true; _burning = false; throttle = 0.0
		var d := Vector2(global_position.x - spot.x, global_position.z - spot.z).length()
		report = "Landed at %.1f km/h, %.0f m from the mark, %.0f t of fuel left" % [_hit * 3.6, d, fuel / 1000.0]
		if world and world.machine() == self: world.say(report)

# ------------------------------------------------------------ What main.gd asks

func keep(_dt: float) -> void:
	_from = _to; _to = global_transform
	hint = ""
	if landed: hint = "E: fly a landing   ·   G: %s the cargo door" % ("shut" if _door_open else "open")
	elif broken: hint = report

func show_at(k: float) -> void:
	_shown = _from.interpolate_with(_to, k)
	if _parts == null: return
	var j: Dictionary = _parts.head.joints; var ax: Dictionary = _parts.head.axes
	for n: String in _nodes:
		var t := Transform3D()
		if j.has(n):
			var b := Basis(); t.origin = _v(j[n])
			if n.begins_with("leg"): b = Basis(_v(ax[n]).normalized(), (1.0 - smoothstep(0.0, 1.0, legs)) * -deg_to_rad(134))
			elif n.begins_with("flap"):
				var s := -1.0 if n in ["flap0", "flap1"] else 1.0; var up := 0.35 * float(_flying and lit == 0)
				b = Basis(_v(ax[n]).normalized(), s * clampf(up + _swing.x * (0.25 if n in ["flap1", "flap3"] else -0.25) + _swing.y * s * 0.2, -0.2, 0.9) * float(_flying))
			elif n.begins_with("engine"): b = Basis.from_euler(Vector3(clampf(-_swing.x, -1, 1), 0, clampf(-_swing.y, -1, 1)) * 0.2 * float(lit > 0))
			elif n == "door": b = Basis(Vector3.RIGHT, -deg_to_rad(100.0) * (1.0 - smoothstep(0.0, 1.0, door)))
			t.basis = b
		(_nodes[n] as Node3D).transform = t
	_nodes.crane.visible = door > 0.97
	for n: Node3D in _nodes.values(): n.global_transform = _shown * n.transform
	for i in 3:
		var on := i < lit; _flames[i].visible = on
		if on:
			var e: Transform3D = (_nodes["engine%d" % i] as Node3D).global_transform
			_flames[i].global_transform = e * Transform3D(Basis().scaled(Vector3(1, 0.65 + 0.6 * level, 1)), Vector3(0, -2.3, 0))
			_flame_mat[i].set_shader_parameter("power", level); _flame_mat[i].set_shader_parameter("floor_at", height())
	_glow.visible = lit > 0; _glow.global_position = _shown * Vector3(0, -4.0, 0); _glow.light_energy = 5.0 * lit * level * randf_range(0.9, 1.1)
	_now += get_process_delta_time(); _blast_mat.set_shader_parameter("now", _now)

func shown() -> Transform3D:
	if world and world.view > 0: return _shown
	return Transform3D(Basis(Vector3.UP, 0.9), _shown.origin + (_shown.basis.y - Vector3.UP) * aim)

func warning() -> String:
	if broken: return "Crashed"
	if not _flying: return ""
	var h := height(); var v := -linear_velocity.y; var stop := v * v / (2.0 * maxf(3.0 * PUSH / mass - G, 1.0))
	if fuel <= 0.0: return "No fuel left"
	if not computer and v > 5.0 and h - 8.0 < stop * 1.25 and throttle < 0.95: return "Brake now: full power"
	if legs < 0.5 and h < 300.0: return "The legs are in: press G"
	if h < 40.0 and v > 12.0 and not computer: return "Too fast"
	return ""

func state() -> Dictionary:
	var u := global_basis.y; var f := -global_basis.z; var v := linear_velocity; var away := Vector2(global_position.x - spot.x, global_position.z - spot.z).length()
	return {speed = v.length(), pitch = rad_to_deg(asin(clampf(-u.z, -1, 1))), roll = rad_to_deg(asin(clampf(u.x, -1, 1))), heading = fposmod(rad_to_deg(atan2(f.x, -f.z)), 360.0),
		battery = fuel / FUEL, left = "%.0f t of fuel" % (fuel / 1000.0), power_kw = 0.0, wheels = [],
		job = [["Height", ("%.1f km" % (height() / 1000.0)) if height() > 1500 else "%.0f m" % maxf(height(), 0.0), -1.0], ["Falling", "%.0f km/h" % maxf(-v.y * 3.6, 0.0), -1.0], ["To the landing place", "%.0f m" % away, -1.0],
			["Engines", "%d on, %.0f%%" % [lit, level * 100] if lit else "off", throttle], ["Flown by", "the computer" if computer else "you", -1.0]]}

func noise() -> Array: return [clampf(lit * level / 2.0, 0.0, 1.0), 60.0 * float(lit > 0), clampf(lit * level, 0.0, 1.0)]

# ------------------------------------------------------------ Looks

func _v(a: Array) -> Vector3: return Vector3(a[0], a[1], a[2])

func _looks() -> void:
	_parts = Parts.new("res://starship/starship.bin")
	for n: String in _parts.meshes:
		var m := MeshInstance3D.new(); m.mesh = _parts.meshes[n]; m.top_level = true; add_child(m); _nodes[n] = m
	# In thin air the exhaust spreads wide: a bright core and a faint blue-violet bell round it.
	for i in 3:
		var s := Shader.new(); s.code = FLAME; var m := ShaderMaterial.new(); m.shader = s; _flame_mat.append(m)
		var q := CylinderMesh.new(); q.top_radius = 0.62; q.bottom_radius = 5.2; q.height = 30.0; q.radial_segments = 40; q.rings = 24; q.cap_top = false; q.cap_bottom = false; q.material = m
		var n := MeshInstance3D.new(); n.mesh = q; n.top_level = true; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; n.visible = false; add_child(n); _flames.append(n)
	_glow = OmniLight3D.new(); _glow.top_level = true; _glow.omni_range = 70.0; _glow.light_color = Color(1.0, 0.78, 0.62); add_child(_glow)
	var s := Shader.new(); s.code = Dust.PUFF.replace("mix(0.35, 2.4", "mix(3.0, 21.0").replace("(1.0 - exp(-t * 1.6)) / 1.6", "(1.0 - exp(-t * 0.45)) / 0.45").replace("p.y += 0.12", "p.y += 7.0").replace("behind / 0.5", "behind / 4.0").replace("* 0.42", "* 0.95")
	_blast_mat = ShaderMaterial.new(); _blast_mat.shader = s; _blast_mat.set_shader_parameter("soil", Color(0.86, 0.66, 0.50)); var q := QuadMesh.new(); q.material = _blast_mat
	_blast = MultiMesh.new(); _blast.transform_format = MultiMesh.TRANSFORM_3D; _blast.use_colors = true; _blast.use_custom_data = true; _blast.mesh = q; _blast.instance_count = 1600
	for i in 1600: _blast.set_instance_custom_data(i, Color(0, 0, 0, -1000)); _blast.set_instance_color(i, Color(0, 0.01, 0))
	var n := MultiMeshInstance3D.new(); n.multimesh = _blast; n.top_level = true; n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; n.custom_aabb = AABB(Vector3(-4000, -1500, -4000), Vector3(8000, 3000, 8000)); add_child(n)

const FLAME := """
shader_type spatial;
render_mode blend_add, cull_disabled, unshaded, shadows_disabled, depth_draw_never;
uniform float power = 1.0; uniform float floor_at = 1e4;
varying float down;
void vertex() {
	down = UV.y * 2.0;                                  // the side of the cone uses the upper half of the picture
	float s = clamp(down, 0.0, 1.0);
	float r = mix(0.60, 5.6, pow(s, 0.72)) * (1.0 + 0.03 * sin(TIME * 61.0 + s * 21.0));
	vec2 d = normalize(VERTEX.xz + vec2(1e-5));
	VERTEX = vec3(d.x * r, -s * 26.0, d.y * r);
}
void fragment() {
	float s = clamp(down, 0.0, 1.0);
	float facing = abs(dot(normalize(NORMAL), VIEW));
	float body = pow(facing, 1.6);
	float rings = 0.75 + 0.25 * sin(s * 60.0 - TIME * 3.0) * exp(-s * 9.0);
	vec3 hot = vec3(1.0, 0.86, 0.70) * exp(-s * 13.0) * 5.0;
	vec3 blue = vec3(0.45, 0.42, 1.0) * exp(-s * 4.2) * 0.9 + vec3(1.0, 0.45, 0.35) * exp(-s * 2.6) * 0.16;
	ALBEDO = (hot * rings + blue) * body * (1.0 - smoothstep(0.75, 1.0, s)) * power;
}
"""

## The exhaust sweeps the ground clean and throws the soil outwards.
func _blow(h: float, dt: float) -> void:
	if _blast == null: return
	var hard := lit * level * clampf(1.0 - h / 90.0, 0.0, 1.0); _owe += 420.0 * dt * clampf(hard * 1.6, 0.0, 1.0)
	var at := global_position - global_basis.y * h; 
	while _owe >= 1.0:
		_owe -= 1.0; var a := randf() * TAU; var out := Vector3(cos(a), 0, sin(a)); var p := at + out * randf_range(2.0, 9.0); p.y = ground.height(p.x, p.z) + 0.8
		var v := out * randf_range(5.0, 44.0) * (0.4 + 0.6 * minf(hard, 1.0)) + Vector3.UP * randf_range(0.5, 5.0)
		_blast.set_instance_transform(_bi, Transform3D(Basis(), p)); _blast.set_instance_custom_data(_bi, Color(v.x, v.y, v.z, _now)); _blast.set_instance_color(_bi, Color(randf(), randf_range(4.0, 7.8) / 8.0, 0.35 + 0.65 * minf(hard, 1.0))); _bi = (_bi + 1) % 1600
