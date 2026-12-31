shader_type spatial;
render_mode diffuse_lambert;
uniform sampler2D photo : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float size = 6144.0;
varying vec2 at;
void vertex() { at = VERTEX.xz / size + 0.5; }
void fragment() { ALBEDO = texture(photo, clamp(at, 0.002, 0.998)).rgb; ROUGHNESS = 1.0; SPECULAR = 0.05; }
