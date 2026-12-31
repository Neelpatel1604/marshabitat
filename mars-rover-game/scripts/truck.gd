class_name Truck extends Wheeled
## The tipping truck: nobody on board, six wheels that all have a motor, and an open bed that tips to the back.
## Wheel order: front left, front right, middle left, middle right, rear left, rear right.
## Where the numbers come from: P = the planner (docs/game/accuracy-movers.md there), E = our estimate. See docs/truck.md.

const FULL := 4000.0                    # P  kg
const SOIL := 1500.0                    # E  kg in a cubic metre of loose soil, the same as in the digger
const HIGH := deg_to_rad(45.0)          # E  the rams can't push further
const RATE := deg_to_rad(6.0)           # E  rad/s
const SLIDES := deg_to_rad(29.0)        # E  soil starts to slide on worn steel
const LEAN := 8.0                       # E  degrees to the side: more is unsafe with a raised bed
const TOP := 1.4                        # P  m/s
const TOP_UP := 0.5                     # E  m/s with the bed up
const STOPS := 400.0                   # E  N m at one wheel: a full truck needs a longer way to stop
const HOLDS := 1300.0                   # E  N m, the parking brake
const NX := 14                          # squares of the soil in the bed, across and along
const NZ := 26
const REST := 0.7                       # loose soil lies no steeper than this

var bed := 0.0                          # rad, 0 is down
var raising := false
var hauled := 0.0                       # kg tipped out in all
var lost := 0.0                         # kg of that outside the work area
var soil := PackedFloat32Array()        # height of the soil on the floor of the bed, m
var pouring := 0.0                      # kg/s that leave the bed now
var _air: Array = []                    # soil that falls: [seconds left, kg]
var _owe := 0.0                         # m3 still to put on the ground
var _tick := 0
var _busy := 0                          # steps in which the soil still moves
var _slid := 0.0
var _outside := false
var _stuck := false
var _dirty := true
var _was := 0.0
var _is := 0.0
var _seen_bed := 0.0
var _floor := 1.53; var _in := 1.2; var _out := 1.42; var _high := 0.49; var _front := -1.62; var _long := 4.46
var _hinge := Vector3(0, 1.44, 2.70)
var _shapes: Array = []                 # [shape, its place with the bed down]
var _model: Node3D
var _file: Parts
var _node := {}
var _wheels: Array[Node3D] = []
var _corners: Array[Dictionary] = []
var _lights: Array[SpotLight3D] = []
var _heap: MeshInstance3D
var _mat: ShaderMaterial
var _fall: CPUParticles3D
var _photo: Image
var _noise := FastNoiseLite.new()

func _init(seen := true) -> void:
	title = "Truck"
	gap = 11.0; aim = 1.7
	mass_empty = 3000.0                 # P
	top = TOP; slow = 0.8
	radius = 0.59; width = 0.50
	battery = 60.0                      # P  kWh
	motors = 14000.0; torque = 1400.0   # E  enough for 15 degrees with a full bed
	stopper = STOPS
	standing = 500.0                    # P
	roll = 0.1275                       # P  gives 6 kW on flat ground when full
	per_km = 1.2
	spring = 50000.0; damp_in = 5000.0; damp_out = 7500.0; bump_stop = 300000.0     # E
	reach = 0.11                        # what the wheels have before they touch the bed
	shear = 70000.0; spin_mass = 15.0   # E
	tightest = 7.0; lock = 0.36; crab = 0.34; turn_rate = 0.5; modes = [0, 1]       # the wheel arches allow 20 degrees
	middle_at = Vector3(0, 0.98, 0)     # E
	pivot = 1.27; axle = 0.15
	hubs = [Vector3(-1.54, 0.59, -1.85), Vector3(1.54, 0.59, -1.85), Vector3(-1.54, 0.59, 0.15), Vector3(1.54, 0.59, 0.15), Vector3(-1.54, 0.59, 2.15), Vector3(1.54, 0.59, 2.15)]
	keys = [["W  S", "Drive, reverse"], ["A  D", "Steer"], ["Space", "Brake"], ["G, click", "Tip the bed up, or put it down"], ["1  2", "Steering: normal, crab"], ["T", "Driving help on or off"], ["R", "Put it upright"]]
	build([[Vector3(0, 1.0, 0), Vector3(2.4, 0.64, 5.9)], [Vector3(0, 1.26, -2.44), Vector3(2.64, 0.66, 0.9)], [Vector3(0, 2.3, -2.12), Vector3(0.6, 1.5, 0.25)], [Vector3(-1.5, 1.0, 0.15), Vector3(0.58, 0.4, 5.1)], [Vector3(1.5, 1.0, 0.15), Vector3(0.58, 0.4, 5.1)]], Vector3(9500, 11500, 3000))
	soil.resize(NX * NZ); _noise.frequency = 2.3
	# The bed is hollow, so that boxes thrown in stay there. These shapes tip with it.
	var side := atan2(_out - _in, _high); var z := _front + _long * 0.5
	_shape(Vector3(2.44, 0.08, _long), Transform3D(Basis(), Vector3(0, _floor - 0.03, z)))
	for s: float in [-1.0, 1.0]: _shape(Vector3(0.06, 0.56, _long), Transform3D(Basis(Vector3.BACK, -s * side), Vector3(s * (1.31 + 0.03), _floor + 0.25, z)))
	_shape(Vector3(2.8, 0.6, 0.06), Transform3D(Basis(), Vector3(0, _floor + 0.3, _front - 0.03)))
	_shape(Vector3(2.6, 0.5, 0.06), Transform3D(Basis(), Vector3(0, _floor + 0.25, _front + _long + 0.03)))
	if seen: _draw()

