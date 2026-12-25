import { localFrame, RADIUS, toXYZ, wrapLon, type Vec3 } from './geo'

export interface View { lon: number; lat: number; range: number; heading: number; tilt: number }

const RAD = Math.PI / 180
export const GLOBE: View = { lon: -128, lat: 14, range: 8.4e6, heading: 0, tilt: 0 }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/** The further out you are, the less the view may lean, so the planet stays in frame. */
export const maxTilt = (range: number) => clamp(88 - Math.max(0, Math.log10(range / 60000)) * 40, 0, 88)

/** Orbits a point on the ground: drag to move, pinch or scroll to zoom, two fingers to turn and tilt. */
export class OrbitView {
  view: View = { ...GLOBE }
  onChange = () => {}
  onUser = () => {}
  /** A quick press in one spot, in pixels from the top left of the map. */
  onTap = (_x: number, _y: number) => {}
  /** Closest allowed range at a place. */
  minRange: (lon: number, lat: number) => number = () => 500
  ground: (lon: number, lat: number) => number | null = () => null
  position: Vec3 = [0, 0, RADIUS * 3]
  altitude = 0
  private targetHeight = 0
  private flight: { from: View; to: View; start: number; ms: number; hop: number } | null = null
  private goal: number | null = null
  private pointers = new Map<number, { x: number; y: number }>()
  /** True while the view is still easing to the height of the ground. */
  private settling = false
  private button = 0
  private press: { x: number; y: number; at: number } | null = null

  get moving() { return this.settling || this.flight !== null || this.goal !== null }

