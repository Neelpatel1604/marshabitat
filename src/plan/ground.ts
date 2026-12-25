import { lonLatToTile, RADIUS, tileBox, tileKey } from '../mars/geo'
import { CELLS, decodeHeights, SIDE } from '../mars/heights'
import type { PackStore } from '../mars/packs'
import { CATALOG, type Placed } from './catalog'
import type { Ground } from './checks'

/**
 * Checks always read this one level, about 2.5 m between points. It is in both the full and
 * the phone map, so a warning never depends on zoom or device.
 */
const LEVEL = 16
const RAD = Math.PI / 180

type HeightAt = (lon: number, lat: number) => number | null

/** Slope and highest point under a circle. Slopes are measured over a fixed length. */
export function measure(height: HeightAt, lon: number, lat: number, radius: number, over: number): Ground | null {
  const dLat = 1 / (RAD * RADIUS), dLon = dLat / Math.cos(lat * RAD)
  const at = (e: number, n: number) => height(lon + e * dLon, lat + n * dLat)
  const slopes: number[] = []
  // Counted from the middle, so that even a very small object has a point under it.
  const step = Math.max(2.5, radius / 6), half = over / 2, count = Math.floor(radius / step + 1e-6)
  let top = -Infinity
  for (let i = -count; i <= count; i++) for (let j = -count; j <= count; j++) {
    const e = i * step, n = j * step
    if (e * e + n * n > radius * radius + 1e-6) continue
    const h = at(e, n), a = at(e + half, n), b = at(e - half, n), c = at(e, n + half), d = at(e, n - half)
    if (h === null || a === null || b === null || c === null || d === null) return null
    top = Math.max(top, h)
    slopes.push(Math.atan(Math.hypot(a - b, c - d) / over) / RAD)
  }
  slopes.sort((a, b) => a - b)
  return { slope: slopes[Math.min(slopes.length - 1, Math.ceil(slopes.length * 0.9) - 1)], top }
}

export class SiteGround {
  private tiles = new Map<string, Promise<Float32Array | null>>()
  constructor(private store: PackStore) {}

  private tile(lon: number, lat: number) {
    const id = lonLatToTile(lon, lat, LEVEL), key = tileKey(id)
    let p = this.tiles.get(key)
    if (!p) {
      p = this.store.get(id).then((t) => t && decodeHeights(t.bytes, t.extra[0], t.extra[1]))
      // Ask again next time, in case it was only a network problem.
      p.then((h) => { if (!h) this.tiles.delete(key) })
      this.tiles.set(key, p)
      if (this.tiles.size > 400) this.tiles.delete(this.tiles.keys().next().value!)
    }
    return p
  }

  async under(p: Placed): Promise<Ground | null> {
    const { radius, slope } = CATALOG[p.kind]
    const dLat = 1 / (RAD * RADIUS), dLon = dLat / Math.cos(p.lat * RAD)
    const over = slope?.over ?? 10
    const r = radius + over / 2 + 3, tiles = new Map<string, Float32Array | null>()
    // Tiles are over 150 m wide, so the corners and middle find every tile needed.
    await Promise.all([[0, 0], [-r, -r], [-r, r], [r, -r], [r, r]].map(async ([e, n]) => {
      const lon = p.lon + e * dLon, lat = p.lat + n * dLat
      tiles.set(tileKey(lonLatToTile(lon, lat, LEVEL)), await this.tile(lon, lat))
    }))
    return measure((lon, lat) => {
      const id = lonLatToTile(lon, lat, LEVEL), h = tiles.get(tileKey(id))
      if (!h) return null
      const b = tileBox(id), step = (b.east - b.west) / CELLS
      const x = Math.min(CELLS - 1e-6, Math.max(0, (lon - b.west) / step)), y = Math.min(CELLS - 1e-6, Math.max(0, (b.north - lat) / step))
      const c = Math.floor(x), q = Math.floor(y), fx = x - c, fy = y - q
      const v = (i: number, j: number) => h[(q + 1 + j) * SIDE + c + 1 + i]
      return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy
    }, p.lon, p.lat, radius, over)
  }
}
