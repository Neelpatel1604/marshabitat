/** Shared dust haze. Distances are metres from the camera, c is the planet centre. */
const haze = /* glsl */ `
  const float R = 3396190.0;
  const float H = 11100.0;
  const float BETA = 1.5e-5;
  const vec3 DUST = vec3(0.62, 0.40, 0.25);
  uniform vec3 uCentre;
  uniform vec3 uSun;
  float density(vec3 p) { return exp(-max(length(p - uCentre) - R, -9000.0) / H); }
  /** Dust between two heights along a straight path, exact for a flat layer. */
  float pathDust(float h0, float h1, float dist) {
    float d = h1 - h0;
    float e0 = exp(-max(h0, -9000.0) / H), e1 = exp(-max(h1, -9000.0) / H);
    return BETA * dist * (abs(d) < 50.0 ? 0.5 * (e0 + e1) : H * (e0 - e1) / d);
  }
  float daylight(vec3 p) { return smoothstep(-0.12, 0.35, dot(normalize(p - uCentre), uSun)); }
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
  uniform sampler2D uColor, uGray, uDetail;
  uniform vec3 uColorUv, uGrayUv, uDetailUv;
  uniform float uFade, uGrayMix, uDetailMix, uGrayMean, uDetailMean, uGrayFade;
  // Things placed on the ground: rounded bars that cast shadows, and distance rings.
  uniform int uBars, uRings;
  uniform vec3 uBarA[24], uBarB[24];
  uniform float uBarR[24];
  uniform vec4 uRing[8];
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
    return light;
  }
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  vec2 at(vec3 t) { return vUv * t.x + t.yz; }
  void main() {
    float dist = length(vP);
    // Photos fade in with distance, so there is no line where they begin.
    float photo = 1.0 - smoothstep(uFade * 0.75, uFade, dist);
    vec3 albedo = texture2D(uColor, at(uColorUv)).rgb;
    vec2 gf = texture2D(uGray, at(uGrayUv)).rg;
    float g = gf.r;
    float tone = g / uGrayMean;
    // Black means no photo. Keep the planet map there.
    float have = smoothstep(0.02, 0.10, g) * mix(1.0, gf.g, uGrayFade) * uGrayMix;
    vec2 q = at(uDetailUv);
    vec2 px = 3.0 / vec2(textureSize(uDetail, 0));
    float d = texture2D(uDetail, q).r;
    // Black means no photo here. Stay a few pixels clear of that edge.
    float edge = min(min(texture2D(uDetail, q + px).r, texture2D(uDetail, q - px).r),
                     min(texture2D(uDetail, q + vec2(px.x, -px.y)).r, texture2D(uDetail, q + vec2(-px.x, px.y)).r));
    float fine = smoothstep(0.10, 0.15, min(d, edge)) * uDetailMix;
    tone = mix(tone, d / uDetailMean, fine);
    photo *= max(have, fine);
    // Up close the photos supply light and dark, and the planet map only supplies some hue.
    // The source map is pale, so its contrast and colour are strengthened a little.
    vec3 grey = vec3(0.3, 0.6, 0.1);
    float close = 1.0 - smoothstep(uFade * 0.5, uFade * 6.0, dist);
    float lum = max(dot(albedo, grey), 0.02);
    vec3 hue = max(mix(vec3(1.0), albedo / lum, 1.32), 0.0);
    hue = mix(hue, vec3(1.63, 0.80, 0.45), close * 0.72);
    float far = 0.80 * lum * pow(lum / 0.34, mix(0.75, 0.95, close));
    float near = 0.19 * pow(clamp(tone, 0.2, 2.4), 1.35);
    albedo = hue * mix(far, near, photo);
    vec3 n = normalize(vN);
    float day = daylight(vP);
    float sun = max(dot(n, uSun), 0.0) * (uBars > 0 ? sunlit(vP) : 1.0);
    vec3 lit = albedo * (sun * vec3(1.95, 1.80, 1.62) + day * vec3(0.30, 0.23, 0.19) + 0.006);
    if (uIceDepth >= 0) lit = iceTint(lit, normalize(vP - uCentre), day);
    float f = 1.0 - exp(-pathDust(length(uCentre) - R, length(vP - uCentre) - R, dist));
    lit = mix(lit, DUST * day, f * 0.86);
    // Pixel size has to be read outside the loop.
    vec3 stepX = dFdx(vP), stepY = dFdy(vP);
    for (int i = 0; i < 8; i++) {
      if (i >= uRings) break;
      vec3 out1 = normalize(vP - uRing[i].xyz);
      float off = abs(length(vP - uRing[i].xyz) - uRing[i].w), w = max((abs(dot(stepX, out1)) + abs(dot(stepY, out1))) * 1.3, 0.5);
      lit = mix(lit, vec3(0.12, 0.58, 1.0), 0.95 * (1.0 - smoothstep(w, w * 2.0, off)));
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
          float o = density(p) * (t - prev) * BETA;
          tau += o; day += o * daylight(p);
          prev = t;
        }
      }
    }
    float a = 1.0 - exp(-tau);
    day /= max(tau, 1e-6);
    float c = max(dot(dir, uSun), 0.0);
    vec3 col = DUST * day * a * (0.9 + 0.35 * exp(-tau * 0.25));
    col += vec3(0.50, 0.62, 0.78) * pow(c, 40.0) * 0.45 * a * day;
    col += vec3(1.0, 0.96, 0.9) * smoothstep(0.99996, 0.99999, c) * exp(-tau * 0.4) * 3.0;
    vec3 cell = floor(dir * 260.0);
    float star = step(0.9982, hash(cell)) * smoothstep(0.30, 0.05, length(fract(dir * 260.0) - 0.5));
    col += star * 0.7 * (1.0 - a) * (1.0 - a);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`
