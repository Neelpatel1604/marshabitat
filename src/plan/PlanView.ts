import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { localFrame, RADIUS, toXYZ, type Vec3 } from '../mars/geo'
import { daylight, horizon, type Sky } from '../mars/light'
import type { Planet } from '../mars/planet'
import { CATALOG, PAD_TOP, type Kind, type Placed } from './catalog'
import { gap, metresApart, padUnder, type GroundOf } from './checks'

const FILES = import.meta.glob<string>('./models/*.glb', { query: '?url&no-inline', import: 'default', eager: true })

/** Reads a model straight from bytes, so nothing depends on blob or decoder scripts. */
async function loadModel(k: Kind) {
  const r = await fetch(FILES[`./models/${k}.glb`])
  if (!r.ok) throw new Error(`Model ${k}: ${r.status}`)
  const g = (await new GLTFLoader().parseAsync(await r.arrayBuffer(), '')).scene
  g.updateMatrixWorld(true)
  return g
}

/** Soft light from a dusty sky and red ground, for reflections. */
function skyLight(gl: THREE.WebGLRenderer) {
  const g = new THREE.SphereGeometry(10, 24, 16), p = g.getAttribute('position'), col: number[] = []
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10
    const c = y > 0 ? [0.95 - y * 0.5, 0.74 - y * 0.42, 0.55 - y * 0.32] : [0.30, 0.15, 0.08]
    col.push(...c)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const gen = new THREE.PMREMGenerator(gl), t = gen.fromScene(s, 0.03)
  gen.dispose(); g.dispose()
  return t
}

/** Brightness of the sun and the sky in the usual afternoon look. */
const SUN = 5.6, SKY = 0.55
/** Things that have no lamps. */
const DARK: Kind[] = ['solar', 'starship']

export interface Shown { p: Placed; h: number; base: Vec3; top: Vec3; up: Vec3 }

/** Draws the placed objects. Positions are worked out relative to the camera, like the ground. */
export class PlanView {
  readonly group = new THREE.Group()
  readonly sun = new THREE.DirectionalLight(0xfff0dc, SUN)
  shown: Shown[] = []
  onChange = () => {}
  onError = (_e: Error) => {}
  private models = new Map<Kind, THREE.Group | null>()
  private later = new Set<string>()
  /** Lamps and lit windows, with how bright they usually are. */
  private glowing: { m: THREE.MeshStandardMaterial; usual: number }[] = []
  private made = new Map<string, THREE.Object3D>()
  private env: THREE.WebGLRenderTarget
  private basis = new THREE.Matrix4()
  private spin = new THREE.Quaternion()

  constructor(gl: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.env = skyLight(gl)
    scene.environment = this.env.texture
    scene.environmentIntensity = SKY
    this.group.add(this.sun, this.sun.target)
  }

  /** Loads each model the first time it is needed. null means it is on its way. */
  load(k: Kind) {
    if (this.models.has(k)) return
    this.models.set(k, null)
    loadModel(k).then((m) => { this.models.set(k, m); this.findLamps(m); this.onChange() }, (e: Error) => this.onError(e))
  }

  private findLamps(g: THREE.Group) {
    g.traverse((o) => {
      const m = o instanceof THREE.Mesh && o.material
      if (m instanceof THREE.MeshStandardMaterial && m.emissive.getHex() && !this.glowing.some((q) => q.m === m)) this.glowing.push({ m, usual: m.emissiveIntensity })
    })
  }

