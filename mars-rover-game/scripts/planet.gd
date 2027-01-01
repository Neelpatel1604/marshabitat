class_name Planet extends Ground
## Ground anywhere on Mars, brought in around whoever is there. The best source that covers a spot wins:
## heights measured every metre, then measured every 20 m, then MESA, which a trained model estimated from photos.
##
## The land is cut into squares. Each has 129 x 129 heights, 1 m apart in the smallest squares and twice as far in each
## larger kind. Threads fill the squares. Wheels, collisions and picture use the heights of the same square.

enum Use { TYPICAL, BEST, MEASURED, ESTIMATE }
const USES := ["1 m, then MESA", "Best everywhere", "Measured only", "MESA only"]
const R := 3396190.0
const K := R * PI / 180.0                           # metres in a degree
const TOP := 8                                      # the largest squares are 128 m x 2^8 = 32.8 km
const ACROSS := 4                                   # so many of them each way
const N := 131                                      # points a side: 129, and one more all round for the slopes
const WORKERS := 6
const NEAR := 90.0                                  # the finest ground is always there this close to a machine

class Raster:
	var a: PackedFloat32Array; var w := 0; var h := 0
	var x := 0.0; var y := 0.0; var sx := 1.0; var sy := 1.0   # middle of the first point, metres east and north, and the steps

class Tile:
	var key: Vector3i; var heights: PackedFloat32Array; var node: MeshInstance3D; var body: StaticBody3D
	var photo: Image; var photo_at: Vector4; var low := 0.0; var high := 0.0; var ready := false; var seen := 0; var poor := false; var node_time := 0

var info := {}
var size := 128.0 * (1 << TOP) * ACROSS
var use := Use.TYPICAL
var watch: Array = []                               # machines and boxes that need solid ground
var stay: Array = []                                # places that need the finest ground before anything stands there
var mesa := Mesa.new()
var _packs := {}                                    # name -> Array of Raster, fine to coarse
var _sharp: ImageTexture
var _cx := 0.0; var _cy := 0.0; var _cos := 1.0; var _zero := 0.0
var _tiles := {}
var _jobs: Array = []                               # [score, key]
var _done: Array = []
var _lock := Mutex.new(); var _bell := Semaphore.new(); var _threads: Array[Thread] = []; var _stop := false
var _turn := 0                                      # goes up when everything has to be made again
var _tick := 0
var _seen := true
var _grids: Array[ArrayMesh] = []
var _eye := Vector3.ZERO; var _up := 0.0
var _last: Tile
const CORNER := -64.0                               # the work area is the square round the middle

func _init(place: String, seen := true) -> void:
	super()
	_seen = seen; site = Vector2(CORNER, CORNER); process_mode = Node.PROCESS_MODE_ALWAYS
	var at := "res://ground/%s/" % place
	info = JSON.parse_string(FileAccess.get_file_as_string(at + "place.json"))
	_cx = info.lon * K; _cy = info.lat * K; _cos = cos(deg_to_rad(info.lat))
	for n: String in ["fine", "wide", "base", "inside", "fine-mesa", "fine-wide", "wide-mesa", "wide-base"]: _packs[n] = _open(at, info[n])
	if seen: _sharp = ImageTexture.create_from_image(_picture(at + info.sharp.file)); _look()
	var f: Raster = _packs.fine[0]; var s: Array = f.get_meta("scale")
	_zero = f.a[roundi((f.y - _cy) / f.sy) * f.w + roundi((_cx - f.x) / f.sx)] * s[0] + s[1]
	for i in WORKERS: var t := Thread.new(); t.start(_work); _threads.append(t)

func _picture(path: String) -> Image:
	var im := (load(path) as Texture2D).get_image()
	if im.is_compressed(): im.decompress()
	im.clear_mipmaps(); im.convert(Image.FORMAT_LA8); im.generate_mipmaps()
	return im

