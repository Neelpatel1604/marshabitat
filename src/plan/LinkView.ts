import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { localFrame, toXYZ, type Vec3 } from '../mars/geo'
import type { Planet } from '../mars/planet'
import type { Sky } from '../mars/light'
import { roadFragment, roadVertex } from '../mars/shaders'
import { CATALOG, type Placed } from './catalog'
import { LINK_KINDS, LINKS, type Link, type LinkKind, type Spot } from './links'
import { readModel, type Piece } from './models/library'
import type { Shown } from './PlanView'
import { corners, course, covers, crossings, inside, lengthOf, nearest, offset, shift, walk, type Profile } from './route'

const FILES = import.meta.glob<string>('./lines/*.{bin,glb}', { query: '?url&no-inline', import: 'default', eager: true })
/** Length of one span, and height of the line above the ground. The Blender script uses the same numbers. */
const SPAN = { cable: 8, water: 6, gas: 6 }, HIGH = { cable: 1.7, water: 0.95, gas: 0.95 }
/** How far away each part is still drawn, in metres. Simple versions take over from detailed ones. */
const FAR: Record<string, number> = { span: 75, span_lo: 900, stand: 90, stand_lo: 500, bend: 400, dive: 400, end: 700, post: 90, post_lo: 700, rocks: 130 }
/** Beyond this distance a coloured line is drawn as well. */
const THIN = { road: 1400, cable: 140, water: 230, gas: 230 }
/** Metres across a road, and how high each point is above the ground. */
const ACROSS = [[-5.5, -0.2], [-5.0, 0.16], [-4.6, 0.3], [-4.2, 0.17], [-3.8, 0.1], [-2.85, 0.1], [-1.9, 0.1], [-0.95, 0.1], [0, 0.11], [0.95, 0.1], [1.9, 0.1], [2.85, 0.1], [3.8, 0.1], [4.2, 0.17], [4.6, 0.3], [5.0, 0.16], [5.5, -0.2]]

interface Part { name: string; at: Vec3; turn: THREE.Quaternion; stretch: number; size: number }
interface Built { key: string; ground: number[]; parts: Part[]; strip: Vec3[]; steep: boolean[]; cast: string; road: THREE.Mesh | null; shade: THREE.Mesh | null; origin: Vec3 }
type Pieces = Map<string, Piece[]>
interface Batch { meshes: THREE.InstancedMesh[]; room: number }

interface Streak { from: Spot; to: Spot; width: number; dark: number }
export interface Draft { kind: LinkKind; from: string | null; pts: Spot[] }

/** Metres a shadow moves east and north for each metre of height, in the usual light with the sun 34° up. */
const CAST = [1.31, -0.695]
/** Width and darkness of the shadow under each kind of line. */
const DARK = { cable: [0.52, 0.3], water: [0.42, 0.5], gas: [0.86, 0.45] }

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }

/** Draws roads, cables and pipes: detailed parts up close, and coloured lines from far away. */
export class LinkView {
  readonly group = new THREE.Group()
  onChange = () => {}
  onError = (_e: Error) => {}
  /** False while ground has changed and the lines have not caught up yet. */
  settled = true
  private models = new Map<LinkKind, Pieces | null>()
  private built = new Map<string, Built>()
  /** Lines waiting for their turn to follow finer ground. */
  private behind = new Set<string>()
  private batches = new Map<string, Batch>()
  private parts = new THREE.Group()
  private roads = new THREE.Group()
  private thin = this.line(3)
  private bold = this.line(5)
  private anchor: Vec3 | null = null
  private seen = -1
  private when = 0
  private roadMat: THREE.ShaderMaterial | null = null
  private shadeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide })
  private look = ''
  private cast = CAST
  /** Set while the sun moves. Shadows are redrawn once it stops. */
  private wait = { cast: '', since: 0 }
  private bases = ''

  /** Where real shadows are drawn: a round column around the sun's target. */
  private real = { uMid: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uWide: { value: 0 } }

  constructor(private sun: THREE.DirectionalLight) {
    this.group.add(this.parts, this.roads, this.thin, this.bold)
    // Painted shadows fade out where real ones are drawn, so that a line never has two.
    this.shadeMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.real)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec3 uMid, uSun; uniform float uWide;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 q = vAt - uMid; q -= uSun * dot(q, uSun);\ndiffuseColor.a *= uWide > 0.0 ? smoothstep(0.88, 0.97, length(q) / uWide) : 1.0;')
    }
  }

  private line(width: number) {
    const l = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ linewidth: width, vertexColors: true }))
    l.frustumCulled = false
    l.visible = false
    return l
  }

  private load(k: LinkKind) {
    if (this.models.has(k)) return
    this.models.set(k, null)
    readModel(FILES[`./lines/${k}.bin`] ?? FILES[`./lines/${k}.glb`], `parts for ${k}`, true).then((m) => {
      this.models.set(k, m)
      this.anchor = null
      this.onChange()
    }).catch((e: Error) => this.onError(e))
  }

  /** Everything needed to draw one line, worked out from the ground as it is loaded now. */
  private build(l: Link, key: string, ground: number[], links: Link[], items: Placed[], paths: Map<string, Spot[]>, height: (s: Spot) => number, planet: Planet, steep: Profile | null): Built {
    const parts: Part[] = [], c = paths.get(l.id)!, first = c[0] ?? { lon: 0, lat: 0 }
    const put = (s: Spot, up: number) => toXYZ(s.lon, s.lat, height(s) + up)
    /** lie tilts a part with the ground along its length. Other parts stand upright. */
    const add = (name: string, s: Spot, [e, n]: [number, number], up = 0, size = 1, lie = false) => {
      const l = Math.hypot(e, n), rise = lie ? (height(shift(s, (e / l) * 1.5, (n / l) * 1.5)) - height(shift(s, (-e / l) * 1.5, (-n / l) * 1.5))) / 3 : 0
      const f = localFrame(s.lon, s.lat), d = new THREE.Vector3(...([0, 1, 2].map((i) => (f.east[i] * e + f.north[i] * n) / l + f.up[i] * rise) as Vec3)).normalize()
      parts.push({ name, at: put(s, up), turn: facing(d, new THREE.Vector3(...f.up)), stretch: 1, size })
    }
    let road: THREE.Mesh | null = null, shade: THREE.Mesh | null = null
    const others = links.filter((o) => o.kind === 'road' && o !== l).map((o) => paths.get(o.id)!)
    if (l.kind === 'road') {
      road = this.pave(l, c, others, height, planet)
      const clear = (s: Spot) => !items.some((p) => covers(p, s, 1)) && !others.some((r) => (nearest(r, s)?.d ?? 99) < 7)
      walk(c, 30).forEach(({ at, dir: [e, n] }) => {
        for (const q of [-5.9, 5.9]) { const s = shift(at, n * q, -e * q); if (clear(s)) add('post', s, [e, n]) }
      })
      walk(c, 11).forEach(({ at, dir: [e, n] }, i) => {
        const q = (hash(i + l.n * 50) < 0.5 ? -1 : 1) * (4.75 + hash(i + 9) * 0.5), s = shift(at, n * q, -e * q), a = hash(i + 3) < 0.5 ? 1 : -1
        if (clear(s)) add('rocks', s, [e * a, n * a], 0.04, 0.7 + hash(i + 5) * 0.8, true)
      })
    } else if (c.length > 1) {
      const kind = l.kind, H = HIGH[kind], under = crossings(c, others), total = lengthOf(c)
      const streaks: Streak[] = []
      const hidden = (s: number) => under.some(([a, b]) => s > a && s < b)
      let before = 0, last: [number, number] | null = null
      for (let i = 0; i + 1 < c.length; i++) {
        const [e, n] = offset(c[i], c[i + 1]), len = Math.hypot(e, n)
        if (len < 0.01) continue
        const dir: [number, number] = [e / len, n / len], spot = (s: number) => shift(c[i], dir[0] * (s - before), dir[1] * (s - before))
        if (last && !hidden(before)) {
          // The stand at a corner faces halfway between the two directions.
          const mid: [number, number] = [last[0] + dir[0], last[1] + dir[1]]
          const way = Math.hypot(...mid) > 0.05 ? mid : dir
          add('bend', c[i], way, H); add('stand', c[i], way)
        }
        const cuts = [before, before + len, ...under.flat().filter((s) => s > before && s < before + len)].sort((a, b) => a - b)
        for (let k = 0; k + 1 < cuts.length; k++) {
          const a = cuts[k], b = cuts[k + 1]
          if (hidden((a + b) / 2) || b - a < 0.05) continue
          const count = Math.max(1, Math.round((b - a) / SPAN[kind]))
          for (let j = 0; j < count; j++) {
            const s0 = spot(a + ((b - a) * j) / count), s1 = spot(a + ((b - a) * (j + 1)) / count)
            const p = put(s0, H), q = put(s1, H), way = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), long = way.length()
            parts.push({ name: 'span', at: p, turn: facing(way.normalize(), new THREE.Vector3(...localFrame(s0.lon, s0.lat).up)), stretch: long / SPAN[kind], size: 1 })
            const cast = shift(s0, this.cast[0] * H, this.cast[1] * H), end = shift(s1, this.cast[0] * H, this.cast[1] * H)
            streaks.push({ from: cast, to: end, width: DARK[kind][0], dark: DARK[kind][1] })
            if (j) { add('stand', s0, dir); streaks.push({ from: s0, to: cast, width: kind === 'cable' ? 0.3 : 0.5, dark: 0.32 }) }
          }
        }
        for (const [a, b] of under) {
          if (a > before && a <= before + len) add('dive', spot(a), dir)
          if (b >= before && b < before + len && b < total) add('dive', spot(b), [-dir[0], -dir[1]])
        }
        before += len; last = dir
      }
      const [e, n] = offset(c[0], c[1]), [e2, n2] = offset(c.at(-2)!, c.at(-1)!)
      if (l.from) add('end', c[0], [-e, -n])
      if (l.to) add('end', c.at(-1)!, [e2, n2])
      for (const [on, s, k] of [[l.from, c[0], [-e, -n]], [l.to, c.at(-1)!, [e2, n2]]] as const) if (on) {
        const len = Math.hypot(k[0], k[1]), mid = shift(s, k[0] / len, k[1] / len), tall = kind === 'cable' ? 2 : 1.2
        streaks.push({ from: mid, to: shift(mid, this.cast[0] * tall, this.cast[1] * tall), width: 1.4, dark: 0.45 })
      }
      if (streaks.length) shade = this.shade(streaks, c[0], height)
    }
    const w = walk(c, 10), up = l.kind === 'road' ? 0.5 : HIGH[l.kind]
    return {
      key, ground, parts, cast: this.cast.join(), road, shade, origin: toXYZ(first.lon, first.lat, 0),
      strip: w.map(({ at }) => put(at, up)),
      steep: w.map(({ s }) => !!steep?.steep.some(([a, b]) => s > a - 5 && s < b + 5)),
    }
  }

  /** Soft dark strips on the ground, where the sun is blocked. */
  private shade(streaks: Streak[], first: Spot, height: (s: Spot) => number) {
    const o = toXYZ(first.lon, first.lat, 0), pos: number[] = [], col: number[] = [], index: number[] = []
    for (const { from, to, width, dark } of streaks) {
      const [e, n] = offset(from, to), l = Math.hypot(e, n) || 1, rows = Math.max(1, Math.ceil(l / 1.6))
      for (let i = 0; i <= rows; i++) {
        const s = shift(from, (e * i) / rows, (n * i) / rows)
        ;[-0.75, -0.3, 0.3, 0.75].forEach((x, k) => {
          const q = shift(s, (n / l) * x * width, (-e / l) * x * width), p = toXYZ(q.lon, q.lat, height(q) + 0.05), j = pos.length / 3
          pos.push(p[0] - o[0], p[1] - o[1], p[2] - o[2])
          col.push(0.05, 0.015, 0.01, k === 0 || k === 3 ? 0 : dark)
          if (i && k) index.push(j - 5, j - 4, j, j - 5, j, j - 1)
        })
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
    g.setIndex(index)
    const m = new THREE.Mesh(g, this.shadeMat)
    m.frustumCulled = false
    m.renderOrder = 1
    return m
  }

  /** The road surface: packed in the middle, with loose soil pushed to both sides. */
  private pave(l: Link, c: Spot[], others: Spot[][], height: (s: Spot) => number, planet: Planet) {
    const w = walk(c, Math.max(1.5, lengthOf(c) / 2500)), wide = ACROSS.length
    const o = toXYZ(c[0].lon, c[0].lat, 0), pos = new Float32Array(w.length * wide * 3), road = new Float32Array(w.length * wide * 2), index: number[] = []
    let close: Spot[][] = []
    // Only roads that come close to a spot need the exact check for each point.
    w.forEach(({ at, dir: [e, n], s }, i) => { const near = i % 8 === 0 ? (close = others.filter((r) => (nearest(r, at)?.d ?? 99) < 30)) : close; ACROSS.forEach(([x, up], k) => {
      const q = shift(at, n * x, -e * x), edge = Math.abs(x) > 4
      // Where two roads meet there is no soil edge, so that both stay open.
      const open = edge && near.some((r) => (nearest(r, q)?.d ?? 99) < 5.2)
      const lump = edge && up > 0 ? (hash(i * 1.7 + k * 13) - 0.4) * 0.14 : 0
      const p = toXYZ(q.lon, q.lat, height(q) + (open ? -0.3 : up + lump) + (l.n % 7) * 0.012), j = i * wide + k
      pos.set([p[0] - o[0], p[1] - o[1], p[2] - o[2]], j * 3)
      road.set([x, s], j * 2)
      if (i && k) index.push(j - wide - 1, j - wide, j, j - wide - 1, j, j - 1)
    }) })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('road', new THREE.BufferAttribute(road, 2))
    g.setIndex(index)
    g.computeVertexNormals()
    // Make sure the normals point up, whichever way the triangles go round.
    const up = localFrame(c[0].lon, c[0].lat).up, nor = g.getAttribute('normal') as THREE.BufferAttribute, m = Math.floor(wide / 2) * 3
    if (nor.array[m] * up[0] + nor.array[m + 1] * up[1] + nor.array[m + 2] * up[2] < 0) for (let i = 0; i < nor.array.length; i++) nor.array[i] *= -1
    this.roadMat ??= new THREE.ShaderMaterial({ vertexShader: roadVertex, fragmentShader: roadFragment, uniforms: { ...planet.shared, ...planet.marks }, transparent: true, depthWrite: true, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(g, this.roadMat)
    mesh.frustumCulled = false
    return mesh
  }

  /** Points the shadows away from the sun. Returns false when they are not worth drawing. */
  private aim(sky: Sky | null, at: Spot | undefined) {
    let to = CAST
    if (sky && at) {
      if (sky.high < 0.2 || sky.dust > 3) return false
      const { east, north } = localFrame(at.lon, at.lat), dot = (v: Vec3) => v[0] * sky.sun[0] + v[1] * sky.sun[1] + v[2] * sky.sun[2]
      to = [-dot(east) / sky.high, -dot(north) / sky.high].map((v) => Math.round(v * 50) / 50)
    }
    const key = to.join(), now = performance.now()
    if (key === this.cast.join()) return true
    if (sky && this.wait.cast !== key) { this.wait = { cast: key, since: now }; setTimeout(() => this.onChange(), 260); return false }
    if (sky && now - this.wait.since < 240) return false
    this.cast = to
    return true
  }

  update(planet: Planet, eye: Vec3, sky: Sky | null, altitude: number, items: Placed[], shown: Shown[], links: Link[], steep: (l: Link) => Profile | null | undefined, selected: string | null, draft: Draft | null) {
    for (const k of LINK_KINDS) if (links.some((l) => l.kind === k) || draft?.kind === k) this.load(k)
    // Building sites are levelled, and lines climb their soft edges.
    const sites = shown.filter((s) => CATALOG[s.p.kind].foot && !CATALOG[s.p.kind].parts && s.p.kind !== 'starship')
    const height = (s: Spot) => {
      let h = planet.groundAt(s.lon, s.lat)?.height ?? 0
      for (const { p, h: base } of sites) {
        if (Math.abs(s.lat - p.lat) > 0.002) continue
        const f = CATALOG[p.kind].foot!, [x, y] = inside(p, s)
        const out = f.round ? Math.hypot(x, y) - f.w / 2 : Math.hypot(Math.max(0, Math.abs(x) - f.w / 2), Math.max(0, Math.abs(y) - f.d / 2))
        if (out < 12) h = Math.max(h, base + 0.2 - Math.max(0, out) * 0.62)
      }
      return h
    }
    const now = performance.now(), fresh = planet.version !== this.seen
    // Lines catch up with finer ground a few times a second at most.
    const bases = sites.map((s) => s.p.id + s.h.toFixed(1)).join(), moved0 = bases !== this.bases
    const redo = moved0 || (fresh && (planet.idle || now - this.when > 500))
    this.bases = bases
    if (redo) { this.seen = planet.version; this.when = now }
    this.settled = !fresh || redo
    if (!this.settled) setTimeout(() => this.onChange(), 120)
    const paths = new Map(links.map((l) => [l.id, course(l, items)]))
    const roads = links.filter((l) => l.kind === 'road').map((l) => JSON.stringify(paths.get(l.id))).join()
    let changed = false, late = false
    const { position, target, shadow, castShadow } = this.sun
    this.real.uMid.value.copy(target.position)
    this.real.uSun.value.copy(position).sub(target.position).normalize()
    this.real.uWide.value = castShadow ? shadow.camera.right : 0
    this.shadeMat.visible = this.aim(sky, links.length ? paths.get(links[0].id)![0] : undefined)
    const cast = this.cast.join()
    const live = new Set<string>()
    for (const l of links) {
      live.add(l.id)
      const p = steep(l), key = `${JSON.stringify(corners(l, items))}|${roads}|${p?.steep.length ?? -1}`, old = this.built.get(l.id)
      if (old?.key === key && old.cast === cast && !redo && !this.behind.has(l.id)) continue
      // Finer ground elsewhere changes nothing here, so look at the heights along the line first.
      const ground = walk(paths.get(l.id)!, 4).map(({ at }) => height(at))
      if (old?.key === key) {
        if (old.cast === cast && ground.length === old.ground.length && ground.every((h, i) => Math.abs(h - old.ground[i]) < 0.03)) { this.behind.delete(l.id); continue }
        // A few lines per frame, so that the view keeps moving smoothly.
        if (performance.now() - now > 7) { this.behind.add(l.id); late = true; continue }
      }
      this.behind.delete(l.id)
      this.forget(l.id)
      const b = this.build(l, key, ground, links, items, paths, height, planet, p ?? null)
      if (b.road) this.roads.add(b.road)
      if (b.shade) this.roads.add(b.shade)
      this.built.set(l.id, b)
      changed = true
    }
    for (const id of this.built.keys()) if (!live.has(id)) { this.forget(id); changed = true }
    if (late) { this.settled = false; this.onChange() }
    for (const b of this.built.values()) for (const m of [b.road, b.shade]) m?.position.set(b.origin[0] - eye[0], b.origin[1] - eye[1], b.origin[2] - eye[2])

    const look = `${selected}|${JSON.stringify(draft)}`
    const moved = this.anchor ? dist(this.anchor, eye) : Infinity
    if (changed || look !== this.look || moved > Math.max(4, altitude * 0.04)) {
      this.look = look
      this.anchor = [...eye]
      this.fill(eye, links)
      this.draw(eye, links, selected, draft, items, height)
    }
    const a = this.anchor!
    for (const o of [this.parts, this.thin, this.bold]) o.position.set(a[0] - eye[0], a[1] - eye[1], a[2] - eye[2])
    // Rings mark where the line being drawn starts and bends.
    if (draft) {
      const { marks } = planet, ring = (s: Spot, r: number) => {
        const i = marks.uRings.value
        if (i >= 32) return
        const p = toXYZ(s.lon, s.lat, height(s))
        marks.uRing.value[i].set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2], r)
        marks.uRings.value = i + 1
      }
      const from = items.find((p) => p.id === draft.from)
      if (from) ring(from, CATALOG[from.kind].radius)
      for (const s of draft.pts.slice(-6)) ring(s, Math.max(3, altitude * 0.008))
    }
  }

  /** Chooses which parts to show, and hands them to the graphics card in one go per kind of part. */
  private fill(eye: Vec3, links: Link[]) {
    const lists = new Map<string, Part[]>()
    for (const l of links) for (const p of this.built.get(l.id)!.parts) {
      const d = dist(p.at, eye), low = d > FAR[p.name] && FAR[`${p.name}_lo`], name = low ? `${p.name}_lo` : p.name
      if (d > FAR[name]) continue
      const k = `${l.kind}/${name}`
      let list = lists.get(k)
      if (!list) lists.set(k, (list = []))
      list.push(p)
    }
    const m = new THREE.Matrix4(), full = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3()
    for (const [k, b] of this.batches) if (!lists.has(k)) for (const x of b.meshes) x.count = 0
    for (const [k, list] of lists) {
      const [kind, name] = k.split('/') as [LinkKind, string], pieces = this.models.get(kind)?.get(name)
      if (!pieces) continue
      let b = this.batches.get(k)
      if (!b || b.room < list.length) {
        for (const x of b?.meshes ?? []) { this.parts.remove(x); x.dispose() }
        const room = Math.ceil(list.length * 1.5) + 8
        b = { room, meshes: pieces.map((q) => { const x = new THREE.InstancedMesh(q.geometry, q.material, room); x.frustumCulled = false; x.castShadow = q.casts; x.receiveShadow = true; this.parts.add(x); return x }) }
        this.batches.set(k, b)
      }
      list.forEach((p, i) => {
        m.compose(at.set(p.at[0] - eye[0], p.at[1] - eye[1], p.at[2] - eye[2]), p.turn, size.set(p.size, p.size, p.size * p.stretch))
        b.meshes.forEach((x, j) => x.setMatrixAt(i, full.multiplyMatrices(m, pieces[j].matrix)))
      })
      for (const x of b.meshes) { x.count = list.length; x.instanceMatrix.needsUpdate = true }
    }
  }

  /** Coloured lines: thin ones for what is far away, and bold ones for what is chosen, drawn or too steep. */
  private draw(eye: Vec3, links: Link[], selected: string | null, draft: Draft | null, items: Placed[], height: (s: Spot) => number) {
    const thin: number[] = [], thinC: number[] = [], bold: number[] = [], boldC: number[] = []
    const col = new THREE.Color()
    const seg = (pos: number[], cols: number[], a: Vec3, b: Vec3, c: number) => {
      // Slightly nearer than it is, so that the ground does not cover it.
      for (const p of [a, b]) for (let i = 0; i < 3; i++) pos.push((p[i] - eye[i]) * 0.993)
      col.set(c)
      cols.push(col.r, col.g, col.b, col.r, col.g, col.b)
    }
    for (const l of links) {
      const { strip, steep } = this.built.get(l.id)!, on = l.id === selected
      for (let i = 0; i + 1 < strip.length; i++) {
        const a = strip[i], b = strip[i + 1]
        if (steep[i] || steep[i + 1]) seg(bold, boldC, a, b, 0xff9d1e)
        else if (on) seg(bold, boldC, a, b, 0xffffff)
        else if (dist(a, eye) > THIN[l.kind]) seg(thin, thinC, a, b, LINKS[l.kind].colour)
      }
    }
    if (draft) {
      const c = walk(course({ ...draft, to: null }, items), 10).map(({ at }) => toXYZ(at.lon, at.lat, height(at) + 0.8))
      for (let i = 0; i + 1 < c.length; i++) seg(bold, boldC, c[i], c[i + 1], 0xffffff)
    }
    for (const [o, pos, cols] of [[this.thin, thin, thinC], [this.bold, bold, boldC]] as const) {
      o.visible = pos.length > 0
      if (!pos.length) continue
      o.geometry.dispose()
      o.geometry = new LineSegmentsGeometry()
      o.geometry.setPositions(pos)
      o.geometry.setColors(cols)
    }
  }

  /** The line nearest to a pixel, if it is close enough to have been meant. */
  hit(x: number, y: number, eye: Vec3, cam: THREE.Camera, size: { width: number; height: number }): string | null {
    const v = new THREE.Vector3(), at = (p: Vec3) => {
      v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2])
      const far = v.length()
      v.project(cam)
      return v.z < 1 ? [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height, far] : null
    }
    let best: string | null = null, close = Infinity
    for (const [id, b] of this.built) for (let i = 0; i + 1 < b.strip.length; i++) {
      const p = at(b.strip[i]), q = at(b.strip[i + 1])
      if (!p || !q) continue
      const dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy
      const t = l2 ? Math.min(1, Math.max(0, ((x - p[0]) * dx + (y - p[1]) * dy) / l2)) : 0
      // A road can be tapped anywhere on its surface.
      const wide = b.road ? (4 / p[2]) * size.height * 1.1 : 0
      const d = Math.hypot(p[0] + dx * t - x, p[1] + dy * t - y) - wide
      if (d < 16 && Math.max(d, 0) + wide * 0.01 < close) { close = Math.max(d, 0) + wide * 0.01; best = id }
    }
    return best
  }

  private forget(id: string) {
    const b = this.built.get(id)
    for (const m of [b?.road, b?.shade]) if (m) { this.roads.remove(m); m.geometry.dispose() }
    this.built.delete(id)
    this.behind.delete(id)
  }

  dispose() {
    for (const id of [...this.built.keys()]) this.forget(id)
    for (const b of this.batches.values()) for (const m of b.meshes) m.dispose()
    for (const m of this.models.values()) for (const list of m?.values() ?? []) for (const q of list) q.geometry.dispose()
    for (const o of [this.thin, this.bold]) { o.geometry.dispose(); o.material.dispose() }
    this.roadMat?.dispose(); this.shadeMat.dispose()
  }
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Turns a part so that its line runs along d. Parts run towards -z in the files. */
function facing(d: THREE.Vector3, up: THREE.Vector3) {
  const right = new THREE.Vector3().crossVectors(d, up).normalize(), top = new THREE.Vector3().crossVectors(right, d)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, top, d.clone().negate()))
}