  update(planet: Planet, eye: Vec3, sun: Vec3, sky: Sky | null, items: Placed[], ground: GroundOf, focus: Kind | null, focusId: string | null, later: Set<string>) {
    this.sun.position.set(...sun).multiplyScalar(1000)
    this.sun.intensity = SUN * (sky ? sky.beam * horizon(sky.high) : 1)
    this.scene.environmentIntensity = SKY * (sky ? daylight(sky.high) * sky.glow + sky.night * 0.34 : 1)
    const night = sky?.night ?? 0
    for (const { m, usual } of this.glowing) m.emissiveIntensity = usual * (1 + night)
    const seat = (p: Placed) => ground(p)?.top ?? planet.groundAt(p.lon, p.lat)?.height ?? 0
    if (focus) this.load(focus)
    // Things that have not landed yet keep their place, but are not drawn.
    this.later = later
    const present = later.size ? items.filter((p) => !later.has(p.id)) : items
    const pads = present.filter((p) => p.kind === 'pad')
    /** Height to stand on: the drawn ground, or the top of a pad. */
    const floor = (lon: number, lat: number) => {
      const pad = pads.find((o) => metresApart(o, { lon, lat }) < 22)
      return pad ? seat(pad) + PAD_TOP : planet.groundAt(lon, lat)?.height ?? 0
    }
    this.shown = items.map((p) => {
      if (!later.has(p.id)) this.load(p.kind)
      const on = padUnder(p, present), info = CATALOG[p.kind]
      // Things on wheels, feet or separate posts follow the ground as it is drawn.
      const h = on ? seat(on) + PAD_TOP : info.mobile || info.parts ? floor(p.lon, p.lat) : seat(p) + 0.1
      return { p, h, base: toXYZ(p.lon, p.lat, h), top: toXYZ(p.lon, p.lat, h + CATALOG[p.kind].height), up: localFrame(p.lon, p.lat).up }
    })
    const live = new Set(items.map((p) => p.id))
    for (const [id, o] of this.made) if (!live.has(id)) { this.group.remove(o); this.made.delete(id) }

    const near = this.shown.map((s) => ({ s, d: dist(s.base, eye) })).sort((a, b) => a.d - b.d)
    const { marks } = planet
    let bars = 0, rings = 0
    for (const { s, d } of near) {
      const { p } = s, info = CATALOG[p.kind], f = localFrame(p.lon, p.lat), a = (p.heading * Math.PI) / 180
      const x = f.east.map((v, i) => v * Math.cos(a) - f.north[i] * Math.sin(a)) as Vec3
      const z = f.east.map((v, i) => -v * Math.sin(a) - f.north[i] * Math.cos(a)) as Vec3
      const rel = s.base.map((v, i) => v - eye[i]) as Vec3
      let o = this.made.get(p.id)
      const model = this.models.get(p.kind)
      if (!o && model) {
        o = new THREE.Group()
        for (let i = 0; i < (info.parts?.length ?? 1); i++) o.add(model.clone())
        this.made.set(p.id, o)
        this.group.add(o)
      }
      if (o) {
        // Too small to see from far away.
        o.visible = !later.has(p.id) && d < Math.min(4e5, info.radius * 5000)
        if (o.visible) {
          o.position.set(...rel)
          let up = f.up
          if (info.mobile && !info.parts) {
            // Stand level with the slope under the wheels.
            const q = info.radius * 0.6, e = q / (RAD * RADIUS), c = Math.cos(p.lat * RAD)
            const de = (floor(p.lon + e / c, p.lat) - floor(p.lon - e / c, p.lat)) / (2 * q), dn = (floor(p.lon, p.lat + e) - floor(p.lon, p.lat - e)) / (2 * q)
            const n = f.up.map((v, i) => v - f.east[i] * de - f.north[i] * dn), len = Math.hypot(...n)
            up = n.map((v) => v / len) as Vec3
          }
          const Y = new THREE.Vector3(...up), Z = new THREE.Vector3().crossVectors(new THREE.Vector3(...x), Y).normalize(), X = new THREE.Vector3().crossVectors(Y, Z)
          o.quaternion.setFromRotationMatrix(this.basis.makeBasis(X, Y, Z))
          const here = info.parts && s.h
          info.parts?.forEach(([px, pz, turn], i) => {
            const east = px * Math.cos(a) - pz * Math.sin(a), south = px * Math.sin(a) + pz * Math.cos(a)
            const g = floor(p.lon + east / (RAD * RADIUS * Math.cos(p.lat * RAD)), p.lat - south / (RAD * RADIUS))
            o.children[i].position.set(px, g - here!, pz)
            o.children[i].rotation.y = -turn * RAD
          })
        }
      }
      if (d < Math.min(2e4, info.radius * 1200) && model && !later.has(p.id)) for (const b of info.shadow) {
        if (bars >= 24) break
        const put = (v: Vec3, to: THREE.Vector3) => to.set(...([0, 1, 2].map((i) => rel[i] + x[i] * v[0] + f.up[i] * v[1] + z[i] * v[2]) as Vec3))
        put(b.a, marks.uBarA.value[bars]); put(b.b, marks.uBarB.value[bars])
        marks.uBarR.value[bars++] = b.r
      }
      // While placing or editing, show how far other things must stay.
      const rule = focus && p.id !== focusId ? gap(focus, p.kind) : null
      if (rule && rings < 8 && !padUnder(p, items)) marks.uRing.value[rings++].set(...rel, rule.metres)
    }
    marks.uBars.value = bars
    marks.uRings.value = rings
    // The nearest buildings light up the ground first, then anything that moves about.
    const lit = night ? near.filter(({ s: { p }, d }) => d < 3e4 && !later.has(p.id) && !DARK.includes(p.kind)) : []
    const lamps = [...lit.filter(({ s }) => !CATALOG[s.p.kind].mobile), ...lit.filter(({ s }) => CATALOG[s.p.kind].mobile)].slice(0, 16)
    lamps.forEach(({ s }, i) => marks.uLamp.value[i].set(...(s.base.map((v, k) => v - eye[k] + s.up[k] * 2) as Vec3), (CATALOG[s.p.kind].radius * 1.5 + 9) * (s.p.kind === 'greenhouse' ? -1 : 1)))
    marks.uLamps.value = lamps.length
    marks.uNight.value = night
    if (near.length) {
      this.spin.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...near[0].s.up))
      this.scene.environmentRotation.setFromQuaternion(this.spin)
    }
    return near.length ? near[0].d : Infinity
  }

  /** The object under a ray, if any. */
  hit(eye: Vec3, dir: Vec3): string | null {
    const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(...dir))
    let best: string | null = null, close = Infinity
    for (const s of this.shown) {
      if (this.later.has(s.p.id)) continue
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
    this.scene.environment = null
    for (const m of this.models.values()) m?.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() }
    })
  }
}
const RAD = Math.PI / 180
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
