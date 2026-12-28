import { expect, test } from 'vitest'
import type { Placed } from '../plan/catalog'
import { covers, lengthOf, offset, shift, walk } from '../plan/route'
import { shortest, slopes, straighten, type Grid } from './astar'
import { findRoute, type Route } from './find'

const o = { lon: -167.95, lat: 39.85 }
type Height = (e: number, n: number) => number | null
/** Ground made from a formula, read like the map's own. */
const ground = (height: Height, level = 16, own = true) => ({
  finest: async () => ({ level, own }),
  heights: async () => (lon: number, lat: number) => height(...offset(o, { lon, lat })),
})
const go = (height: Height, e: number, n: number, items: Placed[] = [], level = 16, own = true) => findRoute(ground(height, level, own), o, shift(o, e, n), items)
const box = (kind: Placed['kind'], e: number, n: number) => ({ id: kind, kind, ...shift(o, e, n), heading: 0 }) as Placed

test('on flat ground the way is straight', async () => {
  const r = (await go(() => 0, 300, 130)) as Route
  expect(r.length / r.straight).toBeLessThan(1.01)
  expect(r.steepest).toBe(0)
  expect(r.rough).toBeUndefined()
})

/** A wall across the way, 60 degrees steep, that ends 120 m to the north. */
const wall: Height = (e, n) => (n > 120 ? 0 : Math.max(0, 12 - Math.abs(e - 150) * 1.7))
test('it goes round ground that is too steep', async () => {
  const r = (await go(wall, 300, 0)) as Route
  expect(r.steepest).toBeLessThanOrEqual(20)
  expect(r.length).toBeGreaterThan(2 * Math.hypot(150, 120) - 25)
  expect(r.length).toBeLessThan(2 * Math.hypot(150, 120) + 40)
  expect(Math.max(...walk(r.path, 2).map(({ at }) => offset(o, at)[1]))).toBeGreaterThan(115)
})

test('it goes over a gentle hill', async () => {
  const r = (await go((e) => Math.max(0, 20 - Math.abs(e - 150) * 0.2), 300, 0)) as Route
  expect(r.length / r.straight).toBeLessThan(1.01)
  expect(r.steepest).toBeCloseTo(11.3, 0)
})

test('it goes round buildings, and over a landing pad', async () => {
  const hab = box('habitat', 100, 0), r = (await go(() => 0, 200, 0, [hab])) as Route
  expect(walk(r.path, 1).some(({ at }) => covers(hab, at))).toBe(false)
  const pad = (await go(() => 0, 200, 0, [box('pad', 100, 0)])) as Route
  expect(pad.length).toBeLessThan(203)
})

test('it says when there is no safe way, or an end can’t be reached', async () => {
  const ring: Height = (e, n) => { const d = Math.hypot(e - 200, n); return Math.max(0, 15 - Math.abs(d - 60) * 1.7) }
  expect(await go(ring, 200, 0)).toBe('none')
  expect(await go((e) => (e > 150 ? e * 2 : 300), 300, 0)).toBe('to')
  expect(await go(() => 0, 40000, 0)).toBe('far')
  expect(await go(() => 0, 1, 0)).toBe('near')
})

test('banks too narrow for a coarse grid are found and walked round', async () => {
  // A bank 5 m high, 60 degrees steep and 1.7 km long, with one gap. Cells here are over 6 m wide.
  const r = (await go((e, n) => (e < 1000 ? 0 : Math.abs(n - 300) < 40 ? Math.min(5, (e - 1000) * 0.1) : Math.min(5, (e - 1000) * 1.7)), 2000, 0)) as Route
  expect(r.steepest).toBeLessThanOrEqual(20)
  expect(r.length).toBeLessThan(2 * Math.hypot(1000, 300) + 60)
})

test('a long walk is worked out in legs that join up', async () => {
  const r = (await go((e, n) => (Math.abs(e - 2500) < 4 && Math.abs(n) > 30 ? 9 : 0) + Math.sin(e / 90) * 3, 5000, 0)) as Route
  expect(r.steepest).toBeLessThanOrEqual(20)
  expect(r.length).toBeLessThan(5060)
  expect(Math.hypot(...offset(r.path[0], o))).toBeLessThan(6)
  expect(Math.hypot(...offset(r.path.at(-1)!, shift(o, 5000, 0)))).toBeLessThan(12)
  expect(new Set(r.path.map((s) => `${s.lon} ${s.lat}`)).size).toBe(r.path.length)
})

test('missing heights are never crossed', async () => {
  const r = (await go((e, n) => (Math.abs(e - 150) < 20 && n < 80 ? null : 0), 300, 0)) as Route
  expect(Math.max(...walk(r.path, 2).map(({ at }) => offset(o, at)[1]))).toBeGreaterThan(78)
})

test('coarse and estimated heights are marked', async () => {
  expect(((await go(() => 0, 900, 0, [], 13)) as Route).rough).toBe(20)
  expect((await go(() => 0, 900, 0, [], 13, false)) as Route).toMatchObject({ guessed: true, rough: 20 })
})

test('it tells how far the way leads from the nearest Starship', async () => {
  expect(((await go(() => 0, 2500, 0, [box('starship', -100, 0)])) as Route).away).toBeCloseTo(2600, -1)
  expect(((await go(() => 0, 100, 0)) as Route).away).toBe(null)
})

test('the search finds the shortest way, the same as trying everything', () => {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let k = 0; k < 12; k++) {
    const w = 24, h = 20, cell = 5, elev = Float32Array.from({ length: w * h }, () => rnd() * 2.2), blocked = Uint8Array.from({ length: w * h }, () => (rnd() < 0.2 ? 1 : 0)), g: Grid = { w, h, cell, elev, blocked }
    blocked[0] = blocked[w * h - 1] = 0
    const best = new Float64Array(w * h).fill(Infinity)
    best[0] = 0
    for (let changed = true; changed;) {
      changed = false
      for (let u = 0; u < w * h; u++) for (const [r, c] of [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]]) {
        const y = Math.floor(u / w) + r, x = (u % w) + c, v = y * w + x
        if (best[u] === Infinity || y < 0 || x < 0 || y >= h || x >= w || blocked[v] || (r && c && (blocked[v - r * w] || blocked[v - c]))) continue
        const d = Math.hypot(r, c) * cell, dz = elev[v] - elev[u]
        if (Math.abs(dz) <= d * Math.tan(Math.PI / 9) && best[u] + Math.hypot(d, dz) < best[v] - 1e-9) { best[v] = best[u] + Math.hypot(d, dz); changed = true }
      }
    }
    const way = shortest(g, 0, w * h - 1)
    if (!way) { expect(best[w * h - 1]).toBe(Infinity); continue }
    const long = way.slice(1).reduce((s, v, i) => s + Math.hypot(((v % w) - (way[i] % w)) * cell, (Math.floor(v / w) - Math.floor(way[i] / w)) * cell, elev[v] - elev[way[i]]), 0)
    expect(long).toBeCloseTo(best[w * h - 1], 6)
    expect(straighten(g, way).at(-1)).toBe(w * h - 1)
  }
})

test('an even slope is measured right', () => {
  const w = 9, elev = Float32Array.from({ length: 81 }, (_, i) => (i % w) * 5 * Math.tan(Math.PI / 12))
  expect(slopes({ w, h: 9, cell: 5, elev })[40]).toBeCloseTo(15, 4)
  expect(lengthOf([o, shift(o, 30, 40)])).toBeCloseTo(50, 1)
})
