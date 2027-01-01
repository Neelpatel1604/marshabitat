extends SceneTree
## Plays Jezero with the keys and saves pictures: godot --path . --script test/jezero.gd -- <folder> place=jezero
var out := ""; var m: Node; var bad := 0
func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]; root.size = Vector2i(1600, 900)
	change_scene_to_file("res://main.tscn"); go.call_deferred()
func wait(sec: float) -> void: await create_timer(sec).timeout
func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.9)
	print("      ", name, "  fps ", Engine.get_frames_per_second(), "  triangles ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME) / 1000, "k  video memory ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / 1000000, " MB")
func key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.physical_keycode = k; e.keycode = k; e.pressed = down; Input.parse_input_event(e)
func tap(k: int) -> void: key(k, true); await wait(0.1); key(k, false); await wait(0.1)
func say(what: String, ok: bool) -> void: bad += int(not ok); print("ok    " if ok else "BAD   ", what)
func free_look(p: Vector3, to: Vector3) -> void: m.cam.global_position = p; m.cam.look_at(to)
func ready() -> bool: m = current_scene; return m != null and not m._busy
func go() -> void:
	await wait(1); await shot("0-wait")
	var t := Time.get_ticks_msec(); while not ready() and Time.get_ticks_msec() - t < 60000: await wait(0.1)
	print("      ready after ", Time.get_ticks_msec() - t + 1000, " ms"); say("the place opens", ready()); Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	var g: Planet = m.terrain
	await wait(4); await shot("1-robot"); await tap(KEY_H); await tap(KEY_TAB); await tap(KEY_2); await wait(1); await shot("2-rover")
	for x: Node in m.machines: say(x.title + " stands", absf(x.global_position.y - g.height(x.global_position.x, x.global_position.z)) < 0.6)
	var r: Node = m.machine(); var from: Vector3 = r.global_position; var seen := {}; var low := 999.0; var slowest := 0.0; var t0 := Time.get_ticks_msec()
	key(KEY_W, true); m.idle = -99; m.tilt = -0.15; m.yaw = 0.5
	while r.global_position.x > -210 and Time.get_ticks_msec() - t0 < 45000:
		await process_frame
		# Steers west, as a player would.
		var f: Vector3 = -r.global_basis.z; var off: float = wrapf(atan2(f.x, -f.z) - deg_to_rad(268), -PI, PI)
		key(KEY_A, off > 0.12); key(KEY_D, off < -0.12)
		var s := g.source(r.global_position.x, r.global_position.z)
		if not seen.has(s): seen[s] = r.global_position.x; await shot("3-" + s.left(4)); await process_frame; await process_frame; continue
		slowest = maxf(slowest, root.get_process_delta_time()); low = minf(low, r.global_basis.y.y)
	key(KEY_W, false); key(KEY_A, false); key(KEY_D, false)
	print("      drove ", roundi(from.distance_to(r.global_position)), " m in ", (Time.get_ticks_msec() - t0) / 1000.0, " s, sources from x: ", seen, ", slowest frame %.0f ms, most tilt %.0f°" % [slowest * 1000, rad_to_deg(acos(low))])
	say("drives from measured ground onto MESA", seen.size() == 2 and r.global_position.x < -150); await wait(1); await shot("4-on-mesa")
	await tap(KEY_V); while not ready(): await wait(0.1)
	await wait(2); await shot("5-best"); await tap(KEY_V); while not ready(): await wait(0.1)
	await tap(KEY_V); while not ready(): await wait(0.1)
	await wait(2); await shot("6-mesa-only"); await tap(KEY_V); while not ready(): await wait(0.1)
	m.set_process(false); m.hud.visible = false
	for v in [["7-over", Vector3(150, 120, 150), Vector3(-100, 0, -100)], ["8-high", Vector3(1500, 1500, 1500), Vector3(-1500, -200, -1500)], ["9-crater", Vector3(-300, 500, 0), Vector3(6000, -500, 0)]]:
		free_look(v[1] + Vector3.UP * g.height(v[1].x, v[1].z), v[2]); g.look_from(m.cam.global_position); await wait(7); await shot(v[0])
	for want in ["pm1", "jezero"]:
		m.set_process(true); await tap(KEY_M); await wait(0.5); while not ready(): await wait(0.1)
		await wait(1); say("M goes to " + want, m.place == want and absf(m.machine().global_position.y - m.terrain.height(m.machine().global_position.x, m.machine().global_position.z)) < 1.2)
	await shot("10-back")
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