func _open(at: String, d: Dictionary) -> Array:
	var raw := FileAccess.get_file_as_bytes(at + d.file).decompress(int(d.bytes), FileAccess.COMPRESSION_DEFLATE)
	var out := []; var from := 0; var k := 1.0
	for s: Array in d.sizes:
		var r := Raster.new(); r.w = int(s[0]); r.h = int(s[1]); var n := r.w * r.h * 2
		r.sx = d.step[0] * k; r.sy = d.step[1] * k
		r.x = d.x + (k - 1.0) * 0.5 * d.step[0]; r.y = d.y - (k - 1.0) * 0.5 * d.step[1]
		var im := Image.create_from_data(r.w, r.h, false, Image.FORMAT_R16, raw.slice(from, from + n)); im.convert(Image.FORMAT_RF)
		r.a = im.get_data().to_float32_array(); r.set_meta("scale", [65535.0 * d.unit, d.low - d.unit]); from += n; k *= 2.0
		var m: float = 65535.0 * d.unit; var b: float = d.low - d.unit
		if r.a.size() < 1000000:                     # small ones are put in metres now, large ones piece by piece
			for i in r.a.size(): var v := r.a[i]; r.a[i] = NAN if v == 0.0 else v * m + b
			r.set_meta("scale", [1.0, 0.0])
		out.append(r)
	return out

func _exit_tree() -> void:
	_stop = true; mesa.stop = true
	for t in _threads: _bell.post()
	for t in _threads: t.wait_to_finish()

# ---- Heights for a square ----

## The points of a source that a square needs, and where its first one is: [values, first column, first row, columns, rows].
func _window(r: Raster, x0: float, x1: float, y0: float, y1: float) -> Array:
	var c0 := floori((x0 - r.x) / r.sx) - 1; var c1 := floori((x1 - r.x) / r.sx) + 2
	var r0 := floori((r.y - y0) / r.sy) - 1; var r1 := floori((r.y - y1) / r.sy) + 2
	if c1 < 0 or r1 < 0 or c0 >= r.w or r0 >= r.h: return []
	var a := PackedFloat32Array(); var w := c1 - c0 + 1
	var from := maxi(c0, 0); var to := mini(c1, r.w - 1)
	var left := PackedFloat32Array(); left.resize(from - c0); left.fill(NAN)
	var right := PackedFloat32Array(); right.resize(c1 - to); right.fill(NAN)
	var none := PackedFloat32Array(); none.resize(w); none.fill(NAN)
	for j in range(r0, r1 + 1):
		if j < 0 or j >= r.h: a.append_array(none); continue
		a.append_array(left); a.append_array(r.a.slice(j * r.w + from, j * r.w + to + 1)); a.append_array(right)
	var s: Array = r.get_meta("scale", [1.0, 0.0])
	if s[0] != 1.0:
		var m: float = s[0]; var b: float = s[1]
		for i in a.size(): var v := a[i]; a[i] = NAN if v == 0.0 else v * m + b
	return [a, c0, r0, w, r1 - r0 + 1]

func _mesa_window(copy: int, r: Raster, x0: float, x1: float, y0: float, y1: float) -> Array:
	var c0 := floori((x0 - r.x) / r.sx) - 1; var c1 := floori((x1 - r.x) / r.sx) + 2
	var r0 := floori((r.y - y0) / r.sy) - 1; var r1 := floori((r.y - y1) / r.sy) + 2
	var a := PackedFloat32Array(); var got := {}
	for j in range(r0, r1 + 1):
		var c := c0
		while c <= c1:
			var q := posmod(c, r.w); var p := q / Mesa.SIDE; var key := Vector2i(p, j / Mesa.SIDE)
			if not got.has(key): got[key] = mesa.piece(Mesa.HEIGHTS, copy, key.x, key.y)
			if got[key] == null: return []
			var n := mini(c1 - c + 1, mini(Mesa.SIDE - q % Mesa.SIDE, r.w - q)); var o := (j % Mesa.SIDE) * Mesa.SIDE + q % Mesa.SIDE
			a.append_array((got[key] as PackedFloat32Array).slice(o, o + n)); c += n
	for i in a.size(): if a[i] < -9000.0: a[i] = NAN
	return [a, c0, r0, c1 - c0 + 1, r1 - r0 + 1]

