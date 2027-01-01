class_name MarsSky extends Node3D
## Sky, haze and sunlight. Colours are matched by eye to rover pictures, not measured.

var sun := DirectionalLight3D.new()
var environment := Environment.new()
var _mat := ShaderMaterial.new()

func _init() -> void:
	_mat.shader = preload("res://shaders/sky.gdshader")
	var sky := Sky.new()
	sky.sky_material = _mat
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	var e := environment
	e.background_mode = Environment.BG_SKY
	e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_AGX
	e.tonemap_exposure = 1.25
	e.fog_enabled = true
	e.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	e.fog_density = 0.0006                  # about 85 % haze at 3 km
	e.fog_aerial_perspective = 0.85         # haze takes the colour of the sky behind it
	e.fog_sky_affect = 0.0
	e.fog_sun_scatter = 0.05
	e.glow_enabled = true
	e.glow_intensity = 0.35
	e.glow_bloom = 0.0
	e.glow_hdr_threshold = 1.6
	var w := WorldEnvironment.new()
	w.environment = e
	add_child(w)
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_max_distance = 300.0
	sun.directional_shadow_split_1 = 0.04
	sun.directional_shadow_split_2 = 0.12
	sun.directional_shadow_split_3 = 0.36
	sun.directional_shadow_blend_splits = true
	sun.directional_shadow_fade_start = 0.85
	sun.directional_shadow_pancake_size = 60.0
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.2
	sun.shadow_blur = 1.0
	add_child(sun)
	set_sun(35.0, 235.0)

## Height above the horizon, and compass direction the sun stands in (0 north, 90 east).
func set_sun(elevation_deg: float, azimuth_deg: float) -> void:
	var el := deg_to_rad(elevation_deg)
	var az := deg_to_rad(azimuth_deg)
	var to := Vector3(sin(az) * cos(el), sin(el), -cos(az) * cos(el))
	sun.transform.basis = Basis.looking_at(-to, Vector3.UP if absf(to.y) < 0.99 else Vector3.RIGHT)
	_mat.set_shader_parameter("sun_dir", to)
	# Dust dims a low sun: the light takes a longer way through the air.
	var path := 1.0 / maxf(sin(maxf(el, 0.0)), 0.06)
	var through := exp(-0.16 * (path - 1.0))
	sun.light_energy = 2.3 * through * smoothstep(-0.6, 1.5, elevation_deg)
	sun.visible = sun.light_energy > 0.002
	sun.light_color = Color(1.0, 0.90, 0.78).lerp(Color(0.92, 0.88, 0.90), smoothstep(14.0, 1.0, elevation_deg))
	var day := smoothstep(-9.0, 18.0, elevation_deg)
	environment.ambient_light_energy = lerpf(0.55, 0.9, day)
	environment.fog_light_color = Color(0.10, 0.08, 0.075).lerp(Color(0.80, 0.48, 0.24), day)
	environment.fog_light_energy = 1.0

## Thinner haze for places where far land is drawn: about what is measured on a clear day, half the light lost in 13 km.
func clear_air() -> void: environment.fog_density = 0.00005
