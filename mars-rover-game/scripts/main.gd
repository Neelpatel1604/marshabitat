extends Node3D
## Puts the ground, the sky and the machines together, and hands the controls to the machine that is chosen.
##
## A machine is a node with: title, about, keys, gap, aim, views, hint, ground, tracks, dust, world and the functions
## stand, drive, press, release, keep, show_at, shown, state, warning, noise and lights. scripts/wheeled.gd shows them all.

const LATITUDE := 35.2
const DAY := 88775.0                                # seconds in a Mars day

var terrain: Terrain
var machines: Array = []
var now := 0                                        # which one is driven
var sky: MarsSky
var hud: Hud
var sound: RoverSound
var cam := Camera3D.new()
var hour := 9.5
var view := 0                                       # 0 outside, then the machine's own cameras
var yaw := 0.0
var tilt := -0.22
var zoom := 1.0
var idle := 9.0
var facing := 0.0
var choosing := false
var boxes: Array = []                               # tool boxes that can be carried
var _pick := 0
var _pad := false
var _note := ""
var _until := 0.0
var _last := -1.0

func _ready() -> void:
	terrain = Terrain.new(); add_child(terrain); terrain.draw()
	sky = MarsSky.new(); add_child(sky)
	# Name, what it does, and where it stands: x, z and compass heading. The work area is x 128 to 256, z -512 to -384.
	add("Robot", "Walk, run, jump, carry and throw tool boxes", Robot.new(), 226, -408, 150)
	add("Crew rover", "Explore, 80 km on one charge", Rover.new(), 215, -407, 240)
	for p in [[223.5, -406.0, 0.3], [222.6, -407.2, 1.1], [228.4, -404.8, 2.0], [220.5, -410.0, 0.7]]: _box(p[0], p[1], p[2])
	add("Digger", "Dig up soil and fill the truck with it", Digger.new(), 205, -430, 0)
	add("Truck", "Haul 4 tonnes of soil and tip it out", Truck.new(), 214, -440, 150)
	add("Scout helicopter", "Fly, look around, lift a tool box", Heli.new(), 240, -434, 150)
	add("Starship", "Fly the last minute of a landing, or let the computer do it", Starship.new(), -700, 100, 0)
	hud = Hud.new(); add_child(hud)
	sound = RoverSound.new(); add_child(sound)
	add_child(cam); cam.current = true; cam.far = 400000; cam.near = 0.1; cam.fov = 60
	take(0); _sun()
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func add(title: String, about: String, m: Node, x: float, z: float, heading: float) -> void:
	m.title = title; m.set_meta("about", about); m.ground = terrain
	m.tracks = Tracks.new(); add_child(m.tracks); m.dust = Dust.new(); add_child(m.dust)
	if "world" in m: m.world = self
	machines.append(m); add_child(m)
	m.stand(x, z, heading); m.keep(0.0); m.keep(0.0)

func _box(x: float, z: float, turn: float) -> void:
	var b := RigidBody3D.new(); b.mass = 4.5; b.collision_layer = 4; b.collision_mask = 7
	b.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE; b.angular_damp = 0.3
	var c := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = Vector3(0.37, 0.28, 0.31); c.shape = s; b.add_child(c)
	var m := MeshInstance3D.new(); m.mesh = (machines[0] as Robot)._parts.meshes.box; m.position = -m.mesh.get_aabb().get_center(); b.add_child(m)
	b.position = Vector3(x, terrain.height(x, z) + 0.2, z); b.rotation.y = turn; add_child(b); boxes.append(b)

func machine() -> Node: return machines[now]

## Hands the controls to another machine. The one before stops and waits.
func take(i: int) -> void:
	if i < 0 or i >= machines.size(): return
	_rest(); machine().release(KEY_X); machine().release(KEY_CTRL); _until = 0.0
	now = i; view = 0; yaw = 0.0; tilt = -0.22; zoom = 1.0
	var f: Vector3 = -machine().global_basis.z; facing = atan2(-f.x, -f.z)

## Nobody drives it now. The robot jumps with this brake key, so it only lets go.
func _rest() -> void: machine().drive(0, 0, 0 if machine() is Robot else 1, facing + yaw, false)

