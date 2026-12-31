class_name Mesa extends RefCounted
## MESA, by MIT: heights of Mars every 18 m and the 6 m photos they were made from (CC BY 4.0).
## A trained model estimated the heights from the light and dark in single orbit photos and fitted them to laser heights.
##
## Each is one very large file in a public store, with coarser copies inside, cut into pieces of 512 x 512 points. Only
## the pieces that are needed are read, and they are kept on this computer. Safe to call from several threads; a call
## waits until its piece is there.

const HOST := "planetarydems.s3.us-west-2.amazonaws.com"
const FOLDER := "/mars/mesa/v1/"
const SIDE := 512
const HEIGHTS := 0
const PHOTO := 1
const FILES := ["dem/mesa_mars_dem_18m_v1.tif", "ctx_image/mesa_ctx_image_6m_v1.tif"]
## Width and height in points, then where the lists of piece positions and piece sizes begin, for each coarser copy.
const COPIES := [
	[[1185494, 592747, 616, 21456040], [592747, 296373, 32185652, 37549508], [296373, 148186, 40231752, 41575032], [148186, 74093, 42246988, 42583388], [74093, 37046, 42751904, 42836584]],
	[[3556482, 1778241, 616, 193071640], [1778241, 889120, 289608652, 337883356], [889120, 444560, 362021024, 374096648], [444560, 222280, 380134780, 383158900], [222280, 111140, 384671280, 385429920]]]
const GROUP := 128
const KEEP := 96                                    # pieces held in memory
const RETRY := 20000                                # ms before a piece that failed is asked for again

var folder := "user://mars/"
var offline := false                                # for tests
var stop := false
var read_bytes := 0                                 # from the network
var failed := 0
var _lock := Mutex.new()
var _have := {}                                     # name -> piece, or the time it failed, or null while someone fetches it
var _lines := {}                                    # one connection for each thread

func _init() -> void: DirAccess.make_dir_recursive_absolute(folder)

## Heights as PackedFloat32Array, or a photo as PackedByteArray. null if it can't be had now.
func piece(kind: int, copy: int, col: int, row: int) -> Variant:
	var name := "%d-%d-%d-%d" % [kind, copy, col, row]
	while true:
		_lock.lock()
		if _have.has(name):
			var p: Variant = _have[name]
			if p is int:
				if Time.get_ticks_msec() - p < RETRY: _lock.unlock(); return null
			elif p != null:
				_have.erase(name); _have[name] = p          # the last one used goes last
				_lock.unlock(); return p
			else:
				_lock.unlock()
				if stop: return null
				OS.delay_msec(4); continue
		_have[name] = null
		_lock.unlock()
		var got: Variant = _load(name, kind, copy, col, row)
		_lock.lock()
		_have.erase(name)
		if got == null: _have[name] = Time.get_ticks_msec(); failed += 1
		else: _have[name] = got
		if _have.size() > KEEP:
			for k: String in _have.keys():
				if _have.size() <= KEEP: break
				if _have[k] != null: _have.erase(k)
		_lock.unlock()
		return got
	return null

func _load(name: String, kind: int, copy: int, col: int, row: int) -> Variant:
	var file := folder + name + ".bin"
	var size := SIDE * SIDE * (4 if kind == HEIGHTS else 1)
	if FileAccess.file_exists(file):
		var kept := FileAccess.get_file_as_bytes(file).decompress(size, FileAccess.COMPRESSION_ZSTD)
		if kept.size() == size: return kept.to_float32_array() if kind == HEIGHTS else kept
	var c: Array = COPIES[kind][copy]
	var n := row * ceili(c[0] / float(SIDE)) + col
	if col < 0 or row < 0 or n >= ceili(c[0] / float(SIDE)) * ceili(c[1] / float(SIDE)): return null
	var g := n / GROUP; var i := n % GROUP
	var places := _list(kind, c[2] + g * GROUP * 8, GROUP * 8)
	var sizes := _list(kind, c[3] + g * GROUP * 4, GROUP * 4)
	if places.is_empty() or sizes.is_empty(): return null
	var bytes := sizes.decode_u32(i * 4)
	if bytes == 0: return null
	var raw := _read(kind, places.decode_u64(i * 8), bytes)
	if raw.is_empty(): return null
	raw = raw.decompress(size, FileAccess.COMPRESSION_DEFLATE)
	if raw.size() != size: return null
	var out := _unpack(raw) if kind == HEIGHTS else _undo(raw, SIDE)
	# Written under another name first, so that a stopped game never leaves half a piece.
	var part := file + ".%d" % OS.get_thread_caller_id()
	var f := FileAccess.open(part, FileAccess.WRITE)
	if f: f.store_buffer(out.compress(FileAccess.COMPRESSION_ZSTD)); f.close(); DirAccess.rename_absolute(part, file)
	return out.to_float32_array() if kind == HEIGHTS else out