## Lays the source's points on the square's grid with smooth curves. soft: a curve that also calms the noise a little.
func _lay(win: Array, r: Raster, x: float, dx: float, y: float, dy: float, soft: bool) -> PackedFloat32Array:
	var out := PackedFloat32Array(); out.resize(N * N)
	if win.is_empty(): out.fill(NAN); return out
	var a: PackedFloat32Array = win[0]; var w: int = win[3]; var rows: int = win[4]
	var mid := PackedFloat32Array(); mid.resize(N * rows)
	for i in N:
		var u: float = (x + i * dx - r.x) / r.sx - win[1]; var c := clampi(floori(u), 1, w - 3); var f := _curve(u - c, soft)
		for j in rows:
			var o := j * w + c
			mid[j * N + i] = a[o - 1] * f.x + a[o] * f.y + a[o + 1] * f.z + a[o + 2] * f.w
	for j in N:
		var v: float = (r.y - (y - j * dy)) / r.sy - win[2]; var c := clampi(floori(v), 1, rows - 3); var f := _curve(v - c, soft)
		var o := c * N; var t := j * N
		for i in N: out[t + i] = mid[o - N + i] * f.x + mid[o + i] * f.y + mid[o + N + i] * f.z + mid[o + N + N + i] * f.w
	return out

func _curve(t: float, soft: bool) -> Vector4:
	var t2 := t * t; var t3 := t2 * t
	if soft: return Vector4(1 - 3 * t + 3 * t2 - t3, 4 - 6 * t2 + 3 * t3, 1 + 3 * t + 3 * t2 - 3 * t3, t3) / 6.0
	return Vector4(-t + 2 * t2 - t3, 2 - 5 * t2 + 3 * t3, t + 4 * t2 - 3 * t3, t3 - t2) * 0.5

func _heights(t: Tile, use_now: int) -> void:
	var step := float(1 << t.key.x); var o := _corner(t.key); var dx := step / _cos
	var x := _cx + (o.x - step) / _cos; var y := _cy - (o.y - step); var x1 := x + (N - 1) * dx; var y1 := y - (N - 1) * step
	var box := [x, x1, y, y1]
	var h := PackedFloat32Array(); var under := "base"
	if use_now != Use.MEASURED:
		var copy := 0
		while copy < 4 and 18.0 * (2 << copy) <= step * 1.3: copy += 1
		var c: Array = Mesa.COPIES[0][copy]; var r := Raster.new(); r.w = c[0]; r.h = c[1]
		r.sx = 360.0 * K / r.w; r.sy = 180.0 * K / r.h; r.x = -180.0 * K + r.sx * 0.5; r.y = 90.0 * K - r.sy * 0.5
		var win := _mesa_window(copy, r, x, x1, y, y1)
		if win.is_empty(): t.poor = true
		else: h = _lay(win, r, x, dx, y, step, false); under = "mesa"
	if under == "base" or _gaps(h):
		var b := _of("base", step, box, x, dx, y, step, false)
		if under == "base": h = b
		else:
			for i in h.size(): if is_nan(h[i]): h[i] = b[i]
	for i in h.size(): if is_nan(h[i]): h[i] = _zero
	# Without the internet the measured 20 m map stands in for MESA.
	if use_now == Use.BEST or use_now == Use.MEASURED or under == "base":
		_meet(h, "wide-" + under, step, box, x, dx, y)
		var f: Raster = _packs.wide[0]; var v := _of("wide", step, box, x, dx, y, step, false)
		var fx := f.x + f.w * f.sx; var fy := f.y - f.h * f.sy
		if not v.is_empty():
			for j in N:
				var yy := y - j * step
				for i in N:
					var q := j * N + i
					if is_nan(v[q]): continue
					var xx := x + i * dx
					h[q] = lerpf(h[q], v[q], smoothstep(40.0, 240.0, minf(minf(xx - f.x, fx - xx), minf(f.y - yy, yy - fy))))
		under = "wide"
	if use_now != Use.ESTIMATE:
		_meet(h, "fine-" + under, step, box, x, dx, y)
		var v := _of("fine", step, box, x, dx, y, step, true)
		if not v.is_empty():
			var e := _of("inside", step, box, x, dx, y, step, false)
			for i in h.size():
				if not is_nan(v[i]) and not is_nan(e[i]): h[i] = lerpf(h[i], v[i], smoothstep(3.0, 16.0, e[i]))
	var lo := INF; var hi := -INF
	for i in h.size(): var q := h[i] - _zero; h[i] = q; lo = minf(lo, q); hi = maxf(hi, q)
	t.heights = h; t.low = lo; t.high = hi

