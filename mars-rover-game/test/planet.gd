extends SceneTree
## Checks the ground at Jezero: godot --headless --path . --script test/planet.gd [-- cut]   (cut: as if there is no internet)
var bad := 0
func say(what: String, ok: bool) -> void: bad += int(not ok); print("ok    " if ok else "BAD   ", what)
func _initialize() -> void: go.call_deferred()
func until(p: Planet, x: float, z: float) -> void:
	p.look_from(Vector3(x, p.height(x, z) + 3, z)); var t := Time.get_ticks_msec()
	while not p.here(x, z) and Time.get_ticks_msec() - t < 60000: await process_frame
func go() -> void:
	var cut := "cut" in OS.get_cmdline_user_args(); var t0 := Time.get_ticks_msec()
	var p := Planet.new("jezero", false); if cut: p.mesa.offline = true; p.mesa.folder = "user://none/"
	root.add_child(p); print("      packs read in ", Time.get_ticks_msec() - t0, " ms")
	await until(p, 0, 0); print("      first ground after ", Time.get_ticks_msec() - t0, " ms, ", p.mesa.read_bytes / 1000, " kB read"); say("ground is there", p.here(0, 0)); say("the middle is at height 0", absf(p.height(0, 0)) < 0.5)
	# The middle, read straight from the 1 m file.
	var f: Planet.Raster = p._packs.fine[0]; var s: Array = f.get_meta("scale"); var sum := 0.0; var most := 0.0; var n := 0
	for j in range(-50, 51, 5):
		for i in range(-50, 51, 5):
			var c := (p._cx + i / p._cos - f.x) / f.sx; var r := (f.y - (p._cy - j)) / f.sy; var a := roundi(c); var b := roundi(r)
			var x := (f.x + a * f.sx - p._cx) * p._cos; var z := p._cy - (f.y - b * f.sy)
			var e := absf(p.height(x, z) - (f.a[b * f.w + a] * s[0] + s[1] - p._zero)); sum += e; most = maxf(most, e); n += 1
	print("      against the measured points: %.3f m on average, %.3f m at most" % [sum / n, most]); say("the ground is the measured ground", sum / n < 0.05 and most < 0.5)
	for u in 4:
		if cut and u == Planet.Use.ESTIMATE: continue
		p.set_use(u); await until(p, 0, 0); await until(p, -230, 0)
		var step := 0.0; var at := 0.0; var slope := 0.0; var names := []
		for z in range(-60, 61, 20):
			var x := 40.0
			while x > -280.0:
				var d := absf(p.height(x, z) - p.height(x - 0.5, z)) / 0.5
				if d > slope: slope = d; at = x
				x -= 0.5
		for x in range(40, -281, -4):
			var w := p.source(x, 0)
			if names.is_empty() or names[-1] != w: names.append(w)
		print("      ", Planet.USES[u], ": ", " > ".join(names), ". Steepest %.0f° at x %.0f" % [rad_to_deg(atan(slope)), at]); say("no wall where the sources meet", slope < 1.2)
	p.set_use(Planet.Use.BEST); await until(p, 0, 0)
	# Neighbours of different sizes and the same size agree along their shared side.
	var worst := 0.0
	for k: Vector3i in p._tiles:
		var t: Planet.Tile = p._tiles[k]; var q: Planet.Tile = p._tiles.get(k + Vector3i(0, 1, 0))
		if t.ready and q and q.ready:
			for j in range(1, Planet.N - 1): worst = maxf(worst, absf(t.heights[j * Planet.N + Planet.N - 2] - q.heights[j * Planet.N + 1]))
	say("squares join without a gap (%.4f m)" % worst, worst < 0.001)
	print("      %d squares, %d kB read, %d failed" % [p._tiles.size(), p.mesa.read_bytes / 1000, p.mesa.failed])
	p.queue_free(); await process_frame; await process_frame
	print("FAILED %d" % bad if bad else "ALL OK"); quit(bad)
