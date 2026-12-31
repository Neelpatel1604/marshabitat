extends Node3D
## Puts the ground, the rover, the sky and the controls together.

const START := [230.0, -420.0, 150.0]              # x, z and compass heading: open ground, with rough hills ahead
const LATITUDE := 35.2
const DAY := 88775.0                                # seconds in a Mars day

var terrain: Terrain
var rover := Rover.new()
var model: RoverModel
var sky: MarsSky
var dust: Dust
var tracks: Tracks
var hud: Hud
var sound: RoverSound
var cam := Camera3D.new()
var hour := 9.5
var lamps := false
var view := 0                                       # 0 outside, 1 cabin, 2 wheel
var yaw := 0.0
var tilt := -0.22
var gap := 13.0
var idle := 9.0
var facing := 0.0
var shake := Vector3.ZERO
var _from: Dictionary
var _to: Dictionary
var _pad := false

func _ready() -> void:
	terrain = Terrain.new(); add_child(terrain); terrain.draw()
	rover.ground = terrain; add_child(rover)
	model = RoverModel.new(); add_child(model)
	sky = MarsSky.new(); add_child(sky)
	dust = Dust.new(); add_child(dust)
	tracks = Tracks.new(); add_child(tracks)
	hud = Hud.new(); add_child(hud)
	sound = RoverSound.new(); add_child(sound)
	add_child(cam); cam.current = true; cam.far = 40000; cam.near = 0.1; cam.fov = 60
	place(START[0], START[1], START[2]); _sun()
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func place(x: float, z: float, heading: float) -> void:
	rover.stand(x, z, heading); facing = -deg_to_rad(heading)
	_to = _now(); _from = _to

func _now() -> Dictionary:
	return {at = rover.global_transform, travel = rover.travel.duplicate(), steer = rover.steer.duplicate(), spin = rover.spin.duplicate()}

func _physics_process(dt: float) -> void:
	_from = _to; _to = _now()
	hour = fposmod(hour + dt * 24.0 / DAY, 24.0)
	var inward := rover.global_basis
	for i in 6:
		var on := rover.load[i] > 200.0
		var a := rover.steer[i]
		var right := inward * Vector3.RIGHT.rotated(Vector3.UP, a)
		var under := rover.to_global(Rover.hub(i, a)); under.y = terrain.height(under.x, under.z)
		tracks.press(i, under, rover.faces[i], right, Rover.WIDTH, on)
		var w := absf(rover.turn[i]) * Rover.RADIUS
		var amount := clampf((w - 0.4) * 0.09 + rover.slip[i] * 0.45, 0.0, 1.0) if on else 0.0
		if amount > 0.01:
			var f := inward * Vector3.FORWARD.rotated(Vector3.UP, a)
			dust.kick(i, rover.touch[i], f * -signf(rover.turn[i]) * w * 0.55 + Vector3.UP * w * 0.5, amount)

func _process(dt: float) -> void:
	_controls()
	var k := Engine.get_physics_interpolation_fraction()
	var t: Transform3D = (_from.at as Transform3D).interpolate_with(_to.at, k)
	var up := PackedFloat32Array(); var st := PackedFloat32Array(); var sp := PackedFloat32Array()
	for i in 6:
		up.append(lerpf(_from.travel[i], _to.travel[i], k)); st.append(lerpf(_from.steer[i], _to.steer[i], k)); sp.append(lerp_angle(_from.spin[i], _to.spin[i], k))
	model.global_transform = t; model.pose(up, st, sp)
	_camera(t, dt)
	terrain.look_from(cam.global_position)
	_tell()

func _controls() -> void:
	var go := float(Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)) - float(Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN))
	var turn := float(Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT)) - float(Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT))
	var stop := float(Input.is_physical_key_pressed(KEY_SPACE))
	for d in Input.get_connected_joypads():
		var a := Input.get_joy_axis(d, JOY_AXIS_TRIGGER_RIGHT) - Input.get_joy_axis(d, JOY_AXIS_TRIGGER_LEFT)
		var x := Input.get_joy_axis(d, JOY_AXIS_LEFT_X)
		if absf(a) > 0.05: go = a
		if absf(x) > 0.12: turn = x
		stop = maxf(stop, float(Input.is_joy_button_pressed(d, JOY_BUTTON_A)))
		var l := Vector2(Input.get_joy_axis(d, JOY_AXIS_RIGHT_X), Input.get_joy_axis(d, JOY_AXIS_RIGHT_Y))
		if l.length() > 0.15: _look(l * get_process_delta_time() * 700.0)
	# Pressing against the way it rolls brakes first, then drives the other way.
	if go * rover.speed < -0.3 and rover.mode != Rover.Mode.SPIN: stop = maxf(stop, absf(go) * 0.7); go = 0.0
	drive(go, turn, stop)

## The one place that hands orders to the rover, so that tests can use it too.
func drive(go: float, turn: float, stop: float) -> void:
	if _pad: return
	rover.throttle = go; rover.steering = turn; rover.brake = stop

func hands_off(on: bool) -> void: _pad = on

func _look(d: Vector2) -> void:
	yaw -= d.x * 0.003; tilt = clampf(tilt - d.y * 0.003, -1.3, 0.6); idle = 0.0

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: _look(e.relative)
	elif e is InputEventMouseButton and e.pressed:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP: gap = maxf(gap * 0.9, 6.0)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN: gap = minf(gap * 1.1, 60.0)
		else: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif e is InputEventKey and e.pressed and not e.echo: _key(e.physical_keycode)
	elif e is InputEventJoypadButton and e.pressed:
		match e.button_index:
			JOY_BUTTON_Y: _key(KEY_C)
			JOY_BUTTON_X: _key(KEY_L)
			JOY_BUTTON_B: _key([KEY_2, KEY_3, KEY_1][rover.mode])
			JOY_BUTTON_START: _key(KEY_H)
			JOY_BUTTON_BACK: _key(KEY_R)

