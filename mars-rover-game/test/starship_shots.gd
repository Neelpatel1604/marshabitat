extends SceneTree
## Lets the computer land the Starship in the game and saves pictures: godot --path . --script test/starship_shots.gd -- <folder>
var out := ""; var m: Node
func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]; root.size = Vector2i(1600, 900)
	m = load("res://main.tscn").instantiate(); root.add_child(m); go.call_deferred()
func wait(sec: float) -> void: await create_timer(sec).timeout
func shot(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.9); print(name, "  fps ", Engine.get_frames_per_second())
func key(k: int) -> void:
	for d in [true, false]:
		var e := InputEventKey.new(); e.physical_keycode = k; e.keycode = k; e.pressed = d; Input.parse_input_event(e); await wait(0.1)
func go() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE; await wait(1.5)
	var i := 0
	for x: Node in m.machines: if x is Starship: i = m.machines.find(x)
	m.take(i); var s: Starship = m.machines[i]; await key(KEY_H); await wait(1); await shot("1-standing"); await key(KEY_G); m.yaw = 2.2; m.zoom = 0.6; await wait(9); await shot("2-door"); m.zoom = 1.0; m.yaw = 0.0
	await key(KEY_E); await wait(2); await shot("3-falling"); await wait(3); await shot("4-turning"); await wait(6); await shot("5-burn")
	while s.height() > 700 and not s.broken: await wait(0.1)
	await shot("6-lower"); 
	while s.height() > 150 and not s.broken: await wait(0.05)
	await shot("7-legs")
	while s.height() > 35 and not s.broken: await wait(0.05)
	await shot("8-dust"); await wait(1.5); await shot("9-dust")
	while s.height() > 2 and not s.broken: await wait(0.05)
	await shot("10-touch"); await wait(4); await shot("11-landed"); print(s.report); quit(int(not s.landed))
