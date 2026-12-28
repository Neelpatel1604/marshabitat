import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { localFrame, RADIUS, toXYZ, type Vec3 } from '../mars/geo'
import type { Planet } from '../mars/planet'
import { apart, type Trip } from './missions'

const INK = '#f8ece0', SHADE = '#1a100c'

const disc = () => {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = SHADE; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill()
  g.fillStyle = '#9fd0e8'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Draws where a rover drove, lying on the ground, with a dot for every stop. */
export class PathView {
  readonly group = new THREE.Group()
  private geo: LineGeometry | null = null
  private dots: THREE.Points | null = null
  private dotGeo = new THREE.BufferGeometry()
  private map = disc()
  private origin: Vec3 = [0, 0, 0]
  private spots: Vec3[] = []
  private trip: Trip | null = null
  private seen = -1
  private when = 0
  private lift = 0
  /** Seen through hills the line is only faint, so that it is never lost. */
  private mats = [
    new LineMaterial({ color: SHADE, linewidth: 7, transparent: true, opacity: 0.5, depthWrite: false }),
    new LineMaterial({ color: INK, linewidth: 3.2, transparent: true, depthWrite: false }),
    new LineMaterial({ color: INK, linewidth: 2, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false }),
  ]
  private dotMat = new THREE.PointsMaterial({ map: this.map, size: 11, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false })
  onChange = () => {}
  /** Someone stands beside the line, so it has a width on the ground instead of on the screen. */
  near = false

  private clear() {
    this.group.clear(); this.geo?.dispose(); this.geo = null; this.dots = null; this.spots = []
  }

  private build(trip: Trip, planet: Planet, range: number) {
    this.clear()
    const all = trip.path.length > 1 ? trip.path : trip.stops.map((s) => [s.lon, s.lat] as [number, number])
    const mid = trip.path.length > 1 ? all[all.length >> 1] : all[0], up = localFrame(...mid).up
    const o = toXYZ(mid[0], mid[1], planet.groundAt(mid[0], mid[1])?.height ?? 0)
    this.origin = o
    // The line floats a little higher from further away, where the ground drawn is coarser.
    this.lift = this.near ? 0.12 : Math.max(0.25, range * 0.0015)
    const at = (lon: number, lat: number, h = this.lift) => {
      const p = toXYZ(lon, lat, (planet.groundAt(lon, lat)?.height ?? 0) + h)
      return [p[0] - o[0], p[1] - o[1], p[2] - o[2]] as Vec3
    }
    if (trip.path.length > 1) {
      this.geo = new LineGeometry()
      this.geo.setPositions(trip.path.flatMap(([a, b]) => at(a, b)))
      this.mats.forEach((m, i) => { const l = new Line2(this.geo!, m); l.renderOrder = 5 + i; l.frustumCulled = false; this.group.add(l) })
    }
    // Places felt or seen from far away get a marker, but no dot here.
    this.spots = trip.stops.map((s) => (apart(s, trip.stops[0]) > 60000 ? { ...s, lon: mid[0], lat: mid[1] } : s)).map((s) => at(s.lon, s.lat))
    this.dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(this.spots.flat(), 3))
    this.dots = new THREE.Points(this.dotGeo, this.dotMat)
    this.dots.frustumCulled = false; this.dots.renderOrder = 9
    this.group.add(this.dots)
    this.up = up
  }
  private up: Vec3 = [0, 1, 0]

  update(planet: Planet, eye: Vec3, trip: Trip | null, range: number, size: { width: number; height: number }, ratio: number) {
    if (trip !== this.trip) { this.trip = trip; this.seen = -1; this.when = 0 }
    if (!trip) { if (this.group.children.length) this.clear(); return }
    const now = performance.now()
    // Finer ground keeps arriving, so the line is laid down again, but not on every frame.
    const lift = this.near ? 0.12 : Math.max(0.25, range * 0.0015), moved = Math.abs(Math.log(lift / this.lift)) > 0.35
    if ((planet.version !== this.seen || moved) && (now - this.when > 350 || !this.group.children.length)) {
      this.build(trip, planet, range); this.seen = planet.version; this.when = now
    } else if (planet.version !== this.seen || moved) setTimeout(this.onChange, 380)
    const p = this.origin
    this.group.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
    // Nothing is drawn when the site is round the far side of the planet, or too small to see.
    const r = Math.hypot(...eye), facing = (eye[0] * this.up[0] + eye[1] * this.up[1] + eye[2] * this.up[2]) / r > RADIUS / r - 0.02
    this.group.visible = facing && range < 1.5e6
    this.mats.forEach((m, i) => {
      m.resolution.set(size.width, size.height)
      if (m.worldUnits !== this.near) { m.worldUnits = this.near; m.needsUpdate = true }
      m.linewidth = this.near ? [0.34, 0.2, 0.12][i] : [7, 3.2, 2][i]
    })
    this.dotMat.size = (range > 30000 ? 0 : range > 6000 ? 6 : 11) * ratio
    if (this.dots) this.dots.visible = range <= 30000
  }

  /** For the browser checks. */
  get state() { return { shown: this.group.visible, points: this.trip?.path.length ?? 0, stops: this.spots.length } }

  /** The stop drawn nearest to a pixel, or null if none is close. */
  hit(x: number, y: number, cam: THREE.Camera, size: { width: number; height: number }) {
    if (!this.group.visible || !this.dots?.visible) return null
    const v = new THREE.Vector3(); let best: number | null = null, near = 24
    this.spots.forEach((s, i) => {
      v.set(...s).add(this.group.position).project(cam)
      if (v.z > 1) return
      const d = Math.hypot(((v.x + 1) / 2) * size.width - x, ((1 - v.y) / 2) * size.height - y)
      if (d < near) { near = d; best = i }
    })
    return best
  }

  dispose() { this.clear(); this.dotGeo.dispose(); this.dotMat.dispose(); this.map.dispose(); this.mats.forEach((m) => m.dispose()) }
}
