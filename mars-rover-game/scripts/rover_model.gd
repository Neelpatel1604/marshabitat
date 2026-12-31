class_name RoverModel
extends Node3D
## The rover's looks, split into moving parts. tools/rover.py writes the file it reads.
## Wheels are always in the order FL, FR, ML, MR, RL, RR. The origin is on the ground under the middle of the resting rover.

const FILE := "res://rover/rover.bin"
const RADIUS := 0.85
const KINGPIN := 1.70
## The driver sits on the left.
const EYE := Vector3(-0.52, 2.86, -1.28)

var cabin_eye := EYE
var _parts := {}
var _wheels: Array[Node3D] = []
var _lamps: Array[SpotLight3D] = []
var _file: Parts
var _head := {}

func _init() -> void:
	_read()
	for s in [-1.0, 1.0]:
		var l := SpotLight3D.new()
		l.position = Vector3(s * 0.63, 1.93, -3.02)
		l.rotation = Vector3(deg_to_rad(-6), deg_to_rad(-s * 5), 0)
		l.spot_range = 70.0
		l.spot_angle = 34.0
		l.spot_attenuation = 0.8
		l.light_energy = 14.0
		l.light_color = Color(1.0, 0.93, 0.82)
		l.shadow_enabled = true
		l.visible = false
		add_child(l)
		_lamps.append(l)

func lights(on: bool) -> void:
	for l in _lamps:
		l.visible = on
	_file.set_all("lamps", 1.0 if on else 0.0)

## 0 is clean, 1 is after a storm.
func dust(amount: float) -> void:
	_file.set_all("extra_dust", amount)

## travel: metres up from rest. steer: radians, left is positive. spin: radians rolled forward.
func pose(travel: PackedFloat32Array, steer: PackedFloat32Array, spin: PackedFloat32Array) -> void:
	for i in 6:
		var s := -1.0 if i % 2 == 0 else 1.0
		var z: float = _head.wheel_z[i >> 1]
		var up := Vector3(0, travel[i], 0)
		var pin := Vector3(s * KINGPIN, 0, z)
		var turn := Basis(Vector3.UP, steer[i])
		var knuckle := Transform3D(turn, pin + up - turn * pin)
		_put("knuckle", i, knuckle)
		var arm := _swing(_head.lower, s, z, travel[i])
		_put("lower", i, arm)
		_put("upper", i, _swing(_head.upper, s, z, travel[i]))
		var a := _at(_head.spring[0], s, z)
		var b := _at(_head.spring[1], s, z)
		_put("spring", i, _link(a, b, arm * a, b))
		for part in ["rod", "cable"]:
			a = _at(_head[part][0], s, z)
			b = _at(_head[part][1], s, z)
			_put(part, i, _link(a, b, a, knuckle * b))
		var w := Transform3D(Basis(Vector3.RIGHT, -spin[i]), Vector3(s * float(_head.wheel[0]), float(_head.wheel[1]), z))
		if s < 0:
			w.basis = w.basis * Basis(Vector3.UP, PI)
		_wheels[i].transform = knuckle * w

func _put(part: String, i: int, t: Transform3D) -> void:
	(_parts[part + str(i)] as Node3D).transform = t

func _at(p: Array, s: float, z: float) -> Vector3:
	return Vector3(s * float(p[0]), float(p[1]), z + float(p[2]))

## An arm turns round its inner end until its outer end has risen this far.
func _swing(ends: Array, s: float, z: float, rise: float) -> Transform3D:
	var a := Vector2(ends[0][0], ends[0][1])
	var b := Vector2(ends[1][0], ends[1][1])
	var long := a.distance_to(b)
	var angle := asin(clampf((b.y - a.y + rise) / long, -1, 1)) - asin((b.y - a.y) / long)
	var pin := Vector3(s * a.x, a.y, z)
	var turn := Basis(Vector3.BACK, s * angle)
	return Transform3D(turn, pin - turn * pin)

## Turns and stretches a part so that its ends a and b land on c and d.
func _link(a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> Transform3D:
	var from := (b - a).normalized()
	var more := (d - c).length() / (b - a).length() - 1.0
	var stretch := Basis(Vector3.RIGHT + from * from.x * more, Vector3.UP + from * from.y * more, Vector3.BACK + from * from.z * more)
	var m := Basis(Quaternion(from, (d - c).normalized())) * stretch
	return Transform3D(m, c - m * a)

func _read() -> void:
	_file = Parts.new(FILE)
	_head = _file.head
	for part: String in _head.groups:
		for i in (6 if part == "wheel" else 1):
			var node := MeshInstance3D.new()
			node.name = part + (str(i) if part == "wheel" else "")
			node.mesh = _file.meshes[part]
			add_child(node)
			if part == "wheel":
				_wheels.append(node)
			else:
				_parts[part] = node
	var none := PackedFloat32Array([0, 0, 0, 0, 0, 0])
	pose(none, none, none)
