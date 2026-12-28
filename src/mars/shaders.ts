import { hillShade } from './hills'

/** Shared dust haze. Distances are metres from the camera, c is the planet centre. */
const haze = /* glsl */ `
  ${hillShade}
  const float R = 3396190.0;
  const float H = 11100.0;
  const float BETA = 1.5e-5;
  // Sky colours measured from rover pictures: a clear day from Perseverance's natural colour view
  // (PIA25830), the change in a storm from Curiosity (PIA22520), and sunset from Curiosity (PIA19400).
  const vec3 DUST = vec3(0.62, 0.385, 0.215);
  const vec3 STORM = vec3(0.62, 0.31, 0.150);
  uniform vec3 uCentre;
  uniform vec3 uSun;
  // For a chosen time of day: uReal is 1, and the others compare with the usual look.
  uniform float uReal, uDust, uBeam, uGlow;
  float density(vec3 p) { return exp(-max(length(p - uCentre) - R, -9000.0) / H); }
  /** Dust between two heights along a straight path, exact for a flat layer. */
  float pathDust(float h0, float h1, float dist) {
    float d = h1 - h0;
    float e0 = exp(-max(h0, -9000.0) / H), e1 = exp(-max(h1, -9000.0) / H);
    return BETA * uDust * dist * (abs(d) < 50.0 ? 0.5 * (e0 + e1) : H * (e0 - e1) / d);
  }
  /** Colour of dusty air in one direction. It turns blue round a low sun, as fine dust sends blue light forward. */
  vec3 air(vec3 dir) {
    float storm = smoothstep(2.5, 5.0, uDust) * uReal;
    float low = 1.0 - smoothstep(0.03, 0.30, dot(normalize(-uCentre), uSun));
    low *= uReal * (1.0 - storm) * exp(-max(length(uCentre) - R, 0.0) / 30000.0);
    float off = degrees(acos(clamp(dot(dir, uSun), -1.0, 1.0)));
    vec3 blue = mix(vec3(0.39, 0.43, 0.51), vec3(0.38, 0.53, 0.73), exp(-off * off / 40.0));
    return mix(mix(DUST, STORM, storm), blue, low * exp(-off / 30.0));
  }
  float daylight(vec3 p) { return smoothstep(-0.12, 0.35, dot(normalize(p - uCentre), uSun)); }
  /** Direct sun fades near the horizon, and behind hills. In the usual look the sun is never low, so nothing changes. */
  float horizon(vec3 p) {
    float x = dot(normalize(p - uCentre), uSun);
    return mix(1.0, smoothstep(-0.01, 0.1, x) * mix(0.4, 1.0, smoothstep(0.0, 0.4, x)), uReal) * hills(p);
  }
  /** All light on the ground: sun, sky, and a faint night glow so that the ground can still be made out. */
  vec3 shine(float sun, float day) {
    return sun * uBeam * vec3(1.95, 1.80, 1.62) + day * uGlow * vec3(0.30, 0.23, 0.19) + 0.006 + uReal * (1.0 - day) * vec3(0.055, 0.060, 0.080);
  }
`

