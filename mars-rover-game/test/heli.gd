extends SceneTree
## Measures how the helicopter flies. Run: godot --headless --fixed-fps 120 --path . --script test/heli.gd
## With a window it saves pictures instead: godot --path . --script test/heli.gd -- <folder>
class Flat:
	func height(_x: float, _z: float) -> float: return 0.0
	func normal(_x: float, _z: float) -> Vector3: return Vector3.UP
class Place:
	var hour := 12.0
	var boxes: Array = []

var g := Flat.new(); var h: Heli; var bad := 0; var w := Place.new()
func check(what: String, v: float, lo: float, hi: float) -> void:
	var ok := v >= lo and v <= hi; bad += int(not ok)
	print("%s  %s: %.2f  (%.2f to %.2f)" % ["ok  " if ok else "BAD ", what, v, lo, hi])
func run(sec: float, f := Callable()) -> void:
	for i in int(sec * 120):
		await physics_frame
		h.keep(1.0 / 120.0)
		if f.is_valid(): f.call()
func fresh(ground: Object = null) -> void:
	if h: h.free()
	h = Heli.new(false); h.ground = ground if ground else g; h.world = w; root.add_child(h); h.stand(0, 0, 0); h.keep(0.0); h.keep(0.0)
	await run(1)
func flying(high := 0.0) -> void:
	await fresh(); h.press(KEY_F); await run(12)
	if high > 0.0: h._height = high; await run(high / 2.0 + 4.0)
func flat() -> float: return Vector2(h.linear_velocity.x, h.linear_velocity.z).length()
func box(kg: float, at: Vector3) -> RigidBody3D:
	var b := RigidBody3D.new(); var c := CollisionShape3D.new(); var s := BoxShape3D.new(); s.size = Vector3(0.4, 0.25, 0.3); c.shape = s; b.add_child(c); b.mass = kg; b.position = at; root.add_child(b); w.boxes.append(b); return b
func _initialize() -> void:
	if OS.get_cmdline_user_args().is_empty(): go.call_deferred()
	else: pictures.call_deferred()
