import { fromXYZ, localFrame, RADIUS, toXYZ, wrapLon, type Vec3 } from './geo'

export interface View { lon: number; lat: number; range: number; heading: number; tilt: number }

const RAD = Math.PI / 180
export const GLOBE: View = { lon: -128, lat: 14, range: 8.4e6, heading: 0, tilt: 0 }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/** The further out you are, the less the view may lean, so the planet stays in frame. */
export const maxTilt = (range: number) => clamp(88 - Math.max(0, Math.log10(range / 60000)) * 40, 0, 88)

/** Nearer the poles than this, dragging may turn the view, so that it can pass over the top. */
const FREE_LAT = 70

/** Height of the eyes of someone standing on the ground, in metres. */
export const EYES = 1.8
/** Metres a second on foot, and when going fast to cover more ground. */
export const STROLL = 1.4, FAST = 9
/** Someone standing on the ground, looking up or down by some degrees. */
export interface Walker { lon: number; lat: number; heading: number; look: number }
type Key = 'ahead' | 'back' | 'left' | 'right'

/** How long the view glides on after a drag, in milliseconds. Larger is longer. */
const GLIDE = 200

/** Orbits a point on the ground: drag to grab the ground and move it, pinch or scroll to zoom, two fingers or the right button to turn and tilt. */
export class OrbitView {
  view: View = { ...GLOBE }
  onChange = () => {}
  onUser = () => {}
  /** A quick press in one spot, in pixels from the top left of the map. */
  onTap = (_x: number, _y: number) => {}
  /** Asked when one finger or the left button goes down. True means that this press may carry an object. */
  onHold: (x: number, y: number, target: EventTarget | null) => boolean = () => false
  /** Every move of a carried object, instead of moving the ground. */
  onCarry = (_x: number, _y: number) => {}
  /** The end of a carry. False when it was broken off, by a second finger for example. */
  onDrop = (_ok: boolean) => {}
  /** Two quick presses in one spot, on the map or on a label. */
  onDouble = (_x: number, _y: number, _target: EventTarget | null) => {}
  /** Closest allowed range at a place. */
  minRange: (lon: number, lat: number) => number = () => 500
  ground: (lon: number, lat: number) => number | null = () => null
  position: Vec3 = [0, 0, RADIUS * 3]
  altitude = 0
  private targetHeight = 0
  /** Metres above the ground that the view looks at. Only something that leads the view lifts it. */
  private raise = 0
  private led = false
  /** Whether the view may sink back to the ground: once someone moves it, or it goes elsewhere. Until then it stays exactly where it was led. */
  private sink = false
  /** Where a led view will be soon, so that its ground can load early. */
  private soon: (View & { up: number }) | null = null
  private flight: { from: View; to: View; start: number; ms: number; hop: number } | null = null
  private goal: number | null = null
  private pointers = new Map<number, { x: number; y: number }>()
  /** True while the view is still easing to the height of the ground. */
  private settling = false
  private button = 0
  /** Size of the map in pixels, and half its height at a distance of 1. */
  private frame = { w: 1, h: 1, tan: Math.tan(24 * RAD) }
  /** The spot being held, and the pixel it should stay under. */
  private held: { spot: Vec3; x: number; y: number } | null = null
  private zoomRate = 5
  private last = 0
  /** Dragging with one finger or the left button turns the view instead of moving the ground. */
  turns = false
  /** How the view moves on after letting go, for each millisecond: around the planet, or turning and tilting. */
  private glide: { axis: Vec3; angle: number; head: number; tilt: number } | null = null
  private speed = { axis: [0, 1, 0] as Vec3, angle: 0, head: 0, tilt: 0, at: 0 }
  private press: { x: number; y: number; at: number } | null = null
  /** Whether this press may carry an object, and whether it already does. */
  private carry: 'may' | 'does' | null = null
  /** The press that just ended was a tap, and the tap before it. */
  private tapped = false
  private before: { x: number; y: number; at: number } | null = null

  /** Where someone walks, or null while the view is above the map. */
  walker: Walker | null = null
  /** Walking starts here once the view has come down. */
  private landing: Walker | null = null
  /** Where the walk is going by itself, one spot after another. */
  private trail: { spots: { lon: number; lat: number }[]; turn: boolean } | null = null
  fast = false
  keys = new Set<Key>()
  /** Told when walking starts, ends or gets to where it was going. */
  onWalk = (_now: 'on' | 'off' | 'there') => {}
  /** Whether something stands in the way at a spot. */
  solid: (lon: number, lat: number) => boolean = () => false

