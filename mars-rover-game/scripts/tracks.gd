class_name Tracks extends Node3D
## Wheel marks: a strip behind each wheel, made of short pieces that lie just above the ground.

const STEP := 0.25                      # metres between cross lines
const LONG := 96                        # cross lines in one mesh
const KEEP := 24                        # meshes kept per wheel: about 570 m
const CODE := """
shader_type spatial;
render_mode cull_disabled, depth_draw_never, specular_disabled;
uniform vec3 soil : source_color = vec3(0.50, 0.375, 0.29);
varying float v_far;
void vertex() {
	// Lean towards the camera: it hides nothing, and keeps the strip in front of coarser ground far away.
	vec3 to = CAMERA_POSITION_WORLD - VERTEX;
	v_far = length(to);
	VERTEX += to * clamp(0.02 / max(v_far, 0.5) + 0.004, 0.0, 0.03);
}
void fragment() {
	float wave = 0.03 * sin(UV.x * 6.2831);
	float y = (UV.y + wave) / 0.12, w = max(fwidth(y), 1e-4);
	float s = fract(y);
	float near = 1.0 - smoothstep(0.25, 0.7, w);    // bars blend into one tone from far away
	float bar = smoothstep(0.0, 0.10 + w, s) * (1.0 - smoothstep(0.22, 0.36 + w, s));
	bar = mix(0.26, bar, near);
	float edge = min(UV.x, 1.0 - UV.x);
	float inside = smoothstep(0.0, 0.07, edge);
	float berm = smoothstep(0.0, 0.05, edge) * (1.0 - smoothstep(0.05, 0.12, edge));
	ALBEDO = soil * (1.0 - 0.42 * bar + 0.20 * berm);
	float ny = (smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.08, 0.16, s)) - smoothstep(0.22, 0.30, s) * (1.0 - smoothstep(0.30, 0.38, s))) * near * inside;
	float nx = (UV.x < 0.5 ? 1.0 : -1.0) * (smoothstep(0.03, 0.07, edge) * (1.0 - smoothstep(0.07, 0.13, edge))) * 0.5;
	NORMAL = normalize(NORMAL * 1.0 + BINORMAL * ny * 0.55 + TANGENT * nx);
	ROUGHNESS = 1.0;
	ALPHA = inside * COLOR.a * mix(0.46, 0.30, smoothstep(40.0, 400.0, v_far));
}
"""

class Strip:
	var pos := PackedVector3Array()
	var nor := PackedVector3Array()
	var tan := PackedFloat32Array()
	var uv := PackedVector2Array()
	var col := PackedColorArray()
	var last := Vector3.INF
	var dist := 0.0
	var node: MeshInstance3D
	var old: Array[MeshInstance3D] = []

var _s: Array[Strip] = []
var _mat := ShaderMaterial.new()

func _init() -> void:
	var sh := Shader.new()
	sh.code = CODE
	_mat.shader = sh
	for i in 6:
		_s.append(Strip.new())

## Call for each wheel on every physics tick. pos is on the ground, right runs across the wheel.
func press(i: int, pos: Vector3, normal: Vector3, right: Vector3, width: float, on: bool) -> void:
	var s := _s[i]
	if not on:
		if s.last != Vector3.INF:
			_close(s)
			s.last = Vector3.INF
		return
	if s.last != Vector3.INF:
		var d := pos.distance_to(s.last)
		if d < STEP:
			return
		if d > 3.0:                     # the rover was moved
			_close(s)
		else:
			s.dist += d
	var r := (right - normal * right.dot(normal)).normalized()
	_line(s, pos, normal, r, width)
	s.last = pos
	if s.pos.size() >= LONG * 2:
		_draw_strip(s)
		_close(s)
		_line(s, pos, normal, r, width)     # the next mesh starts where this one ends
		s.col[0].a = 1.0; s.col[1].a = 1.0
	else:
		_draw_strip(s)

func clear() -> void:
	for s in _s:
		_close(s)
		for n in s.old:
			n.queue_free()
		s.old.clear()
		s.last = Vector3.INF

func _line(s: Strip, pos: Vector3, n: Vector3, r: Vector3, width: float) -> void:
	var a := 0.0 if s.pos.is_empty() else 1.0
	for q: float in [-1.0, 1.0]:
		s.pos.append(pos + r * (q * width * 0.5) + n * 0.02)
		s.nor.append(n)
		s.tan.append_array([r.x, r.y, r.z, 1.0])
		s.uv.append(Vector2(q * 0.5 + 0.5, s.dist))
		s.col.append(Color(1, 1, 1, a))

func _draw_strip(s: Strip) -> void:
	if s.pos.size() < 4:
		return
	if s.node == null:
		s.node = MeshInstance3D.new()
		s.node.mesh = ArrayMesh.new()
		s.node.material_override = _mat
		s.node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(s.node)
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = s.pos
	a[Mesh.ARRAY_NORMAL] = s.nor
	a[Mesh.ARRAY_TANGENT] = s.tan
	a[Mesh.ARRAY_TEX_UV] = s.uv
	a[Mesh.ARRAY_COLOR] = s.col
	var m := s.node.mesh as ArrayMesh
	m.clear_surfaces()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLE_STRIP, a)

func _close(s: Strip) -> void:
	if s.node:
		s.old.append(s.node)
		if s.old.size() > KEEP:
			(s.old.pop_front() as Node).queue_free()
	s.node = null
	s.pos.clear(); s.nor.clear(); s.tan.clear(); s.uv.clear(); s.col.clear()
	s.dist = fmod(s.dist, 120.0)
