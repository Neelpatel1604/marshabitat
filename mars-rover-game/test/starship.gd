extends SceneTree
## Measures the Starship's landings. Run: godot --headless --fixed-fps 120 --path . --script test/starship.gd
class Flat:
	func height(_x: float, _z: float) -> float: return 0.0
	func normal(_x: float, _z: float) -> Vector3: return Vector3.UP
var s: Starship; var bad := 0; var high := 0.0; var ignite := 0.0; var most := 0.0
func check(what: String, v: float, lo: float, hi: float) -> void:
	var ok := v >= lo and v <= hi; bad += int(not ok); print("%s  %s: %.2f  (%.2f to %.2f)" % ["ok  " if ok else "BAD ", what, v, lo, hi])
func fresh(g: Object, x := 0.0, z := 0.0) -> void:
	if s: s.free()
	s = Starship.new(false); s.ground = g; root.add_child(s); s.stand(x, z, 0); s.keep(0)
func run(sec: float, f := Callable()) -> void:
	for i in int(sec * 120):
		await physics_frame
		if f.is_valid() and f.call(): return
func _initialize() -> void: go.call_deferred()
func land(say := false) -> float:
	s.begin(); ignite = 0.0; most = 0.0; var n := [0]
	await run(150, func() -> bool:
		n[0] += 1; if ignite == 0.0 and s.lit > 0: ignite = s.height()
		if s.lit > 0: most = maxf(most, s.lit * s.level * Starship.PUSH / s.mass / 9.81)
		if say and n[0] % 480 == 0: print("   %3d s  h %.0f  off %.0f  v %s  up %.2f  lit %d %.2f  fuel %.0f" % [n[0] / 120, s.height(), Vector2(s.global_position.x - s.spot.x, s.global_position.z - s.spot.z).length(), s.linear_velocity.snapped(Vector3.ONE * 0.1), s.global_basis.y.y, s.lit, s.level, s.fuel / 1000])
		return s.landed or s.broken)
	return n[0] / 120.0
func go() -> void:
	var p := StaticBody3D.new(); var c := CollisionShape3D.new(); c.shape = WorldBoundaryShape3D.new(); p.add_child(c); root.add_child(p)
	await fresh(Flat.new()); await run(4); check("stands still, m/s", s.linear_velocity.length(), 0, 0.02); check("stands upright", s.global_basis.y.y, 0.9999, 1)
	var t := await land(true); print("   ", s.report)
	check("the computer lands it", float(s.landed), 1, 1); check("touchdown, m/s", s._hit, 0, 2.2); check("from the mark, m", Vector2(s.global_position.x, s.global_position.z).length(), 0, 8); check("fuel left, t", s.fuel / 1000, 8, 60)
	check("time, s", t, 25, 90); check("engines start at, m", ignite, 700, 6000); check("hardest push, Earth g", most, 1.0, 3.6)
	await run(5); check("still upright after landing", s.global_basis.y.y, 0.999, 1)
	s.computer = false; s.throttle = 0.6; await run(2); check("takes off by hand, m", s.height(), 3, 60); s.throttle = 0.0; s.lit = 0; await run(30, func() -> bool: return s.broken or s.landed); check("breaks when dropped", float(s.broken), 1, 1)
	await run(6); check("rests on its skirt or side, m/s", s.linear_velocity.length(), 0, 0.5)
	p.free(); s.free(); s = null; var g := Terrain.new(); root.add_child(g)
	# The flattest place at least a kilometre from the other machines.
	var best := 9.0; var at := Vector2.ZERO
	for x in range(-760, 761, 20):
		for z in range(-760, 761, 20):
			if Vector2(x - 230, z + 410).length() < 1000: continue
			var lo := 1e9; var hi := -1e9
			for i in 8: var h: float = g.height(x + 9 * cos(TAU * i / 8), z + 9 * sin(TAU * i / 8)); lo = minf(lo, h); hi = maxf(hi, h)
			if hi - lo < best: best = hi - lo; at = Vector2(x, z)
	print("   flattest place ", at, "  uneven by %.2f m" % best)
	await fresh(g, at.x, at.y); await run(8); check("stands on measured ground, m/s", s.linear_velocity.length(), 0, 0.05); check("leans there, deg", rad_to_deg(acos(minf(s.global_basis.y.y, 1))), 0, 5)
	await land(); print("   ", s.report); check("lands on measured ground", float(s.landed), 1, 1); check("touchdown there, m/s", s._hit, 0, 2.5)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