  /** Comes down to the ground and stands there. */
  walkFrom(at: Walker) {
    if (this.walker) { this.walker = { ...at }; this.trail = null; this.onChange(); return }
    const near = this.view.range < 4000
    this.flyTo({ lon: at.lon, lat: at.lat, range: 9, heading: at.heading, tilt: 88 }, near ? 1800 : 3200)
    this.landing = at
    if (!this.flight) this.stand()
    this.onChange()
  }
  private stand() {
    this.walker = this.landing && { ...this.landing }
    this.landing = this.trail = null
    this.onWalk('on')
  }
  /** Walks to a spot, or along a path while facing the way it goes. */
  walkTo(spots: { lon: number; lat: number }[], turn = false) { if (this.walker) { this.trail = { spots: [...spots], turn }; this.onChange() } }
  /** Goes back up to the map. */
  rise() {
    const w = this.walker ?? this.landing
    if (w) this.flyTo({ lon: w.lon, lat: w.lat, range: Math.max(170, this.minRange(w.lon, w.lat)), heading: w.heading, tilt: 62 }, 1200)
  }
  private stopWalk() {
    if (!this.walker && !this.landing) return
    this.walker = this.landing = this.trail = null
    this.keys.clear()
    this.onWalk('off')
  }

  /** One step of the walk. */
  private step(w: Walker, dt: number) {
    const go = (this.fast ? FAST : STROLL) * dt / 1000, a = w.heading * RAD
    let e = 0, n = 0
    if (this.keys.size) {
      this.halt()
      const f = Number(this.keys.has('ahead')) - Number(this.keys.has('back')), s = Number(this.keys.has('right')) - Number(this.keys.has('left')), l = Math.hypot(f, s) || 1
      e = (Math.sin(a) * f + Math.cos(a) * s) * go / l
      n = (Math.cos(a) * f - Math.sin(a) * s) * go / l
    } else if (this.trail) {
      const to = this.trail.spots[0], east = wrapLon(to.lon - w.lon) * RAD * RADIUS * Math.cos(w.lat * RAD), north = (to.lat - w.lat) * RAD * RADIUS, d = Math.hypot(east, north)
      if (this.trail.turn && d > 0.5) w.heading = wrapLon(w.heading + wrapLon(Math.atan2(east, north) / RAD - w.heading) * (1 - Math.exp(-dt / 350)))
      const k = d ? Math.min(1, go / d) : 0
      e = east * k; n = north * k
      if (d <= go) { this.trail.spots.shift(); if (!this.trail.spots.length) { this.trail = null; this.onWalk('there') } }
    }
    if (!e && !n) return
    const dLat = 1 / (RAD * RADIUS), dLon = dLat / Math.cos(w.lat * RAD), stuck = this.solid(w.lon, w.lat)
    /** Along a wall the part of the step beside it still counts. */
    for (const [x, y] of [[e, n], [e, 0], [0, n]]) {
      if ((!x && !y) || (!stuck && this.solid(w.lon + x * dLon, w.lat + y * dLat))) continue
      w.lon = wrapLon(w.lon + x * dLon); w.lat += y * dLat
      if (this.trail && !this.trail.turn && (x !== e || y !== n)) this.halt()
      return
    }
    this.halt()
  }
  private halt() { if (this.trail) { this.trail = null; this.onWalk('there') } }

  get moving() { return this.landing !== null || this.trail !== null || this.keys.size > 0 || this.settling || this.flight !== null || this.goal !== null || this.glide !== null }

  /** Puts the view exactly here for the next picture, for something that moves it along a path of its own. */
  lead(to: View & { up: number }, soon: (View & { up: number }) | null = null) {
    const { up, ...view } = to
    this.stopWalk()
    this.flight = this.goal = this.held = this.glide = null
    this.view = { ...view, lon: wrapLon(view.lon), heading: wrapLon(view.heading) }
    this.raise = up
    this.led = true
    this.sink = false
    this.soon = soon
  }
  /** The view with how high it looks, to go on from. */
  get now() { return { ...this.view, up: this.raise } }

