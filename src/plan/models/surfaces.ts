import * as THREE from 'three'
import { hillLight, hillShade } from '../../mars/hills'
import table from './surfaces.json'
import { PICTURES } from './files'

/** One kind of surface, shared by every object. models/kit.py reads the same table. */
interface Surface { map: string | null; metres: number; metal: number; bump: number; rough: number; dust: number; wear: number; holes?: boolean; label?: boolean; see?: number; glow?: number }
const TABLE = table as Record<string, Surface>
/** Texture places are whole numbers in the files, this many to one repeat of the picture. */
const STEPS = 2048

/** Shared by all surfaces. uNight is 1 when lamps matter. */
export const look = { uGrunge: { value: null as THREE.Texture | null }, uNight: { value: 0 }, ...hillLight }
const made = new Map<string, THREE.MeshStandardMaterial>(), pictures = new Map<string, THREE.Texture>()
let waiting = 0, tell = () => {}
/** Calls back whenever a picture has arrived. */
export const onPicture = (f: () => void) => { tell = f }
export const picturesReady = () => waiting === 0

function picture(name: string, colour: boolean) {
  let t = pictures.get(name)
  if (!t) {
    waiting++
    const done = () => { waiting--; tell() }
    // An image element, so that nothing is fetched as a blob.
    t = new THREE.TextureLoader().load(PICTURES[name], done, undefined, done)
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.flipY = false
    t.anisotropy = 8
    t.repeat.set(1 / STEPS, 1 / STEPS)
    pictures.set(name, t)
  }
  return t
}

const vertexTop = /* glsl */ `
  attribute vec4 _fx;
  varying vec4 vFx; varying float vUpward; varying vec3 vSpot; varying vec2 vSide;
`
// Colours are stored as square roots, which keeps dark ones smooth in 8 bits.
const vertexColour = /* glsl */ `
  vColor = vec4(color.rgb * color.rgb, 1.0); vFx = _fx; vUpward = normal.y;
  // Metres in the object's own space, where y is up. The matrix holds the size that the points were packed by.
  vSpot = position.xyz * length(modelMatrix[1].xyz); vSide = normal.xz;
  #ifdef USE_INSTANCING
    vSpot *= length(instanceMatrix[1].xyz);
  #endif
`
const fragmentTop = /* glsl */ `
  varying vec4 vFx; varying float vUpward; varying vec3 vSpot; varying vec2 vSide;
  uniform sampler2D uGrunge; uniform float uNight;
  const vec3 DUST = vec3(0.50, 0.265, 0.165);
  /** Bright parts bend towards white instead of being cut off. Darker ones stay as they are, like the ground. */
  vec3 soften(vec3 c) { return mix(c, 0.62 + 0.38 * (1.0 - exp(-(c - 0.62) / 0.38)), step(0.62, c)); }
`
const surfaceColour = /* glsl */ `
  float dusty = 0.0, worn = 0.0;
  #ifdef USE_MAP
    vec4 pattern = texture2D(map, vMapUv);
    diffuseColor.rgb = vColor.rgb * pattern.rgb * 2.0;
    #if defined(HOLES) || defined(LABEL)
      diffuseColor.a = pattern.a;
    #endif
    #ifdef SOIL
      // Measured in the app: the photographed ground is this much lighter than the baked soil colour. Dug soil stays a little darker.
      diffuseColor.rgb *= vec3(1.36, 1.46, 1.6);
    #endif
    #if defined(METRES) && !defined(LIT)
      vec3 g1 = texture2D(uGrunge, vMapUv * METRES * 0.21).rgb, g2 = texture2D(uGrunge, vMapUv * METRES * 0.83 + 0.37).rgb;
      // Faint streaks that run down the sides, and blotches everywhere. The streaks lie along the first way of the picture.
      float run = mix(texture2D(uGrunge, vSpot.yz * 0.14).g, texture2D(uGrunge, vSpot.yx * 0.14 + 0.5).g, smoothstep(0.35, 0.65, vSide.y * vSide.y / max(dot(vSide, vSide), 1e-4)));
      diffuseColor.rgb *= 1.0 + (run - 0.5) * 0.36 * (1.0 - abs(vUpward)) * BARE + (g2.r - 0.5) * 0.16;
      // Paint rubs off along edges first.
      worn = WEAR * smoothstep(0.98, 1.22, vFx.b + (g2.b - 0.5) * 0.9 + (g1.r - 0.5) * 0.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.40), worn);
      // Dust gathers low down, in corners and on top, in patches.
      float a = clamp(vFx.g + 0.34 * smoothstep(0.3, 0.95, vUpward), 0.0, 1.0) * DUSTY;
      dusty = clamp(a * smoothstep(0.62 - a * 0.75, 1.02 - a * 0.5, g1.r * 0.62 + g2.r * 0.38 + 0.16) * 1.15, 0.0, 0.94);
      diffuseColor.rgb = mix(diffuseColor.rgb, DUST * (0.72 + 0.5 * g2.r), dusty);
    #endif
  #else
    diffuseColor.rgb = vColor.rgb;
  #endif
`
const roughness = /* glsl */ `
  float roughnessFactor = roughness;
  #ifdef USE_NORMALMAP_TANGENTSPACE
    vec4 bumpy = texture2D(normalMap, vNormalMapUv);
    roughnessFactor *= bumpy.b;
  #endif
  roughnessFactor = mix(mix(roughnessFactor, 0.42, worn), 0.96, dusty);
`
const bumps = /* glsl */ `
  #ifdef LEAF
    normal = normalize(vNormal);
  #endif
  #ifdef USE_NORMALMAP_TANGENTSPACE
    vec2 tilt = (bumpy.rg * 2.0 - 1.0) * normalScale * (1.0 - 0.55 * dusty);
    normal = normalize(tbn * vec3(tilt, sqrt(max(0.0, 1.0 - dot(tilt, tilt)))));
  #endif
`
const glowing = /* glsl */ `
  #ifdef LIT
    #ifdef USE_MAP
      totalEmissiveRadiance *= pattern.rgb * 1.15;
    #else
      totalEmissiveRadiance *= vColor.rgb * vFx.g * 4.0;
    #endif
    diffuseColor.rgb = vec3(0.02);
  #else
    // Light from the object's own lamps, worked out beforehand for every corner.
    totalEmissiveRadiance = diffuseColor.rgb * vec3(1.0, 0.74, 0.48) * vFx.a * vFx.a * uNight * 2.6;
  #endif
`
const corners = /* glsl */ `
  // The view sits at the middle of everything, so turning it back gives the place seen from the camera.
  float past = hills(-vViewPosition * mat3(viewMatrix));
  reflectedLight.directDiffuse *= past; reflectedLight.directSpecular *= past;
  float open = mix(0.30, 1.0, smoothstep(0.0, 0.92, vFx.r));
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
  #ifdef LEAF
    // Leaves let light through, so their shaded side is never dark.
    reflectedLight.indirectDiffuse *= 1.7;
  #endif
  reflectedLight.directDiffuse *= mix(0.6, 1.0, smoothstep(0.3, 0.6, open));
  reflectedLight.directSpecular *= smoothstep(0.25, 0.6, open);
`
const last = /* glsl */ `
  #ifdef SEE
    // Clear panes show what they reflect, and the dust on them.
    vec3 shine = totalSpecular;
    diffuseColor.a = clamp(opacity + max(shine.r, max(shine.g, shine.b)) * 0.9 + dusty * 0.6, 0.0, 1.0);
  #endif
  outgoingLight = soften(outgoingLight);
  #include <opaque_fragment>
`

