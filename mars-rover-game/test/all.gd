extends SceneTree
## Uses every machine in the whole game with the keys, and saves pictures: godot --path . --script test/all.gd -- <folder>
var out := ""; var m: Node; var bad := 0
func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]; root.size = Vector2i(1600, 900)
	m = load("res://main.tscn").instantiate(); root.add_child(m); go.call_deferred()
func wait(sec: float) -> void: await create_timer(sec).timeout
func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.9); print(name, "  fps ", Engine.get_frames_per_second())
func key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.physical_keycode = k; e.keycode = k; e.pressed = down; Input.parse_input_event(e)
func tap(k: int) -> void: key(k, true); await wait(0.1); key(k, false); await wait(0.1)
func hold(k: int, sec: float) -> void: key(k, true); await wait(sec); key(k, false)
func say(what: String, ok: bool) -> void: bad += int(not ok); print("ok    " if ok else "BAD   ", what)
func pick(name: String) -> Node:
	for i in m.machines.size():
		if m.machines[i].title == name:
			await tap(KEY_TAB); await tap(KEY_1 + i); say("menu gives the " + name, m.machine() == m.machines[i]); return m.machines[i]
	return null
func go() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; await wait(2); await tap(KEY_TAB); await shot("1-menu"); await tap(KEY_TAB); await tap(KEY_H)
	var v: Node = await pick("Crew rover"); m.yaw = 0.8; await hold(KEY_W, 5.0); say("rover drives", v.speed > 2.0); m.yaw = 2.4; m.tilt = -0.1; m.idle = -9; key(KEY_W, true); await wait(1.0); await shot("2-rover-dust"); key(KEY_W, false)
	var d: Node = await pick("Digger"); m.yaw = 0.9; await tap(KEY_F); await hold(KEY_Z, 2.5); key(KEY_W, true); m.idle = -30; await wait(9); await shot("3-digger"); key(KEY_W, false); say("digger digs", d.mass > d.mass_empty + 20); print("   mass ", d.mass, " of ", d.mass_empty); await tap(KEY_F)
	# The digger pours into the truck: both are put side by side.
	var t: Node; for x: Node in m.machines: if x is Truck: t = x
	var at: Vector3 = t.global_transform * Vector3(-4.2, 0, 0.6); var way: Vector3 = t.global_basis.x; d.stand(at.x, at.z, rad_to_deg(atan2(way.x, -way.z))); d.loads[0] = 300.0
	await hold(KEY_X, 5.5); await hold(KEY_W, 2.5); m.yaw = 2.3; m.idle = -30; await tap(KEY_G); await wait(3); await shot("3b-pour"); await wait(9); say("digger fills the truck", t.mass > t.mass_empty + 250); print("   truck has ", t.mass - t.mass_empty)
	t = await pick("Truck"); say("truck takes soil", t.take_soil(2500, t.global_transform * Vector3(0, 2.4, 1.2)) > 2000); m.yaw = 2.2; m.idle = -30; await wait(1); await shot("4-truck"); await tap(KEY_G); await wait(7); await shot("5-truck-tips"); await wait(4); say("truck empties", t.mass < t.mass_empty + 300); await tap(KEY_G)
	var h: Node = await pick("Scout helicopter"); await tap(KEY_F); await wait(1.2); await shot("6-heli-start"); await wait(6); say("helicopter flies", h.global_position.y - m.terrain.height(h.global_position.x, h.global_position.z) > 1.0); key(KEY_SHIFT, true); key(KEY_W, true); await wait(2.5); await shot("7-heli"); key(KEY_SHIFT, false); key(KEY_W, false); await tap(KEY_F)
	var r: Node = await pick("Robot"); await wait(0.3); await shot("8-robot"); await hold(KEY_W, 1.0); say("robot walks", r.travelled > 0.3)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
