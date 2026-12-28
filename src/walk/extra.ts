import * as THREE from 'three'
import { localFrame, RADIUS, toXYZ, type Vec3 } from '../mars/geo'
import type { Planet } from '../mars/planet'
import { rockFragment, rockVertex, shadeFragment, shadeVertex, touchFragment, touchVertex } from '../mars/shaders'
import { CATALOG, type Placed } from '../plan/catalog'
import type { Link, Spot } from '../plan/links'
import { covers, course } from '../plan/route'
import { metresApart } from '../plan/checks'

const RAD = Math.PI / 180, STEP = 0.05
/** Rings of made-up rocks: how far they reach, one try per cell this wide, how many cells get one, and the smallest and largest size. In metres. */
const RINGS = [
  { reach: 11, cell: 0.3, share: 0.5, small: 0.006, large: 0.035 },
  { reach: 38, cell: 1.6, share: 0.36, small: 0.03, large: 0.13 },
  { reach: 110, cell: 6, share: 0.24, small: 0.1, large: 0.38 },
]
const MOST = 6000, SHAPES = 4

/** The same number between 0 and 1 for the same cell, so that a rock is always in its place. */
export function chance(x: number, y: number, k: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(k + 1, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** An angular stone, about 1 across from its middle. */
function stone(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3()
  const cuts = Array.from({ length: 11 }, (_, i) => ({ n: new THREE.Vector3(chance(i, seed, 1) - 0.5, chance(i, seed, 2) - 0.4, chance(i, seed, 3) - 0.5).normalize(), d: 0.55 + 0.35 * chance(i, seed, 4) }))
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // Flat faces, as if pieces broke off.
    for (const { n, d } of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over) }
    p.setXYZ(i, v.x * 1.15, v.y * 0.8, v.z)
  }
  g.computeVertexNormals(); g.deleteAttribute('uv')
  return g
}

/**
 * Made-up sand, bumps and rocks for somebody who walks. It is only for looks: heights, slopes and routes never read it,
 * and it is off until asked for.
 */
export class Extra {
  readonly group = new THREE.Group()
  private rocks: THREE.InstancedMesh[] = []
  private anchor: Spot = { lon: NaN, lat: NaN }
  private base: Vec3 = [0, 0, 0]
  private made: { at: Spot; version: number; when: number; items: Placed[]; links: Link[] } | null = null
  count = 0

