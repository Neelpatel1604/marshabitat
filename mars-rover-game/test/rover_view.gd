extends SceneTree
## Pictures of the posed rover. Run: godot --path . --script test/rover_view.gd -- <folder>
func _initialize() -> void:
	var out: String = OS.get_cmdline_user_args()[0]
	root.size = Vector2i(1400, 900)
	root.msaa_3d = Viewport.MSAA_4X
	var world := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = Sky.new()
	var sky := ProceduralSkyMaterial.new()
	sky.sky_top_color = Color(0.62, 0.45, 0.32); sky.sky_horizon_color = Color(0.85, 0.68, 0.5)
	sky.ground_bottom_color = Color(0.42, 0.25, 0.16); sky.ground_horizon_color = Color(0.6, 0.4, 0.28)
	e.sky.sky_material = sky
	e.tonemap_mode = Environment.TONE_MAPPER_ACES
	world.environment = e
	root.add_child(world)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-38, 145, 0); sun.shadow_enabled = true; sun.light_energy = 1.4; sun.directional_shadow_max_distance = 40
	root.add_child(sun)
	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new(); plane.size = Vector2(200, 200)
	var soil := StandardMaterial3D.new(); soil.albedo_color = Color(0.6, 0.4, 0.28); soil.roughness = 1
	plane.material = soil; ground.mesh = plane; root.add_child(ground)
	var t := Time.get_ticks_msec()
	var r := RoverModel.new()
	root.add_child(r)
	print("load ms ", Time.get_ticks_msec() - t)
	var cam := Camera3D.new(); cam.fov = 42; root.add_child(cam); cam.current = true
	var zero := PackedFloat32Array([0, 0, 0, 0, 0, 0])
	var a := deg_to_rad(40)
	var spot := PackedFloat32Array([-a, a, 0, 0, a, -a])
	var left := PackedFloat32Array([a, a, 0, 0, -a, -a])
	var one := PackedFloat32Array([0.3, 0, 0, -0.3, 0, 0.3])
	var up := PackedFloat32Array([0.3, 0.3, 0.3, 0.3, 0.3, 0.3])
	var down := PackedFloat32Array([-0.3, -0.3, -0.3, -0.3, -0.3, -0.3])
	var shots := [
		["rest", zero, zero, Vector3(7, 3.6, -8), Vector3(0, 1.7, 0), false],
		["back", zero, zero, Vector3(-6, 3.2, 8.5), Vector3(0, 1.7, 0), false],
		["pose", one, spot, Vector3(-7, 2.4, -7.5), Vector3(0, 1.4, 0), false],
		["corner", one, left, Vector3(-3.2, 1.3, -5.6), Vector3(-1.5, 1.0, -1.9), false],
		["up", up, left, Vector3(5.2, 1.5, -5.5), Vector3(1.4, 1.2, -1.5), false],
		["low", down, spot, Vector3(4.6, 0.5, -5.2), Vector3(1.2, 0.8, -1.2), false],
		["under", up, left, Vector3(0.0, 0.35, -6.0), Vector3(0, 1.2, -2), false],
		["eye", zero, zero, r.cabin_eye, r.cabin_eye + Vector3(0.02, -0.12, -1), true],
		["night", zero, zero, Vector3(9, 4.5, -4), Vector3(0, 1.0, -5), true]]
	for s: Array in shots:
		r.pose(s[1], s[2], PackedFloat32Array([0.4, 1, 2, 3, 4, 5])); r.lights(s[5])
		if s[0] == "night":
			sun.visible = false; e.background_energy_multiplier = 0.03
		cam.look_at_from_position(s[3], s[4])
		for i in 8: await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_jpg(out + "/rover-" + s[0] + ".jpg", 0.9)
	quit()
