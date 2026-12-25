import { describe, expect, it } from 'vitest'
import type { Kind, Placed } from './catalog'
import type { Link, LinkKind } from './links'
import { shift } from './route'
import { FACTS, parseSettings, SETTING_KEYS, SETTINGS, START } from './settings'
import { lampPower, networks, report, solarPower, supplies, WINDOW } from './supply'

const site = { lon: -167.95, lat: 39.82 }
let n = 0
const add = (kind: Kind, count = 1): Placed[] => Array.from({ length: count }, () => ({ id: `${kind}${++n}`, kind, n, ...shift(site, n * 40, 0), heading: 0 }))
/** Joins everything that can be joined, in one chain. */
const join = (kind: LinkKind, items: Placed[]): Link[] => items.slice(1).map((p, i) => ({ id: `${kind}-${items[i].id}-${p.id}`, kind, n: i, from: items[i].id, to: p.id, pts: [] }))
const wired = (...items: Placed[][]) => {
  const all = items.flat(), of = (...k: Kind[]) => all.filter((p) => k.includes(p.kind))
  return { items: all, links: [
    ...join('cable', of('reactor', 'solar', 'habitat', 'greenhouse', 'storage', 'well', 'fuel', 'tanks', 'garage')),
    ...join('water', of('well', 'habitat', 'greenhouse', 'fuel')), ...join('gas', of('fuel', 'tanks'))] }
}
const run = (b: { items: Placed[]; links: Link[] }, set = {}) => supplies(b.items, b.links, set)
const states = (s: ReturnType<typeof run>) => Object.fromEntries(report(s).map((l) => [l.name, l.state]))