func _shape(size: Vector3, at: Transform3D) -> void:
	var c := CollisionShape3D.new(); var b := BoxShape3D.new(); b.size = size; c.shape = b; c.transform = at; add_child(c)
	_shapes.append([c, at])

# ------------------------------------------------------------ The job

## Soil falls at a place in the world. Gives how many kg landed in the bed.
## A drum is wide, so its middle may be a little outside the rim.
func take_soil(kg: float, at: Vector3) -> float:
	var p := global_transform.affine_inverse() * at
	if bed > 0.05 or absf(p.x) > _out + 0.35 or p.z < _front - 0.2 or p.z > _front + _long + 0.35 or p.y < _floor - 0.2: return 0.0
	var took := clampf(FULL - cargo, 0.0, kg)
	if took <= 0.0: return 0.0
	var u := clampf((p.x / _in + 1.0) * 0.5 * NX - 0.5, 1.0, NX - 2.0); var v := clampf((p.z - _front) / _long * NZ - 0.5, 1.0, NZ - 2.0)
	var sum := 0.0; var parts := {}
	for j in range(maxi(int(v) - 2, 0), mini(int(v) + 3, NZ - 1) + 1):
		for i in range(maxi(int(u) - 2, 0), mini(int(u) + 3, NX - 1) + 1):
			var w := maxf(1.0 - Vector2(i - u, j - v).length() / 2.5, 0.0); parts[j * NX + i] = w; sum += w
	for k: int in parts: soil[k] += took / SOIL / _square() * parts[k] / sum
	_busy = 60; _dirty = true
	_weigh(cargo + took); _colour(at)
	return took

func _square() -> float: return 2.0 * _in / NX * _long / NZ

func press(key: int) -> String:
	match key:
		KEY_G, KEY_F:
			if raising: raising = false; return ""
			if absf(_lean()) > LEAN: return "Too steep to tip here"
			if absf(speed) > TOP_UP + 0.1: return "Slow down before you tip the bed"
			if charge <= 0.0: return "Battery empty"
			raising = true; return ""
	return super.press(key)

func _lean() -> float: return rad_to_deg(asin(clampf(-global_basis.x.y, -1, 1)))

func _tipped() -> Transform3D: return Transform3D(Basis(Vector3.RIGHT, bed), _hinge) * Transform3D(Basis(), -_hinge)

func _physics_process(dt: float) -> void:
	if ground == null: return
	var was := bed
	var safe := absf(_lean()) < LEAN + 3.0
	if raising and safe and charge > 0.0: bed = minf(bed + RATE * dt, HIGH)
	elif not raising: bed = maxf(bed - RATE * 1.3 * dt, 0.0)
	if bed > was: charge = maxf(charge - (400.0 + (cargo + 600.0) * 1.2) * dt / 3.6e6 / battery, 0.0)      # work of the pump
	top = TOP_UP if bed > 0.05 else TOP
	stopper = HOLDS if _parked else STOPS
	if bed != was:
		var t := _tipped()
		for s: Array in _shapes: (s[0] as CollisionShape3D).transform = t * (s[1] as Transform3D)
		(_shapes[4][0] as CollisionShape3D).disabled = bed > 0.08         # the gate swings open
		_weigh(cargo)
	_tick += 1
	if _tick % 4 == 0: _flow(dt * 4.0); _advise()