/** Shadows of placed objects, as rounded bars. */
const shadows = /* glsl */ `
  uniform int uBars;
  uniform vec3 uBarA[24], uBarB[24];
  uniform float uBarR[24];
  // The shadow picture of objects near the camera, seen from the sun.
  uniform highp sampler2DShadow uShade;
  uniform mat4 uShadeM;
  uniform float uShadeOn;
  // Lamps on buildings at night: place and reach. A reach below zero is a pink grow light.
  uniform int uLamps;
  uniform vec4 uLamp[16];
  uniform float uNight;
  vec3 lamps(vec3 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 16; i++) {
      if (i >= uLamps) break;
      float f = max(0.0, 1.0 - length(p - uLamp[i].xyz) / abs(uLamp[i].w));
      sum += f * f * (uLamp[i].w < 0.0 ? vec3(1.0, 0.42, 0.62) : vec3(1.0, 0.70, 0.42));
    }
    return min(sum, vec3(1.0)) * uNight * 1.5;
  }
  /** How much direct sun reaches p past the placed objects. */
  float sunlit(vec3 p) {
    float light = 1.0;
    for (int i = 0; i < 24; i++) {
      if (i >= uBars) break;
      vec3 d = uBarB[i] - uBarA[i], r = p - uBarA[i];
      float e = dot(d, d), b = dot(uSun, d), f = dot(d, r), c = dot(uSun, r);
      float k = e - b * b;
      float s = max(k > 1e-4 * e ? (b * f - c * e) / k : 0.0, 0.0);
      float u = clamp((b * s + f) / e, 0.0, 1.0);
      s = max(dot(uBarA[i] + d * u - p, uSun), 0.0);
      float gap = length(p + uSun * s - uBarA[i] - d * u);
      light = min(light, smoothstep(uBarR[i] - 0.2 - s * 0.006, uBarR[i] + 0.2 + s * 0.006, gap));
    }
    vec3 q = (uShadeM * vec4(p, 1.0)).xyz;
    if (uShadeOn > 0.0 && q.z < 1.0 && all(greaterThan(q.xy, vec2(0.004))) && all(lessThan(q.xy, vec2(0.996)))) {
      vec2 t = 1.0 / vec2(textureSize(uShade, 0));
      q.z -= 0.0004;
      light = min(light, (texture(uShade, q) * 2.0 + texture(uShade, q + vec3(t.x, t.y * 0.4, 0.0)) + texture(uShade, q + vec3(-t.x * 0.4, t.y, 0.0))
        + texture(uShade, q - vec3(t.x, t.y * 0.4, 0.0)) + texture(uShade, q - vec3(-t.x * 0.4, t.y, 0.0))) / 6.0);
    }
    return light;
  }
`

/** Made-up detail for somebody who walks: sand ripples, small bumps and grains. Off unless uMade is 1. */
const made = /* glsl */ `
  uniform float uMade;
  uniform vec3 uMadeE, uMadeN;
  uniform vec2 uMadeO;
  float dice(vec2 c) {
    uvec2 q = uvec2(ivec2(c)) * uvec2(1597334673u, 3812015801u);
    uint n = (q.x ^ q.y) * 1597334673u;
    return float(n ^ (n >> 16)) * (1.0 / 4294967295.0);
  }
  float grainy(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y);
  }
  /** Height in metres. Whatever is smaller than a pixel is left out. */
  float bumps(vec2 p, float px) {
    float h = 0.0, big = grainy(p * 0.21);
    h += (grainy(p * 0.9 + 7.0) - 0.5) * 0.10 * (1.0 - smoothstep(0.25, 1.0, px));
    h += (grainy(p * 2.7) - 0.5) * 0.026 * (1.0 - smoothstep(0.09, 0.35, px));
    // Ripples blown by the wind, in patches.
    vec2 w = p + vec2(grainy(p * 0.6), grainy(p * 0.6 + 31.0)) * 1.1;
    float r = abs(fract(dot(w, vec2(0.86, 0.51)) * 3.1) * 2.0 - 1.0);
    h += r * r * 0.020 * smoothstep(0.42, 0.68, big) * (1.0 - smoothstep(0.03, 0.12, px));
    h += (grainy(p * 9.0) - 0.5) * 0.006 * (1.0 - smoothstep(0.03, 0.11, px));
    h += (grainy(p * 31.0) - 0.5) * 0.0028 * (1.0 - smoothstep(0.009, 0.032, px));
    h += (grainy(p * 90.0) - 0.5) * 0.0018 * (1.0 - smoothstep(0.003, 0.011, px));
    return h;
  }
`