func go() -> void:
	var floor_ := StaticBody3D.new(); var c := CollisionShape3D.new(); c.shape = WorldBoundaryShape3D.new(); floor_.add_child(c); root.add_child(floor_)
	await fresh(); await run(2)
	check("stands still, m/s", h.linear_velocity.length(), 0, 0.005); check("height standing, m", h.global_position.y, -0.02, 0.02); check("weight on legs, part", (h.foot[0] + h.foot[1] + h.foot[2] + h.foot[3]) / (31 * 3.71), 0.98, 1.02)
	h.press(KEY_F); await run(12)
	var lo := [INF, -INF, 0.0, 0]
	await run(10, func() -> void: lo[0] = minf(lo[0], h.global_position.y); lo[1] = maxf(lo[1], h.global_position.y); lo[2] += h.power; lo[3] += 1)
	check("hover height, m", h.global_position.y, 2.7, 3.3); check("hover wanders up and down, m", lo[1] - lo[0], 0, 0.3); check("hover drifts, m", Vector2(h.global_position.x, h.global_position.z).length(), 0, 0.3)
	check("hover power, kW", lo[2] / lo[3] / 1000, 4.0, 5.2); check("rotor speed, rpm", h.spin[0] * 9.55, 2200, 2600); check("blade tips, part of the speed of sound", h.spin[0] * 0.64 / 233, 0.6, 0.75)
	h.drive(0, 0, 0, 0, true); await run(4); check("climb, m/s", h.linear_velocity.y, 2.6, 3.2); h.drive(0, 0, 0, 0, false); await run(4); var y := h.global_position.y; await run(3); check("holds the new height, m off", absf(h.global_position.y - y), 0, 0.3)
	h.press(KEY_X); await run(2.5); check("down, m/s", h.linear_velocity.y, -2.3, -1.7); h.release(KEY_X); await run(4); check("stops going down, m/s", absf(h.linear_velocity.y), 0, 0.1)
	h.drive(0, 1, 0, 0, false); await run(4); check("turn to the right, deg/s", -rad_to_deg(h.angular_velocity.y), 33, 43); h.drive(0, 0, 0, 0, false); await run(3); check("stops turning, deg/s", absf(rad_to_deg(h.angular_velocity.y)), 0, 1)
	await flying(12); h.drive(1, 0, 0, 0, false); await run(2); check("speed after 2 s, m/s", h.speed, 0.8, 3.0); check("tilts forward, deg", -h.state().pitch, 15, 22)
	await run(28); check("top speed, m/s", h.speed, 18.0, 20.5); check("power at top speed, kW", h.power / 1000, 2.0, 5.0); check("height kept at top speed, m", h.global_position.y, 11.0, 13.0)
	h.drive(0, 0, 0, 0, false); await run(5); check("glides on without keys, m/s", h.speed, 15, 20.5)
	h.drive(0, 1, 0, 0, false); await run(3); h.drive(0, 0, 0, 0, false); await run(15); check("slides sideways after a turn, m/s", absf(h.linear_velocity.dot(h.global_basis.x.slide(Vector3.UP).normalized())), 0, 1.5)
	h.drive(1, 0, 0, 0, false); await run(25)
	var v := flat(); var a := h.global_position; h.drive(0, 0, 1, 0, false); await run(25); print("   stopped from %.1f m/s" % v); check("stopping distance from top speed, m", (h.global_position - a).length(), 130, 200); check("holds still, m/s", flat(), 0, 0.15)
	h.drive(0, 0, 0, 0, false); h.press(KEY_F); var hit := [0.0]; await run(25, func() -> void: if h.above > 0.03: hit[0] = -h.linear_velocity.y)
	check("touches down at, m/s", hit[0], 0.1, 0.8); check("motors off after landing", float(h.stage), 0, 0); check("upright after landing", h.global_basis.y.y, 0.99, 1); check("not broken", float(h.broken), 0, 0)
	await flying(6); h.stage = Heli.OFF; await run(6); check("dropped from 6 m, it breaks", float(h.broken), 1, 1); check("and leans or lies, deg", rad_to_deg(acos(clampf(h.global_basis.y.y, -1, 1))), 12, 180)
	h.press(KEY_R); await run(2); check("R puts it upright", h.global_basis.y.y, 0.99, 1); check("and mends it", float(h.broken), 0, 0)
	await fresh(); var b := box(4, Vector3(0, 0.125, 0)); h.press(KEY_F); print("   ", h.press(KEY_G)); await run(12); check("lifts a 4 kg box to, m", b.global_position.y, 2.5, 3.6); check("hover power with the box, kW", h.power / 1000, 5.0, 6.6)
	h.press(KEY_G); await run(3); check("box back on the ground, m", b.global_position.y, 0.05, 0.3); check("weight without it, kg", h.mass, 31, 31); w.boxes.clear(); b.free()
	b = box(9, Vector3(50, 0.125, 0)); await fresh(); b.position = Vector3(0, 0.2, 0); b.freeze = false; PhysicsServer3D.body_set_state(b.get_rid(), PhysicsServer3D.BODY_STATE_TRANSFORM, b.global_transform); await run(0.5); h.press(KEY_G); check("9 kg stays on the ground", float(h.held != null), 0, 0); w.boxes.clear(); b.free()
	w.hour = 0; await flying(); h.charge = 0.3; var t0 := h.charge; await run(60); check("flight time on a full battery, min", 1.0 / (t0 - h.charge), 9, 14)
	h.charge = 0.031; await run(30); check("lands by itself when empty", float(h.stage == Heli.OFF and not h.broken), 1, 1)
	w.hour = 12; h.charge = 0.5; await run(1); check("sun at noon, W", -h.power, 40, 110); t0 = h.charge; for i in 4: w.hour += 0.5; h.keep(0.01)
	check("two hours of sun give, percent", (h.charge - t0) * 100, 8, 25); w.hour = 0; await run(1); check("no sun at night, W", h.power, 14, 16)
	# Measured ground.
	var t := Terrain.new(); root.add_child(t); floor_.free(); w.hour = 12
	await fresh(t); h.stand(236, -400, 150); await run(3); check("stands on measured ground, m/s", h.linear_velocity.length(), 0, 0.02); check("upright there", h.global_basis.y.y, 0.9, 1)
	h.press(KEY_F); await run(12); h.drive(1, 0, 0, 0, false); var least := [INF]; var from := h.global_position; var tick := Time.get_ticks_usec()
	await run(60, func() -> void: least[0] = minf(least[0], h.above))
	check("time for one physics step, ms", (Time.get_ticks_usec() - tick) / 1000.0 / 7200, 0, 4); check("flew in 60 s, m", (h.global_position - from).length(), 600, 1300); check("lowest over the ground, m", least[0], 0.8, 9); check("still whole", float(h.broken), 0, 0)
	h.drive(0, 0, 0, 0, false); h.press(KEY_F); await run(60); check("landed there", float(h.stage == Heli.OFF and not h.broken), 1, 1)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)

