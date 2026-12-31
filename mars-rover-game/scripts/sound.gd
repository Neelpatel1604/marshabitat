class_name RoverSound extends Node3D
## Motor whine and wheel rumble, made from sums of tones and noise when the game starts.
## Mars air is thin and carries high tones badly, so outside is quiet and dull.

const RATE := 22050
var _whine := AudioStreamPlayer.new()
var _gear := AudioStreamPlayer.new()
var _rumble := AudioStreamPlayer.new()
var _hum := AudioStreamPlayer.new()
var _filter := AudioEffectLowPassFilter.new()
var _motor := 0.0
var _rpm := 0.0
var _rough := 0.0
var _inside := false
var _in := 0.0

func _ready() -> void:
	var bus := AudioServer.get_bus_index("Rover")
	if bus < 0:
		AudioServer.add_bus()
		bus = AudioServer.bus_count - 1
		AudioServer.set_bus_name(bus, "Rover")
	else:
		while AudioServer.get_bus_effect_count(bus) > 0:
			AudioServer.remove_bus_effect(bus, 0)
	_filter.cutoff_hz = 600.0
	AudioServer.add_bus_effect(bus, _filter)
	_whine.stream = _tones([[220, 1.0], [440, 0.35], [660, 0.22], [1320, 0.10], [223, 0.4]])
	_gear.stream = _tones([[95, 1.0], [190, 0.5], [287, 0.35], [380, 0.2]])
	_hum.stream = _tones([[55, 1.0], [110, 0.4], [166, 0.2]])
	_rumble.stream = _noise()
	for p: AudioStreamPlayer in [_whine, _gear, _hum, _rumble]:
		p.bus = "Rover"
		p.volume_db = -80.0
		add_child(p)
		p.play()

## motor and rumble run from 0 to 1. rpm is the speed of the wheels.
func set_state(motor: float, rpm: float, rumble: float, inside: bool) -> void:
	_motor = clampf(motor, 0.0, 1.0)
	_rpm = absf(rpm)
	_rough = clampf(rumble, 0.0, 1.0)
	_inside = inside

func _process(delta: float) -> void:
	var k := 1.0 - exp(-delta * 7.0)
	_in = lerpf(_in, 1.0 if _inside else 0.0, 1.0 - exp(-delta * 12.0))
	_filter.cutoff_hz = lerpf(480.0, 3200.0, _in)
	var turn := clampf(_rpm / 48.0, 0.0, 1.3)       # 48 turns a minute is about top speed
	var gain := lerpf(0.30, 1.0, _in)
	var moving := smoothstep(0.0, 0.06, turn)
	_mix(_whine, moving * (0.05 + 0.16 * _motor) * gain, 0.45 + turn * 1.5, k)
	_mix(_gear, moving * (0.07 + 0.15 * _motor) * gain, 0.5 + turn * 0.9, k)
	_mix(_rumble, _rough * moving * 0.55 * gain, 0.65 + turn * 0.5, k)
	_mix(_hum, lerpf(0.02, 0.07, _in), 1.0, k)

func _mix(p: AudioStreamPlayer, volume: float, pitch: float, k: float) -> void:
	p.volume_db = linear_to_db(maxf(lerpf(db_to_linear(p.volume_db), volume, k), 0.0001))
	p.pitch_scale = maxf(lerpf(p.pitch_scale, pitch, k), 0.05)

func _loop(v: PackedFloat32Array) -> AudioStreamWAV:
	var top := 0.001
	for x in v:
		top = maxf(top, absf(x))
	var b := PackedByteArray()
	b.resize(v.size() * 2)
	for i in v.size():
		b.encode_s16(i * 2, int(v[i] / top * 30000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.data = b
	w.loop_mode = AudioStreamWAV.LOOP_FORWARD
	w.loop_end = v.size()
	return w

## One second of whole-number tones, so the end meets the start.
func _tones(list: Array) -> AudioStreamWAV:
	var v := PackedFloat32Array()
	v.resize(RATE)
	for i in RATE:
		var x := 0.0
		for t: Array in list:
			x += sin(TAU * t[0] * i / RATE) * t[1]
		v[i] = x
	return _loop(v)

## Three seconds of low noise with uneven strength. The ends are blended so that the loop has no click.
func _noise() -> AudioStreamWAV:
	var n := RATE * 3
	var fade := RATE / 4
	var r := RandomNumberGenerator.new()
	r.seed = 7
	var raw := PackedFloat32Array()
	raw.resize(n + fade)
	var a := 0.0
	var b := 0.0
	var slow := 0.0
	for i in n + fade:
		var w := r.randf_range(-1, 1)
		a += (w - a) * 0.045
		b += (a - b) * 0.05
		slow += (r.randf_range(-1, 1) - slow) * 0.0012
		raw[i] = (a * 0.35 + b) * (1.0 + clampf(slow * 25.0, -0.6, 0.9))
	var v := raw.slice(0, n)
	for i in fade:
		var t := float(i) / fade
		v[i] = raw[i] * sqrt(t) + raw[n + i] * sqrt(1.0 - t)
	return _loop(v)