func say(text: String) -> void:
	if text != "": _note = text; _until = 2.5

func _physics_process(dt: float) -> void:
	hour = fposmod(hour + dt * 24.0 / DAY, 24.0)
	for m in machines: m.keep(dt)

func _process(dt: float) -> void:
	_controls(dt)
	var k := Engine.get_physics_interpolation_fraction()
	for m in machines: m.show_at(k)
	_camera(machine().shown(), dt)
	terrain.refresh(); terrain.look_from(cam.global_position)
	_tell(dt)

func _controls(dt: float) -> void:
	if _pad: return
	if choosing: _rest(); return
	var go := _keys(KEY_W, KEY_UP) - _keys(KEY_S, KEY_DOWN)
	var side := _keys(KEY_D, KEY_RIGHT) - _keys(KEY_A, KEY_LEFT)
	var stop := _keys(KEY_SPACE, KEY_SPACE)
	var fast := Input.is_physical_key_pressed(KEY_SHIFT)
	for d in Input.get_connected_joypads():
		var a := Input.get_joy_axis(d, JOY_AXIS_TRIGGER_RIGHT) - Input.get_joy_axis(d, JOY_AXIS_TRIGGER_LEFT)
		var s := Vector2(Input.get_joy_axis(d, JOY_AXIS_LEFT_X), -Input.get_joy_axis(d, JOY_AXIS_LEFT_Y))
		if absf(a) > 0.05: go = a
		elif machine() is Robot and absf(s.y) > 0.12: go = s.y
		if absf(s.x) > 0.12: side = s.x
		stop = maxf(stop, float(Input.is_joy_button_pressed(d, JOY_BUTTON_A)))
		fast = fast or Input.is_joy_button_pressed(d, JOY_BUTTON_LEFT_STICK) or Input.is_joy_button_pressed(d, JOY_BUTTON_RIGHT_SHOULDER)
		var l := Vector2(Input.get_joy_axis(d, JOY_AXIS_RIGHT_X), Input.get_joy_axis(d, JOY_AXIS_RIGHT_Y))
		if l.length() > 0.15: _look(l * dt * 700.0)
	machine().drive(go, side, stop, facing + yaw, fast)

func _keys(a: int, b: int) -> float: return float(Input.is_physical_key_pressed(a) or Input.is_physical_key_pressed(b))

## Lets a test drive instead of the keys.
func hands_off(on: bool) -> void: _pad = on

func _look(d: Vector2) -> void:
	yaw -= d.x * 0.003; tilt = clampf(tilt - d.y * 0.003, -1.3, 0.6); idle = 0.0

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: _look(e.relative)
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: zoom = maxf(zoom * 0.9, 0.45)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN: zoom = minf(zoom * 1.1, 5.0)
		elif Input.mouse_mode != Input.MOUSE_MODE_CAPTURED: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif e.button_index == MOUSE_BUTTON_LEFT: say(machine().press(KEY_F))
	elif e is InputEventKey and not e.echo:
		if e.pressed: _key(e.physical_keycode)
		else: machine().release(e.physical_keycode)
	elif e is InputEventJoypadButton and e.pressed:
		if choosing and e.button_index in [JOY_BUTTON_DPAD_UP, JOY_BUTTON_DPAD_DOWN, JOY_BUTTON_A, JOY_BUTTON_START]:
			_key({JOY_BUTTON_DPAD_UP: KEY_W, JOY_BUTTON_DPAD_DOWN: KEY_S, JOY_BUTTON_A: KEY_ENTER, JOY_BUTTON_START: KEY_TAB}[e.button_index]); return
		match e.button_index:
			JOY_BUTTON_Y: _key(KEY_C)
			JOY_BUTTON_X: _key(KEY_E)
			JOY_BUTTON_LEFT_SHOULDER: _key(KEY_F)
			JOY_BUTTON_B: _key([KEY_2, KEY_3, KEY_1][machine().mode] if "mode" in machine() and not machine().modes.is_empty() else KEY_G)
			JOY_BUTTON_START: _key(KEY_TAB)
			JOY_BUTTON_BACK: _key(KEY_R)
			JOY_BUTTON_DPAD_UP: _key(KEY_L)

