import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { casts, surface } from './surfaces'

/** A mesh with one surface. matrix undoes the packing of its points. */
export interface Piece { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4; casts: boolean }

/** Models are gzip files. Some servers unpack those on their own. */
async function unpack(r: Response) {
  const raw = await r.arrayBuffer(), b = new Uint8Array(raw, 0, 2)
  if (b[0] !== 0x1f || b[1] !== 0x8b) return raw
  const s = new DecompressionStream('gzip'), w = s.writable.getWriter()
  // A broken file fails below, where the result is read.
  w.write(raw).catch(() => {}); w.close().catch(() => {})
  return new Response(s.readable).arrayBuffer()
}

/** Reads an older model that has not been redone yet. Goes away with the last .glb file. */
async function readOld(raw: ArrayBuffer, parts: boolean) {
  const { scene } = await new GLTFLoader().parseAsync(raw, ''), out = new Map<string, Piece[]>([['v0', []]])
  scene.updateMatrixWorld(true)
  for (const node of scene.children) {
    const list: Piece[] = []
    node.traverse((o) => { if (o instanceof THREE.Mesh) list.push({ geometry: o.geometry, material: o.material as THREE.Material, matrix: o.matrixWorld.clone(), casts: true }) })
    if (parts) out.set(node.name, list)
    else out.get('v0')!.push(...list)
  }
  return out
}

/** Reads a model that models/kit.py wrote. One list of pieces for each named part. */
export async function readModel(url: string | undefined, name: string, parts = false) {
  if (!url) throw new Error(`Model ${name}: no file`)
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Model ${name}: ${r.status}`)
  const raw = await unpack(r)
  if (new DataView(raw).getUint32(0, true) === 0x46546c67) return readOld(raw, parts)
  const bytes = new Uint8Array(raw), length = new DataView(raw).getUint32(0, true)
  const nodes = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as { name: string; mid: [number, number, number]; half: number; pieces: [string, number, number][] }[]
  let at = 4 + length
  /** Adds up the stored differences. Each column has all its low bytes first, then its high bytes. */
  const column = (to: Int16Array | Int8Array | Uint8Array, columns: number, stride: number, count: number, size: 1 | 2) => {
    for (let c = 0; c < columns; c++) {
      let v = 0
      for (let i = 0, k = c; i < count; i++, k += stride) {
        const z = size === 2 ? bytes[at + i] | (bytes[at + count + i] << 8) : bytes[at + i]
        to[k] = v += z & 1 ? -((z + 1) >> 1) : z >> 1
      }
      at += count * size
    }
  }
  const out = new Map<string, Piece[]>()
  for (const node of nodes) {
    const matrix = new THREE.Matrix4().makeScale(node.half, node.half, node.half).setPosition(...node.mid)
    out.set(node.name, node.pieces.map(([kind, count, corners]) => {
      const place = new Int16Array(count * 4), normal = new Int8Array(count * 4), uv = new Int16Array(count * 2), colour = new Uint8Array(count * 4), fx = new Uint8Array(count * 4)
      column(place, 3, 4, count, 2); column(normal, 3, 4, count, 1); column(uv, 2, 2, count, 2); column(colour, 3, 4, count, 1); column(fx, 4, 4, count, 1)
      const index = count > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
      for (let i = 0, top = 0; i < corners; i++) {
        const v = (index[i] = top - (bytes[at + i] | (bytes[at + corners + i] << 8) | (bytes[at + corners * 2 + i] << 16)))
        if (v === top) top++
      }
      at += corners * 3
      const g = new THREE.BufferGeometry(), material = surface(kind)
      if (!material) throw new Error(`Model ${name}: unknown surface ${kind}`)
      g.setAttribute('position', new THREE.BufferAttribute(place, 4, true))
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      g.setAttribute('color', new THREE.BufferAttribute(colour, 4, true))
      g.setAttribute('_fx', new THREE.BufferAttribute(fx, 4, true))
      g.setIndex(new THREE.BufferAttribute(index, 1))
      g.computeBoundingSphere()
      return { geometry: g, material, matrix, casts: casts(kind) }
    }))
  }
  return out
}

/** Hands many copies of the same pieces to the graphics card in one go. */
export class Batches {
  readonly group = new THREE.Group()
  private batches = new Map<string, { meshes: THREE.InstancedMesh[]; room: number }>()
  private m = new THREE.Matrix4()

  /** Draws each list of places. Anything not named this time disappears. */
  fill(lists: Map<string, { pieces: Piece[]; at: THREE.Matrix4[]; shadow: boolean }>) {
    for (const [k, b] of this.batches) if (!lists.has(k)) for (const x of b.meshes) x.visible = false
    for (const [k, { pieces, at, shadow }] of lists) {
      let b = this.batches.get(k)
      if (!b || b.room < at.length) {
        for (const x of b?.meshes ?? []) { this.group.remove(x); x.dispose() }
        const room = at.length === 1 ? 1 : Math.ceil(at.length * 1.5) + 4
        b = { room, meshes: pieces.map((p) => { const x = new THREE.InstancedMesh(p.geometry, p.material, room); this.group.add(x); return x }) }
        this.batches.set(k, b)
      }
      b.meshes.forEach((x, i) => {
        at.forEach((m, j) => x.setMatrixAt(j, this.m.multiplyMatrices(m, pieces[i].matrix)))
        x.count = at.length
        x.visible = true
        x.instanceMatrix.needsUpdate = true
        x.castShadow = shadow && pieces[i].casts
        x.receiveShadow = shadow
        x.boundingSphere = null         // worked out again when it is next drawn
      })
    }
  }

  dispose() {
    for (const b of this.batches.values()) for (const m of b.meshes) m.dispose()
    this.batches.clear()
  }
}
