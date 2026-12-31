extends SceneTree
## Measures how the rover drives on flat and sloping test ground, and on the measured ground. Run:
## godot --headless --fixed-fps 120 --path . --script test/drive.gd
class Slope:
	var rise := 0.0
	func height(_x: float, z: float) -> float: return -z * rise
	func normal(_x: float, _z: float) -> Vector3: return Vector3(0, 1, rise).normalized()

var g := Slope.new(); var r: Rover; var bad := 0
func check(what: String, v: float, lo: float, hi: float) -> void:
	var ok := v >= lo and v <= hi; bad += int(not ok)
	print("%s  %s: %.2f  (%.2f to %.2f)" % ["ok  " if ok else "BAD ", what, v, lo, hi])
func fresh(rise := 0.0, ground: Object = null) -> void:
	if r: r.free()
	g.rise = rise; r = Rover.new(false); r.ground = ground if ground else g; root.add_child(r); r.stand(0, 0, 0)
	await run(3)
func run(sec: float, f := Callable()) -> void:
	for i in int(sec * 120):
		await physics_frame
		if f.is_valid(): f.call()
func _initialize() -> void: go.call_deferred()
func go() -> void:
	await fresh()
	check("stands still, m/s", r.linear_velocity.length(), 0, 0.005)
	check("height after settling, m", r.global_position.y, -0.03, 0.03)
	check("weight on wheels, part", (r.load[0] + r.load[1] + r.load[2] + r.load[3] + r.load[4] + r.load[5]) / (r.mass * 3.71), 0.98, 1.02)
	r.throttle = 1; await run(1.0); check("speed after 1 s, m/s", r.speed, 0.3, 1.3)
	await run(9); check("top speed, m/s", r.speed, 4.0, 4.3)
	check("power at top speed, kW", r.power / 1000, 22, 40)
	var a := r.global_position.z; r.throttle = 0; r.brake = 1; await run(5); check("stopping distance, m", a - r.global_position.z, 3.5, 6.5); await run(3); check("stopped, m/s", r.linear_velocity.length(), 0, 0.01)
	await fresh(); r.throttle = 1; r.assist = false; await run(9); a = r.global_position.z; r.throttle = 0; r.brake = 1; await run(5); check("stopping with locked wheels, m", a - r.global_position.z, 3.8, 7.5)
	await fresh(); r.steering = 1; await run(2); r.throttle = 0.35; await run(5)
	var c := [r.global_position]; await run(4); c.append(r.global_position); await run(4); c.append(r.global_position)
	var p := Vector2(c[0].x, c[0].z); var q := Vector2(c[1].x, c[1].z) - p; var u := Vector2(c[2].x, c[2].z) - p
	var d := 2 * q.cross(u); var m := Vector2(u.y * q.length_squared() - q.y * u.length_squared(), q.x * u.length_squared() - u.x * q.length_squared()) / d
	check("turning circle radius slowly, m", m.length(), 5.7, 7.2); check("turns right when told right", r.global_position.x, 0.5, 50)
	await fresh(); r.mode = Rover.Mode.SPIN; await run(2); r.steering = 1; await run(6); check("moved while turning on the spot, m", Vector2(r.global_position.x, r.global_position.z).length(), 0, 0.5); check("turn rate to the right, deg/s", -rad_to_deg(r.angular_velocity.y), 8, 40)
	await fresh(); r.mode = Rover.Mode.CRAB; r.steering = 1; await run(2); r.throttle = 0.5; await run(6); check("crab angle, deg", rad_to_deg(atan2(r.global_position.x, -r.global_position.z)), 15, 21); check("crab keeps its heading, deg", absf(rad_to_deg(r.rotation.y)), 0, 3)
	await fresh(tan(deg_to_rad(20))); var z := r.global_position.z; await run(5); check("parked on 20 degrees, slides m", absf(z - r.global_position.z), 0, 0.03)
	r.throttle = 1; await run(10); check("climbs 20 degrees, m/s", r.linear_velocity.length(), 0.8, 4.2)
	await fresh(tan(deg_to_rad(36))); z = r.global_position.z; r.throttle = 1; await run(8); check("36 degrees is too steep, m gained", z - r.global_position.z, -200, 3)
	await fresh(-tan(deg_to_rad(15))); r.throttle = 1; await run(12); check("downhill keeps the top speed, m/s", r.linear_velocity.length(), 3.6, 4.6)
	var t := Terrain.new(); root.add_child(t)
	var worst := 0.0; var air := 0; var steps := 0
	r.free(); r = Rover.new(false); r.ground = t; root.add_child(r); r.stand(230, -420, 150); await run(3)
	for k in 4: print("   resting: ", r.global_position, r.linear_velocity, " turn ", r.turn, " used ", r.used, " load ", r.load); await run(2)
	check("rests on measured ground, m/s", r.linear_velocity.length(), 0, 0.02)
	r.stand(400, 300, 90); await run(4); check("put down somewhere else, m off", Vector2(r.global_position.x - 400, r.global_position.z - 300).length(), 0, 0.5)
	z = Time.get_ticks_usec(); var from := r.global_position; r.throttle = 1
	for i in 60 * 120:
		await physics_frame; steps += 1; worst = maxf(worst, r.angular_velocity.length())
		for w in 6: air += int(r.load[w] < 200)
	check("drove over measured ground in 60 s, m", (r.global_position - from).length(), 120, 260)
	check("fastest tumble, rad/s", worst, 0, 1.5); check("wheels in the air, percent", 100.0 * air / steps / 6, 0, 25)
	check("still upright", r.global_basis.y.y, 0.8, 1.0)
	check("time for one physics step, ms", (Time.get_ticks_usec() - z) / 1000.0 / steps, 0, 4)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