func _advise() -> void:
	hint = ""
	if pouring > 0.0: hint = "Drive forward slowly to spread the soil"
	elif bed > 0.05 and cargo <= 0.0 and raising: hint = "G: put the bed down"
	elif cargo > FULL * 0.98 and bed < 0.05: hint = "Bed full. G: tip it out"
	elif cargo <= 0.0 and bed < 0.05: hint = "Let the digger fill the bed"

## Soil slides out of the bed, falls, and makes a heap.
func _flow(dt: float) -> void:
	pouring = 0.0; _stuck = false
	var t := global_transform * _tipped()
	var back := t.basis.z                               # down the floor of the bed
	var slope := asin(clampf(-back.y, -1, 1))
	if cargo > 0.0 and bed > 0.1 and slope > SLIDES:
		var pace := lerpf(0.35, 1.3, clampf((slope - SLIDES) / 0.25, 0, 1))       # m/s
		var lip := t * Vector3(0, _floor, _front + _long + 0.1)
		var throw := back * 1.1
		var high: float = lip.y - ground.height(lip.x, lip.z)
		var time := (throw.y + sqrt(maxf(throw.y * throw.y + 2.0 * G * maxf(high, 0.0), 0.0))) / G
		var land := lip + Vector3(throw.x, 0, throw.z) * time
		_stuck = ground.height(land.x, land.z) > lip.y - 0.2
		if not _stuck:
			var part := pace * dt / (_long / NZ); var out := 0.0; _slid += pace * dt
			for i in NX:
				out += soil[(NZ - 1) * NX + i] * part
				for j in range(NZ - 1, 0, -1): soil[j * NX + i] += (soil[(j - 1) * NX + i] - soil[j * NX + i]) * part
				soil[i] -= soil[i] * part
			var kg := minf(out * _square() * SOIL, cargo)
			if cargo - kg < 25.0: kg = cargo; soil.fill(0.0)       # the last bit goes at once
			pouring = kg / dt; hauled += kg; _air.append([time, kg]); _weigh(cargo - kg); _dirty = true; _busy = 30
			_outside = not (ground.has_method("in_site") and ground.in_site(land.x, land.z))
	for a: Array in _air: a[0] -= dt
	while _air.size() and _air[0][0] <= 0.0:
		var kg: float = _air.pop_front()[1]
		_drop(kg, t, back)
	if _busy > 0:
		_busy -= 1; _dirty = true
		if _settle() > 0.002: _busy = maxi(_busy, 2)
		if _busy == 0: _weigh(cargo)                    # the load now lies lower

func _drop(kg: float, t: Transform3D, back: Vector3) -> void:
	var flat := Vector3(back.x, 0, back.z).normalized(); var right := global_basis.x; right.y = 0
	var lip := t * Vector3(0, _floor, _front + _long + 0.1); var land := lip + flat * 0.75
	if dust:
		for i in 3: dust.kick(i, _on(land + right * (i - 1.0) * 0.9), flat * 0.7 + Vector3.UP * 0.7, clampf(kg / 25.0, 0.1, 0.8))
	if not ground.has_method("change"): lost += kg; return
	_owe += kg / SOIL
	const WIDE := 0.6
	for i in 4:
		var p := land + right * randf_range(-1.0, 1.0) + flat * randf_range(-0.15, 0.3)
		if not ground.in_site(p.x, p.z): lost += _owe / (4 - i) * SOIL; _owe -= _owe / (4 - i); continue
		_owe -= ground.change(p.x, p.z, WIDE, maxf(_owe, 0.0) / (4 - i) / (PI * WIDE * WIDE / 3.0))
	if ground.in_site(land.x, land.z):
		for i in 2: ground.settle(land.x, land.z, 2.6)

func _on(p: Vector3) -> Vector3: return Vector3(p.x, ground.height(p.x, p.z), p.z)

## The soil in the bed slides until no side is too steep.
func _settle() -> float:
	var most := 0.0
	var a := REST * 2.0 * _in / NX; var b := REST * _long / NZ
	for turn_ in 2:
		for j in NZ:
			for i in NX:
				var k := j * NX + i
				if i < NX - 1: most = maxf(most, _even(k, k + 1, a))
				if j < NZ - 1: most = maxf(most, _even(k, k + NX, b))
	return most

