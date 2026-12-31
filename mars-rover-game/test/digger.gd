extends SceneTree
## Measures how the digger drives, digs and empties its drums. Run:
## godot --headless --fixed-fps 120 --path . --script test/digger.gd
## With a window it takes pictures instead: godot --path . --script test/digger.gd -- <folder>
class Slope:
	var rise := 0.0
	func height(_x: float, z: float) -> float: return -z * rise
	func normal(_x: float, _z: float) -> Vector3: return Vector3(0, 1, rise).normalized()
	func in_site(_x: float, _z: float) -> bool: return false
class Bed extends Node3D:
	var kg := 0.0
	func take_soil(more: float, at: Vector3) -> float:
		if Vector2(at.x - global_position.x, at.z - global_position.z).length() > 2.0: return 0.0
		kg += more; return more
class World extends Node:
	var machines: Array = []

const X := 205.0
const Z := -430.0
var r: Digger; var t: Terrain; var bad := 0; var before := PackedFloat32Array()
func check(what: String, v: float, lo: float, hi: float) -> void:
	var ok := v >= lo and v <= hi; bad += int(not ok)
	print("%s  %s: %.3f  (%.3f to %.3f)" % ["ok  " if ok else "BAD ", what, v, lo, hi])
func fresh(ground: Object, x := 0.0, z := 0.0, heading := 0.0) -> void:
	if r: r.free()
	r = Digger.new(false); r.ground = ground; root.add_child(r); r.stand(x, z, heading); await run(3)
func run(sec: float, go := 0.0, side := 0.0, arms := 0.0, stop := 0.0) -> void:
	for i in int(sec * 120):
		r.drive(go, side, stop, 0.0, false); r.raise(arms)
		await physics_frame
func soil() -> float:           # everything added to the ground, in m3
	var sum := 0.0
	for i in t.dug.size(): sum += t.dug[i] - before[i]
	return sum * Terrain.FINE * Terrain.FINE
func deepest() -> float:
	var d := 0.0
	for i in t.dug.size(): d = minf(d, t.dug[i] - before[i])
	return -d
func _initialize() -> void:
	if OS.get_cmdline_user_args().is_empty(): go.call_deferred()
	else: pictures.call_deferred(OS.get_cmdline_user_args()[0])

func go() -> void:
	var g := Slope.new()
	await fresh(g)
	check("stands still, m/s", r.linear_velocity.length(), 0, 0.005); check("height after settling, m", r.global_position.y, -0.03, 0.03)
	await run(8, 1); check("top speed on the way, m/s", r.speed, 0.9, 1.1)
	var a := r.global_position.z; await run(4, 0, 0, 0, 1); check("stopping distance, m", a - r.global_position.z, 0.05, 0.6)
	await fresh(g); await run(6, 0, 1); check("turns right on the spot, deg/s", -rad_to_deg(r.angular_velocity.y), 8, 60); check("moved while turning, m", Vector2(r.global_position.x, r.global_position.z).length(), 0, 0.4)
	await fresh(g); await run(8, 0.6, 1); check("turns right while driving, deg", -rad_to_deg(r.rotation.y), 10, 170)
	g.rise = tan(deg_to_rad(15)); await fresh(g); a = r.global_position.z; await run(5); check("parked on 15 degrees, slides m", absf(a - r.global_position.z), 0, 0.03)
	await run(8, 1); check("climbs 15 degrees, m/s", r.linear_velocity.length(), 0.6, 1.1)

	t = Terrain.new(); root.add_child(t); before = t.dug.duplicate()
	await fresh(t, X, Z, 0)
	check("rests in the work area, m/s", r.linear_velocity.length(), 0, 0.02)
	# One drum at a time would push it. Both together must not.
	r.press(KEY_F); a = r.global_position.z; await run(3, 0, 0, -1); await run(5)
	check("both drums bite", minf(r.deep[0], r.deep[1]), -0.02, 0.6)
	check("two drums cancel, moved m", Vector2(r.global_position.x - X, r.global_position.z - Z).length(), 0, 0.15)
	check("digs, kg", r.loads[0] + r.loads[1], 20, 700)
	var from := r.global_position; var fast := 0.0
	for i in 60:
		await run(1, 0.7); fast = maxf(fast, r.speed)
		if r.loads[0] >= Digger.FULL and r.loads[1] >= Digger.FULL: break
	check("speed while digging, m/s", fast, 0.1, 0.4); check("trench length, m", (r.global_position - from).length(), 1.5, 25)
	print("   load ", r.loads, " deep ", r.deep, " battery %.3f" % r.charge)
	check("trench depth, m", deepest(), 0.08, 1.0)
	check("ground is lower by the load, kg of difference", absf(-soil() * 1500 - r.loads[0] - r.loads[1]), 0, 10)
	check("load on board counts in the mass, kg", r.mass - 500 - r.loads[0] - r.loads[1], -5, 5)
	check("full drums, kg", r.loads[0] + r.loads[1], 640, 712)
	var had := r.loads[0] + r.loads[1]; await run(4); check("stops when full, kg more", r.loads[0] + r.loads[1] - had, 0, 5)
	check("says it's full", float(r.warning() == "Drums are full"), 1, 1)
	r.press(KEY_F); await run(5, 0, 0, 1); await run(9, 1); await run(2, 0, 0, 0, 1)
	var low := soil(); had = r.loads[0] + r.loads[1]; r.press(KEY_G)
	for i in 40:
		await run(1)
		if not r.pouring: break
	check("drums empty, kg", r.loads[0] + r.loads[1], 0, 1); check("heap, kg", (soil() - low) * 1500, had * 0.95, had * 1.05)
	check("soil out against soil in, percent", 100.0 * r.poured / r.dug_today, 95, 105); check("ground has all of it back, m3", absf(soil()), 0, 0.02)
	check("still upright", r.global_basis.y.y, 0.9, 1)
	# Only the front drum bites: the soil pushes it.
	await fresh(t, X - 25, Z, 0); r.loads[1] = Digger.FULL; r.press(KEY_F); a = r.global_position.z; var pushed := 0.0
	await run(2, 0, 0, -1)
	for i in 40: await run(0.1); pushed = maxf(pushed, Vector2(r.global_position.x - X + 25, r.global_position.z - Z).length())
	print("   after 6 s: speed ", r.linear_velocity.length(), " deep ", r.deep, " load on wheels ", r.load, " up ", r.global_basis.y.y)
	check("one drum alone pushes it, m", pushed, 0.05, 3)
	# Into a truck.
	await fresh(t, X, Z - 25, 0); var w := World.new(); var k := Bed.new(); root.add_child(w); root.add_child(k); w.machines = [r, k]; r.world = w
	r.loads[0] = 200.0; k.global_position = r.global_position + Vector3(0, 0, -1.95); low = soil(); await run(1.5, 0, 0, 1); r.press(KEY_G); await run(10)
	check("filled a truck, kg", k.kg, 199, 201); check("nothing spilt, kg", absf(soil() - low) * 1500, 0, 0.1)
	# The real truck, side on, with the digger standing next to it.
	await fresh(t, X + 20, Z - 25, 0); var big := Truck.new(false); big.ground = t; root.add_child(big); big.stand(X + 20, Z - 28.0, 90); w.machines = [r, big]; r.world = w; r.loads[0] = 300.0
	low = soil(); await run(8, 0, 0, 1); r.press(KEY_G); await run(16); var over := big.to_local(r.to_global(r._drum(0)))
	print("   drum over the truck at ", over, "  bottom of the drum above the rim, m: %.2f" % (over.y - 0.53 - 2.02))
	check("filled the real truck, kg", big.cargo, 295, 301); check("digger stays put, m", Vector2(r.global_position.x - X - 20, r.global_position.z - Z + 25).length(), 0, 0.2)
	big.free()
	# Outside the work area nothing may change.
	await fresh(t, 60, -430, 0); low = soil(); r.press(KEY_F); await run(4, 0, 0, -1); check("digs nothing outside, kg", r.loads[0] + r.loads[1], 0, 0); check("says why", float(r.warning() == "Outside the work area"), 1, 1)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)

