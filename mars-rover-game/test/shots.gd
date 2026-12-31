extends SceneTree
## Drives the whole game by itself and saves pictures: godot --path . --script test/shots.gd -- <folder>
var out := ""; var m: Node
func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]; root.size = Vector2i(1600, 900)
	m = load("res://main.tscn").instantiate(); root.add_child(m); go.call_deferred()
func wait(sec: float) -> void: await create_timer(sec).timeout
func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.9)
	print(name, "  fps ", Engine.get_frames_per_second(), "  speed %.2f" % m.rover.speed, "  at ", m.rover.global_position)
func ride(go: float, turn: float, stop: float, sec: float) -> void:
	m.hands_off(true); m.rover.throttle = go; m.rover.steering = turn; m.rover.brake = stop; await wait(sec)
func key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.physical_keycode = k; e.keycode = k; e.pressed = down; Input.parse_input_event(e)
func say(what: String, ok: bool) -> void: print("ok    " if ok else "BAD   ", what)
func go() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	await wait(2); await shot("1-start")
	key(KEY_W, true); await wait(3); say("W drives", m.rover.speed > 1.0); key(KEY_D, true); var a: float = m.rover.rotation.y; await wait(2)
	say("D turns right", angle_difference(a, m.rover.rotation.y) < -0.1); key(KEY_W, false); key(KEY_D, false); key(KEY_SPACE, true); await wait(3); key(KEY_SPACE, false)
	say("Space stops", m.rover.linear_velocity.length() < 0.1); key(KEY_3, true); key(KEY_3, false); await wait(0.2); say("3 turns on the spot", m.rover.mode == Rover.Mode.SPIN)
	key(KEY_A, true); await wait(3); say("A turns left on the spot", m.rover.angular_velocity.y > 0.1); await shot("2-spin"); key(KEY_A, false); await wait(1.5); key(KEY_1, true); key(KEY_1, false)
	key(KEY_S, true); await wait(3); say("S reverses", m.rover.speed < -0.5); key(KEY_S, false); key(KEY_H, true); key(KEY_H, false)
	for k in [["3-rough", 420, 330, 120, 9.5], ["4-crater", 420, -330, 200, 16.0], ["5-hills", 700, 700, 300, 15.0]]:
		m.hour = k[4]; m.place(k[1], k[2], k[3]); m.yaw = 0.6; m.idle = -99; m.gap = 12; m.tilt = -0.15; await ride(1, 0, 0, 7); await shot(k[0])
	m.view = 1; m.yaw = 0; m.tilt = -0.05; await ride(1, 0, 0, 2); await shot("6-cabin")
	m.view = 0; m.hour = 17.7; m.yaw = 2.2; m.tilt = -0.05; m.gap = 9; await ride(0.6, 0, 0, 2); await shot("7-evening")
	quit()