func _gaps(h: PackedFloat32Array) -> bool:
	for v in h: if is_nan(v): return true
	return false

func _of(name: String, step: float, box: Array, x: float, dx: float, y: float, dy: float, soft: bool) -> PackedFloat32Array:
	var all: Array = _packs[name]; var k := 0
	while k < all.size() - 1 and (all[k + 1] as Raster).sy <= step * 1.01: k += 1
	var win := _window(all[k], box[0], box[1], box[2], box[3])
	return PackedFloat32Array() if win.is_empty() else _lay(win, all[k], x, dx, y, dy, soft)

## Moves the ground so that it meets the better ground beside it. tools/place.py worked out by how much.
func _meet(h: PackedFloat32Array, name: String, step: float, box: Array, x: float, dx: float, y: float) -> void:
	var v := _of(name, step, box, x, dx, y, step, false)
	if v.is_empty(): return
	for i in h.size(): if not is_nan(v[i]): h[i] += v[i]

## The part of the 6 m photo under a square, cut out as it is. The shader puts it in place.
func _photo(t: Tile) -> void:
	var wide := float(CHUNK << t.key.x); var o := _corner(t.key); var copy := clampi(t.key.x - 4, 0, 4)
	var c: Array = Mesa.COPIES[1][copy]; var sx: float = 360.0 * K / c[0]; var sy: float = 180.0 * K / c[1]
	var u0 := (_cx + o.x / _cos + 180.0 * K) / sx; var v0 := (90.0 * K - (_cy - o.y)) / sy
	var u1 := u0 + wide / _cos / sx; var v1 := v0 + wide / sy
	var c0 := floori(u0) - 3; var r0 := floori(v0) - 3; var w := floori(u1) + 4 - c0; var h := floori(v1) + 4 - r0
	var im := Image.create_empty(w, h, false, Image.FORMAT_L8)
	for j in range(r0 / Mesa.SIDE, (r0 + h - 1) / Mesa.SIDE + 1):
		for i in range(c0 / Mesa.SIDE, (c0 + w - 1) / Mesa.SIDE + 1):
			var p: Variant = mesa.piece(Mesa.PHOTO, copy, i, j)
			if p == null: t.poor = true; continue
			var from := Vector2i(maxi(c0, i * Mesa.SIDE), maxi(r0, j * Mesa.SIDE)); var to := Vector2i(mini(c0 + w, (i + 1) * Mesa.SIDE), mini(r0 + h, (j + 1) * Mesa.SIDE))
			im.blit_rect(Image.create_from_data(Mesa.SIDE, Mesa.SIDE, false, Image.FORMAT_L8, p), Rect2i(from - Vector2i(i, j) * Mesa.SIDE, to - from), from - Vector2i(c0, r0))
	t.photo = im; t.photo_at = Vector4(u0 - c0, v0 - r0, 1.0 / _cos / sx, 1.0 / sy)

