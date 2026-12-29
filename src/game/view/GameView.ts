import * as THREE from 'three'
import { fromXYZ, localFrame, toXYZ, type Vec3 } from '../../mars/geo'
import type { Planet } from '../../mars/planet'
import { CATALOG } from '../../plan/catalog'
import { metresApart } from '../../plan/checks'
import type { Spot } from '../../plan/links'
import type { Posed } from '../../plan/play'
import { course } from '../../plan/route'
import type { GameState, Unit } from '../types'
import { Glide, posedItems } from './pose'

/** One colour for each seat, for the pointers and for names in the page. */
export const SEATS = ['#4fc3f7', '#ffd54f', '#81c784', '#f48fb1'] as const
/** Where each player points, by player id. */
export type Points = Readonly<Record<string, Spot | null | undefined>> | ReadonlyMap<string, Spot | null | undefined>
type Rgb = [number, number, number]

// These go to the screen as they are, so three's own colour conversion would make them too dark.
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
const SEAT = SEATS.map(rgb), BUILD = rgb('#8fd4f5'), FIX = rgb('#f6a83a'), WAIT = rgb('#b8aca4'), BAD = rgb('#ff5a3c'), PALE = rgb('#f8ece0')
const PIN = 0, RING = 1, WARN = 2, DOT = 3, GOAL = 4
const ICONS = 512, PUFFS = 700, GRAINS = 1100
/** Nothing small is drawn from further off than this, in metres. */
const SEEN = 40000, DUSTY = 3000
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const wrap = (v: number) => v - Math.floor(v)