func pictures() -> void:
	var out := OS.get_cmdline_user_args()[0]; root.size = Vector2i(1600, 900)
	var t := Terrain.new(); root.add_child(t); t.draw(); var sky := MarsSky.new(); root.add_child(sky); sky.set_sun(38, 215)
	var cam := Camera3D.new(); root.add_child(cam); cam.current = true; cam.far = 40000; cam.near = 0.05
	h = Heli.new(); h.ground = t; h.world = w; h.dust = Dust.new(); root.add_child(h.dust); root.add_child(h); h.stand(236, -400, 150); h.keep(0.0); h.keep(0.0)
	var shot := func(name: String, from: Vector3, at: Vector3, fov: float) -> void:
		h.show_at(1.0); var s := h.shown()
		cam.fov = fov; cam.global_position = s * from; cam.look_at(s * at); t.refresh(); t.look_from(cam.global_position)
		for i in 3: await process_frame
		h.show_at(1.0); await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.92); print(name, " fps ", Engine.get_frames_per_second())
	await run(2)
	await shot.call("1-front", Vector3(2.2, 1.5, -3.2), Vector3(0, 0.7, 0), 50)
	await shot.call("2-back", Vector3(-2.6, 2.3, 2.8), Vector3(0, 0.7, 0), 50)
	await shot.call("3-eye", Vector3(0.45, 0.62, -1.1), Vector3(0, 0.6, -0.2), 45)
	await shot.call("4-below", Vector3(0.9, 0.25, -0.7), Vector3(0, 0.6, 0), 60)
	await shot.call("5-motor", Vector3(1.9, 1.35, -0.8), Vector3(1.2, 0.98, 0), 45)
	await shot.call("5b-side", Vector3(1.5, 0.75, 0.25), Vector3(0, 0.7, 0), 40)
	h.lights(true); h.press(KEY_F); await run(4.6); await shot.call("6-takeoff", Vector3(4.5, 1.6, -6.5), Vector3(0, 0.6, 0), 50)
	print("dust: grains ", h.dust._gi, " puffs ", h.dust._pi)
	h._height += 6; await run(7); h.drive(1, 0, 0, 0, false); await run(3); await shot.call("7-flying", Vector3(3.2, 1.6, 4.5), Vector3(0, 0.6, -1), 55)
	await run(2); h.show_at(1.0); cam.fov = 70; var v: Transform3D = h.shown() * (h.views[0][1] as Transform3D); await shot.call("8-ball", h.shown().affine_inverse() * v.origin, h.shown().affine_inverse() * (v.origin - v.basis.z), 70)
	h.stage = Heli.OFF; await run(9); h.show_at(1.0); var c := h.shown().origin + Vector3(2.8, 0, -3.6); c.y = t.height(c.x, c.z) + 2.2; await shot.call("9-crash", h.shown().affine_inverse() * c, Vector3(0, 0.6, 0), 50); print("lies at ", h.above, " leans ", rad_to_deg(acos(h.global_basis.y.y)))
	quit()
