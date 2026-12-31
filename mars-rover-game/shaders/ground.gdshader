shader_type spatial;
render_mode diffuse_lambert;
// The photographed ground, lifted to the measured heights.
uniform sampler2D heights : filter_linear_mipmap, repeat_disable, hint_default_black;
uniform sampler2D photo : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float size = 2048.0;
varying vec3 spot;
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += texelFetch(heights, ivec2(round(w.xz + size * 0.5)), 0).r;
	NORMAL = vec3(0.0, 1.0, 0.0);
	spot = vec3(w.x, VERTEX.y, w.z);
}
float h(vec2 p, float l) { return textureLod(heights, (p + size * 0.5 + 0.5) / (size + 1.0), l).r; }
void fragment() {
	float l = clamp(log2(length(VERTEX) / 250.0), 0.0, 4.0), d = exp2(l) * 0.75;
	vec3 n = normalize(vec3(h(spot.xz - vec2(d, 0.0), l) - h(spot.xz + vec2(d, 0.0), l), 2.0 * d, h(spot.xz - vec2(0.0, d), l) - h(spot.xz + vec2(0.0, d), l)));
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	ALBEDO = texture(photo, spot.xz / size + 0.5).rgb;
	ROUGHNESS = 1.0;
	SPECULAR = 0.05;
}
