import type { TileId } from './geo'
import { tileFile } from '../tiles'
import { tileKey } from './geo'

export type Band = [lowest: number, highest: number, key: number]
export interface PackManifest { bands: Band[]; packs: string[] }
type Entry = [offset: number, length: number, ...extra: number[]]

export function packName(bands: Band[], t: TileId): string | null {
  for (const [lo, hi, key] of bands) {
    if (t.z >= lo && t.z <= hi) {
      const n = 2 ** (t.z - key)
      return `${lo}-${Math.floor(t.x / n)}-${Math.floor(t.y / n)}`
    }
  }
  return null
}

/** Splits a pack into its index and tile data. See pipeline/common.py write_pack. */
export function parsePack(buf: ArrayBuffer) {
  const len = new DataView(buf).getUint32(0, true)
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Record<string, Entry>
  return { index, buf, start: 4 + len }
}
type Pack = ReturnType<typeof parsePack>

/** Loads files that each hold many tiles, keeping the most recent ones in memory. */
export class PackStore {
  private names: Set<string>
  private cache = new Map<string, Promise<Pack | null>>()
  constructor(private base: string, readonly manifest: PackManifest, private limit = 40) {
    this.names = new Set(manifest.packs)
  }

  get minLevel() { return Math.min(...this.manifest.bands.map((b) => b[0])) }
  get maxLevel() { return Math.max(...this.manifest.bands.map((b) => b[1])) }

  async get(t: TileId): Promise<{ bytes: ArrayBuffer; extra: number[] } | null> {
    const name = packName(this.manifest.bands, t)
    if (!name || !this.names.has(name)) return null
    let p = this.cache.get(name)
    if (!p) {
      p = fetch(tileFile(`${this.base}/${name}.bin`))
        .then((r) => {
          if (!r.ok) throw new Error(`Map file ${name}: ${r.status}`)
          return r.arrayBuffer()
        })
        .then(parsePack)
        .catch(() => { this.cache.delete(name); return null })
    }
    this.cache.delete(name)
    this.cache.set(name, p)
    if (this.cache.size > this.limit) this.cache.delete(this.cache.keys().next().value!)
    const pack = await p
    const e = pack?.index[tileKey(t)]
    if (!pack || !e) return null
    const [off, len, ...extra] = e
    return { bytes: pack.buf.slice(pack.start + off, pack.start + off + len), extra }
  }
}
