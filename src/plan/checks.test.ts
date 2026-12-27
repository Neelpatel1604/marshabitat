import { describe, expect, it } from 'vitest'
import type { Kind, Placed } from './catalog'
import { check, metresApart, padUnder, type Ground } from './checks'

const PER_DEG = (Math.PI / 180) * 3396190
let n = 0
/** Places an object some metres north of the site. */
const at = (kind: Kind, north: number): Placed => ({ id: `${kind}${++n}`, kind, n, lon: -167.95, lat: 39.82 + north / PER_DEG, heading: 0 })
const flat = (): Ground => ({ slope: 2, top: 0 })
const types = (p: Placed, all: Placed[], g: () => Ground | null | undefined = flat) => check(p, all, g).map((w) => w.type)

describe('checks', () => {
  it('measures distance on Mars', () => expect(metresApart(at('pad', 0), at('pad', 1000))).toBeCloseTo(1000, 1))

  it('uses the slope limit of each object', () => {
    const s = at('starship', 0), h = at('habitat', 0)
    expect(types(s, [s], () => ({ slope: 5, top: 0 }))).toEqual([])
    expect(types(s, [s], () => ({ slope: 5.1, top: 0 }))).toEqual(['slope'])
    expect(types(h, [h], () => ({ slope: 14, top: 0 }))).toEqual([])
    expect(types(h, [h], () => ({ slope: 16, top: 0 }))).toEqual(['slope'])
  })

  it('says when there is no detailed ground, and stays quiet while measuring', () => {
    const s = at('starship', 0)
    expect(types(s, [s], () => null)).toEqual(['unknown'])
    expect(types(s, [s], () => ({ slope: 30, top: 0, rough: 160 }))).toEqual(['unknown'])
    expect(types(s, [s], () => undefined)).toEqual([])
  })

  it('wants 1 km between landings and everything else, both ways', () => {
    const p = at('pad', 0), near = at('habitat', 900), far = at('habitat', 1001)
    expect(types(near, [p, near])).toEqual(['distance'])
    expect(types(p, [p, near])).toEqual(['distance'])
    expect(types(far, [p, far])).toEqual([])
  })

  it('lets habitats be neighbours but not overlap', () => {
    const a = at('habitat', 0), b = at('habitat', 40), c = at('habitat', 20)
    expect(types(a, [a, b])).toEqual([])
    expect(types(a, [a, c])).toEqual(['overlap'])
  })

  it('accepts a Starship on its pad, even on steep ground', () => {
    const p = at('pad', 0), s = at('starship', 3)
    expect(padUnder(s, [p, s])).toBe(p)
    expect(types(s, [p, s], () => ({ slope: 20, top: 0 }))).toEqual([])
    expect(types(p, [p, s])).toEqual([])
  })

  it('warns once, not twice, about a pad with a Starship on it', () => {
    const p = at('pad', 0), s = at('starship', 0), h = at('habitat', 500)
    expect(types(h, [p, s, h])).toEqual(['distance'])
    expect(types(s, [p, s, h])).toEqual(['distance'])
  })

  it('does not allow two Starships on one pad', () => {
    const p = at('pad', 0), a = at('starship', 0), b = at('starship', 5)
    expect(types(a, [p, a, b])).toEqual(['overlap'])
  })

  it('keeps the crew 1 km from a reactor, but not machines', () => {
    const r = at('reactor', 0)
    for (const k of ['habitat', 'greenhouse'] as const) {
      const near = at(k, 900), far = at(k, 1001)
      expect(types(near, [r, near])).toEqual(['distance'])
      expect(types(r, [r, near])).toEqual(['distance'])
      expect(types(far, [r, far])).toEqual([])
    }
    const t = at('tanks', 200)
    expect(types(t, [r, t])).toEqual([])
  })

  it('lets rovers and robots unload ships, use the garage and work on steep ground', () => {
    const s = at('starship', 0), g = at('garage', 2000), bot = at('robot', 20), car = at('rover', 2003)
    const all = [s, g, bot, car]
    expect(types(bot, all, () => ({ slope: 25, top: 0 }))).toEqual([])
    expect(types(s, all)).toEqual([])
    expect(types(car, all)).toEqual([])
    expect(types(g, all)).toEqual([])
    const parked = at('rover', 2004)
    expect(types(car, [...all, parked])).toEqual(['overlap'])
  })
})
