class_name Hud extends CanvasLayer
## The driving display. Everything is drawn in one control, in units of 1/720 of the screen height.

const LIMIT := 20.0                     # degrees of slope the rover is made for
const SHARED := [["Tab", "Choose another machine"], ["E", "Do what the line at the bottom says"], ["C", "Change camera"], ["Mouse", "Look around, wheel to zoom"], ["L", "Lights"], ["[  ]", "Time of day"],
	["M", "Go to the other place"], ["H", "Show or hide this"], ["F11", "Full screen"], ["Esc", "Free the mouse, then quit"]]
const INK := Color(0.97, 0.94, 0.90)
const SOFT := Color(0.97, 0.94, 0.90, 0.68)
const BACK := Color(0.085, 0.06, 0.05, 0.66)
const GOOD := Color(0.50, 0.84, 0.62)
const WARN := Color(1.0, 0.74, 0.28)
const BAD := Color(1.0, 0.40, 0.30)
const POINTS := ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]

var _s := {}
var _help := true
var _c := Control.new()
var _font: Font
var _bold := FontVariation.new()

func _init() -> void:
	var f := SystemFont.new()
	f.font_names = PackedStringArray(["Segoe UI", "Noto Sans", "Arial"])
	_font = f
	_bold.base_font = f
	_bold.variation_embolden = 0.6
	_c.set_anchors_preset(Control.PRESET_FULL_RECT)
	_c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_c.draw.connect(_paint)
	add_child(_c)

func update_state(s: Dictionary) -> void:
	_s = s
	_c.queue_redraw()

func toggle_help() -> void:
	_help = not _help
	_c.queue_redraw()

func _text(at: Vector2, t: String, size: int, col := INK, bold := false, align := HORIZONTAL_ALIGNMENT_LEFT, wide := -1.0) -> void:
	_c.draw_string(_bold if bold else _font, at, t, align, wide, size, col)

func _wide(t: String, size: int, bold := false) -> float:
	return (_bold if bold else _font).get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x

func _panel(r: Rect2, col := BACK) -> void:
	var b := StyleBoxFlat.new()
	b.bg_color = col
	b.set_corner_radius_all(8)
	_c.draw_style_box(b, r)

func _paint() -> void:
	var u := maxf(_c.size.y / 720.0, 0.6)
	_c.draw_set_transform(Vector2.ZERO, 0.0, Vector2(u, u))
	var W := _c.size.x / u
	var H := 720.0
	if not _s.is_empty():
		_drive(Vector2(20, H - 148))
		_slope(Vector2(W * 0.5, H - 84))
		if _s.get("wheels", []).size() > 0: _wheels(Vector2(W - 194, H - 200))
		_job(W, H)
		var e: String = _s.get("hint", "")
		if e != "":
			var m := _wide(e, 18, true)
			_panel(Rect2(W * 0.5 - m * 0.5 - 16, H - 192, m + 32, 34))
			_text(Vector2(W * 0.5 - m * 0.5, H - 169), e, 18, WARN, true)
		_top(W)
		var w: String = _s.get("warning", "")
		if w != "":
			var n := _wide(w, 19, true)
			_panel(Rect2(W * 0.5 - n * 0.5 - 18, 66, n + 36, 38), Color(BACK, 0.88) if _s.get("calm", false) else Color(0.42, 0.10, 0.06, 0.88))
			_text(Vector2(W * 0.5 - n * 0.5, 92), w, 19, INK, true)
	if _wait != "":
		_panel(Rect2(W * 0.5 - 220, 300, 440, 92), Color(BACK, 0.9)); var row := 0
		for part in _wait.split("\n"): _text(Vector2(W * 0.5 - 220, 338 + row * 28), part, 20 - row * 5, INK if row == 0 else SOFT, row == 0, HORIZONTAL_ALIGNMENT_CENTER, 440); row += 1
	if _s.has("ground"): _source(W)
	if _help and _menu.is_empty():
		_keys(W, H)
	if not _menu.is_empty(): _choose(W, H)
	_c.draw_set_transform(Vector2.ZERO)