func _even(k: int, m: int, most: float) -> float:
	var over := soil[k] - soil[m]
	if absf(over) <= most: return 0.0
	var move := (absf(over) - most) * 0.3 * signf(over); soil[k] -= move; soil[m] += move
	return absf(move)

## Sets the load. It lies high, so the middle of the weight goes up and the truck tips over more easily.
func _weigh(kg: float) -> void:
	carry(kg)
	var sum := 0.0; var at := Vector3.ZERO
	for j in range(NZ):
		for i in range(NX):
			var h := soil[j * NX + i]; sum += h
			at += h * Vector3(((i + 0.5) / NX * 2.0 - 1.0) * _in, _floor + h * 0.5, _front + (j + 0.5) / NZ * _long)
	at = at / sum if sum > 0.001 else Vector3(0, _floor, 0.6)
	var tip := _tipped(); var shell := 600.0            # E  kg, the bed itself
	var empty := middle_at + (tip * Vector3(0, 1.65, 0.6) - Vector3(0, 1.65, 0.6)) * shell / mass_empty
	center_of_mass = (empty * mass_empty + tip * at * cargo) / mass
	var far := cargo * (at.y - 1.0) * (at.y - 1.0) + bed * 6000.0
	inertia = Vector3(9500 + cargo * 1.6 + far, 11500 + cargo * 2.0, 3000 + cargo * 0.5 + far)

func keep(dt: float) -> void:
	super.keep(dt); _was = _is; _is = bed
	if dt == 0.0: _was = bed

func warning() -> String:
	var said := super.warning()
	if said == "Tipped over: press R" or said == "Battery empty": return said
	if bed > 0.05 and absf(_lean()) > LEAN: return "Too steep to tip here"
	if _stuck: return "The heap reaches the bed: drive forward"
	if pouring > 0.0 and _outside: return "Outside the work area: the soil blows away and makes no heap"
	return said

func state() -> Dictionary:
	var d := super.state()
	d.job = [["Bed load", "%d of %d kg" % [roundi(cargo), int(FULL)], cargo / FULL], ["Bed", "Down" if bed < 0.01 else "%d° up" % roundi(rad_to_deg(bed)), bed / HIGH], ["Hauled in all", "%.1f t" % (hauled / 1000.0), -1]]
	return d

# ------------------------------------------------------------ Looks

func _draw() -> void:
	_file = Parts.new("res://truck/truck.bin")
	_model = Node3D.new(); _model.top_level = true; add_child(_model)
	for part: String in ["body", "tub", "gate"]: _node[part] = _add(part, _model)
	for s in 2:
		for part: String in ["lift", "push"]: _node[part + str(s)] = _add(part, _model)
	for i in 6:
		var c := {}; _corners.append(c)
		for part: String in ["knuckle", "lower", "upper", "spring", "case", "rod", "cable"]: c[part] = _add(part, _model)
		_wheels.append(_add("wheel", _model))
	for s: float in [-1.0, 1.0]:
		var l := SpotLight3D.new(); l.position = Vector3(s * 0.98, 1.03, -3.03); l.rotation = Vector3(deg_to_rad(-6), deg_to_rad(-s * 5), 0)
		l.spot_range = 45.0; l.spot_angle = 36.0; l.spot_attenuation = 0.8; l.light_energy = 9.0; l.light_color = Color(1.0, 0.93, 0.82); l.shadow_enabled = true; l.visible = false
		_model.add_child(l); _lights.append(l)
	_file.set_all("lamps", 0.0)
	_heap = MeshInstance3D.new(); _heap.mesh = ArrayMesh.new(); _node.tub.add_child(_heap)
	_mat = ShaderMaterial.new(); var sh := Shader.new(); sh.code = SOIL_CODE; _mat.shader = sh; _heap.material_override = _mat
	_photo = (load("res://ground/photo.png") as Texture2D).get_image()
	if _photo.is_compressed(): _photo.decompress()
	_fall = CPUParticles3D.new(); _fall.emitting = false; _fall.amount = 2200; _fall.lifetime = 0.85; _fall.local_coords = false; _fall.top_level = true
	_fall.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX; _fall.emission_box_extents = Vector3(1.1, 0.07, 0.10)
	_fall.spread = 7.0; _fall.initial_velocity_min = 0.9; _fall.initial_velocity_max = 1.4; _fall.gravity = Vector3(0, -G, 0); _fall.direction = Vector3.BACK
	_fall.scale_amount_min = 0.2; _fall.scale_amount_max = 1.0; _fall.angle_max = 360.0
	var lump := SphereMesh.new(); lump.radius = 0.034; lump.height = 0.045; lump.radial_segments = 5; lump.rings = 2; lump.material = _mat; _fall.mesh = lump
	add_child(_fall)
	var eye := Vector3(0, 3.05, -2.3)
	views = [["Mast", Transform3D(Basis(Vector3.RIGHT, -0.12), eye), 68.0, false], ["Bed", Transform3D(Basis(), Vector3(0, 4.3, -2.9)).looking_at(Vector3(0, 1.3, 1.6)), 62.0, false],
		["Behind", Transform3D(Basis(), Vector3(-3.6, 2.2, 5.6)).looking_at(Vector3(0.1, 1.2, 2.2)), 60.0, false]]

