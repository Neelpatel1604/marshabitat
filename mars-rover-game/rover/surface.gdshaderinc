// The planner's rover surfaces. Set by the code that includes this: METRES DUSTY WEAR METAL ROUGH BUMP, and PATTERN HOLES LABEL LIT SEE.
uniform sampler2D pattern_map : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D bump_map : repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D grunge : repeat_enable, filter_linear_mipmap;
uniform float lamps = 0.0;      // 1 when the rover's lights are on
uniform float extra_dust = 0.0; // 0 clean, 1 after a storm
const vec3 DUST = vec3(0.50, 0.265, 0.165);

varying vec4 fx;
varying float upward;
varying vec3 spot;
varying vec2 side;

void vertex() {
	COLOR.rgb *= COLOR.rgb;
	fx = CUSTOM0; upward = NORMAL.y; spot = VERTEX; side = NORMAL.xz;
#ifdef LABEL
	VERTEX += NORMAL * 0.002;
#endif
}

void fragment() {
	float dusty = 0.0, worn = 0.0, rough = ROUGH;
	vec3 colour = COLOR.rgb;
#ifdef PATTERN
	vec4 pattern = texture(pattern_map, UV);
	colour *= pattern.rgb * 2.0;
#ifndef LIT
	vec2 m = UV * METRES;
	vec3 g1 = texture(grunge, m * 0.21).rgb, g2 = texture(grunge, m * 0.83 + 0.37).rgb;
	float run = mix(texture(grunge, spot.yz * 0.14).g, texture(grunge, spot.yx * 0.14 + 0.5).g, smoothstep(0.35, 0.65, side.y * side.y / max(dot(side, side), 1e-4)));
	colour *= 1.0 + (run - 0.5) * 0.36 * (1.0 - abs(upward)) + (g2.r - 0.5) * 0.16;
	worn = WEAR * smoothstep(0.98, 1.22, fx.b + (g2.b - 0.5) * 0.9 + (g1.r - 0.5) * 0.9);
	colour = mix(colour, vec3(0.42, 0.41, 0.40), worn);
	float a = clamp(fx.g + 0.34 * smoothstep(0.3, 0.95, upward) + extra_dust * 0.5, 0.0, 1.0) * DUSTY;
	dusty = clamp(a * smoothstep(0.62 - a * 0.75, 1.02 - a * 0.5, g1.r * 0.62 + g2.r * 0.38 + 0.16) * 1.15, 0.0, 0.94);
	colour = mix(colour, DUST * (0.72 + 0.5 * g2.r), dusty);
#endif
#ifdef BUMPY
	// The picture's own directions on the surface, worked out from the screen, so the meshes need no tangents.
	vec4 b = texture(bump_map, UV);
	rough *= b.b;
	vec3 n = normalize(NORMAL), q0 = dFdx(VERTEX), q1 = dFdy(VERTEX);
	vec2 s0 = dFdx(UV), s1 = dFdy(UV);
	float way = sign(dot(cross(q0, q1), n)) * (FRONT_FACING ? 1.0 : -1.0);
	vec3 p1 = cross(q1, n), p0 = cross(n, q0);
	vec3 t = (p1 * s0.x + p0 * s1.x) * way, u = (p1 * s0.y + p0 * s1.y) * way;
	float size = max(dot(t, t), dot(u, u));
	if (size > 0.0) {
		size = inversesqrt(size);
		vec2 tilt = (b.rg * 2.0 - 1.0) * vec2(BUMP, -BUMP) * (1.0 - 0.55 * dusty);
		NORMAL = normalize(t * size * tilt.x + u * size * tilt.y + n * sqrt(max(0.0, 1.0 - dot(tilt, tilt))));
	}
#endif
#endif
	METALLIC = mix(max(METAL, worn * 0.9), 0.0, dusty);
	ROUGHNESS = clamp(mix(mix(rough, 0.42, worn), 0.96, dusty), 0.05, 1.0);
	AO = mix(0.30, 1.0, smoothstep(0.0, 0.92, fx.r));
	AO_LIGHT_AFFECT = 0.4;
#ifdef LIT
	ALBEDO = vec3(0.02);
#ifdef PATTERN
	EMISSION = pattern.rgb * 0.8;
#else
	ALBEDO = COLOR.rgb * 0.6;
	EMISSION = COLOR.rgb * fx.g * 4.0 * mix(0.12, 2.5, lamps);
#endif
#else
	ALBEDO = colour;
	EMISSION = colour * vec3(1.0, 0.74, 0.48) * fx.a * fx.a * lamps * 1.3;
#endif
#ifdef HOLES
	ALPHA = pattern.a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
#endif
#ifdef LABEL
	ALPHA = pattern.a;
#endif
#ifdef SEE
	float edge = pow(1.0 - clamp(dot(normalize(NORMAL), VIEW), 0.0, 1.0), 4.0);
	ALPHA = clamp(SEE + edge * 0.5 + dusty * 0.6, 0.0, 1.0);
#endif
}
