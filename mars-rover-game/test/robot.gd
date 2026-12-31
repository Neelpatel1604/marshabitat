extends SceneTree
## Measures how the robot moves. Run: godot --headless --fixed-fps 120 --path . --script test/robot.gd
class Flat:
	var rise := 0.0
	func height(_x: float, z: float) -> float: return -z * rise
	func normal(_x: float, _z: float) -> Vector3: return Vector3(0, 1, rise).normalized()
var g := Flat.new(); var r: Robot; var bad := 0
func check(what: String, v: float, lo: float, hi: float) -> void:
	var ok := v >= lo and v <= hi; bad += int(not ok); print("%s  %s: %.2f  (%.2f to %.2f)" % ["ok  " if ok else "BAD ", what, v, lo, hi])
func fresh(rise := 0.0, over: Object = null) -> void:
	if r: r.free()
	g.rise = rise; r = Robot.new(false); r.ground = over if over else g; _floor_at(rise, over == null); root.add_child(r); r.stand(200, -440, 0) if over else r.stand(0, 0, 0); r.keep(0); await run(1)
var plate: StaticBody3D
func _floor_at(rise: float, on: bool) -> void:
	if plate: plate.free(); plate = null
	if not on: return
	plate = StaticBody3D.new(); plate.collision_layer = 1; var c := CollisionShape3D.new(); var w := WorldBoundaryShape3D.new()
	w.plane = Plane(Vector3(0, 1, rise).normalized(), 0.0); c.shape = w; plate.add_child(c); root.add_child(plate)
func run(sec: float, f := Callable()) -> void:
	for i in int(sec * 120):
		await physics_frame
		r.keep(1.0 / 120)
		if f.is_valid(): f.call()
var slide := 0.0; var knee := 0.0; var tall := [9.0, 0.0]
var before := [Vector3.ZERO, Vector3.ZERO]
func watch() -> void:
	for i in 2:
		if r._feet[i].down:
			var a: Vector3 = (r._b[5 + i * 3] as Transform3D).origin
			if before[i] != Vector3.ZERO: slide = maxf(slide, (a - before[i]).length())
			before[i] = a
		else: before[i] = Vector3.ZERO
	var h: float = (r._b[0] as Transform3D).origin.y - r.global_position.y; tall[0] = minf(tall[0], h); tall[1] = maxf(tall[1], h)
func _initialize() -> void: go.call_deferred()
func go() -> void:
	await fresh(); check("stands still, m/s", r.speed, 0, 0.001); check("hip height, m", (r._b[0] as Transform3D).origin.y, 0.84, 0.89); check("head top, m", (r._b[2] as Transform3D).origin.y + 0.24, 1.65, 1.76)
	r.drive(1, 0, 0, 0, false); await run(3); await run(3, watch); check("walking speed, m/s", r.speed, 1.1, 1.25); check("walks forward, m", -r.global_position.z, 5, 8)
	check("planted feet slip a step, m", slide, 0, 0.012); check("lowest hip while walking, m", tall[0], 0.72, 0.88); check("power walking, W", r.power, 250, 500)
	r.drive(0, 0, 0, 0, false); var z := r.global_position.z; await run(3); check("stops within, m", z - r.global_position.z, 0.1, 0.9); check("both feet down after stopping", float(r._feet[0].down and r._feet[1].down), 1, 1)
	await fresh(); r.drive(1, 0, 0, 0, true); var up := [0, 0]; await run(3); await run(4, func() -> void: up[0] += int(r.mode_now == Robot.AIR); up[1] += 1)
	check("running speed, m/s", r.speed, 2.6, 3.4); check("time off the ground while running, percent", 100.0 * up[0] / up[1], 40, 80); check("still on its feet", float(r.mode_now < 2), 1, 1)
	z = r.global_position.z; r.drive(0, 0, 0, 0, false); await run(4); check("stops from a run within, m", z - r.global_position.z, 1.0, 5.0)
	await fresh(); r.jump(1.0); await run(3); check("full jump, m high", r.last_high, 1.2, 1.5); check("still standing after it", float(r.mode_now), 0, 0)
	r.drive(1, 0, 0, 0, true); await run(4); r.jump(1.0); await run(3); check("running jump, m long", r.last_long, 4.0, 7.0)
	await fresh(); r.fall(Vector3(0, 0, -1.0)); check("falls", r.mode_now, 2, 2); await run(1.5)
	var low: float = (r._b[2] as Transform3D).origin.y; check("head near the ground, m", low, 0.0, 0.8)
	for i in 2: knee = (((r._b[3 + i * 3] as Transform3D).basis.inverse() * (r._b[4 + i * 3] as Transform3D).basis).get_euler().x); check("knee bends the right way, rad", knee, -2.6, 0.35)
	for q: String in ["shinL", "foreL", "head"]: check("joint holds: " + q, _loose_by(q), 0, 0.05)
	await run(6); check("gets up by itself", r.mode_now, 0, 0); check("stands tall again, m", (r._b[2] as Transform3D).origin.y - r.global_position.y, 1.35, 1.52)
	await fresh(tan(deg_to_rad(25))); r.drive(1, 0, 0, 0, false); await run(5); check("climbs 25 degrees, m/s", r.speed, 0.2, 1.2)
	await fresh(tan(deg_to_rad(40))); await run(3); check("slides off 40 degrees, m", r.global_position.z, 0.5, 200)
	var t := Terrain.new(); root.add_child(t); _floor_at(0, false); r.free(); r = Robot.new(false); r.ground = t; root.add_child(r); r.stand(226, -408, 150); r.keep(0); var falls := [0]; var last := [0]
	r.drive(1, 0, 0, -2.6, true); var from := r.global_position; await run(40, func() -> void: falls[0] += int(r.mode_now == Robot.LOOSE and last[0] != Robot.LOOSE); last[0] = r.mode_now)
	check("runs over measured ground in 40 s, m", (r.global_position - from).length(), 60, 140); check("falls on the way", falls[0], 0, 3)
	from.y = t.height(r.global_position.x, r.global_position.z); check("feet on the ground, m", r.global_position.y - from.y, -0.1, 0.6)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
func _loose_by(q: String) -> float:
	var link := {shinL = ["thighL", Vector3(0, -0.415, 0)], foreL = ["upperL", Vector3(0, -0.285, 0)], head = ["chest", Vector3(0, 0.545, 0)]}
	if r._bodies.is_empty(): return 9.0
	return ((r._bodies[link[q][0]] as Node3D).global_transform * (link[q][1] as Vector3)).distance_to((r._bodies[q] as Node3D).global_position)