func _add(part: String, to: Node3D) -> MeshInstance3D:
	var m := MeshInstance3D.new(); m.mesh = _file.meshes[part]; to.add_child(m); return m

const SOIL_CODE := """
shader_type spatial;
render_mode diffuse_lambert;
uniform vec3 soil : source_color = vec3(0.45, 0.30, 0.21);
varying vec3 at;
float n1(vec2 p) {
	vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5);
	return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
float lumps(vec2 p) { return n1(p * 9.0) * 0.5 + n1(p * 23.0) * 0.3 + n1(p * 61.0) * 0.2; }
void vertex() { at = vec3(UV.x, 0.0, UV.y); }
void fragment() {
	float l = lumps(at.xz), e = 0.012;
	vec2 d = vec2(lumps(at.xz + vec2(e, 0.0)) - l, lumps(at.xz + vec2(0.0, e)) - l) / e * 0.045;
	NORMAL = normalize(NORMAL - (TANGENT * d.x + BINORMAL * d.y));
	ALBEDO = soil * mix(0.72, 1.12, l); ROUGHNESS = 1.0; SPECULAR = 0.05;
}
"""

## Fresh soil has the colour of the ground it came from, a bit darker.
func _colour(at: Vector3) -> void:
	if _photo == null: return
	var n := _photo.get_width(); var c := _photo.get_pixel(clampi(int((at.x / 2048.0 + 0.5) * n), 0, n - 1), clampi(int((at.z / 2048.0 + 0.5) * n), 0, n - 1)).srgb_to_linear()
	_mat.set_shader_parameter("soil", Color(c.r * 0.74, c.g * 0.68, c.b * 0.64).linear_to_srgb())

func _draw_soil() -> void:
	_dirty = false
	var m := _heap.mesh as ArrayMesh; m.clear_surfaces()
	if cargo < 1.0: return
	var v := PackedVector3Array(); var n := PackedVector3Array(); var uv := PackedVector2Array(); var tan := PackedFloat32Array(); var t := PackedInt32Array()
	var high := func(i: int, j: int) -> float:          # height at a corner between squares
		var a := clampi(i - 1, 0, NX - 1); var b := clampi(i, 0, NX - 1); var c := clampi(j - 1, 0, NZ - 1); var d := clampi(j, 0, NZ - 1)
		var h := (soil[c * NX + a] + soil[c * NX + b] + soil[d * NX + a] + soil[d * NX + b]) * 0.25
		return h + _noise.get_noise_2d(i * 0.17, j * 0.17 - _slid) * 0.09 * minf(h / 0.12, 1.0)
	for j in NZ + 1:
		for i in NX + 1:
			var h: float = high.call(i, j); var x := (float(i) / NX * 2.0 - 1.0) * (_in + (_out - _in) * clampf(h / _high, 0, 1.1)); var z := _front + 0.005 + float(j) / NZ * (_long - 0.01)
			v.append(Vector3(x, _floor + (h if h > 0.012 else -0.02), z) - _hinge)
			n.append(Vector3((high.call(i - 1, j) - high.call(i + 1, j)) / (4.0 * _in / NX), 1.0, (high.call(i, j - 1) - high.call(i, j + 1)) / (2.0 * _long / NZ)).normalized())
			uv.append(Vector2(x, z - _slid)); tan.append_array([1.0, 0.0, 0.0, 1.0])
	for j in NZ:
		for i in NX:
			var a := j * (NX + 1) + i; t.append_array([a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1])
	var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_NORMAL] = n; a[Mesh.ARRAY_TEX_UV] = uv; a[Mesh.ARRAY_TANGENT] = tan; a[Mesh.ARRAY_INDEX] = t
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)