func pictures(out: String) -> void:
	root.size = Vector2i(1600, 900)
	t = Terrain.new(); root.add_child(t); t.draw(); var sky := MarsSky.new(); root.add_child(sky); sky.set_sun(35, 130)
	var cam := Camera3D.new(); cam.fov = 45; root.add_child(cam); cam.current = true
	r = Digger.new(); r.ground = t; r.tracks = Tracks.new(); r.dust = Dust.new(); root.add_child(r.tracks); root.add_child(r.dust); root.add_child(r); r.stand(X, Z, 0); r.keep(0); r.keep(0)
	var look := func(name: String, at: Vector3, to: Vector3) -> void:
		var p := Transform3D(Basis(Vector3.UP, r.rotation.y), r.global_position)
		cam.look_at_from_position(p * at, p * to); t.look_from(cam.global_position); t.refresh(); r.show_at(1.0)
		for i in 3: await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_jpg(out + "/" + name + ".jpg", 0.9); print(name)
	var work := func(sec: float, go: float, arms: float) -> void:
		for i in int(sec * 120): r.drive(go, 0, 0, 0, false); r.raise(arms); await physics_frame; r.keep(1.0 / 120)
	Engine.max_fps = 0; Engine.time_scale = 1.0
	await work.call(1, 0, 0); await look.call("1-whole", Vector3(4.5, 2.6, -5), Vector3(0, .8, 0)); await look.call("2-side", Vector3(6.5, 1.2, 0), Vector3(0, .8, 0))
	await look.call("3-drum", Vector3(1.9, 1.4, -4), Vector3(0, .7, -1.9))
	r.press(KEY_F); await work.call(3, 0, -1); await look.call("4-digging", Vector3(5.5, 1.6, -3), Vector3(0, .5, 0))
	await work.call(18, .7, 0); await look.call("5-trench", Vector3(4, 4, 7), Vector3(0, 0, 1)); r.press(KEY_F)
	await work.call(4, 0, 1); await look.call("6-raised", Vector3(6.5, 1.4, -1), Vector3(0, .9, 0)); await work.call(6, 1, 0); await work.call(1, 0, 0)
	r.press(KEY_G); await work.call(14, 0, 0); await look.call("7-heap", Vector3(6, 2.6, -5), Vector3(0, .5, 0))
	var big := Truck.new(); big.ground = t; root.add_child(big); var p := r.global_position + r.global_basis.z * -3.0; big.stand(p.x, p.z, 90 - rad_to_deg(r.rotation.y)); big.keep(0); big.keep(0)
	for i in 240: await physics_frame; big.keep(1.0 / 120)
	big.show_at(1.0); await work.call(3, 0, 1); await look.call("9-truck", Vector3(6, 2.6, 1.5), Vector3(0, 1.2, -1.5)); big.free()
	r.lights(true); sky.set_sun(3, 250); await look.call("8-lamps", Vector3(5, 2, -6), Vector3(0, .8, -1))
	quit()
