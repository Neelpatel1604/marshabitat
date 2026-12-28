import * as THREE from 'three'
import { localFrame, RADIUS, toXYZ, type Vec3 } from './geo'

/** Cells along one side, and how wide one is in metres: sharp close by, coarse out to 10 km. */
const N = 384, NEAR = 2.5, FAR = 50
const RAD = Math.PI / 180
/** How far above the ground a cell is looked at from, so that uneven data doesn't shade itself. */
const CLEAR = 0.25

/** Shared by everything that the sun shines on: how much of the sun the hills let through, near in red and far in green. */
export const hillLight = {
  uHill: { value: null as THREE.Texture | null }, uHillOn: { value: 0 },
  uHillE: { value: new THREE.Vector3() }, uHillN: { value: new THREE.Vector3() }, uHillO: { value: new THREE.Vector2() },
}
export const hillShade = /* glsl */ `
  uniform sampler2D uHill;
  uniform float uHillOn;
  uniform vec3 uHillE, uHillN;
  uniform vec2 uHillO;
  /** Sunlight that gets past the hills, for a place seen from the camera. */
  float hills(vec3 p) {
    if (uHillOn <= 0.0) return 1.0;
    vec2 q = vec2(dot(p, uHillE), dot(p, uHillN)) + uHillO, a = q / ${(N * NEAR).toFixed(1)}, b = q / ${(N * FAR).toFixed(1)};
    float da = max(abs(a.x), abs(a.y)), db = max(abs(b.x), abs(b.y));
    float far = mix(texture(uHill, b + 0.5).g, 1.0, smoothstep(0.40, 0.49, db));
    return mix(1.0, mix(texture(uHill, a + 0.5).r, far, smoothstep(0.40, 0.49, da)), uHillOn);
  }
`

/** Height in metres, at metres east and north of the middle. */
export type Heights = (x: number, y: number) => number

/** Heights on a square of cells round the middle, read between them. Null outside. */
export function grid(cells: Float32Array, n: number, cell: number) {
  return (x: number, y: number) => {
    const c = x / cell + n / 2 - 0.5, r = y / cell + n / 2 - 0.5
    if (c < 0 || r < 0 || c >= n - 1 || r >= n - 1) return null
    const i = Math.floor(c), j = Math.floor(r), u = c - i, v = r - j, k = j * n + i
    return (cells[k] * (1 - u) + cells[k + 1] * u) * (1 - v) + (cells[k + n] * (1 - u) + cells[k + n + 1] * u) * v
  }
}

/** Sunlight at a place: 1 in full sun, 0 behind a hill, and between them at a soft edge. sun points east, north and up. */
export function lightAt(height: (x: number, y: number) => number | null, x: number, y: number, h: number, sun: Vec3, step: number, reach: number, top: number) {
  const flat = Math.hypot(sun[0], sun[1])
  if (flat < 1e-3) return 1
  const e = sun[0] / flat, n = sun[1] / flat, rise = sun[2] / flat
  // The sun is a third of a degree wide, and dust softens its edge.
  const soft = 0.012
  let over = -1
  for (let d = step; d < reach; d *= 1.12) {
    if (rise > 0 && h + d * (rise - soft) > top) break
    const g = height(x + e * d, y + n * d)
    if (g === null) break
    // Curved ground drops away with distance.
    over = Math.max(over, (g - h - (d * d) / (2 * RADIUS)) / d - rise)
    if (over > soft) return 0
  }
  const t = Math.min(1, Math.max(0, (over + soft) / (2 * soft)))
  return 1 - t * t * (3 - 2 * t)
}

/**
 * Shadows that hills throw, worked out from the heights on the map, for somebody who walks. It works a few thousandths
 * of a second for each picture, so that walking stays smooth, and shows the last result until the next is ready.
 */