func lights(on: bool) -> void:
	lamps = on
	for l in _lights: l.visible = on
	if _file: _file.set_all("lamps", 1.0 if on else 0.0)

func show_at(k: float) -> void:
	_seen_bed = lerpf(_was, _is, k); super.show_at(k)

func pose(t: Transform3D, up: PackedFloat32Array, st: PackedFloat32Array, sp: PackedFloat32Array) -> void:
	if _model == null: return
	_model.global_transform = t
	var h := _file.head
	for i in 6:
		var s := -1.0 if i % 2 == 0 else 1.0; var z: float = h.axles[i >> 1]; var c := _corners[i]
		var side := Transform3D(Basis(Vector3.UP, 0.0 if s > 0 else PI), Vector3(0, 0, z))       # the left corner is the right one turned round
		var rise := up[i]
		# In the corner's own space, where the wheel is on the right.
		var post := Vector3(float(h.post), 0, 0); var turned := Basis(Vector3.UP, st[i])
		var knuckle := Transform3D(turned, post + Vector3(0, rise, 0) - turned * post)
		var low := _swing(h.lower, rise)
		c.knuckle.transform = side * knuckle; c.lower.transform = side * low; c.upper.transform = side * _swing(h.upper, rise)
		var a := _v(h.spring[0]); var b := _v(h.spring[1]); c.spring.transform = side * _link(a, b, low * a, b)
		a = _v(h.steer[0]); b = _v(h.steer[1]); var to := knuckle * b
		var aim_ := _link(a, b, a, to, false); c.case.transform = side * aim_; c.rod.transform = side * Transform3D(aim_.basis, to - aim_.basis * b)
		a = _v(h.cable[0]); b = _v(h.cable[1]); c.cable.transform = side * _link(a, b, a, knuckle * b)
		_wheels[i].transform = side * knuckle * Transform3D(Basis(Vector3.RIGHT, -sp[i] * s), Vector3(float(h.wheel[0]), float(h.wheel[1]), 0))
	# The bed, its gate that hangs down by itself, and the two rams.
	var tip := Basis(Vector3.RIGHT, _seen_bed); var tub := Transform3D(tip, _v(h.hinge)); _node.tub.transform = tub
	var open := maxf(_seen_bed - 0.05, 0.0) * 1.05 + (0.12 if pouring > 0.0 else 0.0) * clampf(_seen_bed * 2.0, 0, 1)
	_node.gate.transform = tub * Transform3D(Basis(Vector3.RIGHT, -open), _v(h.gate) - _v(h.hinge))
	for s in 2:
		var x := -2.0 * float(h.foot[0]) if s == 0 else 0.0; var a := _v(h.foot); var b := _v(h.eye); var to := tub * (b - _v(h.hinge))
		var l := _link(a, b, a, to, false); var off := Transform3D(Basis(), Vector3(x, 0, 0))
		_node["lift" + str(s)].transform = off * l; _node["push" + str(s)].transform = off * Transform3D(l.basis, to - l.basis * b)
	if _dirty: _draw_soil()
	var pour := pouring > 0.0
	if _fall.emitting != pour: _fall.emitting = pour
	if pour: _fall.global_transform = t * Transform3D(tip, _hinge) * Transform3D(Basis(), Vector3(0, _floor + 0.05, _front + _long + 0.05) - _hinge)

func _v(p: Array) -> Vector3: return Vector3(p[0], p[1], p[2])

## An arm turns round its inner end until its outer end has risen this far.
func _swing(ends: Array, rise: float) -> Transform3D:
	var a := Vector2(ends[0][0], ends[0][1]); var b := Vector2(ends[1][0], ends[1][1]); var long := a.distance_to(b)
	var turned := Basis(Vector3.BACK, asin(clampf((b.y - a.y + rise) / long, -1, 1)) - asin((b.y - a.y) / long)); var pin := Vector3(a.x, a.y, 0)
	return Transform3D(turned, pin - turned * pin)

## Turns a part so that its ends a and b point from c to d, and stretches it to fit.
func _link(a: Vector3, b: Vector3, c: Vector3, d: Vector3, fit := true) -> Transform3D:
	var from := (b - a).normalized(); var more := (d - c).length() / (b - a).length() - 1.0 if fit else 0.0
	var stretch := Basis(Vector3.RIGHT + from * from.x * more, Vector3.UP + from * from.y * more, Vector3.BACK + from * from.z * more)
	var m := Basis(Quaternion(from, (d - c).normalized())) * stretch
	return Transform3D(m, c - m * a)
