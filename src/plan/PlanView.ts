import * as THREE from 'three'
import { localFrame, RADIUS, toXYZ, type Vec3 } from '../mars/geo'
import { daylight, horizon, type Sky } from '../mars/light'
import type { Planet } from '../mars/planet'
import { CATALOG, PAD_TOP, type Kind, type Placed } from './catalog'
import { gap, metresApart, padUnder, type GroundOf } from './checks'
import { DOCK, type Posed } from './play'
import type { Hand } from './hand'
import { LIGHT, modelFile } from './models/files'
import { Batches, readModel, type Piece } from './models/library'
import { dropSurfaces, lamps as glowing, look, onPicture, picturesReady } from './models/surfaces'

/** What metal and glass reflect: a dusty sky that is brightest low down and round the sun (+X), over red hills. */
function skyLight(gl: THREE.WebGLRenderer) {
  const g = new THREE.SphereGeometry(10, 64, 48), s = new THREE.Scene()
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vD;
      float hill(float a) { return 0.035 + 0.028 * sin(a * 3.0 + 1.0) + 0.018 * sin(a * 7.0) + 0.009 * sin(a * 17.0 + 2.0); }
      void main() {
        vec3 d = normalize(vD);
        float a = atan(d.z, d.x), sun = max(dot(d, normalize(vec3(0.83, 0.56, 0.0))), 0.0);
        vec3 sky = mix(vec3(1.02, 0.70, 0.44), vec3(0.42, 0.29, 0.20), smoothstep(0.0, 0.75, d.y));
        sky += vec3(0.95, 0.80, 0.62) * (pow(sun, 6.0) * 0.55 + pow(sun, 60.0) * 1.2);
        float lit = 0.5 + 0.5 * sin(a * 9.0 + d.y * 40.0) * sin(a * 5.0 - d.y * 23.0);
        vec3 land = mix(vec3(0.42, 0.185, 0.095), vec3(0.80, 0.37, 0.195), lit) * mix(0.75, 1.15, smoothstep(-0.5, 0.0, d.y));
        gl_FragColor = vec4(mix(land, sky, smoothstep(-0.012, 0.012, d.y - hill(a))), 1.0);
      }`,
  })
  s.add(new THREE.Mesh(g, m))
  const gen = new THREE.PMREMGenerator(gl), t = gen.fromScene(s, 0.004)
  gen.dispose(); g.dispose(); m.dispose()
  return t
}

/** Brightness of the sun and the sky in the usual afternoon look. They match the light on the ground. */
const SUN = 6.1, SKY = 0.62
/** Things that have no lamps. */
const DARK: Kind[] = ['solar']
/** Size of the shadow picture, and how far off each version is still used, compared with the size of the object. */
const SHADOW = LIGHT ? 1536 : 2560, NEAR = LIGHT ? 0 : 7, MIDDLE = LIGHT ? 9 : 30
/** At most this many things are drawn in full detail. */
const FULL = 7

/** The name of a new object that still follows the cursor. */
export const NEW = 'in-hand'
/** Parts that go with something else: the lift of a Starship, and the cargo box on a lift or a truck. They are never placed on their own. */
type Part = 'lift' | 'cargo'
/** Where a box stands on its truck, on its lift, and how high robots stand on a lift: east, up and south. The same as in models/objects. */
const ON_TRUCK = [0, 1.45, 0.55] as const, ON_LIFT = [0, 0.66, -7.9] as const, FLOOR = 0.64
/** What follows the cursor is drawn plainly: blue where it can stand, amber where it is too steep. A rough guess never counts as too steep. */
const FINE = 0x8fd4f5, STEEP = 0xf6a83a
export function tooSteep({ kind, ground }: Hand) { const { slope } = CATALOG[kind]; return !!slope && !!ground && ground.rough === undefined && ground.slope > slope.limit }

export interface Shown { p: Posed; h: number; base: Vec3; top: Vec3; up: Vec3; /** From the camera. */ rel: Vec3 }

/** Draws the placed objects. Positions are worked out relative to the camera, like the ground. */
export class PlanView {
  readonly group = new THREE.Group()
  readonly sun = new THREE.DirectionalLight(0xfff0dc, SUN)
  shown: Shown[] = []
  onChange = () => {}
  onError = (_e: Error) => {}
  /** Pieces for each version of a model, by "kind/version". null means it is on its way. */
  private models = new Map<string, Map<string, Piece[]> | null>()
  private later = new Set<string>()
  private batches = new Batches()
  /** What follows the cursor, and its one colour. */
  private ghost = new Batches()
  private tint = new THREE.MeshStandardMaterial({ color: FINE, emissive: FINE, emissiveIntensity: 0.22, roughness: 0.6, transparent: true, opacity: 0.78 })
  private plain = new Map<Piece[], Piece[]>()
  private env: THREE.WebGLRenderTarget
  private basis = new THREE.Matrix4()
  private spin = new THREE.Quaternion()
  private failed = new Set<string>()
  private flames = flames()

  constructor(gl: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.env = skyLight(gl)
    scene.environment = this.env.texture
    scene.environmentIntensity = SKY
    gl.shadowMap.enabled = true
    gl.shadowMap.type = THREE.PCFShadowMap
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(SHADOW, SHADOW)
    this.sun.shadow.radius = 1.6
    this.group.add(this.sun, this.sun.target, this.batches.group, this.ghost.group, this.flames)
    onPicture(() => this.onChange())
  }

  /** True when every model and picture asked for has arrived. */
  get settled() { return picturesReady() && [...this.models.values()].every((m) => m) }

  /** Loads each version of a model the first time it is needed. */
  load(k: Kind | Part, level = 2) {
    const key = `${k}/${level}`
    if (this.models.has(key) || this.failed.has(key)) return
    this.models.set(key, null)
    readModel(modelFile(k, level), key).then((m) => { this.models.set(key, m); this.onChange() }, (e: Error) => { this.models.delete(key); this.failed.add(key); this.onError(e) })
  }

  /** Gets models and their materials ready ahead of time, as the graphics card needs a second or two for each new material, and everything stops meanwhile. */
  async prepare(kinds: Kind[], gl: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene) {
    const all = [...new Set<Kind | Part>([...kinds, 'lift', 'cargo'])].flatMap((k) => [0, 1, 2].map((l) => [k, l] as const))
    // One after the other, so that unpacking them doesn't hold up the picture.
    for (const [k, l] of all) { this.load(k, l); for (let i = 0; i < 200 && this.models.get(`${k}/${l}`) === null; i++) await new Promise((r) => setTimeout(r, 12)) }
    const group = new THREE.Group(), seen = new Set<THREE.Material>(), made: THREE.InstancedMesh[] = []
    const add = (g: THREE.BufferGeometry, m: THREE.Material) => { if (seen.has(m)) return; seen.add(m); const x = new THREE.InstancedMesh(g, m, 1); x.castShadow = x.receiveShadow = true; made.push(x); group.add(x) }
    for (const [k, l] of all) for (const pieces of this.models.get(`${k}/${l}`)?.values() ?? []) for (const p of pieces) add(p.geometry, p.material)
    add(this.flames.geometry, this.flames.material as THREE.Material)
    for (const m of seen) for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image) gl.initTexture(v)
    // Close by, things throw shadows, and that takes another version of every material.
    const was = this.sun.castShadow
    this.sun.castShadow = true
    const ready = gl.compileAsync(group, camera, scene)
    this.sun.castShadow = was
    await ready
    made.forEach((x) => x.dispose())
  }

  /** The best version that has arrived, starting from the one wanted. */
  private version(k: Kind | Part, want: number) {
    for (const l of [want, want + 1, want - 1, want + 2, want - 2]) { const m = this.models.get(`${k}/${l}`); if (m) return { l, m } }
    return null
  }

  update(planet: Planet, eye: Vec3, sun: Vec3, sky: Sky | null, items: Posed[], ground: GroundOf, focus: Kind | null, focusId: string | null, later: Set<string>, hand: Hand | null = null) {
    const held = hand && (hand.id ?? NEW)
    if (hand) {
      this.tint.color.setHex(tooSteep(hand) ? STEEP : FINE); this.tint.emissive.copy(this.tint.color)
      const old = items.find((p) => p.id === hand.id), { lon, lat } = hand
      // A Starship standing on a pad goes along with it.
      items = [...items.filter((p) => p !== old).map((p) => (old?.kind === 'pad' && p.kind === 'starship' && metresApart(p, old) < 1 ? { ...p, lon, lat } : p)),
        { n: 0, ...old, id: held!, kind: hand.kind, lon, lat, heading: hand.heading }]
    }
    this.sun.intensity = SUN * (sky ? sky.beam * horizon(sky.high) : 1)
    this.scene.environmentIntensity = SKY * (sky ? daylight(sky.high) * sky.glow + sky.night * 0.34 : 1)
    const night = sky?.night ?? 0
    for (const m of glowing()) m.emissiveIntensity = 1 + night
    look.uNight.value = night
    // Rough heights are only good for a guess at the slope. Standing on them, things would float or sink.
    const seat = (p: Placed) => { const g = ground(p); return (g && g.rough === undefined ? g.top : planet.groundAt(p.lon, p.lat)?.height) ?? 0 }
    if (focus) this.load(focus)
    // Things that have not landed yet keep their place, but are not drawn.
    this.later = later
    const present = later.size ? items.filter((p) => !later.has(p.id)) : items
    const pads = present.filter((p) => p.kind === 'pad')
    /** Height to stand on: the drawn ground, or the top of a pad. */
    const floor = (lon: number, lat: number) => {
      const pad = pads.find((o) => metresApart(o, { lon, lat }) < 36), ground = planet.groundAt(lon, lat)?.height ?? 0
      if (!pad) return ground
      // Its edge slopes down to the ground.
      const out = Math.max(0, metresApart(pad, { lon, lat }) - 22) / 14, top = seat(pad) + PAD_TOP
      return Math.max(ground, top + (ground - top) * out)
    }
    const ride = new Map<string, number>()
    /** Metres above the middle of Mars's reference height where something stands. */
    const stands = (p: Posed): number => {
      if (p.ride) {
        const ship = items.find((o) => o.id === p.ride!.ship)
        if (ship) { let h = ride.get(ship.id); if (h === undefined) ride.set(ship.id, (h = stands(ship))); return h + FLOOR + p.ride.up }
      }
      const on = padUnder(p, present), info = CATALOG[p.kind]
      // Things on wheels, feet or separate posts follow the ground as it is drawn.
      return (on ? seat(on) + PAD_TOP : info.mobile || info.parts ? floor(p.lon, p.lat) : seat(p) + 0.1) + (p.lift ?? 0)
    }
    this.shown = items.map((p) => {
      if (!later.has(p.id)) this.load(p.kind)
      const h = stands(p)
      const base = toXYZ(p.lon, p.lat, h)
      return { p, h, base, rel: [base[0] - eye[0], base[1] - eye[1], base[2] - eye[2]] as Vec3, top: toXYZ(p.lon, p.lat, h + CATALOG[p.kind].height), up: localFrame(p.lon, p.lat).up }
    })
    const near = this.shown.map((s) => ({ s, d: dist(s.base, eye) })).sort((a, b) => a.d - b.d)
    const { marks } = planet
    let bars = 0, rings = 0, full = 0
    const shade = this.aim(near.find((n) => !later.has(n.s.p.id)), sun, sky)
    const map = this.sun.shadow.map?.depthTexture ?? null
    marks.uShade.value = map
    marks.uShadeM.value = this.sun.shadow.matrix
    marks.uShadeOn.value = shade && map ? 1 : 0
    // The picture exists only after its first frame.
    if (shade && !map) this.onChange()
    let fires = 0
    const lists = new Map<string, { pieces: Piece[]; at: THREE.Matrix4[]; shadow: boolean }>(), ghosts: typeof lists = new Map()
    for (const { s, d } of near) {
      const { p } = s, info = CATALOG[p.kind], f = localFrame(p.lon, p.lat), a = (p.heading * Math.PI) / 180
      const x = f.east.map((v, i) => v * Math.cos(a) - f.north[i] * Math.sin(a)) as Vec3
      const z = f.east.map((v, i) => -v * Math.sin(a) - f.north[i] * Math.cos(a)) as Vec3
      const { rel } = s
      const size = Math.max(info.radius, info.height / 2), away = Math.max(0, d - info.radius) / size
      // Too small to see from far away.
      const seen = !later.has(p.id) && d < Math.min(4e5, info.radius * 5000)
      const want = away < NEAR && full < FULL ? 0 : away < MIDDLE ? 1 : 2
      if (seen && want === 0) full++
      if (seen) this.load(p.kind, want)
      const found = seen && (p.grow ?? 1) > 0.004 ? this.version(p.kind, want) : null
      if (found) {
        let up = f.up
        if (info.mobile && !info.parts && !p.ride) {
          // Stand level with the slope under the wheels.
          const q = info.radius * 0.6, e = q / (RAD * RADIUS), c = Math.cos(p.lat * RAD)
          const de = (floor(p.lon + e / c, p.lat) - floor(p.lon - e / c, p.lat)) / (2 * q), dn = (floor(p.lon, p.lat + e) - floor(p.lon, p.lat - e)) / (2 * q)
          const n = f.up.map((v, i) => v - f.east[i] * de - f.north[i] * dn), len = Math.hypot(...n)
          up = n.map((v) => v / len) as Vec3
        }
        const Y = new THREE.Vector3(...up), Z = new THREE.Vector3().crossVectors(new THREE.Vector3(...x), Y).normalize(), X = new THREE.Vector3().crossVectors(Y, Z)
        const stand = this.basis.makeBasis(X, Y, Z).setPosition(...rel).clone()
        // Something half built is lower and narrower.
        if (p.grow !== undefined && p.grow < 1) { const g = Math.max(0.02, p.grow), w = 0.15 + 0.85 * Math.sqrt(p.grow); stand.multiply(new THREE.Matrix4().makeScale(w, g, w)) }
        const poses = [...found.m.values()], names = [...found.m.keys()]
        ;(info.parts ?? [[0, 0, 0]]).forEach(([px, pz, turn], i) => {
          const m = stand.clone()
          if (info.parts) {
            const east = px * Math.cos(a) - pz * Math.sin(a), south = px * Math.sin(a) + pz * Math.cos(a)
            const g = floor(p.lon + east / (RAD * RADIUS * Math.cos(p.lat * RAD)), p.lat - south / (RAD * RADIUS))
            m.multiply(new THREE.Matrix4().makeRotationY(-turn * RAD).setPosition(px, p.ride ? 0 : g - s.h, pz))
          }
          const pose = i % poses.length, key = `${p.kind}/${found.l}/${names[pose]}`
          const to = p.id === held ? ghosts : lists
          let list = to.get(key)
          if (!list) to.set(key, (list = { pieces: to === ghosts ? this.plainly(poses[pose]) : poses[pose], at: [], shadow: true }))
          list.at.push(m)
        })
        /** Adds something that stands on this. */
        const part = (kind: Part, x: number, y: number, z: number) => {
          this.load(kind, want)
          const f = this.version(kind, want)
          if (!f) return
          const key = `${kind}/${f.l}`, to = p.id === held ? ghosts : lists, pieces = [...f.m.values()][0]
          let list = to.get(key)
          if (!list) to.set(key, (list = { pieces: to === ghosts ? this.plainly(pieces) : pieces, at: [], shadow: true }))
          list.at.push(stand.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)))
        }
        if (p.kind === 'starship') {
          part('lift', 0, p.up ?? 0, 0)
          if (p.box !== undefined) part('cargo', ON_LIFT[0], ON_LIFT[1] + (p.up ?? 0) + (ON_TRUCK[1] - ON_LIFT[1]) * p.box, ON_LIFT[2] + (ON_TRUCK[2] - DOCK - ON_LIFT[2]) * p.box)
          if (p.lift && p.lift > 0.3 && fires < FIRES) {
            // The engines burn harder near the ground, and flicker a little.
            const long = (0.8 + 0.35 * Math.min(1, 200 / (p.lift + 60))) * (1 + 0.07 * Math.sin(p.lift * 3.1) + 0.05 * Math.sin(p.lift * 7.7))
            this.flames.setMatrixAt(fires++, stand.clone().multiply(new THREE.Matrix4().makeScale(1, long, 1).setPosition(0, 1.6, 0)))
          }
        }
        if (p.kind === 'truck' && p.load) part('cargo', ...ON_TRUCK)
      }
      if (d < Math.min(2e4, info.radius * 1200) && found && !(shade && map && shade(s.rel, info.radius))) for (const b of info.shadow) {
        if (bars >= 24) break
        const put = (v: Vec3, to: THREE.Vector3) => to.set(...([0, 1, 2].map((i) => rel[i] + x[i] * v[0] + f.up[i] * v[1] + z[i] * v[2]) as Vec3))
        put(b.a, marks.uBarA.value[bars]); put(b.b, marks.uBarB.value[bars])
        marks.uBarR.value[bars++] = b.r
      }
      // While placing or editing, show how far other things must stay.
      const rule = focus && p.id !== focusId && p.id !== held ? gap(focus, p.kind) : null
      if (rule && rings < 32 && !padUnder(p, items)) marks.uRing.value[rings++].set(...rel, rule.metres)
    }
    marks.uBars.value = bars
    marks.uRings.value = rings
    // The nearest buildings light up the ground first, then anything that moves about.
    const lit = night ? near.filter(({ s: { p }, d }) => d < 3e4 && !later.has(p.id) && !DARK.includes(p.kind)) : []
    const lamps = [...lit.filter(({ s }) => !CATALOG[s.p.kind].mobile), ...lit.filter(({ s }) => CATALOG[s.p.kind].mobile)].slice(0, 16)
    lamps.forEach(({ s }, i) => marks.uLamp.value[i].set(...(s.base.map((v, k) => v - eye[k] + s.up[k] * 2) as Vec3), (CATALOG[s.p.kind].radius * 1.5 + 9) * (s.p.kind === 'greenhouse' ? -1 : 1)))
    marks.uLamps.value = lamps.length
    marks.uNight.value = night
    this.flames.count = fires; this.flames.visible = fires > 0; this.flames.instanceMatrix.needsUpdate = true
    this.batches.fill(lists)
    this.ghost.fill(ghosts)
    if (near.length) {
      // Reflections turn with the sun, so that the bright side of the sky is where it should be.
      const Y = new THREE.Vector3(...near[0].s.up), Z = new THREE.Vector3(...sun).cross(Y)
      if (Z.lengthSq() < 1e-4) this.spin.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Y)
      else { Z.normalize(); this.spin.setFromRotationMatrix(this.basis.makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z)) }
      this.scene.environmentRotation.setFromQuaternion(this.spin)
    }
    return near.length ? near[0].d : Infinity
  }

  /** Draws rings on the ground round these spots, for example where Starships will land. */
  ring(planet: Planet, eye: Vec3, spots: { lon: number; lat: number }[], metres: number) {
    spots.slice(0, 32).forEach(({ lon, lat }, i) => { const p = toXYZ(lon, lat, planet.groundAt(lon, lat)?.height ?? 0); planet.marks.uRing.value[i].set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2], metres) })
    planet.marks.uRings.value = Math.min(32, spots.length)
  }

  /** The same shapes, all in the one colour. */
  private plainly(pieces: Piece[]) {
    let q = this.plain.get(pieces)
    if (!q) this.plain.set(pieces, (q = pieces.map((p) => ({ ...p, material: this.tint }))))
    return q
  }

  /**
   * Points the shadow picture at the nearest object. It is sharper up close, and covers more from further away.
   * Gives a test for whether something is fully inside it, or null without one.
   */
  private aim(close: { s: Shown; d: number } | undefined, sun: Vec3, sky: Sky | null): ((at: Vec3, radius: number) => boolean) | null {
    const { shadow, target } = this.sun, on = !!close && close.d < 6000 && (!sky || sky.high > 0.03)
    this.sun.castShadow = on
    const dir = new THREE.Vector3(...sun)
    if (!on) { this.sun.position.copy(dir).multiplyScalar(1000); target.position.set(0, 0, 0); return null }
    const { s, d } = close, info = CATALOG[s.p.kind], size = Math.max(info.radius, info.height * 0.7)
    // Steps in size, so that edges do not crawl while the camera moves.
    const wide = 1.3 ** Math.ceil(Math.log(Math.min(420, Math.max(size * 1.7, d * 1.05))) / Math.log(1.3)), deep = wide * 2 + 60
    const c = new THREE.Vector3(...s.rel).addScaledVector(new THREE.Vector3(...s.up), info.height * 0.3)
    target.position.copy(c)
    this.sun.position.copy(c).addScaledVector(dir, deep)
    const cam = shadow.camera
    if (cam.right !== wide) {
      cam.left = cam.bottom = -wide; cam.right = cam.top = wide; cam.near = 1; cam.far = deep * 2
      cam.updateProjectionMatrix()
      shadow.normalBias = (wide * 2 / SHADOW) * 1.4
      shadow.bias = -0.02 / deep
    }
    return (at, radius) => {
      const q = new THREE.Vector3(...at).sub(c)
      return q.addScaledVector(dir, -q.dot(dir)).length() + radius < wide * 0.97
    }
  }

  /** The object under a ray, if any. */
  hit(eye: Vec3, dir: Vec3): string | null {
    const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(...dir))
    let best: string | null = null, close = Infinity
    for (const s of this.shown) {
      if (this.later.has(s.p.id) || s.p.id === NEW) continue
      const rel = (v: Vec3) => new THREE.Vector3(v[0] - eye[0], v[1] - eye[1], v[2] - eye[2])
      const a = rel(s.base), b = rel(s.top), { radius, height, mobile } = CATALOG[s.p.kind]
      const d = a.length()
      // Tall things are tested along their height, flat ones where they meet the ground.
      // Small ones get a target big enough for a finger.
      const wide = s.p.kind === 'starship' ? 5 : Math.min(radius * 0.8, height)
      let on = ray.distanceSqToSegment(a, b) < Math.max(wide, mobile && d < 1500 ? d * 0.03 : 0) ** 2
      if (!on) {
        const n = new THREE.Vector3(...s.up), q = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, a), new THREE.Vector3())
        on = !!q && q.distanceTo(a) < radius * 0.8
      }
      // The smaller of two things in the same place wins, like a Starship on its pad.
      const rank = d + radius * 3
      if (on && rank < close) { best = s.p.id; close = rank }
    }
    return best
  }

  dispose() {
    this.env.dispose()
    // A newer view may already have put its own sky here.
    if (this.scene.environment === this.env.texture) this.scene.environment = null
    this.batches.dispose()
    this.ghost.dispose()
    this.tint.dispose()
    this.flames.geometry.dispose(); (this.flames.material as THREE.Material).dispose(); this.flames.dispose()
    this.sun.shadow.dispose()
    for (const m of this.models.values()) for (const list of m?.values() ?? []) for (const q of list) q.geometry.dispose()
    dropSurfaces()
  }
}
/** The fire under Starships that are landing: three narrow cones of light that fade towards their ends. */
const FIRES = 24
function flames() {
  const at: number[] = [], long: number[] = []
  for (let e = 0; e < 3; e++) {
    const a = (e * 2 * Math.PI) / 3 + 0.5, x = Math.cos(a) * 1.02, z = -Math.sin(a) * 1.02, n = 14, H = 24
    const ring = (t: number) => 0.62 * (1 - t) ** 0.7 * (1 + 0.5 * t)
    const steps = [0, 0.15, 0.35, 0.6, 0.85, 1]
    for (let s = 0; s < steps.length - 1; s++) for (let i = 0; i < n; i++) {
      const p = (t: number, k: number) => { const q = (k / n) * Math.PI * 2; at.push(x + Math.cos(q) * ring(t), -t * H, z + Math.sin(q) * ring(t)); long.push(t) }
      p(steps[s], i); p(steps[s + 1], i); p(steps[s], i + 1); p(steps[s], i + 1); p(steps[s + 1], i); p(steps[s + 1], i + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('along', new THREE.Float32BufferAttribute(long, 1))
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float along; varying float vA; void main() { vA = along; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vA; void main() { float f = pow(1.0 - vA, 1.6); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.16), vec3(0.80, 0.86, 1.0), f) * f * 0.62, 1.0); }',
  })
  const mesh = new THREE.InstancedMesh(g, m, FIRES)
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 5
  return mesh
}
const RAD = Math.PI / 180
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