func _key(k: int) -> void:
	match k:
		KEY_1, KEY_2, KEY_3:
			if rover.linear_velocity.length() < 0.8: rover.mode = (k - KEY_1) as Rover.Mode
			else: _note = "Stop before you change the steering"; _until = 2.5
		KEY_C: view = (view + 1) % 3; yaw = 0.0; tilt = -0.22 if view == 0 else -0.08
		KEY_T: rover.assist = not rover.assist
		KEY_L: lamps = not lamps; model.lights(lamps)
		KEY_R:
			var p := rover.global_position; var f := -rover.global_basis.z
			place(p.x, p.z, rad_to_deg(atan2(f.x, -f.z)))
		KEY_BRACKETLEFT: hour = fposmod(hour - 0.5, 24.0); _sun()
		KEY_BRACKETRIGHT: hour = fposmod(hour + 0.5, 24.0); _sun()
		KEY_H: hud.toggle_help()
		KEY_F11: get_window().mode = Window.MODE_WINDOWED if get_window().mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN
		KEY_ESCAPE:
			if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			else: get_tree().quit()

## Where the sun stands at this hour, on the day that light and dark are equally long.
func _sun() -> void:
	var a := (hour - 12.0) / 24.0 * TAU; var l := deg_to_rad(LATITUDE)
	var east := -sin(a); var north := -cos(a) * sin(l); var high := cos(a) * cos(l)
	sky.set_sun(rad_to_deg(asin(high)), rad_to_deg(atan2(east, north)))

func _camera(t: Transform3D, dt: float) -> void:
	idle += dt
	if view == 0:
		var f := -t.basis.z
		facing = lerp_angle(facing, atan2(-f.x, -f.z), 1.0 - exp(-dt * 2.2))
		if idle > 3.0 and absf(rover.speed) > 0.7: yaw = lerp_angle(yaw, 0.0, 1.0 - exp(-dt * 1.2))
		var aim := t.origin + Vector3.UP * 2.3
		var b := Basis.from_euler(Vector3(tilt, facing + yaw, 0))
		var p := aim + b.z * gap
		p.y = maxf(p.y, terrain.height(p.x, p.z) + 0.8)
		cam.global_position = p; cam.look_at(aim); cam.fov = 60
	elif view == 1:
		cam.global_transform = t * Transform3D(Basis.from_euler(Vector3(tilt, clampf(yaw, -2.0, 2.0), 0)), model.cabin_eye); cam.fov = 72
	else:
		cam.global_position = t * Vector3(-4.6, 2.1, -4.6); cam.look_at(t * Vector3(-1.9, 0.9, -0.6)); cam.fov = 55
		cam.global_position.y = maxf(cam.global_position.y, terrain.height(cam.global_position.x, cam.global_position.z) + 0.5)

var _note := ""
var _until := 0.0

func _tell() -> void:
	_sun_slowly()
	var b := rover.global_basis; var f := -b.z
	var pitch := rad_to_deg(asin(clampf(f.y, -1, 1))); var roll := rad_to_deg(asin(clampf(-b.x.y, -1, 1)))
	var wheels := []; var skids := 0; var rumble := 0.0; var fast := 0.0
	for i in 6:
		var s := rover.slip[i] > 0.5; skids += int(s); fast = maxf(fast, absf(rover.turn[i]))
		wheels.append({load = rover.load[i] / (Rover.MASS * Rover.G / 6.0), grip_used = rover.used[i], slip = s, ground = rover.load[i] > 200.0})
	rumble = clampf(rover.linear_velocity.length() / Rover.TOP, 0, 1)
	var p := rover.global_position
	_until -= get_process_delta_time()
	var warn := _note if _until > 0.0 else ""
	if warn == "":
		if b.y.y < 0.5: warn = "Tipped over: press R"
		elif maxf(absf(p.x), absf(p.z)) > terrain.size * 0.5 - 40.0: warn = "End of the measured ground"
		elif rover.charge <= 0.0: warn = "Battery empty"
		elif b.y.y < cos(deg_to_rad(20.0)): warn = "Steeper than the rover is made for"
		elif skids > 1: warn = "Wheels are slipping"
	hud.update_state({speed = rover.linear_velocity.length() * (signf(rover.speed) if absf(rover.speed) > 0.05 else 1.0), pitch = pitch, roll = roll, heading = fposmod(rad_to_deg(atan2(f.x, -f.z)), 360.0), battery = rover.charge, range_km = rover.charge * Rover.BATTERY / rover.per_km, power_kw = rover.power / 1000.0, mode = ["Normal", "Crab", "Spin"][rover.mode], assist = rover.assist, camera = ["Outside", "Cabin", "Wheel"][view], sun = "%02d:%02d" % [int(hour), int(fmod(hour, 1.0) * 60)], wheels = wheels, warning = warn})
	sound.global_position = p
	sound.set_state(clampf(absf(rover.power - Rover.STANDING) / Rover.POWER, 0, 1), fast * 9.55, rumble, view == 1)

var _last := -1.0
func _sun_slowly() -> void:
	if absf(hour - _last) > 0.01: _last = hour; _sun()
