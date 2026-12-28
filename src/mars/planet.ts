import * as THREE from 'three'
import { hillLight } from './hills'
import type { Sky } from './light'
import {
  ancestor, fromXYZ, localFrame, lonLatToTile, overlaps, RADIUS, tileBox, tileKey, tileMetres, toXYZ, uvInAncestor,
  type TileId, type Uv, type Vec3,
} from './geo'
import { alike, CELLS, decodeHeights, resample, SIDE } from './heights'
import { skyFragment, skyVertex, tileFragment, tileVertex } from './shaders'
import type { ImageSource, Sources } from './sources'

interface Layer { tex: THREE.Texture; z: number; own: boolean }
type Images = 'colour' | 'gray' | 'detail'

interface Tile {
  id: TileId
  parent: Tile | null
  children: Tile[] | null
  state: 'idle' | 'loading' | 'ready'
  heights: Float32Array | null
  /** Level the heights really came from. */
  heightLevel: number
  layers: Partial<Record<Images, Layer>>
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial | THREE.ShaderMaterial[]> | null
  material: THREE.ShaderMaterial | null
  /** Quarters of the mesh being drawn, as bits. The other quarters are covered by finer tiles or out of view. */
  parts: number
  centre: Vec3
  /** Average, lowest and highest ground in metres. */
  level0: number
  low: number
  high: number
  radius: number
  maxLevel: number
  used: number
  priority: number
  retryAt: number
  /** Points around the ground of this tile, to tell whether it is in view. */
  block: Vec3[] | null
}

export interface Spot { lon: number; lat: number }
/** The view at the end of a flight. */
export interface Ahead { camera: THREE.PerspectiveCamera; eye: Vec3; focus: Spot }
interface Look { cam: Vec3; focal: number; horizon: number; show: boolean; want: Tile[]; spots: Spot[]; /** Ground in the middle of the view. */ middle: Vec3; /** Metres from the camera down to the ground. */ above: number }

const MAX_REQUESTS = 16
/** Tiles away from the middle of the view that may load at once while nearer ones are still missing. */
const ASIDE = 4, NEAR = 24
/** A tile is divided once it covers more than this many screen pixels. */
const SPLIT = 560
const N = CELLS + 1

const ALL = 15, HALF = CELLS / 2, MID = N * N
/** Vertices along the edges and the two middle lines are repeated lower down, for the skirts. */
const EDGE: number[] = []
const lower = new Map<number, number>()
for (let i = 0; i < N * N; i++) {
  const r = Math.floor(i / N), c = i % N
  if (r % HALF && c % HALF) continue
  lower.set(i, MID + EDGE.length)
  EDGE.push(i)
}
/** Triangles in four equal runs, one for each quarter, so that a tile can be drawn without the quarters that finer tiles cover. */
function sharedIndex() {
  const out: number[] = []
  for (let q = 0; q < 4; q++) {
    const c0 = (q & 1) * HALF, r0 = (q >> 1) * HALF, c1 = c0 + HALF, r1 = r0 + HALF
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      const a = r * N + c, b = a + 1, d = a + N, e = d + 1
      out.push(a, d, b, b, d, e)
    }
    // Skirts hang below each edge so neighbouring detail levels never show a gap. Anticlockwise as seen from above.
    const edge: number[] = []
    for (let r = r0; r < r1; r++) edge.push(r * N + c0)
    for (let c = c0; c < c1; c++) edge.push(r1 * N + c)
    for (let r = r1; r > r0; r--) edge.push(r * N + c1)
    for (let c = c1; c > c0; c--) edge.push(r0 * N + c)
    edge.forEach((v, i) => { const w = edge[(i + 1) % edge.length], s = lower.get(v)!, u = lower.get(w)!; out.push(v, s, w, w, s, u) })
  }
  return new THREE.BufferAttribute(new Uint16Array(out), 1)
}

