extends SceneTree
## Measures how the truck drives and tips. Run:
## godot --headless --fixed-fps 120 --path . --script test/truck.gd
class Slope:
	var rise := 0.0
	var side := 0.0
	func height(x: float, z: float) -> float: return -z * rise + x * side
	func normal(_x: float, _z: float) -> Vector3: return Vector3(-side, 1, rise).normalized()

var g := Slope.new(); var r: Truck; var bad := 0
func check(what: String, v: float, lo: float, hi: float) -> void:
	var ok := v >= lo and v <= hi; bad += int(not ok)
	print("%s  %s: %.2f  (%.2f to %.2f)" % ["ok  " if ok else "BAD ", what, v, lo, hi])
func fresh(kg := 0.0, rise := 0.0, side := 0.0) -> void:
	if r: r.free()
	g.rise = tan(deg_to_rad(rise)); g.side = tan(deg_to_rad(side)); r = Truck.new(false); r.ground = g; root.add_child(r); r.stand(0, 0, 0)
	fill(kg); await run(3)
func fill(kg: float) -> void:
	for i in 40: r.take_soil(kg / 40.0, r.global_transform * Vector3(0, 2.4, -1.2 + 3.6 * (i % 8) / 7.0))
func run(sec: float) -> void:
	for i in int(sec * 120): await physics_frame
func stop() -> float:
	var a := r.global_position.z; r.throttle = 0; r.brake = 1; await run(5); r.brake = 0; return a - r.global_position.z
func _initialize() -> void: go.call_deferred()
func go() -> void:
	await fresh()
	check("stands still, m/s", r.linear_velocity.length(), 0, 0.005); check("height after settling, m", r.global_position.y, -0.02, 0.02)
	var all := 0.0
	for l in r.load: all += l
	check("weight on wheels, part", all / (r.mass * 3.71), 0.98, 1.02)
	r.throttle = 1; await run(1); check("empty: speed after 1 s, m/s", r.speed, 0.4, 1.45); await run(9); check("empty: top speed, m/s", r.speed, 1.3, 1.45); check("empty: power, kW", r.power / 1000, 2, 4)
	var short: float = await stop(); check("empty: stopping distance, m", short, 0.3, 0.8); await run(1); check("stopped, m/s", r.linear_velocity.length(), 0, 0.01)
	await fresh(4000); check("full: load, kg", r.cargo, 3999, 4001); check("full: sinks on its springs, m", -r.global_position.y, 0.03, 0.09); check("full: height of the weight, m", r.center_of_mass.y, 1.25, 1.6)
	check("full: takes no more, kg", r.take_soil(50, r.global_transform * Vector3(0, 2.4, 0)), 0, 0)
	r.throttle = 1; await run(10); check("full: top speed, m/s", r.speed, 1.3, 1.45); check("full: power, kW (planner 6)", r.power / 1000, 5.2, 6.8)
	var far: float = await stop(); check("full: stopping distance, m", far, 0.5, 1.5); check("full stops later, times", far / short, 1.25, 3)
	await fresh(); check("soil beside the bed is not taken, kg", r.take_soil(50, r.global_transform * Vector3(2.2, 2.4, 0)), 0, 0); check("part of the limit, kg", r.take_soil(9000, r.global_transform * Vector3(0, 2.4, 0)), 4000, 4000)
	await fresh(4000, 15); var z := r.global_position.z; await run(4); check("full: parked on 15 degrees, slides m", absf(z - r.global_position.z), 0, 0.03)
	r.throttle = 1; await run(10); check("full: climbs 15 degrees, m/s", r.linear_velocity.length(), 0.6, 1.45)
	await fresh(0, 0, 12); check("won't tip on a side slope", float(r.press(KEY_G) == "Too steep to tip here"), 1, 1); check("bed stays down, rad", r.bed, 0, 0)
	await fresh(); r.steering = 1; await run(2); r.throttle = 0.5; await run(14); check("turns right when told right", r.global_position.x, 1, 50)
	var lean := []; var part := []
	for kg: float in [0.0, 4000.0]:
		await fresh(kg, 0, 18); lean.append(rad_to_deg(atan(1.79 / r.center_of_mass.y))); part.append(100.0 * (r.load[1] + r.load[3] + r.load[5]) / (r.mass * 3.71))
		check("parked across an 18 degree slope, m/s", r.linear_velocity.length(), 0, 0.02)
	check("empty: would fall over at, degrees", lean[0], 55, 65); check("full: would fall over at, degrees", lean[1], 45, 54)
	check("across the slope: weight on the high wheels, empty, percent", part[0], 28, 45); check("across the slope: weight on the high wheels, full, percent", part[1], 20, part[0] - 3)
	# Tipping on the measured ground.
	r.free(); var t := Terrain.new(); root.add_child(t); r = Truck.new(false); r.ground = t; root.add_child(r); r.stand(214, -440, 150); fill(3600); await run(3)
	check("rests on measured ground, m/s", r.linear_velocity.length(), 0, 0.02); check("side lean there, degrees", absf(r._lean()), 0, 8)
	var from := r.global_position; print("     answer to G: '", r.press(KEY_G), "'")
	var time := 0.0; var us := Time.get_ticks_usec()
	while (r.cargo > 0 or r._air.size()) and time < 60:
		await run(0.25); time += 0.25
	us = int((Time.get_ticks_usec() - us) / time / 120.0)
	check("time to empty, s", time, 5, 25); check("still upright", r.global_basis.y.y, 0.9, 1); check("pushed away by the heap, m", from.distance_to(r.global_position), 0, 0.4)
	var sum := 0.0; var top := 0.0
	for h in t.dug: sum += h; top = maxf(top, h)
	check("mass of the heap, percent of the load", sum * 0.0625 * 1500 / 36.0, 95, 105); check("height of the heap, m", top, 0.4, 1.4); check("hauled in all, kg", r.hauled, 3599, 3601); check("one physics step while tipping, ms", us / 1000.0, 0, 4)
	r.press(KEY_G); await run(8); check("bed down again, rad", r.bed, 0, 0); check("empty weight again, kg", r.mass, 3000, 3000)
	r.throttle = 1; await run(8); check("drives away from the heap, m", from.distance_to(r.global_position), 5, 14)
	r.throttle = 0; var x := 400.0
	while t.normal(x, 300).y < 0.997: x += 5
	r.stand(x, 300, 90); fill(1000); await run(3); print("     answer to G: '", r.press(KEY_G), "' lean ", r._lean(), " nose ", r.state().pitch); await run(16); check("outside the work area: soil is lost, kg", r.lost, 995, 1005)
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