  flyTo(to: View, ms = 3200) {
    this.stopWalk()
    const from = { ...this.view }
    const d = Math.acos(clamp(dot(localFrame(from.lon, from.lat).up, localFrame(to.lon, to.lat).up), -1, 1)) * RADIUS
    this.goal = this.held = this.glide = null
    this.sink = true
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || ms === 0) { this.view = { ...to }; this.flight = null; this.onChange(); return }
    const peak = Math.max(from.range, to.range, Math.min(d * 1.4, 9e6))
    this.flight = { from, to, start: performance.now(), ms, hop: Math.log(peak / Math.max(from.range, to.range)) }
    this.onChange()
  }

  zoomBy(factor: number) {
    this.stopWalk()
    this.flight = this.held = this.glide = null
    this.zoomRate = 5
    this.goal = this.limit((this.goal ?? this.view.range) * factor)
    this.onChange()
  }

  /** Scrolling or pinching at a pixel. Zooms towards it, at a steady top speed. */
  zoomAt(x: number, y: number, amount: number) {
    if (this.walker || this.landing) return
    this.flight = this.glide = null
    this.zoomRate = 2.6
    if (this.goal === null || !this.held || Math.hypot(this.held.x - x, this.held.y - y) > 3) this.grab(x, y)
    // Never get far ahead of the view, so that it stops soon after the fingers do.
    const v = this.view.range
    this.goal = this.limit(clamp((this.goal ?? v) * Math.exp(amount), v / 1.6, v * 1.6))
    this.onChange()
  }

  private limit(r: number) { return clamp(r, this.minRange(this.view.lon, this.view.lat), 2.2e7) }

  /** Moves by metres to the right and up the screen. */
  pan(right: number, up: number) {
    const { east, north, up: at } = localFrame(this.view.lon, this.view.lat), h = this.view.heading * RAD
    const e = right * Math.cos(h) + up * Math.sin(h), n = -right * Math.sin(h) + up * Math.cos(h)
    const way = [0, 1, 2].map((i) => east[i] * e + north[i] * n) as Vec3
    const d = Math.hypot(...way)
    if (d) this.turn(cross(at, way.map((q) => q / d) as Vec3), d / RADIUS)
  }

  /** Turns the whole view around the middle of the planet. */
  private turn(axis: Vec3, angle: number, keepHeading = true) {
    const v = this.view, { east, north, up } = localFrame(v.lon, v.lat), h = v.heading * RAD
    const to = spin(up, axis, angle), fwd = spin([0, 1, 2].map((i) => north[i] * Math.cos(h) + east[i] * Math.sin(h)) as Vec3, axis, angle)
    v.lat = clamp(Math.asin(clamp(to[1], -1, 1)) / RAD, -89.99, 89.99)
    v.lon = Math.atan2(-to[2], to[0]) / RAD
    if (keepHeading && Math.abs(v.lat) < FREE_LAT) return
    const f = localFrame(v.lon, v.lat)
    v.heading = Math.atan2(dot(fwd, f.east), dot(fwd, f.north)) / RAD
  }

  /** Where a flight ends, and what the camera will see from there. */
  get ahead() {
    const to = this.flight?.to ?? this.soon
    return to ? { ...this.pose(to, (this.ground(to.lon, to.lat) ?? this.targetHeight) + ('up' in to ? (to.up as number) : 0)), focus: to } : null
  }

  /** Where the camera is, and which way it faces. */
  private pose(v = this.view, height = this.targetHeight + this.raise) {
    if (this.walker && v === this.view) {
      const w = this.walker, { east, north, up } = localFrame(w.lon, w.lat), h = w.heading * RAD, p = w.look * RAD
      const eye = toXYZ(w.lon, w.lat, height + EYES), way = [0, 1, 2].map((i) => (north[i] * Math.cos(h) + east[i] * Math.sin(h)) * Math.cos(p) + up[i] * Math.sin(p))
      return { eye, target: eye.map((q, i) => q + way[i] * 20) as Vec3, up, altitude: EYES }
    }
    const tilt = Math.min(v.tilt, maxTilt(v.range))
    const { east, north, up } = localFrame(v.lon, v.lat)
    const target = toXYZ(v.lon, v.lat, height)
    const h = v.heading * RAD, t = tilt * RAD
    const fwd = [0, 1, 2].map((i) => north[i] * Math.cos(h) + east[i] * Math.sin(h)) as Vec3
    let eye = [0, 1, 2].map((i) => target[i] + v.range * (up[i] * Math.cos(t) - fwd[i] * Math.sin(t))) as Vec3
    // Never sink below the ground under the camera.
    let r = Math.hypot(...eye)
    const at = fromXYZ(eye)
    const floor = (this.ground(at.lon, at.lat) ?? height) + RADIUS + 1.8
    if (r < floor) { eye = eye.map((q) => (q * floor) / r) as Vec3; r = floor }
    return { eye, target, up: tilt < 1 ? fwd : up, altitude: r - floor + 1.8 }
  }

  /** Where the line through a pixel meets a ball of the given size, or null if it misses. */
  private pick(x: number, y: number, radius: number): Vec3 | null {
    const { eye, target, up } = this.pose(), { w, h, tan } = this.frame
    const look = unit([0, 1, 2].map((i) => target[i] - eye[i]) as Vec3), right = unit(cross(look, up)), top = cross(right, look)
    const a = ((2 * x - w) / h) * tan, b = (1 - (2 * y) / h) * tan
    const d = unit([0, 1, 2].map((i) => look[i] + right[i] * a + top[i] * b) as Vec3)
    const m = dot(eye, d), q = m * m - dot(eye, eye) + radius * radius
    if (q < 0) return null
    const s = -m - Math.sqrt(q)
    return s > 0 ? ([0, 1, 2].map((i) => eye[i] + d[i] * s) as Vec3) : null
  }

  /** Takes hold of the ground under a pixel. False when there is only sky there. */
  grab(x: number, y: number) {
    let spot = this.pick(x, y, RADIUS + this.targetHeight)
    for (let i = 0; spot && i < 5; i++) {
      const p = fromXYZ(spot), g = this.ground(p.lon, p.lat)
      if (g === null) break
      const next = this.pick(x, y, RADIUS + g)
      if (!next) break
      spot = next
    }
    this.held = spot && { spot, x, y }
    return !!spot
  }

  /** Moves the held spot to a pixel. */
  drag(x: number, y: number) {
    const held = this.held
    if (!held) return
    const moved = Math.hypot(x - held.x, y - held.y)
    held.x = x; held.y = y
    this.hold(moved)
  }

  /** Turns the planet until the held spot is under its pixel again. */
  private hold(moved = Infinity) {
    const held = this.held
    if (!held) return
    const radius = Math.hypot(...held.spot), size = this.perPixel() / RADIUS
    let goal = unit(held.spot)
    const from = this.pick(held.x, held.y, radius)
    // Near the edge of the planet or the horizon, one pixel covers a lot of ground. A speed limit
    // keeps that calm, and the hand then holds the new spot instead of racing to catch up.
    const lean = Math.max(0.12, Math.cos(Math.min(this.view.tilt, maxTilt(this.view.range)) * RAD))
    const most = (moved * size * 5) / lean
    if (!from) { this.held = null; return }
    const start = unit(from), far = angleTo(start, goal)
    const capped = far > most
    if (capped) goal = spin(start, unit(cross(start, goal)), most)
    const before = { ...this.view }
    for (let i = 0; i < 12; i++) {
      const p = this.pick(held.x, held.y, radius)
      if (!p) break
      const u = unit(p), a = angleTo(u, goal)
      if (a < size * 0.05) break
      this.turn(unit(cross(u, goal)), a)
    }
    // Keeping north still can fail to settle close to the poles. Turning freely always works.
    const end = this.pick(held.x, held.y, radius)
    if (!end || angleTo(unit(end), goal) > size * 2) {
      Object.assign(this.view, before)
      if (far > 1e-12) this.turn(unit(cross(start, goal)), angleTo(start, goal), false)
    }
    if (capped) held.spot = goal.map((q) => q * radius) as Vec3
  }

  /** Turns and tilts by degrees, around the middle of the view, so that nothing comes closer or slides away. */
  private swing(head: number, tilt: number) {
    const v = this.view, most = maxTilt(v.range)
    v.heading = wrapLon(v.heading + head)
    v.tilt = clamp(Math.min(v.tilt, most) + tilt, 0, most)
  }

  /** Notes how fast a drag moves the view, evened out over the last few steps. */
  private measureSpeed(from: View) {
    const now = performance.now(), s = this.speed, ms = now - s.at, a = localFrame(from.lon, from.lat).up, b = localFrame(this.view.lon, this.view.lat).up
    s.at = now
    // A pause means the hand stopped, so older speed no longer counts.
    const old = ms > 60 ? 0 : 0.6, dt = clamp(ms, 4, 60), k = (1 - old) / dt
    const way = cross(a, b), angle = angleTo(a, b), axis = unit(way)
    const w = [0, 1, 2].map((i) => s.axis[i] * s.angle * old + axis[i] * angle * k) as Vec3
    s.angle = Math.hypot(...w)
    if (s.angle) s.axis = unit(w)
    s.head = s.head * old + wrapLon(this.view.heading - from.heading) * k
    s.tilt = s.tilt * old + (this.view.tilt - from.tilt) * k
  }

  /** Metres on the ground across one pixel in the middle of the map. */
  private perPixel() { return (2 * this.frame.tan * this.view.range) / this.frame.h }

  update(now: number): { eye: Vec3; target: Vec3; up: Vec3; altitude: number } {
    const v = this.view
    // The same speed on every screen, however often it redraws.
    const gap = now - this.last, dt = gap > 100 || gap <= 0 ? 16 : gap
    this.last = now
    const led = this.led
    this.led = false
    if (this.walker) {
      const w = this.walker
      this.step(w, Math.min(dt, 60))
      Object.assign(this.view, { lon: w.lon, lat: w.lat, range: 9, heading: w.heading, tilt: 88 })
      this.raise = 0
      const g = this.ground(w.lon, w.lat)
      if (g !== null) {
        const d = g - this.targetHeight
        this.settling = Math.abs(d) > 0.004
        this.targetHeight = Math.abs(d) > 4 ? g : this.targetHeight + d * (1 - Math.exp(-dt / 130))
      }
      const pose = this.pose()
      this.position = pose.eye
      this.altitude = pose.altitude
      return pose
    }
    if (led) { /* The path sets everything. */ }
    else if (this.flight) {
      const f = this.flight, t = clamp((now - f.start) / f.ms, 0, 1), k = ease(t)
      const lon = wrapLon(f.to.lon - f.from.lon), head = wrapLon(f.to.heading - f.from.heading)
      v.lon = wrapLon(f.from.lon + lon * k)
      v.lat = f.from.lat + (f.to.lat - f.from.lat) * k
      v.heading = f.from.heading + head * k
      v.tilt = f.from.tilt + (f.to.tilt - f.from.tilt) * k
      v.range = Math.exp(Math.log(f.from.range) * (1 - k) + Math.log(f.to.range) * k + Math.max(0, f.hop) * Math.sin(Math.PI * k))
      if (t >= 1) { this.flight = null; if (this.landing) { this.stand(); return this.update(now) } }
    } else if (this.goal !== null) {
      const left = Math.log(this.goal / v.range), step = (this.zoomRate * dt) / 1000
      v.range *= Math.exp(clamp(left * (1 - Math.exp(-dt / 65)), -step, step))
      if (Math.abs(Math.log(this.goal / v.range)) < 0.004) { v.range = this.goal; this.goal = null }
    } else {
      v.range = this.limit(v.range)
    }
    const g = this.ground(v.lon, v.lat)
    if (g !== null) {
      const d = g - this.targetHeight
      this.settling = Math.abs(d) >= v.range * 0.0005 && Math.abs(d) <= v.range
      // Along a path the ground goes by faster, and its bumps should not shake the view.
      this.targetHeight += this.settling ? d * (1 - Math.exp(-dt / (led ? 420 : 58))) : d
    }
    if (!led) {
      this.soon = null
      if (this.raise && this.sink) { this.raise *= Math.exp(-dt / 260); if (Math.abs(this.raise) < v.range * 0.0005) this.raise = 0; else this.settling = true }
    }
    if (this.glide) {
      const s = this.glide, k = Math.exp(-dt / GLIDE)
      if (s.angle) this.turn(s.axis, s.angle * dt)
      else this.swing(s.head * dt, s.tilt * dt)
      s.angle *= k; s.head *= k; s.tilt *= k
      // Under a twentieth of a pixel a frame nobody sees it any more.
      if (s.angle * 16 * RADIUS < this.perPixel() * 0.05 && Math.hypot(s.head, s.tilt) * 16 < 0.01) this.glide = this.held = null
    }
    // Zooming and settling shift the view a little, so put the held spot back.
    if (this.held && !this.flight) this.hold()
    if (this.held && this.goal === null && !this.pointers.size && !this.settling && !this.glide) this.held = null
    const pose = this.pose()
    this.position = pose.eye
    this.altitude = pose.altitude
    return pose
  }

  attach(el: HTMLElement, fov: number) {
    const measure = () => { this.frame = { w: el.clientWidth, h: el.clientHeight, tan: Math.tan((fov * RAD) / 2) } }
    /** A pointer's position from the top left of the map. */
    const spot = (e: MouseEvent) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const }
    /** Holds the spot between two fingers, so that pinching zooms towards it. */
    const between = () => {
      const [a, b] = [...this.pointers.values()], r = el.getBoundingClientRect()
      this.grab((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top)
    }
    const turning = (e: PointerEvent) => this.turns || this.button === 2 || this.button === 1 || e.shiftKey || e.ctrlKey
    const begin = () => { if (this.walker || this.landing) { measure(); return } measure(); this.sink = true; this.flight = this.goal = this.held = this.glide = null; this.speed.angle = this.speed.head = this.speed.tilt = 0; this.onUser() }
    const down = (e: PointerEvent) => {
      // Names of objects lie on top of the map. They keep the press until it turns into a drag.
      if (e.target === el) el.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.button = e.button
      this.press = this.pointers.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null
      begin()
      this.tapped = false
      if (this.carry === 'does') this.onDrop(false)
      this.carry = null
      if (this.walker || this.landing) return
      if (this.pointers.size === 1 && !turning(e)) {
        if (e.button === 0 && this.onHold(...spot(e), e.target)) this.carry = 'may'
        else this.grab(...spot(e))
      }
      if (this.pointers.size === 2) between()
    }
    const move = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId)
      if (!p) return
      if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 8) this.press = null
      if (!el.hasPointerCapture(e.pointerId)) {
        if (this.press) return
        el.setPointerCapture(e.pointerId)
      }
      if (this.carry) {
        if (this.press) return
        this.carry = 'does'
        p.x = e.clientX; p.y = e.clientY
        this.onCarry(...spot(e))
        this.onChange()
        return
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      const v = this.view, was = { ...v }
      if (this.walker || this.landing) {
        // The ground follows the finger, as if the picture itself were being pulled.
        const w = this.walker, k = (2 * Math.atan(this.frame.tan)) / RAD / this.frame.h
        if (w && this.pointers.size === 1) { w.heading = wrapLon(w.heading - dx * k * 1.4); w.look = clamp(w.look + dy * k * 1.4, -75, 80); if (this.trail) this.trail.turn = false }
      } else if (this.pointers.size === 1) {
        if (turning(e)) this.swing(dx * 0.3, -dy * 0.3)
        else {
          // From empty space there is nothing to hold, so move at the speed of the middle of the map.
          if (this.held) this.drag(...spot(e))
          else { const s = this.perPixel(); this.pan(-dx * s, dy * s) }
        }
        this.measureSpeed(was)
      } else if (this.pointers.size === 2) {
        const o = [...this.pointers].find(([id]) => id !== e.pointerId)![1]
        const a = { x: p.x - o.x, y: p.y - o.y }, b = { x: e.clientX - o.x, y: e.clientY - o.y }
        v.range = this.limit((v.range * Math.hypot(a.x, a.y)) / Math.max(10, Math.hypot(b.x, b.y)))
        v.heading = wrapLon(v.heading - (Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) / RAD)
        v.tilt = clamp(Math.min(v.tilt, maxTilt(v.range)) - dy * 0.16, 0, maxTilt(v.range))
        this.hold()
      }
      p.x = e.clientX; p.y = e.clientY
      this.onChange()
    }
    const lift = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return
      this.tapped = !!this.press && e.type === 'pointerup' && performance.now() - this.press.at < 600
      if (this.carry) {
        const does = this.carry === 'does'
        this.carry = null
        if (does) this.onDrop(e.type === 'pointerup')
        if (e.type === 'pointercancel') this.press = null
        this.onChange()
        return
      }
      if (this.walker || this.landing) return
      const s = this.speed, turned = turning(e)
      if (!turned) this.held = null
      if (!this.pointers.size && !this.press && e.type === 'pointerup' && performance.now() - s.at < 60 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        // At most about half a screen or 25 degrees of the planet, so that a flick never loses the place.
        const most = Math.min((this.perPixel() * this.frame.h * 0.5) / RADIUS, 25 * RAD) / GLIDE
        this.glide = turned ? { axis: s.axis, angle: 0, head: clamp(s.head, -0.15, 0.15), tilt: clamp(s.tilt, -0.1, 0.1) } : { axis: s.axis, angle: Math.min(s.angle, most), head: 0, tilt: 0 }
        this.onChange()
      } else this.held = null
      if (this.pointers.size) this.button = 0
      // The finger that stays down takes hold again.
      if (this.pointers.size === 1) {
        const [p] = this.pointers.values(), b = el.getBoundingClientRect()
        this.grab(p.x - b.left, p.y - b.top)
      }
      if (e.type === 'pointercancel') this.press = null
    }
    // Acting on the click, not on lifting the finger, stops the same tap from also pressing whatever appears there.
    const click = () => {
      const p = this.press
      this.press = null
      if (!p || performance.now() - p.at > 600) return
      const b = el.getBoundingClientRect()
      this.onTap(p.x - b.left, p.y - b.top)
    }
    /** Runs after the tap itself, for the map and for labels on it. */
    const twice = (e: MouseEvent) => {
      if (!this.tapped) return
      this.tapped = false
      const [x, y] = spot(e), at = performance.now(), b = this.before
      const again = b && at - b.at < 400 && Math.hypot(b.x - x, b.y - y) < 20
      this.before = again ? null : { x, y, at }
      if (again) this.onDouble(x, y, e.target)
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      this.sink = true
      this.onUser()
      measure()
      const d = e.deltaY * (e.deltaMode ? 33 : 1)
      // Browsers report a touchpad pinch as scrolling with Ctrl held. Swipes come as many small steps.
      const amount = e.ctrlKey ? clamp(d, -30, 30) * 0.01 : Math.abs(d) < 60 ? d * 0.0011 : clamp(d, -240, 240) * 0.0018
      this.zoomAt(...spot(e), amount)
    }
    const key = (e: KeyboardEvent) => {
      if (this.walker || this.landing) return
      const s = this.view.range * 0.12
      const pans: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }
      if (pans[e.key]) { begin(); this.pan(...pans[e.key]); this.onChange() }
      else if (e.key === '+' || e.key === '=') this.zoomBy(0.6)
      else if (e.key === '-') this.zoomBy(1.7)
      else return
      e.preventDefault()
    }
    const menu = (e: Event) => e.preventDefault()
    const map = el.closest<HTMLElement>('.map') ?? el
    map.addEventListener('pointerdown', down); map.addEventListener('pointermove', move)
    map.addEventListener('pointerup', lift); map.addEventListener('pointercancel', lift)
    map.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('keydown', key)
    el.addEventListener('contextmenu', menu); el.addEventListener('click', click); map.addEventListener('click', twice)
    return () => {
      map.removeEventListener('pointerdown', down); map.removeEventListener('pointermove', move)
      map.removeEventListener('pointerup', lift); map.removeEventListener('pointercancel', lift)
      map.removeEventListener('wheel', wheel); el.removeEventListener('keydown', key)
      el.removeEventListener('contextmenu', menu); el.removeEventListener('click', click); map.removeEventListener('click', twice)
    }
  }
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3) => { const l = Math.hypot(...a) || 1; return a.map((q) => q / l) as Vec3 }
/** Angle between unit vectors, exact even when tiny. */
const angleTo = (a: Vec3, b: Vec3) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b))
/** Turns a vector around an axis. */
function spin(v: Vec3, axis: Vec3, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle), x = cross(axis, v), d = dot(axis, v) * (1 - c)
  return v.map((q, i) => q * c + x[i] * s + axis[i] * d) as Vec3
}
