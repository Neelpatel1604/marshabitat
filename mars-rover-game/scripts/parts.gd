class_name Parts extends RefCounted
## Reads a model that is split into moving parts. tools/parts.py writes the files.

var head := {}
var meshes := {}                # group name: ArrayMesh
var materials := {}             # surface name: ShaderMaterial

func _init(file: String) -> void:
	var raw := FileAccess.get_file_as_bytes(file)
	var at := 4 + raw.decode_u32(0)
	head = JSON.parse_string(raw.slice(4, at).get_string_from_utf8())
	for part: String in head.groups:
		var mesh := ArrayMesh.new()
		for piece: Array in head.groups[part]:
			var n := int(piece[1])
			var corners := int(piece[2])
			var a := []
			a.resize(Mesh.ARRAY_MAX)
			a[Mesh.ARRAY_VERTEX] = raw.slice(at, at + n * 12).to_vector3_array(); at += n * 12
			a[Mesh.ARRAY_NORMAL] = raw.slice(at, at + n * 12).to_vector3_array(); at += n * 12
			a[Mesh.ARRAY_TEX_UV] = raw.slice(at, at + n * 8).to_vector2_array(); at += n * 8
			a[Mesh.ARRAY_COLOR] = raw.slice(at, at + n * 16).to_color_array(); at += n * 16
			a[Mesh.ARRAY_CUSTOM0] = raw.slice(at, at + n * 4); at += n * 4
			a[Mesh.ARRAY_INDEX] = raw.slice(at, at + corners * 4).to_int32_array(); at += corners * 4
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGBA8_UNORM << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
			mesh.surface_set_material(mesh.get_surface_count() - 1, _surface(piece[0]))
		meshes[part] = mesh

func set_all(what: String, value: float) -> void:
	for m: ShaderMaterial in materials.values(): m.set_shader_parameter(what, value)

func _surface(kind: String) -> ShaderMaterial:
	if kind in materials:
		return materials[kind]
	var s: Dictionary = head.surfaces[kind]
	var modes := "blend_mix"
	var defs := "#define METRES %.4f\n#define DUSTY %.4f\n#define WEAR %.4f\n#define METAL %.4f\n#define ROUGH %.4f\n#define BUMP %.4f\n" % [s.metres, s.dust, s.wear, s.metal, s.rough, s.bump]
	if s.map: defs += "#define PATTERN\n"
	if s.map and s.bump > 0: defs += "#define BUMPY\n"
	if s.has("glow"): defs += "#define LIT\n"
	if s.has("holes"):
		defs += "#define HOLES\n"
		modes += ", cull_disabled"
	if s.has("label"):
		defs += "#define LABEL\n"
		modes += ", depth_draw_never"
	if s.has("see"):
		defs += "#define SEE %.4f\n" % s.see
		modes += ", depth_draw_never"
	var shader := Shader.new()
	shader.code = "shader_type spatial;\nrender_mode %s;\n%s#include \"res://rover/surface.gdshaderinc\"\n" % [modes, defs]
	var m := ShaderMaterial.new()
	m.shader = shader
	if s.map:
		m.set_shader_parameter("pattern_map", load("res://rover/surfaces/%s-c.webp" % s.map))
		if s.bump > 0:
			m.set_shader_parameter("bump_map", load("res://rover/surfaces/%s-n.webp" % s.map))
	m.set_shader_parameter("grunge", load("res://rover/surfaces/grunge.webp"))
	if s.has("label"):
		m.render_priority = 1
	materials[kind] = m
	return m
