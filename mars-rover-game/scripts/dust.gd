class_name Dust extends Node3D
## Soil thrown by the wheels. The computer only sets where and how each grain starts; the graphics card moves it
## along a clean arc in Mars gravity. Heavy grains feel no air. A little fine dust hangs low and fades.

const G := 3.71
const GRAINS := 4096
const PUFFS := 384
var _now := 0.0
var _grain := MultiMesh.new()
var _puff := MultiMesh.new()
var _mats: Array[ShaderMaterial] = []
var _gi := 0
var _pi := 0
var _owe_g: PackedFloat32Array
var _owe_p: PackedFloat32Array

const COMMON := """
uniform float now; uniform vec3 soil : source_color = vec3(0.72, 0.50, 0.36);
varying float v_age; varying float v_seed;
"""
const GRAIN := """
shader_type spatial;
render_mode skip_vertex_transform, cull_disabled, shadows_disabled, specular_disabled;
""" + COMMON + """
void vertex() {
	vec3 p = MODEL_MATRIX[3].xyz, v = INSTANCE_CUSTOM.xyz;
	float t = now - INSTANCE_CUSTOM.w, life = COLOR.g * 8.0;
	v_seed = COLOR.r; v_age = t / max(life, 0.01);
	p += v * t - vec3(0.0, 0.5 * 3.71 * t * t, 0.0);
	float size = (t < 0.0 || t > life) ? 0.0 : mix(0.007, 0.026, v_seed * v_seed);
	vec3 side = INV_VIEW_MATRIX[0].xyz, up = INV_VIEW_MATRIX[1].xyz;
	vec3 at = p + (side * VERTEX.x + up * VERTEX.y) * size;
	VERTEX = (VIEW_MATRIX * vec4(at, 1.0)).xyz;
	NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz + vec3(0.0, 0.0, 0.7));
}
void fragment() {
	if (length(UV - 0.5) > 0.5) discard;
	ALBEDO = soil * mix(0.55, 1.0, v_seed); ROUGHNESS = 1.0;
}
"""
const PUFF := """
shader_type spatial;
render_mode skip_vertex_transform, cull_disabled, shadows_disabled, specular_disabled, depth_draw_never;
""" + COMMON + """
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;
varying float v_strong;
void vertex() {
	vec3 p = MODEL_MATRIX[3].xyz, v = INSTANCE_CUSTOM.xyz;
	float t = now - INSTANCE_CUSTOM.w, life = COLOR.g * 8.0;
	v_seed = COLOR.r; v_strong = COLOR.b; v_age = clamp(t / max(life, 0.01), 0.0, 1.0);
	float slow = (1.0 - exp(-t * 1.6)) / 1.6;       // fine dust is stopped by the thin air
	p += v * slow; p.y += 0.12 * v_age;
	float size = (t < 0.0 || t > life) ? 0.0 : mix(0.35, 2.4, sqrt(v_age)) * mix(0.7, 1.3, v_seed);
	vec3 side = INV_VIEW_MATRIX[0].xyz, up = INV_VIEW_MATRIX[1].xyz;
	vec3 at = p + (side * VERTEX.x + up * VERTEX.y * 0.6) * size;
	VERTEX = (VIEW_MATRIX * vec4(at, 1.0)).xyz;
	NORMAL = normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz + vec3(0.0, 0.0, 0.4));
}
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5);
	return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
void fragment() {
	vec2 q = UV - 0.5;
	float n = noise(UV * 3.0 + v_seed * 40.0) * 0.65 + noise(UV * 7.0 + v_seed * 90.0) * 0.35;
	float a = smoothstep(0.5, 0.05, length(q)) * smoothstep(0.15, 0.85, n + 0.15);
	float d = texture(depth_tex, SCREEN_UV).r;
	vec4 b = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, d, 1.0);
	float behind = -b.z / b.w + VERTEX.z;           // thinner where it meets the ground
	a *= clamp(behind / 0.5, 0.0, 1.0) * clamp((-VERTEX.z - 0.6) / 1.5, 0.0, 1.0);
	ALBEDO = soil * 1.05; ROUGHNESS = 1.0;
	ALPHA = a * v_strong * smoothstep(0.0, 0.08, v_age) * pow(1.0 - v_age, 1.5) * 0.42;
}
"""

func _init() -> void:
	_owe_g.resize(6); _owe_p.resize(6)
	_make(_grain, GRAINS, GRAIN)
	_make(_puff, PUFFS, PUFF)

func _make(m: MultiMesh, n: int, code: String) -> void:
	var s := Shader.new()
	s.code = code
	var mat := ShaderMaterial.new()
	mat.shader = s
	_mats.append(mat)
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	q.material = mat
	m.transform_format = MultiMesh.TRANSFORM_3D
	m.use_colors = true
	m.use_custom_data = true
	m.mesh = q
	m.instance_count = n
	for i in n:
		m.set_instance_transform(i, Transform3D.IDENTITY)
		m.set_instance_custom_data(i, Color(0, 0, 0, -1000))
		m.set_instance_color(i, Color(0, 0.01, 0))
	var node := MultiMeshInstance3D.new()
	node.multimesh = m
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.custom_aabb = AABB(Vector3(-4000, -1500, -4000), Vector3(8000, 3000, 8000))
	add_child(node)

func _physics_process(delta: float) -> void:
	_now += delta

func _process(_delta: float) -> void:
	var t := _now + Engine.get_physics_interpolation_fraction() / Engine.physics_ticks_per_second
	for m in _mats:
		m.set_shader_parameter("now", t)

## Call for each wheel on every physics tick. pos is where the tyre meets the ground, vel how the soil leaves it.
func kick(i: int, pos: Vector3, vel: Vector3, amount: float) -> void:
	if amount < 0.02:
		return
	amount = minf(amount, 1.0)
	var dt := get_physics_process_delta_time()
	_owe_g[i] += amount * 260.0 * dt
	_owe_p[i] += amount * 9.0 * dt
	var pace := vel.length()
	while _owe_g[i] >= 1.0:
		_owe_g[i] -= 1.0
		var v := vel * randf_range(0.35, 1.05) + Vector3(randfn(0, 0.13), absf(randfn(0, 0.22)), randfn(0, 0.13)) * (0.6 + pace * 0.6)
		v.y = maxf(v.y, 0.15)
		var life := minf(2.0 * v.y / G + 0.12, 7.9)
		var p := pos + Vector3(randfn(0, 0.13), 0.02, randfn(0, 0.13))
		_grain.set_instance_transform(_gi, Transform3D(Basis.IDENTITY, p))
		_grain.set_instance_custom_data(_gi, Color(v.x, v.y, v.z, _now))
		_grain.set_instance_color(_gi, Color(randf(), life / 8.0, 0))
		_gi = (_gi + 1) % GRAINS
	while _owe_p[i] >= 1.0:
		_owe_p[i] -= 1.0
		var v := vel * 0.35 + Vector3(randfn(0, 0.2), 0.12, randfn(0, 0.2))
		_puff.set_instance_transform(_pi, Transform3D(Basis.IDENTITY, pos + Vector3(randfn(0, 0.15), 0.12, randfn(0, 0.15))))
		_puff.set_instance_custom_data(_pi, Color(v.x, minf(v.y, 0.6), v.z, _now))
		_puff.set_instance_color(_pi, Color(randf(), randf_range(2.2, 4.0) / 8.0, 0.35 + 0.65 * amount))
		_pi = (_pi + 1) % PUFFS