func _work() -> void:
	while true:
		_bell.wait()
		if _stop: return
		_lock.lock()
		var best := -1
		for i in _jobs.size(): if best < 0 or _jobs[i][0] < _jobs[best][0]: best = i
		if best < 0: _lock.unlock(); continue
		var job: Array = _jobs[best]; _jobs[best] = _jobs[-1]; _jobs.pop_back()
		_lock.unlock()
		var t: Tile = job[1]
		_heights(t, job[2])
		if _seen: _photo(t)
		_lock.lock(); _done.append([t, job[3]]); _lock.unlock()

# ---- Which squares are there ----

func _corner(k: Vector3i) -> Vector2:
	var s := float(CHUNK << k.x); var start := CORNER - 128.0 * (1 << TOP) * ACROSS / 2.0
	return Vector2(start + k.y * s, start + k.z * s)

func _ask(k: Vector3i, score: float) -> Tile:
	var t: Tile = _tiles.get(k)
	if t == null:
		t = Tile.new(); t.key = k; _tiles[k] = t
		_lock.lock(); _jobs.append([score, t, use, _turn]); _lock.unlock(); _bell.post()
	t.seen = _tick
	return t

## Decides for a square whether it is shown itself or as its four quarters.
func _visit(k: Vector3i, show: Array) -> void:
	var s := float(CHUNK << k.x); var o := _corner(k); var t := _ask(k, _far(o, s, _eye) / s - k.x * 0.02)
	var split := false
	if k.x > 0:
		split = _far(o, s, _eye) < s * 1.3
		if not split:
			for m in watch: if is_instance_valid(m) and _far(o, s, m.global_position) < NEAR: split = true; break
			for q: Vector3 in stay: if _far(o, s, q) < NEAR: split = true; break
	if split:
		var all := true
		for q in 4:
			var c := Vector3i(k.x - 1, k.y * 2 + (q & 1), k.z * 2 + (q >> 1)); var co := _corner(c)
			if not _ask(c, _far(co, s * 0.5, _eye) / (s * 0.5) - c.x * 0.02).ready: all = false
		if all:
			for q in 4: _visit(Vector3i(k.x - 1, k.y * 2 + (q & 1), k.z * 2 + (q >> 1)), show)
			return
		# Not yet: this square stays, and the smaller ones below are asked for already.
		for q in 4: _visit(Vector3i(k.x - 1, k.y * 2 + (q & 1), k.z * 2 + (q >> 1)), [])
	if t.ready: show.append(t)

func _far(o: Vector2, s: float, p: Vector3) -> float:
	return Vector3(maxf(maxf(o.x - p.x, p.x - o.x - s), 0.0), _up if p == _eye else 0.0, maxf(maxf(o.y - p.z, p.z - o.y - s), 0.0)).length()

func look_from(p: Vector3) -> void: _eye = p; _up = maxf(p.y - height(p.x, p.z) - 60.0, 0.0)

func _process(_dt: float) -> void:
	_tick += 1
	var ms := Time.get_ticks_usec()
	while Time.get_ticks_usec() - ms < 2500:
		_lock.lock(); var d: Variant = _done.pop_front(); _lock.unlock()
		if d == null: break
		if d[1] == _turn: _finish(d[0])
	if _tick % 6 == 1:
		var show := []
		for j in ACROSS:
			for i in ACROSS: _visit(Vector3i(TOP, i, j), show)
		var on := {}
		for t: Tile in show:
			on[t.key] = true
			if t.node and t.key.x == 0:                 # every metre close by, every 2 m further off
				var g := _grids[2 if _corner(t.key) == site else 0 if _far(_corner(t.key), CHUNK, _eye) < 60.0 else 1]
				if t.node.mesh != g: t.node.mesh = g
		for k: Vector3i in _tiles.keys():
			var t: Tile = _tiles[k]
			if t.node: t.node.visible = on.has(k)
			if t.ready and (_tick - t.seen > 900 or t.poor and Time.get_ticks_msec() - t.node_time > 25000 and not _used(t)): _drop(k)
	_solid()