func _key(k: int) -> void:
	if choosing:
		match k:
			KEY_W, KEY_UP: _pick = posmod(_pick - 1, machines.size())
			KEY_S, KEY_DOWN: _pick = posmod(_pick + 1, machines.size())
			KEY_ENTER, KEY_KP_ENTER, KEY_SPACE, KEY_E: take(_pick); choosing = false
			KEY_TAB, KEY_ESCAPE: choosing = false
			_:
				if k >= KEY_1 and k < KEY_1 + machines.size(): take(k - KEY_1); choosing = false
		_list(); return
	match k:
		KEY_TAB: choosing = true; _pick = now; _list()
		KEY_C: view = (view + 1) % (machine().views.size() + 1); yaw = 0.0; tilt = -0.22 if view == 0 else 0.0
		KEY_BRACKETLEFT: hour = fposmod(hour - 0.5, 24.0); _sun()
		KEY_BRACKETRIGHT: hour = fposmod(hour + 0.5, 24.0); _sun()
		KEY_H: hud.toggle_help()
		KEY_F11: get_window().mode = Window.MODE_WINDOWED if get_window().mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN
		KEY_ESCAPE:
			if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			else: get_tree().quit()
		_: say(machine().press(k))

func _list() -> void:
	hud.menu(machines.map(func(m: Node) -> Array: return [m.title, m.get_meta("about")]) if choosing else [], _pick)

## Where the sun stands at this hour, on the day that light and dark are equally long.
func _sun() -> void:
	_last = hour
	var a := (hour - 12.0) / 24.0 * TAU; var l := deg_to_rad(LATITUDE)
	var east := -sin(a); var north := -cos(a) * sin(l); var high := cos(a) * cos(l)
	sky.set_sun(rad_to_deg(asin(high)), rad_to_deg(atan2(east, north)))

func _camera(t: Transform3D, dt: float) -> void:
	idle += dt
	var m := machine(); var walks := m is Robot
	if view == 0:
		if not walks:                               # a robot walks where the camera looks, so its camera stays put
			var f := -t.basis.z
			facing = lerp_angle(facing, atan2(-f.x, -f.z), 1.0 - exp(-dt * 2.2))
			if idle > 3.0 and absf(m.speed) > 0.7: yaw = lerp_angle(yaw, 0.0, 1.0 - exp(-dt * 1.2))
		var at: Vector3 = t.origin + Vector3.UP * m.aim
		var b := Basis.from_euler(Vector3(tilt, facing + yaw, 0))
		var p: Vector3 = at + b.z * m.gap * zoom
		p.y = maxf(p.y, terrain.height(p.x, p.z) + 0.5)
		cam.global_position = p; cam.look_at(at); cam.fov = 60
	else:
		var v: Array = m.views[view - 1]
		var base: Transform3D = t
		if walks: base = Transform3D(Basis(Vector3.UP, facing), t.origin)
		cam.global_transform = base * (v[1] as Transform3D) * Transform3D(Basis.from_euler(Vector3(tilt, yaw if walks else clampf(yaw, -2.2, 2.2), 0)), Vector3.ZERO); cam.fov = v[2]
		if not v[3]: cam.global_position.y = maxf(cam.global_position.y, terrain.height(cam.global_position.x, cam.global_position.z) + 0.4)

func _tell(dt: float) -> void:
	if absf(hour - _last) > 0.01: _sun()
	_until -= dt
	var m := machine(); var s: Dictionary = m.state(); var p: Vector3 = m.global_position
	var warn := _note if _until > 0.0 else ""
	if warn == "": warn = m.warning()
	if warn == "" and not m is Starship and maxf(absf(p.x), absf(p.z)) > terrain.size * 0.5 - 40.0: warn = "End of the measured ground"
	s.title = m.title; s.keys = m.keys; s.hint = m.hint; s.warning = warn; s.calm = _until > 0.0
	s.camera = "Outside" if view == 0 else m.views[view - 1][0]
	s.sun = "%02d:%02d" % [int(hour), int(fmod(hour, 1.0) * 60)]
	hud.update_state(s)
	var n: Array = m.noise()
	sound.global_position = p
	sound.set_state(n[0], n[1], n[2], view > 0 and m.views[view - 1][3])
