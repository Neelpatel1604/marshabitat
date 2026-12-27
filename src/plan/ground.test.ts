import { expect, test } from 'vitest'
import { RADIUS } from '../mars/geo'
import { SIDE } from '../mars/heights'
import { measure, SiteGround } from './ground'

const PER_DEG = (Math.PI / 180) * RADIUS
const lat0 = 39.8, lon0 = -167.95
const north = (lat: number) => (lat - lat0) * PER_DEG
const east = (lon: number) => (lon - lon0) * PER_DEG * Math.cos((lat0 * Math.PI) / 180)

test('flat ground has no slope', () => expect(measure(() => 7, lon0, lat0, 15, 10)).toEqual({ slope: 0, top: 7 }))

test('an even slope is measured the same in every direction', () => {
  const g = Math.tan((8 * Math.PI) / 180)
  for (const a of [0, 0.7, 2, 4]) {
    const r = measure((lon, lat) => (east(lon) * Math.cos(a) + north(lat) * Math.sin(a)) * g, lon0, lat0, 15, 10)!
    expect(r.slope).toBeCloseTo(8, 1)
  }
})

test('one small bump does not fail a whole pad', () => {
  const r = measure((lon, lat) => (Math.hypot(east(lon) - 12, north(lat)) < 3 ? 4 : 0), lon0, lat0, 30, 10)!
  expect(r.slope).toBeLessThan(5)
})

test('missing ground anywhere underneath means unknown', () =>
  expect(measure((lon) => (east(lon) > 12 ? null : 0), lon0, lat0, 15, 10)).toBe(null))

test('tiny objects still get a height and slope', () => {
  for (const r of [0.5, 1, 3]) expect(measure(() => 7, lon0, lat0, r, 10)).toEqual({ slope: 0, top: 7 })
})

test('coarser heights give a guess that says so, and no heights give nothing', async () => {
  const none = { maxLevel: 17, get: async () => null }, p = { kind: 'starship' as const, lon: 20, lat: 5 }
  const relief = { minLevel: 7, maxLevel: 10, get: async () => new Float32Array(SIDE * SIDE).map((_, i) => (i % SIDE) * 40) }
  const g = (await new SiteGround(none, relief).under(p))!
  expect(g.rough).toBe(160); expect(g.slope).toBeGreaterThan(10); expect(g.slope).toBeLessThan(18)
  expect(await new SiteGround(none).under(p)).toBe(null)
})
