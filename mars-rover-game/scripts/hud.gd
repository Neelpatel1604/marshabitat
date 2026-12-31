class_name Hud extends CanvasLayer
## The driving display. Everything is drawn in one control, in units of 1/720 of the screen height.

const LIMIT := 20.0                     # degrees of slope the rover is made for
const KEYS := [["W  S", "Drive, reverse"], ["A  D", "Steer"], ["Space", "Brake"], ["1  2  3", "Steering: normal, crab, spin on the spot"],
	["C", "Change camera"], ["Mouse", "Look around, wheel to zoom"], ["T", "Driving help on or off"], ["L", "Lights"], ["[  ]", "Time of day"],
	["R", "Put the rover upright"], ["H", "Show or hide this"], ["Esc", "Free the mouse, then quit"], ["Gamepad", "Triggers drive, left stick steers, right stick looks"]]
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
		_wheels(Vector2(W - 194, H - 200))
		_top(W)
		var w: String = _s.get("warning", "")
		if w != "":
			var n := _wide(w, 19, true)
			_panel(Rect2(W * 0.5 - n * 0.5 - 18, 66, n + 36, 38), Color(0.42, 0.10, 0.06, 0.88))
			_text(Vector2(W * 0.5 - n * 0.5, 92), w, 19, INK, true)
	if _help:
		_keys(W, H)
	_c.draw_set_transform(Vector2.ZERO)

func _drive(p: Vector2) -> void:
	_panel(Rect2(p, Vector2(236, 128)))
	var v := absf(_s.get("speed", 0.0)) * 3.6
	var t := "%.1f" % v
	_text(p + Vector2(16, 58), t, 52, INK, true)
	_text(p + Vector2(24 + _wide(t, 52, true), 58), "km/h", 17, SOFT)
	var b := clampf(_s.get("battery", 0.0), 0.0, 1.0)
	var col := GOOD if b > 0.3 else WARN if b > 0.12 else BAD
	var r := Rect2(p + Vector2(16, 76), Vector2(204, 9))
	_c.draw_rect(r, Color(1, 1, 1, 0.16))
	_c.draw_rect(Rect2(r.position, Vector2(r.size.x * b, r.size.y)), col)
	_text(p + Vector2(16, 109), "%d%%   %d km left" % [roundi(b * 100), roundi(_s.get("range_km", 0.0))], 15)
	_text(p + Vector2(130, 109), "%d kW" % roundi(_s.get("power_kw", 0.0)), 15, SOFT, false, HORIZONTAL_ALIGNMENT_RIGHT, 90)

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
	var line := "%s   ·   %s   ·   Driving help %s" % [_s.get("sun", ""), _s.get("camera", ""), "on" if _s.get("assist", false) else "off"]
	var n := _wide(line, 15)
	_panel(Rect2(W - n - 44, 16, n + 24, 32))
	_text(Vector2(W - n - 32, 38), line, 15)
	if not _help:
		_panel(Rect2(20, 16, 84, 32))
		_text(Vector2(32, 38), "H: keys", 15, SOFT)

func _keys(_W: float, _H: float) -> void:
	var r := Rect2(20, 16, 420, 52 + KEYS.size() * 25)
	_panel(r, Color(BACK, 0.8))
	_text(r.position + Vector2(18, 31), "Controls", 19, INK, true)
	for i in KEYS.size():
		var y := r.position.y + 60 + i * 25
		_text(Vector2(38, y), KEYS[i][0], 15, WARN, true)
		_text(Vector2(118, y), KEYS[i][1], 15)