func _used(t: Tile) -> bool:
	if t.key.x > 0: return false
	for m in watch: if is_instance_valid(m) and _far(_corner(t.key), CHUNK, m.global_position) < NEAR: return true
	return false

func _drop(k: Vector3i) -> void:
	var t: Tile = _tiles[k]; _tiles.erase(k)
	if t.node: t.node.queue_free()
	if t.body: t.body.queue_free()
	if t == _last: _last = null

func _finish(t: Tile) -> void:
	t.ready = true; t.node_time = Time.get_ticks_msec()
	if not _seen: return
	var s := float(CHUNK << t.key.x); var o := _corner(t.key); var here := t.key.x == 0 and o == site
	var m := MeshInstance3D.new(); m.mesh = _grids[2 if here else 0 if t.key.x == 0 else 1]; m.position = Vector3(o.x, 0, o.y); m.visible = false
	var mat := ShaderMaterial.new(); mat.shader = preload("res://shaders/planet.gdshader"); m.material_override = mat
	mat.set_shader_parameter("size", s); mat.set_shader_parameter("corner", o)
	mat.set_shader_parameter("heights", ImageTexture.create_from_image(Image.create_from_data(N, N, false, Image.FORMAT_RF, t.heights.to_byte_array())))
	t.photo.generate_mipmaps()
	mat.set_shader_parameter("photo", ImageTexture.create_from_image(t.photo)); mat.set_shader_parameter("photo_at", t.photo_at); mat.set_shader_parameter("photo_size", Vector2(t.photo.get_size()))
	t.photo = null
	var q: Dictionary = info.sharp; var wide: float = q.size * q.step
	mat.set_shader_parameter("sharp", _sharp); mat.set_shader_parameter("sharp_at", Vector4((_cx - q.x) / wide, (q.y - _cy) / wide, 1.0 / _cos / wide, 1.0 / wide))
	mat.set_shader_parameter("tone", float(info.tone))
	if here: mat.set_shader_parameter("patch_map", _patch); mat.set_shader_parameter("site", site); mat.set_shader_parameter("dug", true)
	var drop := pow(_far(o, s, _eye) + s * 1.5, 2) / (2.0 * R)
	m.custom_aabb = AABB(Vector3(0, t.low - s * 0.05 - drop - 5.0, 0), Vector3(s, t.high - t.low + s * 0.05 + drop + 15.0, s))
	if t.key.x > 1: m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	t.node = m; add_child(m)

func _look() -> void:
	_patch = ImageTexture.create_from_image(Image.create_from_data(LINE, LINE, false, Image.FORMAT_RGF, _soft.to_byte_array()))
	_grids = [_grid(1.0), _grid(2.0), _grid(FINE)]

func draw() -> void: pass

## Solid ground for things that roll and tumble, in the finest squares near them.
func _solid() -> void:
	for m in watch:
		if not is_instance_valid(m): continue
		var p: Vector3 = m.global_position
		for d in [Vector2.ZERO, Vector2(25, 25), Vector2(-25, 25), Vector2(25, -25), Vector2(-25, -25)]:
			var t: Tile = _tiles.get(_key(p.x + d.x, p.z + d.y, 0))
			if t and t.ready and t.body == null: _harden(t); return     # one a frame is enough

func _harden(t: Tile) -> void:
	var f := HeightMapShape3D.new(); f.map_width = N - 2; f.map_depth = N - 2
	var a := PackedFloat32Array()
	for j in range(1, N - 1): a.append_array(t.heights.slice(j * N + 1, j * N + N - 1))
	f.map_data = a
	var c := CollisionShape3D.new(); c.shape = f; var b := StaticBody3D.new(); b.add_child(c)
	var pm := PhysicsMaterial.new(); pm.friction = 0.6; b.physics_material_override = pm
	var o := _corner(t.key); b.position = Vector3(o.x + 64, 0, o.y + 64); add_child(b); t.body = b