func _drive(p: Vector2) -> void:
	_panel(Rect2(p, Vector2(236, 128)))
	var v := absf(_s.get("speed", 0.0)) * 3.6
	var t := ("%.1f" if v < 99.5 else "%.0f") % v
	_text(p + Vector2(16, 58), t, 52, INK, true)
	_text(p + Vector2(24 + _wide(t, 52, true), 58), "km/h", 17, SOFT)
	var b := clampf(_s.get("battery", 0.0), 0.0, 1.0)
	var col := GOOD if b > 0.3 else WARN if b > 0.12 else BAD
	var r := Rect2(p + Vector2(16, 76), Vector2(204, 9))
	_c.draw_rect(r, Color(1, 1, 1, 0.16))
	_c.draw_rect(Rect2(r.position, Vector2(r.size.x * b, r.size.y)), col)
	_text(p + Vector2(16, 109), "%d%%   %s" % [roundi(b * 100), _s.get("left", "%d km left" % roundi(_s.get("range_km", 0.0)))], 15)
	if not _s.has("left"): _text(p + Vector2(130, 109), ("%.1f kW" if absf(_s.get("power_kw", 0.0)) < 9.95 else "%.0f kW") % _s.get("power_kw", 0.0), 15, SOFT, false, HORIZONTAL_ALIGNMENT_RIGHT, 90)

func _slope(c: Vector2) -> void:
	var pitch: float = _s.get("pitch", 0.0)
	var roll: float = _s.get("roll", 0.0)
	var tilt := rad_to_deg(acos(clampf(cos(deg_to_rad(pitch)) * cos(deg_to_rad(roll)), -1, 1)))
	var col := GOOD if tilt < LIMIT * 0.7 else WARN if tilt < LIMIT else BAD
	var R := 50.0
	_panel(Rect2(c - Vector2(142, 62), Vector2(284, 126)))
	var o := c - Vector2(76, 0)
	# A bubble moves down the slope: forward and back for pitch, sideways for roll. The ring is the 20 degree limit.
	_c.draw_circle(o, R, Color(1, 1, 1, 0.07))
	var k := R / 30.0
	_c.draw_arc(o, LIMIT * k, 0, TAU, 48, WARN, 1.6, true)
	_c.draw_arc(o, R, 0, TAU, 56, Color(1, 1, 1, 0.3), 1.2, true)
	_c.draw_line(o - Vector2(R, 0), o + Vector2(R, 0), Color(1, 1, 1, 0.16), 1.0)
	_c.draw_line(o - Vector2(0, R), o + Vector2(0, R), Color(1, 1, 1, 0.16), 1.0)
	_c.draw_circle(o + Vector2(roll, pitch).limit_length(28.0) * k, 6.5, col)
	var x := c.x + 0.0
	_text(Vector2(x, c.y - 16), "%d°" % roundi(tilt), 34, col, true)
	_text(Vector2(x + 58, c.y - 16), "slope", 15, SOFT)
	_text(Vector2(x, c.y + 14), ("Up %d°" if pitch >= 0 else "Down %d°") % absi(roundi(pitch)), 15)
	_text(Vector2(x, c.y + 35), ("Right side low %d°" if roll > 0 else "Left side low %d°") % absi(roundi(roll)) if absi(roundi(roll)) > 0 else "Sideways level", 15)
	_text(Vector2(x, c.y + 55), "Ring: limit %d°" % roundi(LIMIT), 12, SOFT)

func _wheels(p: Vector2) -> void:
	_panel(Rect2(p, Vector2(174, 180)))
	_text(p + Vector2(14, 25), "Wheel grip", 15, SOFT)
	var o := p + Vector2(87, 88)
	_c.draw_rect(Rect2(o - Vector2(17, 46), Vector2(34, 92)), Color(1, 1, 1, 0.12))
	_c.draw_colored_polygon(PackedVector2Array([o + Vector2(-9, -34), o + Vector2(0, -44), o + Vector2(9, -34)]), SOFT)
	var ws: Array = _s.get("wheels", [])
	for i in mini(ws.size(), 6):
		var w: Dictionary = ws[i]
		var at := o + Vector2(-40 if i % 2 == 0 else 40, (i / 2 - 1) * 34.0)
		var r := Rect2(at - Vector2(9, 14), Vector2(18, 28))
		if not w.get("ground", true):
			_c.draw_rect(r, SOFT, false, 1.5)
			continue
		var g: float = w.get("grip_used", 0.0)
		var col := BAD if w.get("slip", false) or g >= 1.0 else GOOD.lerp(WARN, smoothstep(0.45, 0.95, g))
		_c.draw_rect(r, Color(col, 0.28))
		var full := clampf(float(w.get("load", 1.0)) / 1.5, 0.06, 1.0)      # how full shows the weight on it
		_c.draw_rect(Rect2(r.position + Vector2(0, r.size.y * (1 - full)), Vector2(r.size.x, r.size.y * full)), col)
	_text(p + Vector2(14, 165), "%s steering" % _s.get("mode", "Normal"), 16, INK, true)