export const tileVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() {
    vUv = uv; vN = normal;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`

export const tileFragment = /* glsl */ `
  ${haze}
  ${shadows}
  ${made}
  uniform sampler2D uColor, uGray, uDetail;
  uniform vec3 uColorUv, uGrayUv, uDetailUv;
  uniform float uFade, uGrayMix, uDetailMix, uGrayMean, uDetailMean, uGrayFade, uBroad;
  // Things placed on the ground: rounded bars that cast shadows, and distance rings.
  uniform int uRings;
  uniform vec4 uRing[32];
  // Signs of buried ice, as sharp squares: which depth to show (0 to 2), or -1 for none.
  uniform sampler2D uIce;
  uniform int uIceDepth;
  vec3 iceTint(vec3 lit, vec3 up, float day) {
    float lat = degrees(asin(clamp(up.y, -1.0, 1.0))), lon = degrees(atan(-up.z, up.x));
    if (abs(lat) >= 60.0) return lit;
    vec4 t = texture2D(uIce, vec2((lon + 180.0) / 360.0, (60.0 - lat) / 120.0));
    float raw = uIceDepth == 0 ? t.r : uIceDepth == 1 ? t.g : t.b;
    if (raw < 0.002) return lit;
    float v = (raw * 255.0 - 101.0) / 100.0;
    vec3 tint = v > 0.0 ? mix(vec3(0.62, 0.66, 0.68), vec3(0.01, 0.20, 0.85), smoothstep(0.05, 0.75, v))
                        : mix(vec3(0.62, 0.66, 0.68), vec3(0.60, 0.13, 0.02), smoothstep(0.05, 0.5, -v));
    float shade = clamp(dot(lit, vec3(0.3, 0.6, 0.1)) * 4.2, 0.0, 1.6);
    return mix(lit, tint * shade, 0.72 * smoothstep(0.0, 0.3, day));
  }
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  vec2 at(vec3 t) { return vUv * t.x + t.yz; }
  /** Red and green of a photo. When it is enlarged past its own dots, curved steps between them replace straight ones. */
  vec3 smoothly(sampler2D map, vec2 uv, float zoom) {
    vec3 plain = texture2D(map, uv).rgb;
    if (zoom > 0.75) return plain;
    vec2 size = vec2(textureSize(map, 0)), p = uv * size - 0.5, f = fract(p), i = floor(p) + 0.5;
    // Catmull-Rom weights, read as 3 by 3 blends.
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w12 = w1 + w2, a = (i - 1.0) / size, b = (i + w2 / w12) / size, c = (i + 2.0) / size;
    vec3 sum = (textureLod(map, vec2(a.x, b.y), 0.0).rgb * w0.x + textureLod(map, b, 0.0).rgb * w12.x + textureLod(map, vec2(c.x, b.y), 0.0).rgb * w3.x) * w12.y
      + textureLod(map, vec2(b.x, a.y), 0.0).rgb * w12.x * w0.y + textureLod(map, vec2(b.x, c.y), 0.0).rgb * w12.x * w3.y;
    // The corners are left out, as they weigh next to nothing.
    sum /= w12.x * w12.y + (w0.x + w3.x) * w12.y + w12.x * (w0.y + w3.y);
    return mix(max(sum, 0.0), plain, smoothstep(0.5, 0.75, zoom));
  }
  /** Photo dots per screen pixel, across the direction in which there are fewest. */
  float dots(vec2 uv, vec2 size) { vec2 x = dFdx(uv) * size, y = dFdy(uv) * size; return sqrt(min(dot(x, x), dot(y, y))); }
  void main() {
    float dist = length(vP);
    // Photos fade in with distance, so there is no line where they begin.
    float photo = 1.0 - smoothstep(uFade * 0.75, uFade, dist);
    vec3 albedo = texture2D(uColor, at(uColorUv)).rgb;
    vec2 gq = at(uGrayUv), q = at(uDetailUv), gs = vec2(textureSize(uGray, 0)), ds = vec2(textureSize(uDetail, 0));
    float gz = dots(gq, gs), dz = dots(q, ds);
    vec2 gf = smoothly(uGray, gq, gz).rg;
    float g = gf.r;
    // The same photo a little blurred and very blurred, to bring out edges (a mild unsharp mask).
    float glod = max(log2(max(gz, 1e-3)), 0.0), soft = textureLod(uGray, gq, glod + 1.3).r, wide = textureLod(uGray, gq, max(glod + 2.0, 4.0)).r;
    // Black means no photo, unless the ground around it has one: then it is a deep shadow. Keep the planet map where there is none.
    float real = smoothstep(0.02, 0.10, g), have = max(real, smoothstep(0.30, 0.36, wide)) * mix(1.0, gf.g, uGrayFade) * uGrayMix;
    float tone = (g + (clamp(g - soft, -0.12, 0.12) * 0.55 + clamp(g - wide, -0.2, 0.2) * 0.35) * smoothstep(0.35, 0.42, wide)) / uGrayMean;
    vec2 px = 3.0 / ds;
    vec3 rgb = smoothly(uDetail, q, dz).rgb;
    float d = dot(rgb, vec3(0.3, 0.6, 0.1));
    // Black means no photo here. Stay a few pixels clear of that edge.
    float edge = min(min(texture2D(uDetail, q + px).r, texture2D(uDetail, q - px).r),
                     min(texture2D(uDetail, q + vec2(px.x, -px.y)).r, texture2D(uDetail, q + vec2(-px.x, px.y)).r));
    float fine = smoothstep(0.10, 0.15, min(d, edge)) * uDetailMix;
    float dlod = max(log2(max(dz, 1e-3)), 0.0);
    tone = mix(tone, (d + clamp(d - textureLod(uDetail, q, dlod + 1.3).r, -0.12, 0.12) * 0.45 * step(0.12, edge)) / uDetailMean, fine);
    photo *= max(have, fine);
    // Up close the photos supply light and dark, and the planet map only supplies some hue.
    // The source map is pale, so its contrast and colour are strengthened a little.
    vec3 grey = vec3(0.3, 0.6, 0.1);
    float close = 1.0 - smoothstep(uFade * 0.5, uFade * 6.0, dist);
    float lum = max(dot(albedo, grey), 0.02);
    // The planet map's colour is much coarser than its light and dark, so under sharp photos only its broad colour is used.
    vec3 broad = textureLod(uColor, at(uColorUv), uBroad).rgb;
    float wideLum = max(dot(broad, grey), 0.05), broadly = max(photo, close);
    vec3 hue = max(mix(vec3(1.0), mix(albedo / lum, broad / wideLum, broadly), mix(1.32, 1.1, broadly)), 0.0);
    hue = mix(hue, vec3(1.63, 0.80, 0.45), close * 0.72);
    // Where the sharp photo has colour, it says how the ground differs from its surroundings. Grey photos change nothing.
    hue *= mix(vec3(1.0), clamp(rgb / max(d, 0.05), 0.5, 1.6), fine);
    float far = 0.80 * lum * pow(lum / 0.34, mix(0.75, 0.95, close));
    // Holes in the photos are filled from the planet map, which was lit from another side. Its glare and overall
    // brightness are evened out there so that they fit the photos around them, except on the white polar caps.
    far = mix(far, 0.19 * (1.0 + 2.5 * clamp(lum - wideLum, -0.08, 0.08)), close * (1.0 - smoothstep(0.42, 0.55, wideLum) * smoothstep(0.85, 0.93, abs(normalize(vP - uCentre).y))));
    float near = 0.19 * pow(clamp(tone, 0.2, 2.4), 1.35);
    albedo = hue * mix(far, near, photo);
    vec3 n = normalize(vN);
    float day = daylight(vP);
    vec3 px3 = max(abs(dFdx(vP)), abs(dFdy(vP)));
    if (uMade > 0.5 && dist < 160.0) {
      float px = max(length(px3), 0.0005), e = max(px * 0.7, 0.002), k = 1.0 - smoothstep(60.0, 160.0, dist);
      vec2 p = vec2(dot(vP, uMadeE), dot(vP, uMadeN)) + uMadeO;
      float h = bumps(p, px);
      vec2 g = vec2(bumps(p + vec2(e, 0.0), px) - h, bumps(p + vec2(0.0, e), px) - h) / e;
      n = normalize(n - (uMadeE * g.x + uMadeN * g.y) * k);
      float a1 = 1.0 - smoothstep(0.003, 0.010, px), a2 = 1.0 - smoothstep(0.010, 0.030, px), fine = (grainy(p * 230.0) - 0.5) * 1.5 * a1 + (grainy(p * 75.0) - 0.5) * 0.6 * a2;
      // Grit: a few dark and light specks.
      float speck = grainy(p * 120.0 + 9.0); fine += (smoothstep(0.80, 0.92, speck) * -0.9 + smoothstep(0.20, 0.08, speck) * 0.5) * a1;
      albedo *= 1.0 + k * (fine * 0.34 + clamp(h * 5.0, -0.3, 0.3) + (grainy(p * 5.0) - 0.5) * 0.12 * (1.0 - smoothstep(0.05, 0.2, px)));
    }
    float sun = max(dot(n, uSun), 0.0) * (uBars > 0 || uShadeOn > 0.0 ? sunlit(vP) : 1.0) * horizon(vP);
    vec3 lit = albedo * (shine(sun, day) + (uLamps > 0 ? lamps(vP) : vec3(0.0)));
    if (uIceDepth >= 0) lit = iceTint(lit, normalize(vP - uCentre), day);
    float f = 1.0 - exp(-pathDust(length(uCentre) - R, length(vP - uCentre) - R, dist));
    lit = mix(lit, air(normalize(vP)) * day, f * 0.86);
    // Pixel size has to be read outside the loop.
    vec3 stepX = dFdx(vP), stepY = dFdy(vP);
    // Circles that overlap share one outline.
    float off = 1e9;
    vec3 out1 = vec3(0.0);
    for (int i = 0; i < 32; i++) {
      if (i >= uRings) break;
      vec3 from = vP - uRing[i].xyz;
      float d = length(from) - uRing[i].w;
      if (d < off) { off = d; out1 = normalize(from); }
    }
    if (uRings > 0) {
      float w = max((abs(dot(stepX, out1)) + abs(dot(stepY, out1))) * 1.3, 0.5);
      lit = mix(lit, vec3(0.12, 0.58, 1.0), 0.95 * (1.0 - smoothstep(w, w * 2.0, abs(off))));
    }
    gl_FragColor = vec4(lit, 1.0);
    #include <colorspace_fragment>
  }
`

export const skyVertex = /* glsl */ `
  varying vec3 vD;
  void main() {
    vD = position;
    vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`

export const skyFragment = /* glsl */ `
  ${haze}
  varying vec3 vD;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  void main() {
    vec3 dir = normalize(vD);
    float top = R + 90000.0;
    float b = dot(-uCentre, dir);
    float r2 = dot(uCentre, uCentre);
    float q = b * b - r2 + top * top;
    float tau = 0.0, day = 0.0;
    if (q > 0.0) {
      float s = sqrt(q), t0 = max(-b - s, 0.0), t1 = -b + s;
      if (t1 > 0.0) {
        float g = b * b - r2 + (R - 4000.0) * (R - 4000.0);
        if (g > 0.0 && -b - sqrt(g) > 0.0) t1 = min(t1, -b - sqrt(g));
        float prev = t0;
        for (int i = 1; i <= 14; i++) {
          float k = float(i) / 14.0;
          float t = t0 + (t1 - t0) * k * k;
          vec3 p = dir * 0.5 * (t + prev);
          float o = density(p) * (t - prev) * BETA * uDust;
          tau += o; day += o * daylight(p);
          prev = t;
        }
      }
    }
    float a = 1.0 - exp(-tau);
    day /= max(tau, 1e-6);
    float c = max(dot(dir, uSun), 0.0);
    vec3 col = air(dir) * day * a * (0.9 + 0.35 * exp(-tau * 0.25));
    col += vec3(0.50, 0.62, 0.78) * pow(c, 40.0) * 0.45 * a * day;
    col += vec3(1.0, 0.96, 0.9) * smoothstep(0.99996, 0.99999, c) * exp(-tau * 0.4) * 3.0;
    vec3 cell = floor(dir * 260.0);
    float star = step(0.9982, hash(cell)) * smoothstep(0.30, 0.05, length(fract(dir * 260.0) - 0.5));
    col += star * 0.7 * (1.0 - a) * (1.0 - a);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

/** Made-up rocks. ground is the way up at the rock, and a number between 0 and 1 for its colour. */
export const rockVertex = /* glsl */ `
  attribute vec4 ground;
  varying vec3 vN, vP, vAt; varying float vLow, vTone;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 mid = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vP = w.xyz; vAt = position * 2.0 + ground.w * 40.0; vTone = ground.w; vLow = position.y;
    // Undo the stretching of each side, so that light falls right.
    mat3 m = mat3(instanceMatrix);
    vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`

export const rockFragment = /* glsl */ `
  ${haze}
  ${shadows}
  ${made}
  varying vec3 vN, vP, vAt; varying float vLow, vTone;
  void main() {
    vec3 n = normalize(vN);
    float day = daylight(vP), rough = grainy(vAt.xz * 5.0 + vAt.y * 3.0) * 0.6 + grainy(vAt.xy * 13.0 + vAt.z * 7.0) * 0.4;
    // Dust settles on top, and darker rock shows on the sides.
    float top = smoothstep(0.35, 0.95, dot(n, normalize(vP - uCentre)));
    vec3 albedo = mix(mix(vec3(0.150, 0.088, 0.066), vec3(0.235, 0.120, 0.080), vTone), vec3(0.310, 0.150, 0.092), top * 0.65) * (0.72 + 0.56 * rough);
    albedo *= 0.55 + 0.45 * smoothstep(-0.35, 0.25, vLow);
    float sun = max(dot(n, uSun), 0.0) * (uBars > 0 || uShadeOn > 0.0 ? sunlit(vP) : 1.0) * horizon(vP);
    vec3 lit = albedo * (shine(sun, day) + (uLamps > 0 ? lamps(vP) : vec3(0.0)));
    float f = 1.0 - exp(-pathDust(length(uCentre) - R, length(vP - uCentre) - R, length(vP)));
    gl_FragColor = vec4(mix(lit, air(normalize(vP)) * day, f * 0.86), 1.0);
    #include <colorspace_fragment>
  }
`

/** The shadow of a made-up rock: the rock pressed flat onto the ground, away from the sun. */
export const shadeVertex = /* glsl */ `
  ${haze}
  attribute vec4 ground;
  varying float vDark;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 foot = (modelMatrix * instanceMatrix * vec4(0.0, -0.25, 0.0, 1.0)).xyz;
    float high = max(dot(w.xyz - foot, ground.xyz), 0.0), low = dot(uSun, ground.xyz);
    vec3 flatly = w.xyz - ground.xyz * dot(w.xyz - foot, ground.xyz) + (ground.xyz - uSun / max(low, 0.12)) * high;
    vDark = 0.62 * smoothstep(0.0, 0.12, low) * daylight(foot) * horizon(foot);
    gl_Position = projectionMatrix * viewMatrix * vec4(flatly + ground.xyz * (0.002 + 0.0006 * length(foot)), 1.0);
  }
`
/** Soft dark ground right round a made-up rock, where less of the sky is seen. The disc is 1 wide each way. */
export const touchVertex = /* glsl */ `
  ${haze}
  attribute vec4 ground;
  varying vec2 vIn; varying float vDark;
  void main() {
    vec3 foot = (modelMatrix * instanceMatrix * vec4(0.0, -0.25, 0.0, 1.0)).xyz, a = mat3(instanceMatrix) * vec3(position.x, 0.0, position.z) * 1.9;
    vIn = position.xz;
    vDark = 0.55 * (0.25 + 0.75 * daylight(foot));
    gl_Position = projectionMatrix * viewMatrix * vec4(foot + a + ground.xyz * (0.001 + 0.0004 * length(foot)), 1.0);
  }
`
export const touchFragment = /* glsl */ `
  varying vec2 vIn; varying float vDark;
  void main() { float r = 1.0 - smoothstep(0.35, 1.0, length(vIn)); gl_FragColor = vec4(0.03, 0.013, 0.008, vDark * r * r); }
`
export const shadeFragment = /* glsl */ `
  varying float vDark;
  void main() { gl_FragColor = vec4(0.03, 0.013, 0.008, vDark); }
`

/** Packed soil roads. vRoad is metres across from the middle, then metres along. */
export const roadVertex = /* glsl */ `
  attribute vec2 road;
  varying vec2 vRoad; varying vec3 vN; varying vec3 vP;
  void main() {
    vRoad = road; vN = normal;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
    // Counts as slightly nearer when deciding what is in front, so coarse ground far away can't cover it.
    vec4 near = projectionMatrix * viewMatrix * vec4(w.xyz * 0.996, 1.0);
    gl_Position.z = near.z / near.w * gl_Position.w;
  }
`

export const roadFragment = /* glsl */ `
  ${haze}
  ${shadows}
  varying vec2 vRoad; varying vec3 vN; varying vec3 vP;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float dist = length(vP), px = max(length(dFdx(vRoad)), length(dFdy(vRoad)));
    float x = vRoad.x, y = vRoad.y, a = abs(x);
    // Fine marks fade out once they are smaller than a pixel.
    float fine = 1.0 - smoothstep(0.03, 0.12, px), mid = 1.0 - smoothstep(0.25, 1.0, px);
    float grain = (noise(vRoad * 26.0) - 0.5) * fine + (noise(vRoad * 7.0) - 0.5) * 0.7 * mid;
    float patches = noise(vec2(x * 0.5, y * 0.12)) - 0.5;
    // Two lanes with two wheel tracks each, wandering a little.
    float wander = (noise(vec2(y * 0.035, sign(x) * 7.0)) - 0.5) * 0.5;
    float lane = abs(a + wander * sign(x) - 2.0);
    float track = 1.0 - smoothstep(0.26, 0.42, abs(lane - 0.95));
    float cleat = smoothstep(0.25, 0.5, abs(fract(y / 0.22 + abs(lane - 0.95) * 1.6) - 0.5) * 2.0);
    // Shallow grooves left by the grader's blade.
    float blade = sin(x * 34.0 + noise(vec2(x * 3.0, y * 0.3)) * 5.0) * 0.5 * fine;
    float loose = smoothstep(3.75, 4.25, a);
    float tone = 0.80 + 0.16 * patches + 0.22 * grain + 0.05 * blade * (1.0 - track);
    tone *= 1.0 - track * (0.20 + 0.16 * cleat * fine) * (1.0 - loose);
    tone = mix(tone, 1.06 + 0.35 * grain + 0.2 * patches, loose);
    // The outer edge melts into the ground.
    float edge = smoothstep(5.45, 4.9 + 0.35 * noise(vec2(y * 0.9, sign(x) * 3.0)), a);
    if (edge < 0.02) discard;
    vec3 albedo = vec3(0.318, 0.148, 0.097) * tone;
    vec3 n = normalize(vN);
    float day = daylight(vP), sun = max(dot(n, uSun), 0.0) * (uBars > 0 || uShadeOn > 0.0 ? sunlit(vP) : 1.0) * horizon(vP);
    vec3 lit = albedo * (shine(sun, day) + (uLamps > 0 ? lamps(vP) : vec3(0.0)));
    float f = 1.0 - exp(-pathDust(length(uCentre) - R, length(vP - uCentre) - R, dist));
    gl_FragColor = vec4(mix(lit, air(normalize(vP)) * day, f * 0.86), edge);
    #include <colorspace_fragment>
  }
`
