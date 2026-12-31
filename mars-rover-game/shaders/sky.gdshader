shader_type sky;
// Mars sky: dust makes it butterscotch by day, and lets blue light through close to a low sun.
uniform vec3 sun_dir = vec3(0.0, 1.0, 0.0);
uniform float disc = 0.00305;           // half of 0.35 degrees, in radians

void sky() {
	vec3 d = normalize(EYEDIR);
	float h = clamp(sun_dir.y, -0.3, 1.0);
	float day = smoothstep(-0.16, 0.30, h);
	float low = 1.0 - smoothstep(0.02, 0.42, h);
	float up = max(d.y, 0.0);
	vec3 zenith = mix(vec3(0.030, 0.026, 0.030), vec3(0.40, 0.205, 0.085), day);
	vec3 rim = mix(vec3(0.075, 0.058, 0.055), vec3(0.80, 0.475, 0.235), day);
	vec3 c = mix(rim, zenith, 1.0 - exp(-up * 3.2));
	float a = acos(clamp(dot(d, sun_dir), -1.0, 1.0));
	float shine = smoothstep(-0.14, 0.02, h);
	// Broad brightening round the sun: pale by day, blue when the sun is low.
	c += mix(vec3(0.34, 0.25, 0.17), vec3(0.20, 0.27, 0.36), low) * exp(-a * 4.2) * shine * mix(1.0, 0.75, low);
	c += mix(vec3(0.50, 0.42, 0.34), vec3(0.42, 0.62, 0.85), low) * exp(-a * 17.0) * shine;
	if (!AT_CUBEMAP_PASS) {
		float edge = 1.0 - smoothstep(disc * 0.92, disc * 1.08, a);
		c += mix(vec3(14.0, 12.5, 11.0), vec3(5.0, 6.0, 7.2), low) * edge * step(0.0, d.y + 0.004);
		float n = fract(sin(dot(floor(FRAGCOORD.xy), vec2(12.9898, 78.233))) * 43758.5453);
		c += (n - 0.5) * 0.004;                 // hides colour steps in the smooth sky
	}
	// Under the horizon: hazy ground, so far land melts into it.
	c = mix(c, rim * vec3(0.80, 0.74, 0.70), smoothstep(0.0, 0.25, -d.y));
	COLOR = max(c, vec3(0.0));
}
