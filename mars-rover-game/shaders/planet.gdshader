shader_type spatial;
render_mode diffuse_lambert;
// One square of ground, lifted to its heights. Its photo is a piece of the 6 m orbit photo, with a sharper one where there is one.
uniform sampler2D heights : filter_linear, repeat_disable;
uniform sampler2D photo : filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D sharp : filter_linear_mipmap_anisotropic, repeat_disable, hint_default_transparent;
uniform sampler2D patch_map : filter_linear, repeat_disable, hint_default_black;
uniform vec4 photo_at; uniform vec2 photo_size; uniform vec4 sharp_at;
uniform vec2 corner; uniform vec2 site; uniform bool dug = false;
uniform float size = 128.0; uniform float tone = 120.0;
const float N = 131.0, R = 3396190.0;
varying vec2 at;                                    // metres from the corner

vec2 extra(vec2 p) {
	if (!dug) return vec2(0.0);
	vec2 q = p / 128.0;
	if (q.x <= 0.0 || q.y <= 0.0 || q.x >= 1.0 || q.y >= 1.0) return vec2(0.0);
	return textureLod(patch_map, (q * 512.0 + 0.5) / 513.0, 0.0).rg;
}
float h(vec2 p) { return textureLod(heights, (p / size * 128.0 + 1.5) / N, 0.0).r; }
void vertex() {
	at = VERTEX.xz * size / 128.0;
	vec3 eye = MAIN_CAM_INV_VIEW_MATRIX[3].xyz;
	vec2 far = corner + at - eye.xz;
	// The mesh hangs an edge down to hide gaps. Mars is round, so land far away sinks behind the horizon.
	VERTEX = vec3(at.x, VERTEX.y * size / 128.0 * 2.0 + h(at) + extra(at).r - dot(far, far) / (2.0 * R), at.y);
	NORMAL = vec3(0.0, 1.0, 0.0);
}
// Smooth enlarging, so that the 6 m points of the photo don't show as squares.
float smooth_photo(vec2 p) {
	vec2 i = floor(p - 0.5) + 0.5, f = p - i, f2 = f * f, f3 = f2 * f;
	vec2 a = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, b = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, d = f3 / 6.0, c = 1.0 - a - b - d;
	vec2 g = a + b, k = c + d, s = i - 1.0 + b / g, t = i + 1.0 + d / k;
	return (textureLod(photo, s / photo_size, 0.0).r * g.x + textureLod(photo, vec2(t.x, s.y) / photo_size, 0.0).r * k.x) * g.y
		+ (textureLod(photo, vec2(s.x, t.y) / photo_size, 0.0).r * g.x + textureLod(photo, t / photo_size, 0.0).r * k.x) * k.y;
}
void fragment() {
	float d = size / 128.0;
	vec2 g = vec2(h(at - vec2(d, 0.0)) - h(at + vec2(d, 0.0)), h(at - vec2(0.0, d)) - h(at + vec2(0.0, d))) / (2.0 * d);
	vec2 e = extra(at);
	if (dug) { const float D = 0.25; g += vec2(extra(at - vec2(D, 0.0)).r - extra(at + vec2(D, 0.0)).r, extra(at - vec2(0.0, D)).r - extra(at + vec2(0.0, D)).r) / (2.0 * D); }
	NORMAL = normalize((VIEW_MATRIX * vec4(normalize(vec3(g.x, 1.0, g.y)), 0.0)).xyz);
	vec2 p = photo_at.xy + at * photo_at.zw, w = fwidth(p);
	float v = max(w.x, w.y) < 0.7 ? smooth_photo(p) : texture(photo, p / photo_size).r;
	v = v < 0.004 ? 1.0 : v * 255.0 / tone;
	vec2 q = sharp_at.xy + (corner + at) * sharp_at.zw;
	if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) { vec4 s = texture(sharp, q); v = mix(v, s.r * 255.0 / tone, s.a); }
	// The photos are black and white. One average ground colour, from pictures by the rovers, is put over them.
	ALBEDO = vec3(0.50, 0.285, 0.165) * clamp(v, 0.3, 2.0);
	ALBEDO *= mix(vec3(1.0), vec3(0.74, 0.68, 0.64), clamp(e.g, 0.0, 1.0));
	ROUGHNESS = 1.0; SPECULAR = 0.05;
}