export class Hills {
  /** True while a new one is being worked out. */
  busy = false
  private job: Generator<void> | null = null
  private key = ''
  private seen = { version: -1, when: 0 }
  private at: { lon: number; lat: number } | null = null
  private home: { lon: number; lat: number } | null = null
  private cells = [new Float32Array(N * N), new Float32Array(N * N)]
  private read = false

  update(eye: Vec3, at: { lon: number; lat: number } | null, sun: Vec3, reader: () => (lon: number, lat: number) => number | null, version: number, now: number, ready: boolean) {
    const u = hillLight
    if (!at) { u.uHillOn.value = 0; this.home = this.at = this.job = null; this.busy = false; this.key = ''; return }
    const f = localFrame(at.lon, at.lat), dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const moved = !this.at || Math.hypot((at.lon - this.at.lon) * RAD * RADIUS * Math.cos(at.lat * RAD), (at.lat - this.at.lat) * RAD * RADIUS) > (N * NEAR) / 5
    const key = sun.map((v) => v.toFixed(3)).join()
    if (this.seen.version !== version) this.seen = { version, when: now }
    // New ground usually comes in many pieces, so it waits for a quiet moment.
    const quiet = ready && now - this.seen.when > 200, fresh = !this.read && quiet
    if (moved || key !== this.key || (fresh && !this.job)) {
      if (moved) { this.at = { lon: at.lon, lat: at.lat }; this.read = false }
      this.key = key
      const fr = moved ? f : localFrame(this.at!.lon, this.at!.lat)
      this.job = this.work({ ...this.at! }, [dot(sun, fr.east), dot(sun, fr.north), dot(sun, fr.up)], reader, !this.read)
      this.read = quiet
    } else if (this.seen.when === now) this.read = false
    if (this.job) { const end = performance.now() + 9; while (performance.now() < end) if (this.job.next().done) { this.job = null; break } }
    this.busy = !!this.job || !this.read
    if (this.home) {
      const h = localFrame(this.home.lon, this.home.lat), zero = toXYZ(this.home.lon, this.home.lat, 0), from = eye.map((v, i) => v - zero[i]) as Vec3
      u.uHillE.value.set(...h.east); u.uHillN.value.set(...h.north); u.uHillO.value.set(dot(from, h.east), dot(from, h.north))
      u.uHillOn.value = 1
    }
  }

  private *work(home: { lon: number; lat: number }, sun: Vec3, reader: () => (lon: number, lat: number) => number | null, read: boolean): Generator<void> {
    const k = RAD * RADIUS, wide = k * Math.cos(home.lat * RAD), sizes = [NEAR, FAR]
    if (read) for (const [i, cell] of sizes.entries()) for (let r = 0; r < N; r++) {
      // A new reader for each row, as tiles may go away between pictures.
      const ground = reader(), lat = home.lat + ((r + 0.5 - N / 2) * cell) / k
      for (let c = 0; c < N; c++) this.cells[i][r * N + c] = ground(home.lon + ((c + 0.5 - N / 2) * cell) / wide, lat) ?? 0
      yield
    }
    const [near, far] = sizes.map((cell, i) => grid(this.cells[i], N, cell)), both = (x: number, y: number) => near(x, y) ?? far(x, y)
    const data = new Uint8Array(N * N * 4)
    let top = -1e9
    for (const c of this.cells) for (const h of c) if (h > top) top = h
    for (const [i, cell] of sizes.entries()) for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const j = r * N + c, x = (c + 0.5 - N / 2) * cell, y = (r + 0.5 - N / 2) * cell
        data[j * 4 + i] = 255 * lightAt(i ? far : both, x, y, this.cells[i][j] + CLEAR * (i ? 20 : 1), sun, cell * 2, (N * FAR) / 2, top)
      }
      yield
    }
    const t = new THREE.DataTexture(data, N, N)
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
    hillLight.uHill.value?.dispose(); hillLight.uHill.value = t
    this.home = home
  }

  dispose() { hillLight.uHill.value?.dispose(); hillLight.uHill.value = null; hillLight.uHillOn.value = 0 }
}