  private build(planet: Planet) {
    const uniforms = { ...planet.shared, ...planet.marks }
    const rock = new THREE.ShaderMaterial({ vertexShader: rockVertex, fragmentShader: rockFragment, uniforms })
    // Lies on the ground, and is drawn once where shadows overlap.
    const shade = new THREE.ShaderMaterial({ vertexShader: shadeVertex, fragmentShader: shadeFragment, uniforms, transparent: true, side: THREE.DoubleSide, depthFunc: THREE.LessDepth })
    const touch = new THREE.ShaderMaterial({ vertexShader: touchVertex, fragmentShader: touchFragment, uniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false }), disc = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2)
    for (let i = 0; i < SHAPES; i++) {
      const mesh = new THREE.InstancedMesh(stone(i), rock, MOST / SHAPES), dark = new THREE.InstancedMesh(mesh.geometry, shade, MOST / SHAPES)
      mesh.geometry.setAttribute('ground', new THREE.InstancedBufferAttribute(new Float32Array((MOST / SHAPES) * 4), 4))
      const round = disc.clone(), under = new THREE.InstancedMesh(round, touch, MOST / SHAPES)
      round.setAttribute('ground', mesh.geometry.getAttribute('ground'))
      dark.instanceMatrix = under.instanceMatrix = mesh.instanceMatrix
      dark.renderOrder = 1
      mesh.frustumCulled = dark.frustumCulled = under.frustumCulled = false
      this.rocks.push(mesh); this.group.add(mesh, under, dark)
    }
  }

  update(planet: Planet, eye: Vec3, at: Spot | null, items: Placed[], links: Link[], now: number) {
    const { marks } = planet
    this.group.visible = !!at
    marks.uMade.value = at ? 1 : 0
    if (!at) return
    if (!this.rocks.length) this.build(planet)
    const home = { lon: Math.round(at.lon / STEP) * STEP, lat: Math.round(at.lat / STEP) * STEP }
    if (home.lon !== this.anchor.lon || home.lat !== this.anchor.lat) { this.anchor = home; this.made = null }
    const { east, north } = localFrame(home.lon, home.lat), zero = toXYZ(home.lon, home.lat, 0)
    marks.uMadeE.value.set(...east); marks.uMadeN.value.set(...north)
    const from = eye.map((v, i) => v - zero[i])
    marks.uMadeO.value.set(from[0] * east[0] + from[1] * east[1] + from[2] * east[2], from[0] * north[0] + from[1] * north[1] + from[2] * north[2])
    const m = this.made
    if (!m || metresApart(m.at, at) > 3 || m.items !== items || m.links !== links || (m.version !== planet.version && now - m.when > 400)) {
      this.made = { at, version: planet.version, when: now, items, links }
      this.scatter(planet, at, items, links)
    }
    this.group.position.set(this.base[0] - eye[0], this.base[1] - eye[1], this.base[2] - eye[2])
  }

  private scatter(planet: Planet, at: Spot, items: Placed[], links: Link[]) {
    const k = RAD * RADIUS, wide = k * Math.cos(this.anchor.lat * RAD), X = (at.lon - this.anchor.lon) * wide, Y = (at.lat - this.anchor.lat) * k
    this.base = toXYZ(at.lon, at.lat, planet.groundAt(at.lon, at.lat)?.height ?? 0)
    const near = items.filter((p) => CATALOG[p.kind].foot && !CATALOG[p.kind].mobile && metresApart(p, at) < 120 + CATALOG[p.kind].radius)
    // Nothing lies on roads. Lines are short pieces, in metres from the anchor.
    const roads: number[][] = []
    for (const l of links) if (l.kind === 'road') {
      const c = course(l, items).map((s) => [(s.lon - this.anchor.lon) * wide, (s.lat - this.anchor.lat) * k])
      for (let i = 1; i < c.length; i++) {
        const s = [...c[i - 1], ...c[i]]
        if (gapTo(s, X, Y) < 125) roads.push(s)
      }
    }
    const counts = new Array<number>(SHAPES).fill(0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(), pos = new THREE.Vector3(), Yaxis = new THREE.Vector3(0, 1, 0)
    const { east, north, up: sky } = localFrame(at.lon, at.lat)
    RINGS.forEach(({ reach, cell, share, small, large }, ring) => {
      const n = Math.ceil(reach / cell), cx = Math.floor(X / cell), cy = Math.floor(Y / cell)
      for (let j = cy - n; j <= cy + n; j++) for (let i = cx - n; i <= cx + n; i++) {
        const c = (z: number) => chance(i, j, ring * 16 + z)
        // Rocks come in loose patches.
        if (c(0) > share * (0.35 + 1.3 * chance(Math.floor((i * cell) / 9), Math.floor((j * cell) / 9), 99))) continue
        const x = (i + c(1)) * cell, y = (j + c(2)) * cell, d = Math.hypot(x - X, y - Y)
        if (d > reach) continue
        const s = { lon: this.anchor.lon + x / wide, lat: this.anchor.lat + y / k }
        if (near.some((p) => covers(p, s, 1.5)) || roads.some((r) => gapTo(r, x, y) < 5.4)) continue
        const shape = Math.floor(c(3) * SHAPES), at = counts[shape]
        if (at >= MOST / SHAPES) continue
        const h = planet.groundAt(s.lon, s.lat)?.height
        if (h === undefined) continue
        // Small ones are far more common. They shrink to nothing at the edge, so that none pops up.
        const r = small * (large / small) ** (c(4) ** 2.2) * Math.min(1, (reach - d) / (reach * 0.2))
        const e = 0.4, hx = planet.groundAt(s.lon + e / wide, s.lat)?.height ?? h, hy = planet.groundAt(s.lon, s.lat + e / k)?.height ?? h
        up.set(...(sky.map((v, a) => v - (east[a] * (hx - h)) / e - (north[a] * (hy - h)) / e) as Vec3)).normalize()
        const p = toXYZ(s.lon, s.lat, h)
        pos.set(p[0] - this.base[0], p[1] - this.base[1], p[2] - this.base[2])
        const g = this.rocks[shape].geometry.getAttribute('ground') as THREE.InstancedBufferAttribute
        g.setXYZW(at, up.x, up.y, up.z, c(8))
        q.setFromUnitVectors(Yaxis, up).multiply(turn.setFromAxisAngle(Yaxis, c(5) * 6.283))
        size.set(r * (0.8 + 0.5 * c(6)), r * (0.6 + 0.5 * c(7)), r)
        this.rocks[shape].setMatrixAt(at, m.compose(pos.addScaledVector(up, size.y * 0.25), q, size))
        counts[shape]++
      }
    })
    this.count = 0
    this.rocks.forEach((mesh, i) => {
      for (let k = 0; k < 3; k++) (this.group.children[i * 3 + k] as THREE.InstancedMesh).count = counts[i]
      mesh.instanceMatrix.needsUpdate = true; mesh.geometry.getAttribute('ground').needsUpdate = true
      this.count += counts[i]
    })
  }

  dispose() { for (const c of this.group.children as THREE.InstancedMesh[]) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); c.dispose() } }
}

/** Metres from a point to a short piece of line. */
function gapTo([ax, ay, bx, by]: number[], x: number, y: number) {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + dx * t - x, ay + dy * t - y)
}