/** Flat signs that keep their size on the screen: pins, rings, warnings and dots, all in one go. */
const icons = () => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, uniforms: { uRatio: { value: 1 } },
  vertexShader: /* glsl */ `
    attribute vec3 aTint; attribute vec4 aLook; uniform float uRatio;
    varying vec3 vTint; varying vec4 vLook; varying float vPx;
    void main() {
      vTint = aTint; vLook = aLook;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aLook.z * uRatio; vPx = 2.5 / gl_PointSize;
    }`,
  // aLook: which sign, how much of the ring, size in pixels, how solid.
  fragmentShader: /* glsl */ `
    varying vec3 vTint; varying vec4 vLook; varying float vPx;
    float fill(float d) { return 1.0 - smoothstep(-vPx, vPx, d); }
    float tri(vec2 p, float r) {
      const float k = 1.7320508;
      p.x = abs(p.x) - r; p.y = p.y + r / k;
      if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
      p.x -= clamp(p.x, -2.0 * r, 0.0);
      return -length(p) * sign(p.y);
    }
    void main() {
      vec2 p = vec2(gl_PointCoord.x * 2.0 - 1.0, 1.0 - gl_PointCoord.y * 2.0);
      vec3 dark = vec3(0.10, 0.063, 0.047), c = vTint; float a = 0.0, r = length(p);
      if (vLook.x < 0.5) {
        // Its tip is in the middle, on the ground.
        float d = length(p - vec2(0.0, 0.6)) - 0.3;
        if (p.y > 0.0 && p.y < 0.6) d = min(d, abs(p.x) - 0.3 * p.y / 0.6);
        a = fill(d - 0.07); c = mix(dark, vTint, fill(d));
        c = mix(c, vec3(1.0), fill(length(p - vec2(0.0, 0.6)) - 0.11));
      } else if (vLook.x < 1.5) {
        float turn = atan(p.x, p.y) / 6.2831853; turn = turn < 0.0 ? turn + 1.0 : turn;
        float band = abs(r - 0.76) - 0.1;
        a = fill(band - 0.08) * 0.75;
        float on = fill(band) * step(turn, vLook.y);
        c = mix(dark, vTint, on); a = max(a, on);
      } else if (vLook.x < 2.5) {
        float d = tri(p + vec2(0.0, 0.12), 0.68) - 0.1;
        a = fill(d - 0.08); c = mix(dark, vTint, fill(d));
        float bar = max(abs(p.x) - 0.075, abs(p.y - 0.1) - 0.22), spot = length(p + vec2(0.0, 0.32)) - 0.095;
        c = mix(c, vec3(1.0), fill(min(bar, spot)));
      } else if (vLook.x < 3.5) {
        a = fill(r - 0.85); c = mix(dark, vTint, fill(r - 0.55));
      } else {
        float d = min(abs(r - 0.66) - 0.1, r - 0.24);
        a = fill(d - 0.1); c = mix(dark, vTint, fill(d));
      }
      a *= vLook.w;
      if (a < 0.01) discard;
      gl_FragColor = vec4(c, a);
    }`,
})
/** Puffs that spread, drift and fade. The graphics card moves them, so each is written only once. */
const puffs = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uNow: { value: 0 }, uTall: { value: 1000 }, uLight: { value: 1 } },
  vertexShader: /* glsl */ `
    attribute vec3 aGo; attribute vec3 aLife; uniform float uNow, uTall; varying float vA;
    void main() {
      // aLife: when it began and how long it lasts, in seconds, and its size in metres.
      float t = (uNow - aLife.x) / aLife.y;
      if (t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
      vec4 v = modelViewMatrix * vec4(position + aGo * aLife.y * (1.0 - exp(-2.5 * t)) / 2.5, 1.0);
      gl_Position = projectionMatrix * v;
      float px = aLife.z * (0.4 + 1.6 * sqrt(t)) * uTall * projectionMatrix[1][1] / max(0.5, -v.z);
      gl_PointSize = clamp(px, 1.0, 220.0);
      vA = smoothstep(0.0, 0.08, t) * (1.0 - t) * 0.42 * smoothstep(0.0, 3.0, px) * smoothstep(0.8, 5.0, -v.z);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uLight; varying float vA;
    void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = vA * pow(max(0.0, 1.0 - r), 1.4); if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.80, 0.56, 0.40) * uLight, a); }`,
})
/** Grains blowing past in a box round the camera. One that leaves on one side comes in on the other. */
const grains = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uOff: { value: new THREE.Vector3() }, uBox: { value: 40 }, uTall: { value: 1000 }, uThick: { value: 0 }, uLight: { value: 1 } },
  vertexShader: /* glsl */ `
    uniform vec3 uOff; uniform float uBox, uTall, uThick; varying float vA;
    void main() {
      vec3 q = fract(position + uOff) - 0.5;
      vec4 v = modelViewMatrix * vec4(q * uBox, 1.0);
      gl_Position = projectionMatrix * v;
      float px = uBox * 0.0011 * uTall * projectionMatrix[1][1] / max(0.1, -v.z);
      gl_PointSize = clamp(px, 1.5, 9.0);
      float far = max(abs(q.x), max(abs(q.y), abs(q.z))) * 2.0;
      vA = uThick * (1.0 - smoothstep(0.7, 1.0, far)) * smoothstep(0.02, 0.08, -v.z / uBox);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uLight; varying float vA;
    void main() { float a = vA * (1.0 - smoothstep(0.3, 1.0, length(gl_PointCoord - 0.5) * 2.0)); if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.86, 0.64, 0.47) * uLight, a); }`,
})
/** A thin brown layer over everything during a storm. */
const veil = () => new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, uniforms: { uThick: { value: 0 }, uLight: { value: 1 } },
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'uniform float uThick, uLight; void main() { gl_FragColor = vec4(vec3(0.72, 0.48, 0.32) * uLight, uThick); }',
})

/** Draws what only a game has: pointers, progress, warnings, dust and the way of the chosen unit. Relative to the camera, like the ground. */
export class GameView {
  readonly group = new THREE.Group()
  readonly glide = new Glide()
  /** The chosen unit, whose way is drawn. */
  selected: string | null = null
  /** Your own player id: your own pointer isn't drawn. */
  you: string | null = null
  /** How bright the day is, from 0 to 1, so that dust doesn't glow at night. */
  light = 1
  /** Called when another picture is needed. */
  onChange = () => {}

