class_name Ground extends Node3D
## What every kind of ground can do: tell its height and slope, and be dug in one work area.
## x is east, z is south, in metres from the middle.

const CHUNK := 128

## The work area, where the ground can be dug and heaped up. It is exactly one drawn square.
var site := Vector2(128, -512)                  # its north-west corner
const FINE := 0.25                                # metres between its points
const LINE := 513
var dug := PackedFloat32Array()                   # height added to the measured ground, m
var _soft := PackedFloat32Array()                 # height added and how fresh the soil is, in pairs, for the picture
var _patch: ImageTexture
var _stale := false

func _init() -> void:
	dug.resize(LINE * LINE); _soft.resize(LINE * LINE * 2)

func height(_x: float, _z: float) -> float: return 0.0

## The colour of the ground at a place.
func colour(_x: float, _z: float) -> Color: return Color(0.50, 0.285, 0.165).linear_to_srgb()

func _extra(x: float, z: float) -> float:
	var u := (x - site.x) / FINE; var v := (z - site.y) / FINE
	if u < 0.0 or v < 0.0 or u >= LINE - 1 or v >= LINE - 1: return 0.0
	var i := int(u); var j := int(v); u -= i; v -= j
	var k := j * LINE + i
	return lerpf(lerpf(dug[k], dug[k + 1], u), lerpf(dug[k + LINE], dug[k + LINE + 1], u), v)

## Whether a place can be dug.
func in_site(x: float, z: float) -> bool:
	return x > site.x + 3 and z > site.y + 3 and x < site.x + CHUNK - 3 and z < site.y + CHUNK - 3

## Adds soil (more than 0) or takes it away, in a smooth round spot. Gives the volume in cubic metres.
## deepest: how far below the measured ground it may go.
func change(x: float, z: float, wide: float, by: float, deepest := 2.0) -> float:
	var sum := 0.0; var n := int(ceil(wide / FINE)); var ci := roundi((x - site.x) / FINE); var cj := roundi((z - site.y) / FINE)
	for j in range(maxi(cj - n, 8), mini(cj + n, LINE - 9) + 1):
		for i in range(maxi(ci - n, 8), mini(ci + n, LINE - 9) + 1):
			var d := Vector2(site.x + i * FINE - x, site.y + j * FINE - z).length() / wide
			if d >= 1.0: continue
			var k := j * LINE + i; var was := dug[k]
			dug[k] = maxf(was + by * (1.0 - d * d) * (1.0 - d * d), -deepest)
			sum += dug[k] - was; _soft[k * 2] = dug[k]; _soft[k * 2 + 1] = minf(_soft[k * 2 + 1] + 0.25, 1.0)
	if sum != 0.0: _stale = true
	return absf(sum) * FINE * FINE

## Loose soil slides until no side is steeper than about 35 degrees.
func settle(x: float, z: float, wide: float) -> void:
	const MOST := FINE * 0.7
	var n := int(ceil(wide / FINE)); var ci := roundi((x - site.x) / FINE); var cj := roundi((z - site.y) / FINE)
	for j in range(maxi(cj - n, 8), mini(cj + n, LINE - 10) + 1):
		for i in range(maxi(ci - n, 8), mini(ci + n, LINE - 10) + 1):
			var k := j * LINE + i
			for m in [k + 1, k + LINE]:
				var over := dug[k] - dug[m]
				if absf(over) > MOST:
					var move := (absf(over) - MOST) * 0.25 * signf(over)
					dug[k] -= move; dug[m] += move
					_soft[k * 2] = dug[k]; _soft[m * 2] = dug[m]; _soft[m * 2 + 1] = minf(_soft[m * 2 + 1] + 0.1, 1.0)
					_stale = true

## Sends changed ground to the graphics card. Call once a frame.
func refresh() -> void:
	if not _stale or _patch == null: return
	_stale = false
	_patch.update(Image.create_from_data(LINE, LINE, false, Image.FORMAT_RGF, _soft.to_byte_array()))

## The way the ground faces, over about the size of a wheel's footprint.
func normal(x: float, z: float) -> Vector3:
	const D := 0.5
	return Vector3(height(x - D, z) - height(x + D, z), 2.0 * D, height(x, z - D) - height(x, z + D)).normalized()

## A flat grid that the shader lifts to the measured heights, with a hanging edge that hides gaps between steps.
func _grid(step: float) -> ArrayMesh:
	var n := int(CHUNK / step)
	var v := PackedVector3Array(); var t := PackedInt32Array()
	for j in range(-1, n + 2):
		for i in range(-1, n + 2):
			var edge := i < 0 or j < 0 or i > n or j > n
			v.append(Vector3(clampi(i, 0, n) * step, -maxf(step, 1.0) if edge else 0.0, clampi(j, 0, n) * step))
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