func _top(W: float) -> void:
	var h := fposmod(_s.get("heading", 0.0), 360.0)
	var t := "%s  %d°" % [POINTS[int(round(h / 45.0)) % 8], roundi(h) % 360]
	_panel(Rect2(W * 0.5 - 62, 16, 124, 36))
	_text(Vector2(W * 0.5 - 62, 41), t, 19, INK, true, HORIZONTAL_ALIGNMENT_CENTER, 124)
	var line := "%s   ·   %s   ·   %s" % [_s.get("sun", ""), _s.get("camera", ""), _s.get("title", "") + ("   ·   Driving help off" if not _s.get("assist", true) else "")]
	var n := _wide(line, 15)
	_panel(Rect2(W - n - 44, 16, n + 24, 32))
	_text(Vector2(W - n - 32, 38), line, 15)
	if not _help:
		_panel(Rect2(20, 16, 84, 32))
		_text(Vector2(32, 38), "H: keys", 15, SOFT)

var _wait := ""

func wait(text: String) -> void: _wait = text; _c.queue_redraw()

## Where the ground under the machine comes from. Yellow is an estimate, green is measured.
func _source(W: float) -> void:
	var t: String = _s.ground; var n := maxf(_wide(t, 16, true) + 22, _wide(_s.spot, 13)); n = maxf(n, _wide("V: " + _s.use, 13))
	_panel(Rect2(W - n - 44, 56, n + 24, 74))
	_c.draw_circle(Vector2(W - n - 26, 73), 5.5, WARN if _s.guess else GOOD)
	_text(Vector2(W - n - 12, 79), t, 16, INK, true); _text(Vector2(W - n - 32, 99), _s.spot, 13, SOFT); _text(Vector2(W - n - 32, 119), "V: " + _s.use, 13, SOFT)

func _keys(_W: float, _H: float) -> void:
	var all: Array = _s.get("keys", []) + SHARED + ([["V", "Compare ground sources"]] if _s.has("ground") else [])
	var r := Rect2(20, 16, 420, 52 + all.size() * 24)
	_panel(r, Color(BACK, 0.8))
	_text(r.position + Vector2(18, 31), _s.get("title", "Controls"), 19, INK, true)
	for i in all.size():
		var y := r.position.y + 58 + i * 24
		_text(Vector2(38, y), all[i][0], 15, WARN, true)
		_text(Vector2(124, y), all[i][1], 15)

## What the machine is busy with: load, best jump and so on.
func _job(W: float, H: float) -> void:
	var rows: Array = _s.get("job", [])
	if rows.is_empty(): return
	var tall := 14 + rows.size() * 36
	var p := Vector2(W - 314, H - 20 - tall - (190 if _s.get("wheels", []).size() > 0 else 0))
	_panel(Rect2(p, Vector2(294, tall)))
	for i in rows.size():
		var y := p.y + 25 + i * 36
		_text(Vector2(p.x + 14, y), rows[i][0], 15, SOFT)
		_text(Vector2(p.x + 14, y), str(rows[i][1]), 15, INK, true, HORIZONTAL_ALIGNMENT_RIGHT, 266)
		if float(rows[i][2]) >= 0.0:
			_c.draw_rect(Rect2(p.x + 14, y + 6, 266, 5), Color(1, 1, 1, 0.16))
			_c.draw_rect(Rect2(p.x + 14, y + 6, 266 * clampf(rows[i][2], 0, 1), 5), GOOD)

var _menu := []
var _at := 0

## Shows the list of machines: [[name, what it does], ...]. An empty list closes it.
func menu(rows: Array, at := 0) -> void:
	_menu = rows; _at = at
	_c.queue_redraw()

func _choose(W: float, H: float) -> void:
	var tall := 74 + _menu.size() * 56
	var p := Vector2(W * 0.5 - 250, H * 0.5 - tall * 0.5 - 30)
	_panel(Rect2(p, Vector2(500, tall)), Color(BACK, 0.92))
	_text(p + Vector2(24, 38), "Choose a machine", 23, INK, true)
	_text(p + Vector2(24, 38), "Number, or W S and Enter", 14, SOFT, false, HORIZONTAL_ALIGNMENT_RIGHT, 452)
	for i in _menu.size():
		var y := p.y + 58 + i * 56
		if i == _at: _panel(Rect2(p.x + 12, y, 476, 50), Color(WARN, 0.24))
		_text(Vector2(p.x + 28, y + 32), str(i + 1), 21, WARN, true)
		_text(Vector2(p.x + 60, y + 22), _menu[i][0], 18, INK, true)
		_text(Vector2(p.x + 60, y + 42), _menu[i][1], 14, SOFT)