describe('supplies', () => {
  it('finds everything short on an empty plan', () => {
    const s = run({ items: [], links: [] })
    expect(states(s)).toMatchObject({ Room: 'short', Oxygen: 'short', Water: 'short', Food: 'short', 'Fuel to fly home': 'short' })
  })
  it('passes a base that has enough of everything', () => {
    const s = run(wired(add('habitat', 3), add('reactor', 23), add('well', 3), add('storage', 2), add('fuel'), add('tanks')))
    expect(new Set(Object.values(states(s)))).toEqual(new Set(['ok']))
    expect(s.fuel.days).toBeCloseTo(WINDOW, 0)
  })
  it('adds up power by hand', () => {
    const s = run(wired(add('habitat', 3), add('reactor'), add('well')))
    expect(s.power.year.made).toBe(40)
    expect(s.power.year.need).toBeCloseTo(3 * 12.1 + 9.1)
    expect(s.power.year.share).toBeCloseTo(40 / 45.4)
    expect(s.power.year.reactors).toBe(1)
    expect(s.power.storm.share).toBe(1)
  })
  it('does not share power between buildings that are not joined', () => {
    const a = wired(add('habitat'), add('reactor', 5)), b = add('habitat')
    const s = run({ items: [...a.items, ...b], links: a.links })
    expect(s.power.year.share).toBe(0)
    expect(s.power.year.cut).toBe(1)
    expect(report(s).find((l) => l.name === 'Power')!.fix).toMatch(/join the buildings/i)
  })
  it('needs batteries to get a solar base through the night', () => {
    const base = wired(add('habitat'), add('solar', 3))
    expect(run(base).power.winter.share).toBe(1)
    const none = run(base, { battery: 0 })
    expect(none.power.winter).toMatchObject({ share: 0, night: true })
  })
  it('needs far more solar fields in a storm than on a normal day', () => {
    const s = run(wired(add('habitat'), add('solar')))
    expect(s.power.year.share).toBe(1)
    expect(s.power.storm.share).toBeLessThan(0.5)
    expect(s.power.storm.fields).toBeGreaterThan(1)
    const more = run(wired(add('habitat'), add('solar', 1 + s.power.storm.fields)))
    expect(more.power.storm.share).toBe(1)
  })
  it('makes no water without power, and no oxygen without water', () => {
    const b = wired(add('habitat', 3), add('well'))
    expect(run(b).water.made).toBe(0)
    expect(run(b).oxygen.people).toBe(0)
    const dry = wired(add('habitat', 3), add('reactor', 2))
    expect(run(dry).oxygen.people).toBe(0)
  })
  it('uses less water when more is recycled', () => {
    const b = wired(add('habitat', 3), add('greenhouse'), add('well'), add('reactor', 3))
    const lots = run(b, { recycle: 99 }).water, few = run(b, { recycle: 80 }).water
    expect(few.crops).toBeCloseTo(lots.crops * 20)
    expect(few.people).toBeGreaterThan(lots.people)
  })
  it('works out how long the food lasts', () => {
    const s = run(wired(add('habitat', 3), add('storage')))
    expect(s.food.days).toBeCloseTo(15000 / (12 * 2.39))
    expect(run(wired(add('storage')), { crew: 4 }).food.ok).toBe(true)
  })
  it('grows food only with enough light and water', () => {
    const lit = run(wired(add('greenhouse'), add('well'), add('reactor', 3))), dark = run(wired(add('greenhouse'), add('well')))
    expect(lit.food.grown).toBeCloseTo(285 / 107)
    expect(dark.food.grown).toBe(0)
  })
  it('gives fuel plants only the power that is left', () => {
    const s = run(wired(add('reactor', 5), add('habitat', 3), add('well', 2), add('fuel'), add('tanks')))
    const left = 200 - 3 * 12.1 - 2 * 9.1
    expect(s.fuel.perDay).toBeCloseTo((left * 24) / 12)
    expect(s.fuel.limit).toBe('power')
  })
  it('says when water holds the fuel back, or there is nowhere to keep it', () => {
    expect(run(wired(add('reactor', 25), add('well'), add('fuel'), add('tanks'))).fuel.limit).toBe('water')
    expect(run(wired(add('reactor', 25), add('well', 3), add('fuel'))).fuel).toMatchObject({ limit: 'store', ok: false })
  })
  it('never gives out more fuel water than the wells make', () => {
    const s = run(wired(add('reactor', 90), add('well', 3), add('fuel', 3), add('tanks')))
    expect(s.fuel.perDay * 0.5 + s.water.people * 0).toBeLessThanOrEqual(s.water.made + 1e-6)
  })
  it('keeps every answer a real number', () => {
    for (const set of [{}, { ships: 0 }, { crew: 60, recycle: 50 }, { battery: 0, packed: 0 }]) {
      for (const l of report(run(wired(add('habitat', 2), add('solar', 2), add('greenhouse', 2), add('fuel')), set))) {
        expect(Number.isFinite(l.have) && Number.isFinite(l.need), l.name).toBe(true)
        expect(`${l.text} ${l.fix ?? ''}`).not.toMatch(/NaN|Infinity|undefined/)
      }
    }
  })
  it('has weaker sun and hungrier lamps in winter', () => {
    expect(solarPower(39.85, 'winter')).toBeLessThan(solarPower(39.85, 'year'))
    expect(lampPower(39.85, 'winter')).toBeGreaterThan(lampPower(39.85, 'year'))
  })
  it('groups buildings by the lines between them', () => {
    const [a, b, c] = add('habitat', 3)
    expect(networks('cable', [a, b, c], join('cable', [a, b])).map((g) => g.length).sort()).toEqual([1, 2])
  })
})

describe('settings', () => {
  it('drops unknown or broken values and keeps the rest in range', () => {
    expect(parseSettings({ area: 500, recycle: 'x', haze: NaN, bad: 3, battery: START.battery })).toEqual({ area: 200 })
    expect(parseSettings(null)).toEqual({})
  })
  it('gives every number a source or calls it a guess', () => {
    for (const k of SETTING_KEYS) expect(!!SETTINGS[k].link || SETTINGS[k].guess, k).toBe(true)
    for (const f of FACTS) expect(!!f.link || f.guess, f.text).toBe(true)
  })
  it('starts every number inside its slider', () => {
    for (const k of SETTING_KEYS) { const s = SETTINGS[k]; expect(s.start >= s.min && s.start <= s.max, k).toBe(true); expect(Math.abs((s.start - s.min) / s.step - Math.round((s.start - s.min) / s.step)), k).toBeLessThan(1e-6) }
  })
})
