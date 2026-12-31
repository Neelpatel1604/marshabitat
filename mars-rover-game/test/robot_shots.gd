extends SceneTree
## Plays the robot with the real keys and saves pictures: godot --path . --script test/robot_shots.gd -- <folder>
var out := ""; var m: Node; var r: Robot; var bad := 0
func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]; root.size = Vector2i(1600, 900)
	m = load("res://main.tscn").instantiate(); root.add_child(m); go.call_deferred()
func wait(sec: float) -> void: await create_timer(sec).timeout
func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.9); print(name, "  fps ", Engine.get_frames_per_second(), "  speed %.2f" % r.speed)
func key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.physical_keycode = k; e.keycode = k; e.pressed = down; Input.parse_input_event(e)
func tap(k: int) -> void: key(k, true); await wait(0.1); key(k, false); await wait(0.1)
func say(what: String, ok: bool) -> void: bad += int(not ok); print("ok    " if ok else "BAD   ", what)
func go() -> void:
	r = m.machines[0]; Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; await wait(2.5); await shot("1-start")
	await tap(KEY_TAB); say("Tab opens the menu", m.choosing); await shot("2-menu"); await tap(KEY_2); say("2 takes the rover", m.machine() is Rover); await wait(0.5); await tap(KEY_TAB); await tap(KEY_1); say("1 takes the robot", m.machine() == r); await tap(KEY_H)
	r.stand(226, -385, 270); await wait(0.3); m.yaw = 1.2; m.zoom = 0.7; m.tilt = -0.1; m.facing = 0.5; key(KEY_W, true); await wait(2.2); say("W walks", r.speed > 1.0); m.yaw = 1.2 ; await shot("3-walk")
	key(KEY_SHIFT, true); await wait(2.5); say("Shift runs", r.speed > 2.5); await shot("4-run-a"); await wait(0.2); await shot("4-run-b"); await wait(0.25); await shot("4-run-c")
	key(KEY_SPACE, true); await wait(0.45); await shot("5-crouch"); key(KEY_SPACE, false); await wait(0.75); await shot("6-jump"); await wait(1.7); say("jumped high", r.last_high > 1.0); await shot("7-landed"); key(KEY_W, false); key(KEY_SHIFT, false); await wait(1.5)
	var b: RigidBody3D = m.boxes[0]; r.stand(b.global_position.x, b.global_position.z + 0.8, 0); await wait(0.6); await shot("8-by-box"); await tap(KEY_E); say("E picks up", r.held == b); await wait(0.8); m.yaw = 0; m.facing = r.face + 2.4; await shot("9-carry")
	await tap(KEY_F); await wait(0.6); say("F throws", r.held == null); await shot("10-throw"); await wait(2.5); say("the box lands on the ground", b.global_position.y > m.terrain.height(b.global_position.x, b.global_position.z)); print("thrown ", b.global_position.distance_to(r.global_position))
	await tap(KEY_G); await wait(0.5); await shot("11-fall"); await wait(1.0); await shot("12-down"); await wait(4.5); say("gets up again", r.mode_now == Robot.GROUND); await shot("13-up")
	var v: Rover = m.machines[1]; r.stand(v.global_position.x + 3.6, v.global_position.z, 90); await wait(0.6); await shot("14-at-rover"); await tap(KEY_E); say("E gets in the rover", m.machine() == v and r.aboard == v); await wait(1); await tap(KEY_TAB); await tap(KEY_1); await wait(0.6); say("and out again", m.machine() == r and r.aboard == null)
	await tap(KEY_C); await shot("15-eyes"); print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