  private iconGeo = new THREE.BufferGeometry()
  private iconAt = new THREE.BufferAttribute(new Float32Array(ICONS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private iconTint = new THREE.BufferAttribute(new Float32Array(ICONS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private iconLook = new THREE.BufferAttribute(new Float32Array(ICONS * 4), 4).setUsage(THREE.DynamicDrawUsage)
  private iconMat = icons()
  private count = 0

  private puffGeo = new THREE.BufferGeometry()
  private puffAt = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private puffGo = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private puffLife = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private puffMat = puffs()
  private puffs: THREE.Points
  private next = 0
  /** Seconds on the dust's own clock, until which some of it still shows. */
  private until = 0
  private begun: number | null = null
  private origin: Vec3 = [0, 0, 0]
  private home = ''
  private lastPuff = new Map<string, number>()

  private grainGeo = new THREE.BufferGeometry()
  private grainMat = grains()
  private grains: THREE.Points
  private veilGeo = new THREE.BufferGeometry()
  private veilMat = veil()
  private veil: THREE.Mesh
  private storm = 0
  private blown = 0
  private before = 0
  private pointers = new Map<string, Spot>()
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor() {
    this.glide.still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.iconGeo.setAttribute('position', this.iconAt).setAttribute('aTint', this.iconTint).setAttribute('aLook', this.iconLook)
    const signs = new THREE.Points(this.iconGeo, this.iconMat)
    signs.renderOrder = 22
    signs.onBeforeRender = (gl) => { this.iconMat.uniforms.uRatio.value = gl.getPixelRatio(); this.iconMat.uniformsNeedUpdate = true }

    // Life starts long over, so nothing shows before the first puff.
    for (let i = 0; i < PUFFS; i++) this.puffLife.setXYZ(i, -1e6, 1, 1)
    this.puffGeo.setAttribute('position', this.puffAt).setAttribute('aGo', this.puffGo).setAttribute('aLife', this.puffLife)
    this.puffs = new THREE.Points(this.puffGeo, this.puffMat)
    this.puffs.renderOrder = 6

    this.grainGeo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: GRAINS * 3 }, () => Math.random()), 3))
    this.grains = new THREE.Points(this.grainGeo, this.grainMat)
    this.grains.renderOrder = 21
    const size = new THREE.Vector2()
    for (const [p, m] of [[this.puffs, this.puffMat], [this.grains, this.grainMat]] as const) p.onBeforeRender = (gl) => { m.uniforms.uTall.value = gl.getDrawingBufferSize(size).y / 2; m.uniformsNeedUpdate = true }

    this.veilGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.veil = new THREE.Mesh(this.veilGeo, this.veilMat)
    this.veil.renderOrder = 20
    for (const o of [this.puffs, this.veil, this.grains, signs]) { o.frustumCulled = false; this.group.add(o) }
    this.puffs.visible = this.veil.visible = this.grains.visible = false
  }

  /** Every object as it should be drawn now, for PlanView.update. */
  pose(state: GameState, now: number): Posed[] { this.glide.take(state, now); return posedItems(state, this.glide, now) }

  /** Adds a sign, unless it is behind the planet or there is no more room. */
  private sign(rel: Vec3, up: Vec3, kind: number, tint: Rgb, size: number, part = 1, solid = 1) {
    if (this.count >= ICONS || solid <= 0 || rel[0] * up[0] + rel[1] * up[1] + rel[2] * up[2] > 80) return
    const i = this.count++
    this.iconAt.setXYZ(i, ...rel); this.iconTint.setXYZ(i, ...tint); this.iconLook.setXYZW(i, kind, part, size, solid)
  }