## Each byte was kept as the difference to the one before it in its row.
func _undo(raw: PackedByteArray, row: int) -> PackedByteArray:
	for a in range(0, raw.size(), row):
		var v := 0
		for i in range(a, a + row): v = (v + raw[i]) & 255; raw[i] = v
	return raw

## Heights also had the high bytes of all numbers in a row put first.
func _unpack(raw: PackedByteArray) -> PackedByteArray:
	const ROW := SIDE * 4
	_undo(raw, ROW)
	var out := PackedByteArray(); out.resize(raw.size())
	for a in range(0, raw.size(), ROW):
		for x in SIDE:
			var o := a + x * 4
			out[o + 3] = raw[a + x]; out[o + 2] = raw[a + SIDE + x]; out[o + 1] = raw[a + SIDE * 2 + x]; out[o] = raw[a + SIDE * 3 + x]
	return out

func _list(kind: int, from: int, size: int) -> PackedByteArray:
	var name := "list-%d-%d" % [kind, from]
	_lock.lock(); var kept: Variant = _have.get(name); _lock.unlock()
	if kept is PackedByteArray: return kept
	var file := folder + name + ".bin"
	var got := FileAccess.get_file_as_bytes(file) if FileAccess.file_exists(file) else PackedByteArray()
	if got.size() != size:
		got = _read(kind, from, size)
		if got.is_empty(): return got
		var part := file + ".%d" % OS.get_thread_caller_id(); var f := FileAccess.open(part, FileAccess.WRITE)
		if f: f.store_buffer(got); f.close(); DirAccess.rename_absolute(part, file)
	_lock.lock(); _have[name] = got; _lock.unlock()
	return got

func _read(kind: int, from: int, size: int) -> PackedByteArray:
	for attempt in 2:
		if stop or offline: return PackedByteArray()
		var got := _ask(kind, from, size)
		if got.size() == size:
			_lock.lock(); read_bytes += size; _lock.unlock()
			return got
		_lock.lock(); _lines.erase(OS.get_thread_caller_id()); _lock.unlock()
	return PackedByteArray()

func _ask(kind: int, from: int, size: int) -> PackedByteArray:
	var me := OS.get_thread_caller_id(); var none := PackedByteArray(); var until := Time.get_ticks_msec() + 20000
	_lock.lock(); var h: HTTPClient = _lines.get(me); _lock.unlock()
	if h == null:
		h = HTTPClient.new(); h.read_chunk_size = 1 << 18
		if h.connect_to_host("https://" + HOST) != OK: return none
		_lock.lock(); _lines[me] = h; _lock.unlock()
	while h.get_status() in [HTTPClient.STATUS_RESOLVING, HTTPClient.STATUS_CONNECTING]:
		h.poll(); OS.delay_msec(2)
		if stop or Time.get_ticks_msec() > until: return none
	if h.get_status() != HTTPClient.STATUS_CONNECTED: return none
	if h.request(HTTPClient.METHOD_GET, FOLDER + FILES[kind], ["Range: bytes=%d-%d" % [from, from + size - 1]]) != OK: return none
	while h.get_status() == HTTPClient.STATUS_REQUESTING:
		h.poll(); OS.delay_msec(2)
		if stop or Time.get_ticks_msec() > until: return none
	if h.get_response_code() != 206: return none
	var got := PackedByteArray()
	while h.get_status() == HTTPClient.STATUS_BODY:
		h.poll(); var part := h.read_response_body_chunk()
		if part.is_empty(): OS.delay_msec(1)
		else: got.append_array(part)
		if stop or Time.get_ticks_msec() > until: return none
	return got
