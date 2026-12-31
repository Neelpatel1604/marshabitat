extends Node3D
## Looks at sky, dust, tracks and display without the rover. Saves pictures to the folder given after "--".
var sky := MarsSky.new()
var dust := Dust.new()
var tracks := Tracks.new()
var hud := Hud.new()
var sound := RoverSound.new()
var cam := Camera3D.new()
var t := 0.0
var x := 0.0
var out := "."

func _ground(p: Vector2) -> float:
	return sin(p.x * 0.11) * 0.7 + cos(p.y * 0.09) * 0.8 + sin(p.y * 0.004 + p.x * 0.003) * 30.0

func _ready() -> void:
	if OS.get_cmdline_user_args().size(): out = OS.get_cmdline_user_args()[0]
	for n: Node in [sky, dust, tracks, hud, sound, cam]: add_child(n)
	for big in [0, 1]:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var N := 200
		var g := 1.0 if big == 0 else 40.0
		for j in N + 1:
			for i in N + 1:
				var p := Vector2((i - N * 0.5) * g, (j - N * 0.5) * g)
				st.add_vertex(Vector3(p.x, _ground(p) - (0.0 if big == 0 else 3.0), p.y))
		for j in N:
			for i in N:
				var k := j * (N + 1) + i
				for q in [k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1]: st.add_index(q)
		st.generate_normals()
		var m := MeshInstance3D.new()
		m.mesh = st.commit()
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.735, 0.565, 0.44)
		mat.roughness = 1.0
		m.material_override = mat
		add_child(m)
	var b := MeshInstance3D.new()
	b.mesh = BoxMesh.new()
	(b.mesh as BoxMesh).size = Vector3(3, 2.4, 5)
	b.position = Vector3(8, _ground(Vector2(8, -6)) + 1.4, -6)
	add_child(b)
	cam.far = 9000
	cam.current = true
	_run()

func _physics_process(d: float) -> void:
	t += d
	for i in 6:
		var a := t * 0.16
		var c := Vector2(cos(a), sin(a)) * (14.0 + (2.2 if i % 2 else -2.2))
		var back := (i / 2 - 1) * 0.143
		c = Vector2(cos(a - back), sin(a - back)) * (14.0 + (2.2 if i % 2 else -2.2)) + Vector2(0, -10)
		var p := Vector3(c.x, _ground(c), c.y)
		var n := Vector3(_ground(c - Vector2(0.1, 0)) - _ground(c + Vector2(0.1, 0)), 0.2, _ground(c - Vector2(0, 0.1)) - _ground(c + Vector2(0, 0.1))).normalized()
		var r := Vector3(cos(a - back), 0, sin(a - back))
		var go := Vector3(-r.z, 0, r.x)
		tracks.press(i, p, n, r, 0.72, true)
		dust.kick(i, p, -go * 2.0 + Vector3(0, 1.6, 0), 0.7)
	hud.update_state({speed = 2.9, pitch = 6.0 + sin(t) * 9, roll = -8.0, heading = 214.0, battery = 0.68, range_km = 52.0, power_kw = 23.4, mode = "Normal", assist = true, camera = "Outside", sun = "15:20", warning = "Wheels are slipping" if t > 6.0 else "",
		wheels = [{load = 1.0, grip_used = 0.3, slip = false, ground = true}, {load = 1.3, grip_used = 0.7, slip = false, ground = true}, {load = 0.6, grip_used = 1.1, slip = true, ground = true}, {load = 1.0, grip_used = 0.9, slip = false, ground = true}, {load = 0.0, grip_used = 0.0, slip = false, ground = false}, {load = 1.1, grip_used = 0.2, slip = false, ground = true}]})
	sound.set_state(0.6, 32.0, 0.6, t > 5.0)

func _shot(name_: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg(out + "/" + name_ + ".jpg", 0.9)

func _run() -> void:
	cam.look_at_from_position(Vector3(0, _ground(Vector2(0, 12)) + 4.5, 12), Vector3(2, _ground(Vector2(0, -8)) + 0.5, -8))
	await get_tree().create_timer(5.0).timeout
	await _shot("day")
	hud.toggle_help()
	await get_tree().create_timer(2.0).timeout
	var a := (t - 0.6) * 0.16
	var c := Vector2(cos(a), sin(a)) * 14.0 + Vector2(0, -10)
	cam.look_at_from_position(Vector3(c.x, _ground(c) + 1.8, c.y) * 1.0 + Vector3(1.5, 0, 1.5), Vector3(cos(a + .15) * 14.0, _ground(c), sin(a + .15) * 14.0 - 10))
	await _shot("near")
	await get_tree().create_timer(0.3).timeout
	a = t * 0.16
	c = Vector2(cos(a), sin(a)) * 14.0 + Vector2(0, -10)
	var o := Vector2(cos(a - 0.1), sin(a - 0.1)) * 20.0 + Vector2(0, -10)
	cam.look_at_from_position(Vector3(o.x, _ground(o) + 1.3, o.y), Vector3(c.x, _ground(c) + 0.5, c.y))
	await _shot("dust")
	sky.set_sun(4.0, 200.0)
	cam.look_at_from_position(Vector3(0, _ground(Vector2(0, 12)) + 4.5, 12), Vector3(-3, _ground(Vector2(0, -8)) + 5, 25) if false else Vector3(-4, _ground(Vector2(0, 12)) + 5.2, 30))
	await get_tree().create_timer(1.0).timeout
	await _shot("low")
	print("fps ", Engine.get_frames_per_second())
	get_tree().quit()