  private puff(at: Vec3, go: Vec3, life: number, size: number, t: number) {
    const i = this.next
    this.next = (i + 1) % PUFFS
    this.puffAt.setXYZ(i, at[0] - this.origin[0], at[1] - this.origin[1], at[2] - this.origin[2]); this.puffGo.setXYZ(i, ...go); this.puffLife.setXYZ(i, t, life, size)
    this.puffAt.needsUpdate = this.puffGo.needsUpdate = this.puffLife.needsUpdate = true
    this.until = Math.max(this.until, t + life)
  }

  /** Dust that comes up at a spot: thrown out by a direction in degrees, or all round without one. */
  private kick(planet: Planet, s: Spot, way: number | null, speed: number, size: number, life: number, t: number) {
    const f = localFrame(s.lon, s.lat), a = way === null ? Math.random() * Math.PI * 2 : ((way + (Math.random() - 0.5) * 50) * Math.PI) / 180
    const v = speed * (0.6 + Math.random() * 0.8), e = Math.sin(a) * v, n = Math.cos(a) * v, u = speed * 0.25 * (0.5 + Math.random())
    const p = toXYZ(s.lon, s.lat, (planet.groundAt(s.lon, s.lat)?.height ?? 0) + size * 0.3)
    this.puff(p, f.up.map((x, i) => x * u + f.east[i] * e + f.north[i] * n) as Vec3, life * (0.7 + Math.random() * 0.6), size, t)
  }

