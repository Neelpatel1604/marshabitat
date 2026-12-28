import { tileMetres } from '../mars/geo'
import { CELLS } from '../mars/heights'
import { CATALOG, type Placed } from '../plan/catalog'
import type { SiteGround } from '../plan/ground'
import type { Spot } from '../plan/links'
import { covers, lengthOf, offset, shift, walk } from '../plan/route'
import { shortest, slopes, straighten, WALK_SLOPE, type Grid } from './astar'

/** Metres a second that Marswalk plans suited walks with. Its source is NASA's plans for spacewalks on the ground. */
export const PACE = 0.56
/** How far from the lander NASA lets the first Moon crews walk, so that they can get back on an hour of emergency oxygen. */
export const FAR = 2000
/** Longest route worth working out, in metres. */
export const LONGEST = 30000
/** Cells along the longer side of the grid. */
const ACROSS = 520
/** Heights at least this close together, about 10 m, are good enough to judge a slope. */
const FINE = 14

export interface Route {
  path: Spot[]
  /** Metres along the path, and in a straight line. */
  length: number; straight: number
  /** Degrees at the steepest place on the path. */
  steepest: number
  /** Metres between the heights used, when they are too far apart to be sure. */
  rough?: number
  /** Whether those heights were estimated from photos by AI. */
  guessed: boolean
  /** Metres from the nearest Starship at the farthest place, or null without one. */
  away: number | null
}
export type Found = Route | 'far' | 'near' | 'from' | 'to' | 'none' | 'unknown'

/** Footprints that nobody can walk through. A landing pad can be walked on. */
export const solid = (p: Placed) => !CATALOG[p.kind].mobile && p.kind !== 'pad' && !!CATALOG[p.kind].foot

/** The shortest safe way on foot between two spots: round steep ground and round everything that has been built. */
export async function findRoute(site: Pick<SiteGround, 'finest' | 'heights'>, from: Spot, to: Spot, items: Placed[]): Promise<Found> {
  const [de, dn] = offset(from, to), straight = Math.hypot(de, dn)
  if (straight < 4) return 'near'
  if (straight > LONGEST) return 'far'
  const ends = await Promise.all([site.finest(from), site.finest(to)])
  if (!ends[0] || !ends[1]) return 'unknown'
  const level = Math.min(ends[0].level, ends[1].level), own = ends[0].own && ends[1].own
  // Some room on every side for a way round, and much more when that is not enough.
  let found: Found = 'none'
  for (const room of [Math.max(60, straight * 0.35), Math.max(400, straight * 1.3)]) if (found === 'none') found = await search(site, from, to, items, level, own, room)
  return found
}

async function search(site: Pick<SiteGround, 'heights'>, from: Spot, to: Spot, items: Placed[], level: number, own: boolean, room: number): Promise<Found> {
  const [de, dn] = offset(from, to), straight = Math.hypot(de, dn), west = Math.min(0, de) - room, north = Math.max(0, dn) + room
  const wide = Math.abs(de) + room * 2, tall = Math.abs(dn) + room * 2, cell = Math.max(2.5, tileMetres(level) / CELLS, Math.max(wide, tall) / ACROSS)
  const w = Math.ceil(wide / cell) + 1, h = Math.ceil(tall / cell) + 1, at = (i: number) => shift(from, west + (i % w) * cell, north - Math.floor(i / w) * cell)
  // Coarser heights are enough for a coarser grid.
  let read = level
  while (read > 9 && tileMetres(read - 1) / CELLS <= cell) read--
  const spots = Array.from({ length: w * h }, (_, i) => at(i)), height = await site.heights(spots, read)
  const elev = Float32Array.from(spots, (s) => height(s.lon, s.lat) ?? NaN), steep = slopes({ w, h, cell, elev })
  const g: Grid = { w, h, cell, elev, blocked: Uint8Array.from(steep, (s) => (s <= WALK_SLOPE ? 0 : 1)) }
  const spot = (e: number, n: number) => ({ c: Math.round((e - west) / cell), r: Math.round((north - n) / cell) })
  for (const p of items) {
    if (!solid(p)) continue
    const m = spot(...offset(from, p)), k = Math.ceil((CATALOG[p.kind].radius + 4) / cell)
    for (let r = Math.max(0, m.r - k); r <= Math.min(h - 1, m.r + k); r++) for (let c = Math.max(0, m.c - k); c <= Math.min(w - 1, m.c + k); c++) if (covers(p, spots[r * w + c], 1.5)) g.blocked[r * w + c] = 1
  }
  /** The nearest cell to stand on, for an end that lies against a building or on a steep bank. */
  const stand = (e: number, n: number) => {
    const m = spot(e, n), k = Math.ceil(Math.max(20, cell * 2) / cell)
    let best = -1, near = Infinity
    for (let r = Math.max(0, m.r - k); r <= Math.min(h - 1, m.r + k); r++) for (let c = Math.max(0, m.c - k); c <= Math.min(w - 1, m.c + k); c++) {
      const d = Math.hypot(r - m.r, c - m.c)
      if (!g.blocked[r * w + c] && d < near) { near = d; best = r * w + c }
    }
    return best
  }
  const goal = stand(de, dn), start = stand(0, 0)
  if (start < 0) return 'from'
  if (goal < 0) return 'to'
  let result: { path: Spot[]; steepest: number } | null = null
  // A coarse grid can miss a bank, so the path is measured again with the finest heights, and led round what turns up.
  for (let tries = 0; tries < 8; tries++) {
    const way = shortest(g, start, goal)
    if (!way) return 'none'
    const path = straighten(g, way).map((i) => spots[i]), check = await measure(site, path, level)
    if (!check) return 'unknown'
    if (!result || check.steepest < result.steepest) result = { path, steepest: check.steepest }
    if (check.steepest <= WALK_SLOPE) break
    let changed = false
    for (const s of check.over) { const m = spot(...offset(from, s)), i = m.r * w + m.c; if (i !== start && i !== goal && !g.blocked[i]) { g.blocked[i] = 1; changed = true } }
    if (!changed) break
  }
  const ships = items.filter((p) => p.kind === 'starship'), { path, steepest } = result!
  return {
    path, steepest, straight, length: lengthOf(path), guessed: !own, away: ships.length ? Math.max(...walk(path, 20).map(({ at }) => Math.min(...ships.map((s) => Math.hypot(...offset(s, at)))))) : null,
    ...(level < FINE || !own ? { rough: Number((tileMetres(level) / CELLS).toPrecision(1)) } : {}),
  }
}

/** Steepest ground along a path in any direction, and the places over the limit. */
async function measure(site: Pick<SiteGround, 'heights'>, path: Spot[], level: number) {
  const reach = Math.max(2.5, tileMetres(level) / CELLS), line = walk(path, reach).map(({ at }) => at)
  const around = line.map((s) => [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].map(([e, n]) => shift(s, e, n))), height = await site.heights(around.flat(), level)
  let steepest = 0
  const over: Spot[] = []
  for (const [i, q] of around.entries()) {
    const [e, w, n, s] = q.map((p) => height(p.lon, p.lat))
    if (e === null || w === null || n === null || s === null) return null
    const deg = (Math.atan(Math.hypot(e - w, n - s) / (2 * reach)) * 180) / Math.PI
    steepest = Math.max(steepest, deg)
    if (deg > WALK_SLOPE) over.push(line[i])
  }
  return { steepest, over }
}
