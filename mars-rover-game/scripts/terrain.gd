class_name Terrain extends Node3D
## The measured ground. x is east, z is south, in metres from the middle. The wheels, the collisions and the
## picture all use the same heights.

const CHUNK := 128
const STEPS := [1, 2, 4, 8]                       # metres between points, near to far
const REACH := [110.0, 260.0, 560.0]              # how far each step is used

var size := 2048
var side := 2049
var heights := PackedFloat32Array()
var info := {}
var _meshes: Array[ArrayMesh] = []
var _chunks: Array[MeshInstance3D] = []
var _middles := PackedVector3Array()
var _levels := PackedInt32Array()

func _init(collide := true) -> void:
	info = JSON.parse_string(FileAccess.get_file_as_string("res://ground/ground.json"))
	size = int(info.size); side = size + 1
	heights = FileAccess.get_file_as_bytes("res://ground/heights.bin").to_float32_array()
	if collide: _solid()

## Height in metres at any place, straight lines between the measured points.
func height(x: float, z: float) -> float:
	var u := clampf(x + size * 0.5, 0.0, size - 0.001)
	var v := clampf(z + size * 0.5, 0.0, size - 0.001)
	var i := int(u); var j := int(v)
	u -= i; v -= j
	var k := j * side + i
	var a := heights[k]; var c := heights[k + side]
	a += (heights[k + 1] - a) * u
	c += (heights[k + side + 1] - c) * u
	return a + (c - a) * v

## The way the ground faces, over about the size of a wheel's footprint.
func normal(x: float, z: float) -> Vector3:
	const D := 0.5
	return Vector3(height(x - D, z) - height(x + D, z), 2.0 * D, height(x, z - D) - height(x, z + D)).normalized()

func _solid() -> void:
	var body := StaticBody3D.new()
	var form := HeightMapShape3D.new()
	form.map_width = side; form.map_depth = side; form.map_data = heights
	var c := CollisionShape3D.new(); c.shape = form; body.add_child(c)
	for d: Vector3 in [Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK]:
		var w := CollisionShape3D.new(); var p := WorldBoundaryShape3D.new()
		p.plane = Plane(-d, -(size * 0.5 - 8.0)); w.shape = p; body.add_child(w)
	var m := PhysicsMaterial.new(); m.friction = 0.6; body.physics_material_override = m
	add_child(body)

## Builds what is drawn. Not needed for tests without a picture.
func draw() -> void:
	var im := Image.create_from_data(side, side, false, Image.FORMAT_RF, heights.to_byte_array())
	im.generate_mipmaps()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://shaders/ground.gdshader")
	mat.set_shader_parameter("heights", ImageTexture.create_from_image(im))
	mat.set_shader_parameter("photo", load("res://ground/photo.png"))
	mat.set_shader_parameter("size", float(size))
	for s: int in STEPS: _meshes.append(_grid(s))
	var n := size / CHUNK
	for j in n:
		for i in n:
			var lo := INF; var hi := -INF
			for b in range(0, CHUNK + 1, 4):
				for a in range(0, CHUNK + 1, 4):
					var h := heights[(j * CHUNK + b) * side + i * CHUNK + a]
					lo = minf(lo, h); hi = maxf(hi, h)
			var m := MeshInstance3D.new()
			m.mesh = _meshes[3]; m.material_override = mat
			m.position = Vector3(i * CHUNK - size * 0.5, 0, j * CHUNK - size * 0.5)
			m.custom_aabb = AABB(Vector3(0, lo - 6, 0), Vector3(CHUNK, hi - lo + 12, CHUNK))
			add_child(m); _chunks.append(m); _levels.append(3)
			_middles.append(m.position + Vector3(CHUNK * 0.5, (lo + hi) * 0.5, CHUNK * 0.5))
	_far()

## A flat grid that the shader lifts to the measured heights, with a hanging edge that hides gaps between steps.
func _grid(step: int) -> ArrayMesh:
	var n := CHUNK / step
	var v := PackedVector3Array(); var t := PackedInt32Array()
	for j in range(-1, n + 2):
		for i in range(-1, n + 2):
			var edge := i < 0 or j < 0 or i > n or j > n
			v.append(Vector3(clampi(i, 0, n) * step, -float(step) if edge else 0.0, clampi(j, 0, n) * step))
	var w := n + 3
	for j in n + 2:
		for i in n + 2:
			var a := j * w + i
			t.append_array([a, a + 1, a + w, a + 1, a + w + 1, a + w])
	return _mesh(v, t)

func _mesh(v: PackedVector3Array, t: PackedInt32Array, n := PackedVector3Array()) -> ArrayMesh:
	var arrays := []; arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v; arrays[Mesh.ARRAY_INDEX] = t
	if n.size(): arrays[Mesh.ARRAY_NORMAL] = n
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return m

## The hills around the driving area, measured too, but drawn with a point every 12 m.
func _far() -> void:
	var h := FileAccess.get_file_as_bytes("res://ground/far.bin").to_float32_array()
	var step := float(info.far_step); var n := int(info.far / step); var w := n + 1; var half: float = info.far * 0.5
	var v := PackedVector3Array(); var nor := PackedVector3Array(); var t := PackedInt32Array()
	for j in w:
		for i in w:
			var x := i * step - half; var z := j * step - half
			var inside: bool = maxf(absf(x), absf(z)) < size * 0.5
			v.append(Vector3(x, h[j * w + i] - (2.5 if inside else 0.0), z))
			var a := h[j * w + maxi(i - 1, 0)] - h[j * w + mini(i + 1, n)]
			var b := h[maxi(j - 1, 0) * w + i] - h[mini(j + 1, n) * w + i]
			nor.append(Vector3(a, 2 * step, b).normalized())
	for j in n:
		for i in n:
			var x := (i + 0.5) * step - half; var z := (j + 0.5) * step - half
			if maxf(absf(x), absf(z)) < size * 0.5 - step: continue
			var a := j * w + i
			t.append_array([a, a + 1, a + w, a + 1, a + w + 1, a + w])
	# Past the measured hills the ground runs on level into the haze.
	var ring := PackedInt32Array()
	for i in n: ring.append(i)
	for j in n: ring.append(j * w + n)
	for i in n: ring.append(n * w + n - i)
	for j in n: ring.append((n - j) * w)
	var first := v.size()
	for k in ring: v.append(Vector3(v[k].x * 12.0, v[k].y, v[k].z * 12.0)); nor.append(Vector3.UP)
	for k in ring.size():
		var q := (k + 1) % ring.size()
		t.append_array([ring[k], first + k, ring[q], first + k, first + q, ring[q]])
	var m := MeshInstance3D.new(); m.mesh = _mesh(v, t, nor)
	var mat := ShaderMaterial.new(); mat.shader = preload("res://shaders/far.gdshader")
	mat.set_shader_parameter("photo", load("res://ground/far.png")); mat.set_shader_parameter("size", float(info.far))
	m.material_override = mat; m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)

## Uses finer steps near the camera.
func look_from(p: Vector3) -> void:
	for k in _chunks.size():
		var q := _middles[k]
		var d := Vector2(maxf(absf(p.x - q.x) - CHUNK * 0.5, 0), maxf(absf(p.z - q.z) - CHUNK * 0.5, 0)).length()
		var l := 0
		while l < 3 and d > REACH[l]: l += 1
		if l != _levels[k]: _levels[k] = l; _chunks[k].mesh = _meshes[l]