  update(planet: Planet, eye: Vec3, state: GameState | null, points: Points, now: number) {
    this.group.visible = !!state
    this.count = 0
    if (!state) { this.pointers.clear(); return }
    const { glide } = this
    glide.take(state, now)
    this.begun ??= now
    const t = (now - this.begun) / 1000, dt = clamp((now - this.before) / 1000, 0, 0.1), still = glide.still
    this.before = now
    let busy = glide.busy(now), pulse = false

    const seat = (s: Spot, h = 0) => {
      const p = toXYZ(s.lon, s.lat, (planet.groundAt(s.lon, s.lat)?.height ?? 0) + h), rel: Vec3 = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]]
      return { rel, up: localFrame(s.lon, s.lat).up, away: Math.hypot(...rel) }
    }
    /** Signs fade out with distance, so that a far base isn't covered by them. */
    const clear = (away: number) => 1 - clamp((away - SEEN * 0.6) / (SEEN * 0.4))
    const units = new Map(state.units.map((u) => [u.id, u]))
    const where = (id: string, s: Spot): Spot => glide.at(id, now) ?? s

    // Dust, close by only.
    const key = `${state.code} ${state.site.lon} ${state.site.lat}`
    if (key !== this.home) { this.home = key; this.origin = toXYZ(state.site.lon, state.site.lat); this.until = 0; for (let i = 0; i < PUFFS; i++) this.puffLife.setX(i, -1e6); this.puffLife.needsUpdate = true; this.lastPuff.clear() }
    const due = (id: string, every: number) => { if (now - (this.lastPuff.get(id) ?? -1e9) < every) return false; this.lastPuff.set(id, now); return true }
    if (!still) {
      for (const u of state.units) {
        const at = glide.at(u.id, now)
        if (!at || glide.inside(u.id, now)) continue
        const digs = state.speed > 0 && u.state === 'working' && state.tasks.some((k) => k.id === u.task && k.kind === 'dig')
        if (!(at.moving || digs) || seat(at).away > DUSTY) continue
        busy = true
        const big = u.kind === 'robot' ? 0.5 : u.kind === 'digger' ? 1.1 : 1.7
        if (at.moving && due(u.id, u.kind === 'robot' ? 160 : 70)) this.kick(planet, at, at.heading + 180, 1.2, big, 2.2, t)
        if (digs && due(`${u.id} dig`, 90)) this.kick(planet, at, null, 1.6, 1.6, 2.6, t)
      }
      for (const p of state.items) {
        const f = p.kind === 'starship' ? glide.fall(p.id, now) : null
        if (!f || f.lift > 90 || f.lift < 0.01 || seat(p).away > DUSTY * 3 || !due(p.id, 30)) continue
        for (let i = 0; i < 4; i++) this.kick(planet, p, null, 22 * (1 - f.lift / 120), 9, 3.5, t)
      }
    }
    this.puffs.visible = t < this.until
    if (this.puffs.visible) { busy = true; const o = this.origin; this.puffs.position.set(o[0] - eye[0], o[1] - eye[1], o[2] - eye[2]) }
    this.puffMat.uniforms.uNow.value = t

    // What is being built or repaired, and what is broken.
    const beat = still ? 1 : 1 + 0.14 * Math.sin(now / 260)
    const jobs = new Map(state.tasks.filter((k) => k.kind === 'build' || k.kind === 'link' || k.kind === 'repair').map((k) => [k.target, k]))
    for (const p of state.items) {
      if (glide.inside(p.id, now)) continue
      const job = jobs.get(p.id), fix = job?.kind === 'repair', part = glide.part(p.id, now), broken = p.health <= 0 || units.get(p.id)?.state === 'broken'
      if (part >= 1 && !fix && !broken) continue
      const { rel, up, away } = seat(where(p.id, p), CATALOG[p.kind].height * (0.25 + 0.35 * part)), solid = clear(away)
      if (part < 1 || fix) this.sign(rel, up, RING, !job?.units.length ? WAIT : fix ? FIX : BUILD, 46, part < 1 ? part : clamp(job!.done / Math.max(1e-6, job!.hours)), solid)
      if (broken) { this.sign(rel, up, WARN, BAD, 27 * beat, 1, solid); pulse ||= solid > 0 }
    }
    for (const l of state.links) {
      if (l.built >= 1) continue
      const path = course(l, state.items), mid = path[path.length >> 1]
      if (!mid) continue
      const { rel, up, away } = seat(path.length === 2 ? { lon: (path[0].lon + path[1].lon) / 2, lat: (path[0].lat + path[1].lat) / 2 } : mid, 1)
      this.sign(rel, up, RING, jobs.get(l.id)?.units.length ? BUILD : WAIT, 30, clamp(l.built), clear(away))
    }

    // The way of the chosen unit.
    const u = this.selected ? units.get(this.selected) : undefined, goal = u && !glide.inside(u.id, now) && this.goal(state, u)
    if (u && goal) {
      const from = where(u.id, u), far = metresApart(from, goal), end = seat(goal, 0.5)
      if (far > 3) {
        const start = seat(from), n = Math.round(clamp(far / Math.max(2, Math.min(start.away, end.away) * 0.022), 2, 90)), solid = clear(Math.min(start.away, end.away))
        for (let i = 1; i < n; i++) { const k = i / n, d = seat({ lon: from.lon + (goal.lon - from.lon) * k, lat: from.lat + (goal.lat - from.lat) * k }, 0.5); this.sign(d.rel, d.up, DOT, PALE, 7, 1, solid) }
        this.sign(end.rel, end.up, GOAL, PALE, 24, 1, solid)
      }
    }

    // Where the others point. Pointers come in jumps, so they are pulled along gently.
    const read = (id: string) => (points instanceof Map ? points.get(id) : (points as Record<string, Spot | null | undefined>)[id]) as Spot | null | undefined
    for (const p of state.players) {
      const to = p.id === this.you || !p.online ? null : read(p.id)
      if (!to) { this.pointers.delete(p.id); continue }
      const old = this.pointers.get(p.id), left = old ? metresApart(old, to) : 0, k = 1 - Math.exp(-dt / 0.08)
      const at = !old || still || left > FARTHEST || left < 0.05 ? { lon: to.lon, lat: to.lat } : { lon: old.lon + (to.lon - old.lon) * k, lat: old.lat + (to.lat - old.lat) * k }
      this.pointers.set(p.id, at)
      if (at.lon !== to.lon || at.lat !== to.lat) busy = true
      const { rel, up } = seat(at)
      this.sign(rel, up, PIN, SEAT[p.seat % SEAT.length], 52)
    }
    for (const id of this.pointers.keys()) if (!state.players.some((p) => p.id === id)) this.pointers.delete(id)

    this.iconGeo.setDrawRange(0, this.count)
    this.iconAt.needsUpdate = this.iconTint.needsUpdate = this.iconLook.needsUpdate = true
    if (this.weather(planet, eye, state, dt)) busy = true

    if (busy) this.onChange()
    // A slow beat doesn't need every picture.
    else if (pulse && !still && !this.timer) this.timer = setTimeout(() => { this.timer = null; this.onChange() }, 70)
  }

  /** Where a unit is going: where it was sent, or else its work. */
  private goal(s: GameState, u: Unit): Spot | null {
    if (u.goal) return u.goal
    const job = u.task && u.state !== 'broken' ? s.tasks.find((k) => k.id === u.task) : undefined
    if (!job) return null
    const id = s.ships.find((x) => x.id === job.target)?.item ?? job.target, l = s.links.find((x) => x.id === id)
    if (l) { const path = course(l, s.items); return path[path.length >> 1] ?? null }
    return s.items.find((p) => p.id === id) ?? null
  }

  /** Dust in the air while a storm blows. Gives true while it has to go on moving. */
  private weather(planet: Planet, eye: Vec3, s: GameState, dt: number) {
    const want = Math.max(0, ...s.events.filter((e) => e.kind === 'storm' && e.from <= s.day && s.day < e.until).map((e) => clamp(e.strength)))
    // It comes up and dies down over a few seconds.
    this.storm = this.glide.still ? want : this.storm + clamp(want - this.storm, -dt / 3, dt / 3)
    const at = fromXYZ(eye), above = Math.max(1, at.height - (planet.groundAt(at.lon, at.lat)?.height ?? 0)), near = metresApart(at, s.site) < 3e5
    const thin = near ? this.storm * (1 - clamp((above - 4000) / 36000)) : 0, close = near && !this.glide.still ? this.storm * (1 - clamp((above - 250) / 350)) : 0
    for (const m of [this.puffMat, this.grainMat, this.veilMat]) m.uniforms.uLight.value = 0.12 + 0.88 * clamp(this.light)
    this.veil.visible = thin > 0.002
    this.veilMat.uniforms.uThick.value = 0.07 * Number(thin > 0) * Math.min(1, thin * 8) + 0.13 * thin
    this.grains.visible = close > 0.002
    if (this.grains.visible) {
      // The box grows in steps, as the grains would swim if it grew with every bit of zoom.
      const box = 40 * 2 ** Math.max(0, Math.ceil(Math.log2(above / 25))), { east, north } = localFrame(s.site.lon, s.site.lat)
      this.blown += dt * (6 + 12 * this.storm)
      const u = this.grainMat.uniforms
      u.uBox.value = box; u.uThick.value = 0.25 + 0.45 * close
      if (close < 0.2) u.uThick.value *= close * 5
      u.uOff.value.set(...([0, 1, 2].map((i) => wrap(((east[i] * 0.94 + north[i] * 0.34) * this.blown - eye[i]) / box)) as Vec3))
    }
    return this.grains.visible || (!this.glide.still && Math.abs(this.storm - want) > 1e-4)
  }

  /** For the browser checks. */
  get drawn() { return { signs: this.count, dust: this.puffs.visible, storm: this.storm } }

  dispose() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.onChange = () => {}
    for (const x of [this.iconGeo, this.iconMat, this.puffGeo, this.puffMat, this.grainGeo, this.grainMat, this.veilGeo, this.veilMat]) x.dispose()
  }
}
/** A pointer that goes further than this, in metres, is simply there. */
const FARTHEST = 20000
