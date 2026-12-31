shader_type spatial;
render_mode diffuse_lambert;
// The photographed ground, lifted to the measured heights.
uniform sampler2D heights : filter_linear_mipmap, repeat_disable, hint_default_black;
uniform sampler2D photo : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float size = 2048.0;
uniform sampler2D patch_map : filter_linear, repeat_disable, hint_default_black;
uniform vec2 site;
varying vec3 spot;
// The work area: height added by digging, and how fresh the soil is.
vec2 extra(vec2 p) {
	vec2 q = (p - site) / 128.0;
	if (q.x <= 0.0 || q.y <= 0.0 || q.x >= 1.0 || q.y >= 1.0) return vec2(0.0);
	return textureLod(patch_map, (q * 512.0 + 0.5) / 513.0, 0.0).rg;
}
float h(vec2 p, float l) { return textureLod(heights, (p + size * 0.5 + 0.5) / (size + 1.0), l).r; }
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += h(w.xz, 0.0) + extra(w.xz).r;
	NORMAL = vec3(0.0, 1.0, 0.0);
	spot = vec3(w.x, VERTEX.y, w.z);
}
void fragment() {
	float l = clamp(log2(length(VERTEX) / 250.0), 0.0, 4.0), d = exp2(l) * 0.75;
	vec3 n = normalize(vec3(h(spot.xz - vec2(d, 0.0), l) - h(spot.xz + vec2(d, 0.0), l), 2.0 * d, h(spot.xz - vec2(0.0, d), l) - h(spot.xz + vec2(0.0, d), l)));
	vec2 e = extra(spot.xz);
	const float D = 0.25;
	n = normalize(vec3(n.x / n.y + (extra(spot.xz - vec2(D, 0.0)).r - extra(spot.xz + vec2(D, 0.0)).r) / (2.0 * D), 1.0, n.z / n.y + (extra(spot.xz - vec2(0.0, D)).r - extra(spot.xz + vec2(0.0, D)).r) / (2.0 * D)));
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	ALBEDO = texture(photo, spot.xz / size + 0.5).rgb;
	ALBEDO *= mix(vec3(1.0), vec3(0.74, 0.68, 0.64), clamp(e.g, 0.0, 1.0));       // fresh soil is darker
	ROUGHNESS = 1.0;
	SPECULAR = 0.05;
}