  flyTo(to: View, ms = 3200) {
    const from = { ...this.view }
    const d = Math.acos(clamp(dot(localFrame(from.lon, from.lat).up, localFrame(to.lon, to.lat).up), -1, 1)) * RADIUS
    this.goal = null
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || ms === 0) { this.view = { ...to }; this.flight = null; this.onChange(); return }
    const peak = Math.max(from.range, to.range, Math.min(d * 1.4, 9e6))
    this.flight = { from, to, start: performance.now(), ms, hop: Math.log(peak / Math.max(from.range, to.range)) }
    this.onChange()
  }

  zoomBy(factor: number) {
    this.flight = null
    this.goal = this.limit((this.goal ?? this.view.range) * factor)
    this.onChange()
  }

  private limit(r: number) { return clamp(r, this.minRange(this.view.lon, this.view.lat), 2.2e7) }

  /** Moves the target by metres to the right and up the screen. */
  pan(right: number, up: number) {
    const v = this.view, h = v.heading * RAD
    const k = 180 / Math.PI / RADIUS
    const e = right * Math.cos(h) + up * Math.sin(h), n = -right * Math.sin(h) + up * Math.cos(h)
    v.lat = clamp(v.lat + n * k, -89.5, 89.5)
    v.lon = wrapLon(v.lon + (e * k) / Math.max(0.08, Math.cos(v.lat * RAD)))
  }

  update(now: number) {
    const v = this.view
    if (this.flight) {
      const f = this.flight, t = clamp((now - f.start) / f.ms, 0, 1), k = ease(t)
      const lon = wrapLon(f.to.lon - f.from.lon), head = wrapLon(f.to.heading - f.from.heading)
      v.lon = wrapLon(f.from.lon + lon * k)
      v.lat = f.from.lat + (f.to.lat - f.from.lat) * k
      v.heading = f.from.heading + head * k
      v.tilt = f.from.tilt + (f.to.tilt - f.from.tilt) * k
      v.range = Math.exp(Math.log(f.from.range) * (1 - k) + Math.log(f.to.range) * k + Math.max(0, f.hop) * Math.sin(Math.PI * k))
      if (t >= 1) this.flight = null
    } else if (this.goal !== null) {
      v.range *= (this.goal / v.range) ** 0.22
      if (Math.abs(Math.log(this.goal / v.range)) < 0.004) { v.range = this.goal; this.goal = null }
    } else {
      v.range = this.limit(v.range)
    }
    const tilt = Math.min(v.tilt, maxTilt(v.range))
    const g = this.ground(v.lon, v.lat)
    if (g !== null) {
      const d = g - this.targetHeight
      this.settling = Math.abs(d) >= v.range * 0.0005 && Math.abs(d) <= v.range
      this.targetHeight += this.settling ? d * 0.25 : d
    }
    const { east, north, up } = localFrame(v.lon, v.lat)
    const target = toXYZ(v.lon, v.lat, this.targetHeight)
    const h = v.heading * RAD, t = tilt * RAD
    const fwd = [0, 1, 2].map((i) => north[i] * Math.cos(h) + east[i] * Math.sin(h))
    let p = [0, 1, 2].map((i) => target[i] + v.range * (up[i] * Math.cos(t) - fwd[i] * Math.sin(t))) as Vec3
    // Never sink below the ground under the camera.
    let r = Math.hypot(...p)
    const lat = Math.asin(p[1] / r) / RAD, lon = Math.atan2(-p[2], p[0]) / RAD
    const floor = (this.ground(lon, lat) ?? this.targetHeight) + RADIUS + 1.8
    if (r < floor) { p = p.map((q) => (q * floor) / r) as Vec3; r = floor }
    this.position = p
    this.altitude = r - floor + 1.8
    return { eye: p, target, up: tilt < 1 ? (fwd as Vec3) : up }
  }

  attach(el: HTMLElement, fov: number) {
    const perPixel = () => (2 * Math.tan((fov * RAD) / 2) * this.view.range) / el.clientHeight
    const begin = () => { this.flight = null; this.goal = null; this.onUser() }
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.button = e.button
      this.press = this.pointers.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, at: performance.now() } : null
      begin()
    }
    const move = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId)
      if (!p) return
      if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 8) this.press = null
      const dx = e.clientX - p.x, dy = e.clientY - p.y
      const v = this.view
      if (this.pointers.size === 1) {
        if (this.button === 2 || e.shiftKey || e.ctrlKey) {
          v.heading = wrapLon(v.heading + dx * 0.35)
          v.tilt = clamp(Math.min(v.tilt, maxTilt(v.range)) - dy * 0.3, 0, maxTilt(v.range))
        } else {
          const s = perPixel()
          this.pan(-dx * s, (dy * s) / Math.max(0.3, Math.cos(Math.min(v.tilt, maxTilt(v.range)) * RAD)))
        }
      } else if (this.pointers.size === 2) {
        const o = [...this.pointers].find(([id]) => id !== e.pointerId)![1]
        const a = { x: p.x - o.x, y: p.y - o.y }, b = { x: e.clientX - o.x, y: e.clientY - o.y }
        v.range = this.limit((v.range * Math.hypot(a.x, a.y)) / Math.max(10, Math.hypot(b.x, b.y)))
        v.heading = wrapLon(v.heading - (Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) / RAD)
        v.tilt = clamp(Math.min(v.tilt, maxTilt(v.range)) - dy * 0.16, 0, maxTilt(v.range))
      }
      p.x = e.clientX; p.y = e.clientY
      this.onChange()
    }
    const lift = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId)
      if (this.pointers.size) this.button = 0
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
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      this.onUser()
      this.zoomBy(Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * 0.0022))
    }
    const key = (e: KeyboardEvent) => {
      const s = this.view.range * 0.12
      const pans: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }
      if (pans[e.key]) { begin(); this.pan(...pans[e.key]); this.onChange() }
      else if (e.key === '+' || e.key === '=') this.zoomBy(0.6)
      else if (e.key === '-') this.zoomBy(1.7)
      else return
      e.preventDefault()
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift)
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('keydown', key)
    el.addEventListener('contextmenu', menu); el.addEventListener('click', click)
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', lift); el.removeEventListener('pointercancel', lift)
      el.removeEventListener('wheel', wheel); el.removeEventListener('keydown', key)
      el.removeEventListener('contextmenu', menu); el.removeEventListener('click', click)
    }
  }
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