func _key(x: float, z: float, level: int) -> Vector3i:
	var s := float(CHUNK << level); var start := CORNER - 128.0 * (1 << TOP) * ACROSS / 2.0
	return Vector3i(level, floori((x - start) / s), floori((z - start) / s))

# ---- What the machines ask ----

func height(x: float, z: float) -> float:
	var t := _last
	if t == null or x < _lx or z < _lz or x >= _lx + 128.0 or z >= _lz + 128.0:
		t = null
		for l in TOP + 1:
			var q: Tile = _tiles.get(_key(x, z, l))
			if q and q.ready: t = q; break
		if t == null: return 0.0
		if t.key.x > 0: return _read(t, x, z)
		var o := _corner(t.key); _last = t; _lx = o.x; _lz = o.y
	var u := x - _lx + 1.0; var v := z - _lz + 1.0
	var i := int(u); var j := int(v); u -= i; v -= j
	var n := j * N + i; var h := t.heights
	var a := h[n]; var c := h[n + N]
	a += (h[n + 1] - a) * u; c += (h[n + N + 1] - c) * u
	a += (c - a) * v
	return a + _extra(x, z) if _lx == CORNER and _lz == CORNER else a

var _lx := 0.0; var _lz := 0.0

## The same in a larger square, for places far from everyone.
func _read(t: Tile, x: float, z: float) -> float:
	var step := float(1 << t.key.x); var o := _corner(t.key)
	var u := (x - o.x) / step + 1.0; var v := (z - o.y) / step + 1.0
	var i := int(u); var j := int(v); var n := j * N + i; var h := t.heights
	return lerpf(lerpf(h[n], h[n + 1], u - i), lerpf(h[n + N], h[n + N + 1], u - i), v - j)

## Whether the finest ground is there round a place.
func here(x: float, z: float, reach := 60.0) -> bool:
	for d in [Vector2.ZERO, Vector2(reach, reach), Vector2(-reach, reach), Vector2(reach, -reach), Vector2(-reach, -reach)]:
		var t: Tile = _tiles.get(_key(x + d.x, z + d.y, 0))
		if t == null or not t.ready: return false
	return true

## Where the heights at a place come from.
func source(x: float, z: float) -> String:
	var X := _cx + x / _cos; var Y := _cy - z
	if use != Use.ESTIMATE:
		var r: Raster = _packs.inside[0]; var i := roundi((X - r.x) / r.sx); var j := roundi((r.y - Y) / r.sy)
		if i >= 0 and j >= 0 and i < r.w and j < r.h and r.a[j * r.w + i] > 9.0: return "Measured, every 1 m"
	var t: Tile = _tiles.get(_key(x, z, 0)); var cut := t != null and t.poor
	if use == Use.BEST or use == Use.MEASURED or cut:
		var r: Raster = _packs.wide[0]
		if X > r.x + 140 and Y < r.y - 140 and X < r.x + r.w * r.sx - 140 and Y > r.y - r.h * r.sy + 140: return "Measured, every 20 m"
	if use == Use.MEASURED: return "Measured, every 200 m"
	return "200 m map, no internet" if cut else "MESA, estimated from photos, every 18 m"

func place(x: float, z: float) -> String: return "%.4f° N  %.4f° E" % [(_cy - z) / K, (_cx + x / _cos) / K]

## Changes which sources are used. Everything is made again.
func set_use(u: int) -> void:
	use = u as Use; _turn += 1
	_lock.lock(); _jobs.clear(); _done.clear(); _lock.unlock()
	for k: Vector3i in _tiles.keys(): _drop(k)
	dug.fill(0.0); _soft.fill(0.0); _stale = true