export class Planet {
  readonly group = new THREE.Group()
  /** Called when something changed and a new frame is needed. */
  onChange = () => {}
  private roots: Tile[]
  private index = sharedIndex()
  private queue: Tile[] = []
  private active = 0
  /** How many of those are near the middle of the view. */
  private near = 0
  private frame = 0
  /** Tiles in view that aren't there yet. */
  private pending = 0
  private warmed = ''
  private live = new Set<Tile>()
  private blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  readonly shared = { uCentre: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uFade: { value: 5e4 }, uReal: { value: 0 }, uDust: { value: 1 }, uBeam: { value: 1 }, uGlow: { value: 1 }, ...hillLight }
  /** Uniforms for shadows and rings of placed objects, relative to the camera. */
  readonly marks = {
    uBars: { value: 0 }, uRings: { value: 0 },
    uBarA: { value: Array.from({ length: 24 }, () => new THREE.Vector3()) },
    uBarB: { value: Array.from({ length: 24 }, () => new THREE.Vector3(0, 1, 0)) },
    uBarR: { value: new Array<number>(24).fill(0) },
    uShade: { value: null as THREE.Texture | null }, uShadeM: { value: new THREE.Matrix4() }, uShadeOn: { value: 0 },
    uRing: { value: Array.from({ length: 32 }, () => new THREE.Vector4()) },
    uLamps: { value: 0 }, uNight: { value: 0 }, uLamp: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
    uIce: { value: new THREE.Texture() as THREE.Texture }, uIceDepth: { value: -1 },
    // Made-up detail while walking. See walk/extra.ts.
    uMade: { value: 0 }, uMadeE: { value: new THREE.Vector3() }, uMadeN: { value: new THREE.Vector3() }, uMadeO: { value: new THREE.Vector2() },
  }
  private sky: THREE.Mesh
  private frustum = new THREE.Frustum()
  private m = new THREE.Matrix4()
  private sphere = new THREE.Sphere()
  failed = 0
  /** Goes up whenever finer ground has loaded. */
  version = 0