// From above, upright metal mirrors mostly red ground, and the sky picture is dimmed for its other use as soft light.
// So metal gets that light back, and most of the red is taken out, as an eye or a camera does by itself.
const mirror = /* glsl */ `
  #include <lights_fragment_maps>
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
    float bright = dot(radiance, vec3(0.3, 0.59, 0.11));
    radiance = mix(radiance, mix(radiance, vec3(bright), 0.6) * mix(2.05, 0.7, uNight) * mix(1.0, clamp(bright / (0.3 * envMapIntensity + 1e-4), 0.5, 1.9), 0.6), metalnessFactor);
  #endif
`

/** The material for a kind of surface. Unknown names give null. */
export function surface(name: string): THREE.MeshStandardMaterial | null {
  const s = TABLE[name]
  if (!s) return null
  let m = made.get(name)
  if (m) return m
  const defines: Record<string, string> = { STANDARD: '', METRES: s.metres.toFixed(3), DUSTY: s.dust.toFixed(3), WEAR: s.wear.toFixed(3), BARE: s.dust ? '1.0' : '0.0' }
  if (s.holes) defines.HOLES = ''
  if (s.label) defines.LABEL = ''
  if (s.glow) defines.LIT = ''
  if (s.see) defines.SEE = ''
  if (name === 'leaf') defines.LEAF = ''
  if (name === 'soil') defines.SOIL = ''
  m = new THREE.MeshStandardMaterial({ name, vertexColors: true, metalness: s.metal, roughness: s.rough })
  if (s.map) {
    m.map = picture(`${s.map}-c`, true)
    if (s.bump) { m.normalMap = picture(`${s.map}-n`, false); m.normalScale.set(s.bump, -s.bump) }
  }
  look.uGrunge.value ??= picture('grunge', false)
  if (s.glow) m.emissive.set(0xffffff)
  if (s.holes) { m.side = THREE.DoubleSide; m.alphaTest = 0.5; m.alphaToCoverage = true }
  if (s.label) { m.transparent = true; m.depthWrite = false }
  if (s.label || name === 'screen') { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2 }
  if (s.see) { m.transparent = true; m.opacity = s.see; m.depthWrite = false; if (name === 'film') m.side = THREE.DoubleSide }
  m.shadowSide = THREE.DoubleSide
  m.defines = defines
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, look)
    p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\n${vertexTop}`).replace('#include <color_vertex>', vertexColour)
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${hillShade}\n${fragmentTop}`)
      .replace('#include <map_fragment>', surfaceColour).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', roughness)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(max(metalness, worn * 0.9), 0.0, dusty);')
      .replace('#include <normal_fragment_maps>', bumps).replace('#include <emissivemap_fragment>', glowing)
      .replace('#include <lights_fragment_maps>', mirror).replace('#include <aomap_fragment>', corners).replace('#include <opaque_fragment>', last).replace('#include <tonemapping_fragment>', '')
  }
  m.customProgramCacheKey = () => 'surface'
  made.set(name, m)
  return m
}

/** Lit surfaces, which shine brighter at night. */
export const lamps = () => [...made.values()].filter((m) => m.emissive.getHex())

/** Clear, printed and lit things cast no shadow. */
export const casts = (name: string) => { const s = TABLE[name]; return !!s && !s.see && !s.label && !s.glow }

export function dropSurfaces() {
  for (const m of made.values()) m.dispose()
  for (const t of pictures.values()) t.dispose()
  made.clear(); pictures.clear(); look.uGrunge.value = null
}
