import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { localFrame, toXYZ, type Vec3 } from '../mars/geo'
import type { Planet } from '../mars/planet'
import { CATALOG, KINDS, LANDING_GAP, PAD_TOP, type Kind, type Placed } from './catalog'
import { needsGap, padUnder, type GroundOf } from './checks'
import habitat from './models/habitat.glb?url&no-inline'
import pad from './models/pad.glb?url&no-inline'
import starship from './models/starship.glb?url&no-inline'

const FILES: Record<Kind, string> = { starship, pad, habitat }

/** Reads the models straight from bytes, so nothing depends on blob or decoder scripts. */
async function loadModels() {
  const loader = new GLTFLoader()
  const all = await Promise.all(KINDS.map(async (k) => {
    const r = await fetch(FILES[k])
    if (!r.ok) throw new Error(`Model ${k}: ${r.status}`)
    return [k, (await loader.parseAsync(await r.arrayBuffer(), '')).scene] as const
  }))
  return new Map(all)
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

export interface Shown { p: Placed; base: Vec3; top: Vec3; up: Vec3 }

/** Draws the placed objects. Positions are worked out relative to the camera, like the ground. */
export class PlanView {
  readonly group = new THREE.Group()
  readonly sun = new THREE.DirectionalLight(0xfff0dc, 5.6)
  shown: Shown[] = []
  onChange = () => {}
  onError = (_e: Error) => {}
  private models: Map<Kind, THREE.Group> | null = null
  private made = new Map<string, THREE.Object3D>()
  private env: THREE.WebGLRenderTarget
  private basis = new THREE.Matrix4()
  private spin = new THREE.Quaternion()

  constructor(gl: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.env = skyLight(gl)
    scene.environment = this.env.texture
    scene.environmentIntensity = 0.55
    this.group.add(this.sun, this.sun.target)
    loadModels().then((m) => { this.models = m; this.onChange() }, (e: Error) => this.onError(e))
  }

  update(planet: Planet, eye: Vec3, sun: Vec3, items: Placed[], ground: GroundOf, focus: Kind | null, focusId: string | null) {
    this.sun.position.set(...sun).multiplyScalar(1000)
    const seat = (p: Placed) => ground(p)?.top ?? planet.groundAt(p.lon, p.lat)?.height ?? 0
    this.shown = items.map((p) => {
      const on = padUnder(p, items)
      const h = on ? seat(on) + PAD_TOP : seat(p) + 0.1
      return { p, base: toXYZ(p.lon, p.lat, h), top: toXYZ(p.lon, p.lat, h + CATALOG[p.kind].height), up: localFrame(p.lon, p.lat).up }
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
      if (!o && this.models) {
        o = this.models.get(p.kind)!.clone()
        this.made.set(p.id, o)
        this.group.add(o)
      }
      if (o) {
        o.visible = d < 4e5
        o.position.set(...rel)
        o.quaternion.setFromRotationMatrix(this.basis.makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...f.up), new THREE.Vector3(...z)))
      }
      if (d < 3e4 && this.models) for (const b of info.shadow) {
        if (bars >= 12) break
        const put = (v: Vec3, to: THREE.Vector3) => to.set(...([0, 1, 2].map((i) => rel[i] + x[i] * v[0] + f.up[i] * v[1] + z[i] * v[2]) as Vec3))
        put(b.a, marks.uBarA.value[bars]); put(b.b, marks.uBarB.value[bars])
        marks.uBarR.value[bars++] = b.r
      }
      // While placing or editing, show how far other things must stay.
      if (focus && rings < 8 && p.id !== focusId && needsGap(focus, p.kind) && !padUnder(p, items)) marks.uRing.value[rings++].set(...rel, LANDING_GAP)
    }
    marks.uBars.value = bars
    marks.uRings.value = rings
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
      const rel = (v: Vec3) => new THREE.Vector3(v[0] - eye[0], v[1] - eye[1], v[2] - eye[2])
      const a = rel(s.base), b = rel(s.top), info = CATALOG[s.p.kind]
      const r = s.p.kind === 'starship' ? 5 : info.radius * 0.8
      const d = a.length()
      let on: boolean
      if (s.p.kind === 'starship') on = ray.distanceSqToSegment(a, b) < r * r
      else {
        const n = new THREE.Vector3(...s.up), q = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, a), new THREE.Vector3())
        on = !!q && q.distanceTo(a) < r
      }
      // A Starship wins over the pad below it.
      const rank = s.p.kind === 'starship' ? d - 60 : d
      if (on && rank < close) { best = s.p.id; close = rank }
    }
    return best
  }

  dispose() {
    this.env.dispose()
    this.scene.environment = null
    for (const m of this.models?.values() ?? []) m.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() }
    })
  }
}
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