  constructor(private src: Sources, private cap = 700, private anisotropy = 4) {
    this.blank.needsUpdate = true
    this.roots = [this.make({ z: 0, x: 0, y: 0 }, null), this.make({ z: 0, x: 1, y: 0 }, null)]
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.ShaderMaterial({
        vertexShader: skyVertex, fragmentShader: skyFragment, uniforms: this.shared,
        side: THREE.BackSide, depthWrite: false, depthTest: false,
      }),
    )
    this.sky.frustumCulled = false
    this.sky.renderOrder = -1
    this.group.add(this.sky)
  }

  private make(id: TileId, parent: Tile | null): Tile {
    const { levels, siteBox, ctxBox, zones } = this.src
    const deepest = Math.max(levels.planet, ...zones.filter((z) => overlaps(id, z.box)).map((z) => z.max))
    const b = tileBox(id)
    // Start from the parent's average height, since the ground can be 8 km below or 21 km above datum.
    const centre = toXYZ((b.west + b.east) / 2, (b.south + b.north) / 2, parent?.level0 ?? 0)
    return {
      id, parent, centre, level0: parent?.level0 ?? 0, children: null, state: 'idle', heights: null, heightLevel: 0, layers: {}, mesh: null, material: null, parts: 0, low: parent?.low ?? -8200, high: parent?.high ?? 21300,
      radius: id.z === 0 ? RADIUS * 1.5 : tileMetres(id.z) * 0.75 + 3000 / 2 ** Math.max(0, id.z - 7),
      maxLevel: Math.max(deepest, overlaps(id, siteBox) ? levels.site : overlaps(id, ctxBox) ? levels.region : 0),
      used: 0, priority: 0, retryAt: 0, block: null,
    }
  }

  get idle() { return this.active === 0 && this.queue.length === 0 }
  get ready() { return this.roots.every((r) => r.state === 'ready') }
  get tileCount() { return this.live.size }

  /** cam is the camera position in the planet frame; the camera itself stays at the origin. */
  update(camera: THREE.PerspectiveCamera, cam: Vec3, sun: Vec3, pixelHeight: number, sky: Sky | null, focus: Spot, ahead: Ahead | null = null) {
    this.shared.uReal.value = sky ? 1 : 0
    this.shared.uDust.value = sky?.dust ?? 1
    this.shared.uBeam.value = sky?.beam ?? 1
    this.shared.uGlow.value = sky?.glow ?? 1
    this.frame++
    this.shared.uCentre.value.set(-cam[0], -cam[1], -cam[2])
    this.shared.uSun.value.set(...sun)
    const focal = pixelHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))
    // Below the first level with photos there is only the planet map. That is drawn beyond about this distance.
    this.shared.uFade.value = (tileMetres(this.src.gray.minLevel - 1) * focal) / SPLIT
    for (const t of this.live) { t.mesh!.visible = false; t.parts = 0 }
    let queue = this.look(camera, cam, focal, focus, true)
    // During a flight only the ground at its end is fetched, until all of that is there.
    if (ahead) {
      const there = this.look(ahead.camera, ahead.eye, focal, ahead.focus, false)
      if (this.pending) queue = there
    }
    const goal = ahead ?? { eye: cam, focus }
    this.warm(goal.focus, goal.eye, focal)
    this.queue = queue.sort((a, b) => a.priority - b.priority)
    while (this.active < MAX_REQUESTS && this.queue.length) {
      const t = this.queue[0]
      if (t.priority > NEAR && this.near > 0 && this.active - this.near >= ASIDE) break
      this.queue.shift()
      this.load(t)
    }
    if (this.frame % 40 === 0) this.prune()
  }

  /** Goes through the tiles in view of a camera. Gives those still to be fetched, and shows the others if asked. */
  private look(camera: THREE.PerspectiveCamera, cam: Vec3, focal: number, focus: Spot, show: boolean) {
    const r = Math.hypot(...cam), under = fromXYZ(cam), want: Tile[] = []
    this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.m)
    // Ground beyond this distance is hidden by the curve of the planet, allowing for tall mountains.
    const horizon = Math.sqrt(Math.max(0, r * r - (RADIUS - 8200) ** 2)) + 420000
    const middle = toXYZ(focus.lon, focus.lat, this.groundAt(focus.lon, focus.lat)?.height ?? 0), above = Math.max(2, under.height - (this.groundAt(under.lon, under.lat)?.height ?? -8200))
    this.pending = 0
    for (const t of this.roots) this.visit(t, { cam, focal, horizon, show, want, spots: [under, focus], middle, above })
    return want
  }

  /** Starts fetching our own files for the middle of the view at every level at once, instead of one level after another. */
  private warm({ lon, lat }: Spot, cam: Vec3, focal: number) {
    const p = toXYZ(lon, lat, this.groundAt(lon, lat)?.height ?? 0), d = Math.max(1, Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]))
    const z = Math.floor(Math.log2((tileMetres(0) * focal) / d / SPLIT)) + 1
    const t = lonLatToTile(lon, lat, Math.min(17, Math.max(0, z))), key = tileKey(t)
    if (key === this.warmed) return
    this.warmed = key
    for (let k = 3; k <= t.z; k++) this.src.warm?.(ancestor(t, k))
  }

  private distance(t: Tile, cam: Vec3) {
    return Math.hypot(t.centre[0] - cam[0], t.centre[1] - cam[1], t.centre[2] - cam[2])
  }

  private seen(t: Tile, { cam, horizon, spots }: Look) {
    if (t.id.z === 0) return true
    // The height of the ground is needed under the camera and in the middle of the view, whatever is in sight.
    const b = tileBox(t.id)
    if (spots.some((s) => s.lon >= b.west && s.lon < b.east && s.lat >= b.south && s.lat < b.north)) return true
    if (this.distance(t, cam) - t.radius > horizon) return false
    this.sphere.center.set(t.centre[0] - cam[0], t.centre[1] - cam[1], t.centre[2] - cam[2])
    this.sphere.radius = t.radius
    if (!this.frustum.intersectsSphere(this.sphere)) return false
    if (t.id.z < 5) return true
    // A ball around a wide tile reaches far above and below the ground, so look at the ground's own block too.
    // Finer ground may stick out a little. The top is raised for the curve of the planet between the points.
    const spare = 30 + tileMetres(t.id.z) * 0.015, half = tileMetres(t.id.z) / 2
    if (!t.block) {
      t.block = []
      for (const h of [t.low - spare, t.high + spare + (half * half) / RADIUS / 4]) for (let i = 0; i < 9; i++) t.block.push(toXYZ(b.west + ((b.east - b.west) * (i % 3)) / 2, b.south + ((b.north - b.south) * Math.floor(i / 3)) / 2, h))
    }
    return this.frustum.planes.every(({ normal: n, constant }) => t.block!.some((p) => n.x * (p[0] - cam[0]) + n.y * (p[1] - cam[1]) + n.z * (p[2] - cam[2]) + constant >= 0))
  }

  /** Far ground seen almost edge-on is squeezed on the screen, so it needs less detail. */
  private slant(d: number, { above }: Look) { return Math.min(2, Math.max(1, Math.sqrt((0.1 * d) / above))) }

  private visit(t: Tile, look: Look) {
    const { cam, focal } = look
    t.used = this.frame
    const d = Math.max(1, this.distance(t, cam) - t.radius * 0.72)
    if (t.state !== 'ready') {
      this.pending++
      if (t.state !== 'idle' || t.retryAt > performance.now()) return
      // The middle of the view first, at every level, and from coarse to fine.
      const m = look.middle, size = tileMetres(t.id.z), away = Math.max(0, Math.hypot(t.centre[0] - m[0], t.centre[1] - m[1], t.centre[2] - m[2]) / size - 0.75)
      t.priority = t.id.z + 10 * Math.log2(1 + away)
      look.want.push(t)
      return
    }
    let parts = ALL
    if (t.id.z < t.maxLevel && (tileMetres(t.id.z) / d) * focal > SPLIT * this.slant(d, look)) {
      if (!t.children) {
        const { z, x, y } = t.id
        t.children = [0, 1, 2, 3].map((i) => this.make({ z: z + 1, x: x * 2 + (i & 1), y: y * 2 + (i >> 1) }, t))
      }
      t.children.forEach((c, i) => {
        c.used = this.frame
        const seen = this.seen(c, look)
        if (seen) this.visit(c, look)
        // This tile fills in for finer ones that aren't there yet.
        if (!seen || c.state === 'ready') parts &= ~(1 << i)
      })
    }
    if (!look.show || !parts) return
    const m = t.mesh!
    t.parts = parts
    m.visible = true
    m.position.set(t.centre[0] - cam[0], t.centre[1] - cam[1], t.centre[2] - cam[2])
    m.geometry.clearGroups()
    m.material = parts === ALL ? t.material! : [t.material!]
    if (parts !== ALL) for (let q = 0; q < 4; q++) if (parts & (1 << q)) m.geometry.addGroup((q * this.index.count) / 4, this.index.count / 4, 0)
  }

  private async load(t: Tile) {
    t.state = 'loading'
    this.active++
    const near = t.priority <= NEAR
    if (near) this.near++
    try {
      const photo = this.loadImage(t, 'gray')
      // Under a photo only the broad colour of the planet map shows, and level 6 holds that already.
      const colour = t.id.z === 7 ? photo.then(() => (this.src.gray.whole?.(t.id) ? this.inherit(t, 'colour') : this.loadImage(t, 'colour'))) : this.loadImage(t, 'colour')
      const [h] = await Promise.all([this.loadHeights(t), colour, photo, this.loadImage(t, 'detail')])
      t.heights = h.data
      t.heightLevel = h.level
      if (!t.layers.colour) throw new Error('No colour image')
      this.build(t)
      t.state = 'ready'
      this.version++
      this.live.add(t)
    } catch (e) {
      this.failed++
      t.state = 'idle'
      t.retryAt = performance.now() + 5000
      setTimeout(() => this.onChange(), 5100)
      console.warn('Tile failed', t.id, e)
    } finally {
      this.active--
      if (near) this.near--
      this.onChange()
    }
  }

  private async loadHeights(t: Tile) {
    const more = this.src.relief
    for (let z = Math.min(t.id.z, Math.max(this.src.heights.maxLevel, more?.maxLevel ?? 0)); z >= 0; z--) {
      // A parent already knows that nothing finer exists above its own source level.
      if (t.parent && z < t.id.z && z > t.parent.heightLevel) continue
      const id = z === t.id.z ? t.id : ancestor(t.id, z), p = await this.src.heights.get(id)
      const h = p ? decodeHeights(p.bytes, p.extra[0], p.extra[1]) : more && z >= more.minLevel && z <= more.maxLevel ? await more.get(id) : null
      if (!h) continue
      // The online heights hold some tiles of other places. The ground of the tile above shows which.
      if (!p && z === t.id.z && t.parent && !alike(h, resample(t.parent.heights!, uvInAncestor(t.id, z - 1)))) continue
      return { data: z === t.id.z ? h : resample(h, uvInAncestor(t.id, z)), level: z }
    }
    throw new Error('No height data')
  }

  /** Uses the tile above's picture. */
  private inherit(t: Tile, kind: Images) {
    const p = t.parent?.layers[kind]
    if (p) t.layers[kind] = { tex: p.tex, z: p.z, own: false }
  }

  private async loadImage(t: Tile, kind: Images) {
    const s: ImageSource = this.src[kind], inherit = () => this.inherit(t, kind)
    if (t.id.z < s.minLevel) return
    if (t.id.z > s.maxLevel || (kind === 'detail' && !overlaps(t.id, this.src.siteBox) && !this.src.zones.some((z) => overlaps(t.id, z.box)))) return inherit()
    const bmp = await s.load(t.id)
    if (!bmp) return inherit()
    const tex = new THREE.Texture(bmp)
    tex.flipY = false
    tex.colorSpace = kind === 'colour' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    tex.anisotropy = this.anisotropy
    tex.needsUpdate = true
    t.layers[kind] = { tex, z: t.id.z, own: true }
  }

  private build(t: Tile) {
    const b = tileBox(t.id), h = t.heights!
    if (t.id.z > 0) {
      t.level0 = h.reduce((a, v) => a + v, 0) / h.length
      t.low = Infinity; t.high = -Infinity; t.block = null
      for (const v of h) { t.low = Math.min(t.low, v); t.high = Math.max(t.high, v) }
      t.centre = toXYZ((b.west + b.east) / 2, (b.south + b.north) / 2, t.level0)
    }
    const p = new Float64Array(SIDE * SIDE * 3)
    const step = (b.east - b.west) / CELLS
    let peak = 0
    for (let r = 0; r < SIDE; r++) {
      const lat = Math.max(-90, Math.min(90, b.north - (r - 1) * step))
      for (let c = 0; c < SIDE; c++) {
        const i = r * SIDE + c
        const v = toXYZ(b.west + (c - 1) * step, lat, h[i])
        p[i * 3] = v[0] - t.centre[0]; p[i * 3 + 1] = v[1] - t.centre[1]; p[i * 3 + 2] = v[2] - t.centre[2]
      }
    }
    const count = N * N + EDGE.length
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2)
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c, k = ((r + 1) * SIDE + c + 1) * 3
      const e = k + 3, w = k - 3, n = k - SIDE * 3, s = k + SIDE * 3
      const ax = p[e] - p[w], ay = p[e + 1] - p[w + 1], az = p[e + 2] - p[w + 2]
      const bx = p[n] - p[s], by = p[n + 1] - p[s + 1], bz = p[n + 2] - p[s + 2]
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
      const l = Math.hypot(nx, ny, nz)
      if (l > 1e-9) { nx /= l; ny /= l; nz /= l } else { nx = 0; ny = b.north > 0 ? 1 : -1; nz = 0 }
      pos.set([p[k], p[k + 1], p[k + 2]], i * 3)
      nor.set([nx, ny, nz], i * 3)
      uv.set([c / CELLS, r / CELLS], i * 2)
      peak = Math.max(peak, Math.hypot(p[k], p[k + 1], p[k + 2]))
    }
    const drop = 1 - Math.max(3, tileMetres(t.id.z) * 0.02) / RADIUS
    EDGE.forEach((v, j) => {
      const i = N * N + j
      for (let a = 0; a < 3; a++) {
        pos[i * 3 + a] = (pos[v * 3 + a] + t.centre[a]) * drop - t.centre[a]
        nor[i * 3 + a] = nor[v * 3 + a]
      }
      uv[i * 2] = uv[v * 2]; uv[i * 2 + 1] = uv[v * 2 + 1]
    })
    t.radius = peak
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setIndex(this.index)
    const { colour, gray, detail } = t.layers
    const at = (l?: Layer) => {
      const u: Uv = l ? uvInAncestor(t.id, l.z) : { scale: 1, dx: 0, dy: 0 }
      return { value: new THREE.Vector3(u.scale, u.dx, u.dy) }
    }
    const mat = new THREE.ShaderMaterial({
      vertexShader: tileVertex, fragmentShader: tileFragment,
      uniforms: {
        ...this.shared, ...this.marks,
        uColor: { value: colour!.tex }, uColorUv: at(colour), uBroad: { value: 4 - Math.min(t.id.z, 7) + Math.min(colour!.z, 7) },
        uGray: { value: gray?.tex ?? this.blank }, uGrayUv: at(gray),
        uDetail: { value: detail?.tex ?? this.blank }, uDetailUv: at(detail),
        uGrayMix: { value: gray ? 1 : 0 },
        uDetailMix: { value: detail ? 1 : 0 },
        uGrayFade: { value: this.src.streaming ? 0 : 1 },
        uGrayMean: { value: this.src.grayMean }, uDetailMean: { value: this.src.detailMean },
      },
    })
    t.material = mat
    t.mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial | THREE.ShaderMaterial[]>(g, mat)
    t.mesh.frustumCulled = false
    t.mesh.visible = false
    this.group.add(t.mesh)
  }

  private drop(t: Tile) {
    if (t.mesh) {
      this.group.remove(t.mesh)
      t.mesh.geometry.setIndex(null) // shared by every tile, so keep it
      t.mesh.geometry.dispose()
      t.material!.dispose()
    }
    for (const l of Object.values(t.layers)) {
      if (l.own) { l.tex.dispose(); (l.tex.image as ImageBitmap).close?.() }
    }
    this.live.delete(t)
  }

  /** Frees the least recently used tiles once there are too many. */
  private prune() {
    let extra = this.live.size - this.cap
    if (extra <= 0) return
    const parents = [...this.live]
      .filter((t) => t.children?.every((c) => !c.children && c.state !== 'loading' && c.used < this.frame - 30))
      .sort((a, b) => a.children![0].used - b.children![0].used)
    for (const p of parents) {
      if (extra <= 0) break
      for (const c of p.children!) { this.drop(c); extra-- }
      p.children = null
    }
  }

  /** Ground height from the finest loaded tile, with the level it came from. */
  /** Reads many heights near each other quickly: it stays in one tile until a place falls outside it. Use it for one go only, as tiles come and go. */
  reader() {
    let h: Float32Array | null = null, west = 0, east = 0, north = 0, south = 0, step = 1
    return (lon: number, lat: number): number | null => {
      if (!h || lon < west || lon >= east || lat <= south || lat > north) {
        let t: Tile = this.roots[lonLatToTile(lon, lat, 0).x], best: Tile | null = null
        while (t && t.state === 'ready') {
          best = t
          if (!t.children) break
          const id = lonLatToTile(lon, lat, t.id.z + 1)
          t = t.children[(id.x & 1) + (id.y & 1) * 2]
        }
        if (!best) return null
        ;({ west, east, north, south } = tileBox(best.id)); h = best.heights as Float32Array; step = (east - west) / CELLS
      }
      const x = Math.min(CELLS - 1e-6, Math.max(0, (lon - west) / step)), y = Math.min(CELLS - 1e-6, Math.max(0, (north - lat) / step))
      const c = Math.floor(x), r = Math.floor(y), u = x - c, v = y - r, k = (r + 1) * SIDE + c + 1
      return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + SIDE] * (1 - u) + h[k + SIDE + 1] * u) * v
    }
  }

  groundAt(lon: number, lat: number) {
    const first = lonLatToTile(lon, lat, 0)
    let t = this.roots[first.x], best: Tile | null = null
    while (t && t.state === 'ready') {
      best = t
      if (!t.children) break
      const id = lonLatToTile(lon, lat, t.id.z + 1)
      t = t.children[(id.x & 1) + (id.y & 1) * 2]
    }
    if (!best) return null
    const b = tileBox(best.id), h = best.heights!
    const step = (b.east - b.west) / CELLS
    const x = Math.min(CELLS - 1e-6, Math.max(0, ((((lon - b.west) % 360) + 360) % 360) / step))
    const y = Math.min(CELLS - 1e-6, Math.max(0, (b.north - lat) / step))
    const c = Math.floor(x), r = Math.floor(y), fx = x - c, fy = y - r
    const v = (i: number, j: number) => h[(r + 1 + j) * SIDE + c + 1 + i]
    const top = v(0, 0) * (1 - fx) + v(1, 0) * fx, low = v(0, 1) * (1 - fx) + v(1, 1) * fx
    const m = step * (Math.PI / 180) * RADIUS
    const dx = (v(1, 0) + v(1, 1) - v(0, 0) - v(0, 1)) / (2 * m * Math.cos((lat * Math.PI) / 180))
    const dy = (v(0, 1) + v(1, 1) - v(0, 0) - v(1, 0)) / (2 * m)
    return {
      height: top * (1 - fy) + low * fy,
      slope: (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI,
      level: best.heightLevel,
    }
  }

  /** What is drawn at a place right now, for tests: the tile's level, and the level of each picture and of the heights. */
  shownAt(lon: number, lat: number) {
    for (const t of this.live) {
      if (!t.mesh?.visible) continue
      const b = tileBox(t.id)
      if (lon < b.west || lon >= b.east || lat < b.south || lat >= b.north) continue
      if (!(t.parts & (1 << ((lon * 2 >= b.west + b.east ? 1 : 0) + (lat * 2 < b.south + b.north ? 2 : 0))))) continue
      return { tile: t.id.z, colour: t.layers.colour?.z, gray: t.layers.gray?.z, detail: t.layers.detail?.z, height: t.heightLevel }
    }
    return null
  }

  /** Where a ray from the camera first meets the ground. */
  hit(eye: Vec3, dir: Vec3) {
    const at = (s: number) => {
      const p = fromXYZ([eye[0] + dir[0] * s, eye[1] + dir[1] * s, eye[2] + dir[2] * s])
      return { lon: p.lon, lat: p.lat, above: p.height - (this.groundAt(p.lon, p.lat)?.height ?? 0) }
    }
    let s = 0, before = 0, p = at(0)
    for (let i = 0; i < 600 && s < 2e7; i++) {
      if (p.above <= 0) {
        let lo = before, hi = s
        for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (at(m).above > 0) lo = m; else hi = m }
        p = at(hi)
        return { lon: p.lon, lat: p.lat }
      }
      before = s
      s += Math.max(0.5, p.above * 0.4)
      p = at(s)
    }
    return null
  }

  dispose() {
    for (const t of [...this.live]) this.drop(t)
    this.sky.geometry.dispose()
  }
}

/** Mid-afternoon sun as seen from a place, so the ground in view is always lit from one side. */
export function sunFor(lon: number, lat: number, elevation = 34): Vec3 {
  const { east, north, up } = localFrame(lon, lat)
  const e = (elevation * Math.PI) / 180, a = (-62 * Math.PI) / 180
  return [0, 1, 2].map((i) =>
    up[i] * Math.sin(e) + Math.cos(e) * (north[i] * Math.cos(a) + east[i] * Math.sin(a))) as Vec3
}
