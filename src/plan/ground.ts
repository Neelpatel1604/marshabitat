import { lonLatToTile, RADIUS, tileBox, tileKey, tileMetres } from '../mars/geo'
import { CELLS, decodeHeights, SIDE } from '../mars/heights'
import type { PackStore } from '../mars/packs'
import type { Relief } from '../mars/sources'
import { CATALOG, type Placed } from './catalog'
import type { Ground } from './checks'
import type { Spot } from './links'
import { profile, shift, walk, type Profile } from './route'

/**
 * Checks read this level first, about 2.5 m between points. It is in both the full and
 * the phone map, so a warning never depends on zoom or device.
 */
const LEVEL = 16
/** Without it they guess from coarser heights, but not from ones further apart than this level's, about 330 m. */
const COARSEST = 9
const spacing = (z: number) => tileMetres(z) / CELLS
/** What to say about the distance between heights, or nothing at the finest level. */
const roughly = (z: number) => (z === LEVEL ? {} : { rough: Number(spacing(z).toPrecision(2)) < 100 ? Math.round(spacing(z) / 5) * 5 : Math.round(spacing(z) / 10) * 10 })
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
  constructor(private store: Pick<PackStore, 'get' | 'maxLevel'>, private relief: Relief | null = null) {}

  private tile(lon: number, lat: number, level: number) {
    const id = lonLatToTile(lon, lat, level), key = tileKey(id)
    let p = this.tiles.get(key)
    if (!p) {
      p = this.store.get(id).then((t) => (t ? decodeHeights(t.bytes, t.extra[0], t.extra[1]) : this.relief && level < LEVEL && level >= this.relief.minLevel && level <= this.relief.maxLevel ? this.relief.get(id) : null))
      // Ask again next time, in case it was only a network problem.
      p.then((h) => { if (!h) this.tiles.delete(key) })
      this.tiles.set(key, p)
      if (this.tiles.size > 400) this.tiles.delete(this.tiles.keys().next().value!)
    }
    return p
  }

  /** Loads the tiles that hold these spots, and returns a way to read heights near them. */
  async heights(spots: Spot[], level: number): Promise<HeightAt> {
    const tiles = new Map<string, Float32Array | null>()
    const ids = new Map(spots.map((s) => [tileKey(lonLatToTile(s.lon, s.lat, level)), s]))
    await Promise.all([...ids].map(async ([k, s]) => { tiles.set(k, await this.tile(s.lon, s.lat, level)) }))
    return (lon, lat) => {
      const id = lonLatToTile(lon, lat, level), h = tiles.get(tileKey(id))
      if (!h) return null
      const b = tileBox(id), step = (b.east - b.west) / CELLS
      const x = Math.min(CELLS - 1e-6, Math.max(0, (lon - b.west) / step)), y = Math.min(CELLS - 1e-6, Math.max(0, (b.north - lat) / step))
      const c = Math.floor(x), q = Math.floor(y), fx = x - c, fy = y - q
      const v = (i: number, j: number) => h[(q + 1 + j) * SIDE + c + 1 + i]
      return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy
    }
  }

  /** The first level that has an answer, from fine to coarse. */
  private async best<T extends object>(read: (level: number) => Promise<T | null>): Promise<(T & { rough?: number }) | null> {
    for (let z = LEVEL; z >= COARSEST; z--) {
      const r = await read(z)
      if (r) return { ...r, ...roughly(z) }
    }
    return null
  }

  /** The finest heights at a spot, and whether they are from our own files. */
  async finest(s: Spot): Promise<{ level: number; own: boolean } | null> {
    for (let level = LEVEL; level >= COARSEST; level--) {
      if (await this.store.get(lonLatToTile(s.lon, s.lat, level))) return { level, own: true }
      if (await this.tile(s.lon, s.lat, level)) return { level, own: false }
    }
    return null
  }

  async under(p: Pick<Placed, 'kind' | 'lon' | 'lat'>): Promise<Ground | null> {
    const { radius, slope } = CATALOG[p.kind]
    return this.best(async (z) => {
      const over = Math.max(slope?.over ?? 10, z === LEVEL ? 0 : spacing(z)), r = radius + over / 2 + 3
      // Tiles are over 150 m wide, so the corners and middle find every tile needed.
      const height = await this.heights([[0, 0], [-r, -r], [-r, r], [r, -r], [r, r]].map(([e, n]) => shift(p, e, n)), z)
      return measure(height, p.lon, p.lat, radius, over)
    })
  }

  /** How steep a road is, from the same heights at every zoom. */
  async road(c: Spot[]): Promise<Profile | null> {
    const near = walk(c, 5).flatMap(({ at, dir: [e, n] }) => [shift(at, e * 5, n * 5), shift(at, -e * 5, -n * 5), shift(at, n * 4, -e * 4), shift(at, -n * 4, e * 4)])
    const p = await this.best(async (z) => {
      const height = await this.heights(near, z)
      return profile(c, (s) => height(s.lon, s.lat))
    })
    // A guess is too coarse to say which part is steep.
    return p?.rough ? { ...p, steep: [] } : p
  }
}
