import { describe, expect, it } from 'vitest'
import type { Kind } from '../../plan/catalog'
import type { LinkKind } from '../../plan/links'
import { lampPower, solarPower, supplies } from '../../plan/supply'
import { RESOURCES, type GameItem, type GameState, type Resource, type Tick } from '../types'
import { capacity, economy, flowOf } from './economy'
import { addLog } from './kit'
import { newGame } from './start'

const site = { lon: -167.95, lat: 39.82 }
/** A base with everything joined in a chain, by kind of line. Ids are the kind and a number, as in habitat1. */
function base(kinds: Partial<Record<Kind, number>>, crew = 0, stores: Partial<Record<Resource, number>> = {}, lines: LinkKind[] = ['cable', 'water', 'gas']): GameState {
  const s = newGame('ABCDEF', 1, site)
  s.phase = 'playing'; s.crew.there = crew
  Object.assign(s.stores, stores)
  for (const [k, n] of Object.entries(kinds)) for (let i = 1; i <= n; i++) s.items.push({ id: k + i, kind: k as Kind, n: i, ...site, heading: 0, built: 1, health: 1 })
  const ends: Record<string, Kind[]> = { cable: ['solar', 'reactor', 'habitat', 'greenhouse', 'storage', 'well', 'fuel', 'tanks', 'garage', 'antenna'], water: ['well', 'habitat', 'greenhouse', 'fuel'], gas: ['fuel', 'tanks'] }
  for (const kind of lines) {
    const on = s.items.filter((p) => ends[kind].includes(p.kind))
    on.slice(1).forEach((p, i) => s.links.push({ id: `${kind}${i}`, kind, n: i, from: on[i].id, to: p.id, pts: [], built: 1 }))
  }
  return s
}
const get = (s: GameState, id: string): GameItem => s.items.find((p) => p.id === id)!
const storm = (s: GameState, strength = 1) => { s.events.push({ id: 'e', kind: 'storm', from: s.day, until: s.day + 100, strength, text: '' }); return s }
function pass(s: GameState, days: number, step = 0.2) {
  for (let d = 0; d < days - 1e-9; d += step) {
    s.day += step
    const t: Tick = { days: step, random: () => 0.5, flow: flowOf(s), log: (tone, text, by) => addLog(s, tone, text, by) }
    economy.step!(s, t)
  }
  return s
}
const player = { id: 'p', name: 'Ann', job: null, seat: 0, ready: true, online: true }
const flip = (s: GameState, id: string, off: boolean) => economy.commands!.switch!(s, { type: 'switch', id, off }, { player, log: (tone, text, by) => addLog(s, tone, text, by) })

describe('flowOf', () => {
  it('matches a balance worked out by hand: one habitat, one reactor, one well, 4 people', () => {
    const s = base({ habitat: 1, reactor: 1, well: 1 }, 4, { water: 100, oxygen: 500, food: 1000 }), f = flowOf(s)
    // Power: 12.1 + 9.1 of 40 kW.
    expect(f.power.made).toBeCloseTo(40)
    expect(f.power.need).toBeCloseTo(21.2)
    expect(f.power.share).toBe(1)
    expect(f.used.energy).toBeCloseTo(21.2 * 24)
    // Oxygen: 4 x 0.895 = 3.58 kg, made as fast as it is breathed because the store is full.
    expect(f.used.oxygen).toBeCloseTo(3.58)
    expect(f.made.oxygen).toBeCloseTo(3.58)
    // Water: 4 x 4.5 x 2% = 0.36 kg lost, and 3.58 x 1.125 = 4.0275 kg turned into oxygen.
    expect(f.made.water).toBeCloseTo(379)
    expect(f.used.water).toBeCloseTo(0.36 + 4.0275)
    // Food: 4 x 2.39 = 9.56 kg.
    expect(f.used.food).toBeCloseTo(9.56)
    expect(f.left.food).toBeCloseTo(1000 / 9.56)
    expect(f.left.water).toBe(Infinity)
    expect(f.beds).toBe(4)
    expect(f.works).toEqual({ habitat1: 1, reactor1: 1, well1: 1 })
    pass(s, 10)
    expect(s.stores.food).toBeCloseTo(1000 - 95.6)
    expect(s.stores.oxygen).toBeCloseTo(500)
    expect(s.stores.water).toBeCloseTo(2000)
  })

  it('agrees with the planner on power, fuel and food', () => {
    const s = base({ habitat: 1, reactor: 30, well: 3, greenhouse: 1, fuel: 1, tanks: 1, storage: 1, garage: 1, antenna: 1, robot: 2, rover: 1 }, 4, { water: 7000, oxygen: 1e4 })
    const f = flowOf(s), p = supplies(s.items, s.links, { crew: 4 })
    expect(f.power.need).toBeCloseTo(p.power.year.need)
    expect(f.power.made).toBeCloseTo(p.power.year.made)
    expect(f.made.fuel).toBeCloseTo(p.fuel.perDay)
    expect(f.made.food).toBeCloseTo(p.food.grown * 2.39)
    expect(f.used.water).toBeCloseTo(p.water.people + p.water.crops + p.water.fuel)
  })

  it('robots alone need nothing but power', () => {
    const f = flowOf(base({ garage: 1, robot: 2, reactor: 1 }))
    expect(f.power.need).toBeCloseTo(3)
    for (const r of RESOURCES) if (r !== 'energy') { expect(f.used[r]).toBe(0); expect(f.made[r]).toBe(0) }
  })

  it('gives nothing to what is not joined, finished, healthy or on', () => {
    const none = flowOf(base({ habitat: 1, reactor: 1, well: 1 }, 4, {}, []))
    expect(none.works).toEqual({ habitat1: 0, reactor1: 0, well1: 0 })
    expect(none.power.share).toBe(0)
    expect(none.made.oxygen).toBe(0)
    for (const change of [{ built: 0.9 }, { health: 0 }, { off: true }]) {
      const s = base({ reactor: 1, habitat: 1, well: 1 }, 4)
      Object.assign(get(s, 'reactor1'), change)
      expect(flowOf(s).works.habitat1).toBe(0)
    }
    const s = base({ reactor: 1, habitat: 1, well: 1 }, 4)
    s.links.find((l) => l.kind === 'water')!.built = 0.5
    expect(flowOf(s).made.water).toBe(0)
  })

  it('passes power and water on through something that is off', () => {
    const s = base({ reactor: 1, storage: 1, habitat: 1 })
    get(s, 'storage1').off = true
    expect(flowOf(s).works).toMatchObject({ storage1: 0, habitat1: 1 })
  })

  it('health scales what something makes', () => {
    const s = base({ habitat: 1, reactor: 1, well: 1 })
    get(s, 'well1').health = 0.5; get(s, 'reactor1').health = 0.75
    const f = flowOf(s)
    expect(f.made.water).toBeCloseTo(379 / 2)
    expect(f.power.made).toBeCloseTo(30)
  })

  it('shares power in order: life support, robots, grow lights, fuel', () => {
    const s = base({ reactor: 1, habitat: 1, well: 1, garage: 1, robot: 1, greenhouse: 1, fuel: 1, tanks: 1, antenna: 1 }, 4, { water: 7000 })
    const at = (health: number) => { get(s, 'reactor1').health = health; return flowOf(s) }
    // 6.5 kW keeps the habitat alive, the well comes next, then the rest of the habitat, then the garage with 2 kW.
    let f = at(5 / 40)
    expect(f.works.habitat1).toBeCloseTo(5 / 12.1)
    expect(f.works.well1).toBe(0)
    expect(f.works.antenna1).toBe(0)
    f = at(24.2 / 40)
    expect(f.works.habitat1).toBeCloseTo(1)
    expect(f.works.garage1).toBeCloseTo(0.5)
    expect(f.works.greenhouse1).toBe(0)
    const lamps = lampPower(site.lat, 'year')
    f = at(1)
    expect(f.works.garage1).toBeCloseTo(1)
    expect(f.works.greenhouse1).toBeCloseTo(Math.min(1, (40 - 25.2) / lamps))
    expect(f.made.fuel).toBe(0)
  })

  it('dust on panels and storms cut solar power', () => {
    const s = base({ solar: 2, habitat: 1 }), clear = flowOf(s).power.made
    expect(clear).toBeCloseTo(2 * solarPower(site.lat, 'year'))
    for (const p of s.items) if (p.kind === 'solar') p.dust = 0.25
    expect(flowOf(s).power.made).toBeCloseTo(clear * 0.75)
    const mild = flowOf(storm(base({ solar: 2, habitat: 1 }), 0.5)).power.made, bad = flowOf(storm(base({ solar: 2, habitat: 1 }))).power.made
    expect(mild).toBeLessThan(clear)
    expect(bad).toBeLessThan(mild)
    const over = storm(base({ solar: 2, habitat: 1 })); over.day += 200
    expect(flowOf(over).power.made).toBeCloseTo(clear)
  })

  it('uses batteries when short, then fades without flickering', () => {
    const s = storm(base({ solar: 1, habitat: 1, storage: 1, garage: 1, robot: 8 }, 0, { energy: 400 })), first = flowOf(s)
    expect(first.used.energy).toBeGreaterThan(first.made.energy)
    let last = first.power.share
    for (let i = 0; i < 60; i++) { pass(s, 0.2); const now = flowOf(s).power.share; expect(now).toBeLessThanOrEqual(last + 1e-9); last = now }
    expect(s.stores.energy).toBe(0)
    expect(last).toBeCloseTo(first.power.made / first.power.need)
    s.events = []
    for (const p of s.items) if (p.kind === 'robot') p.off = true
    pass(s, 20)
    expect(s.stores.energy).toBeGreaterThan(300)
  })

  it('a reactor charges no batteries when no field is joined to it', () => {
    const f = flowOf(base({ reactor: 1, habitat: 1 }))
    expect(f.made.energy).toBeCloseTo(f.used.energy)
  })

  it('makes fuel only with tanks joined to it and room in them', () => {
    const kinds = { reactor: 25, habitat: 1, well: 3, fuel: 1, tanks: 1 }, water = 7000
    expect(flowOf(base(kinds, 0, { water })).made.fuel).toBeGreaterThan(1000)
    expect(flowOf(base(kinds, 0, { water }, ['cable', 'water'])).made.fuel).toBe(0)
    const full = flowOf(base(kinds, 0, { water, fuel: 1.2e6 }))
    expect(full.made.fuel).toBe(0)
    expect(full.works.fuel1).toBe(1)
    // Fuel waits until there is water for people.
    expect(flowOf(base(kinds, 0, { water: 0 })).made.fuel).toBe(0)
  })

  it('makes no oxygen without water, and lives on the store', () => {
    const f = flowOf(base({ reactor: 1, habitat: 1 }, 4, { oxygen: 100 }))
    expect(f.made.oxygen).toBe(0)
    expect(f.left.oxygen).toBeCloseTo(100 / 3.58)
  })

  it('fills an empty oxygen store again, also before people come', () => {
    for (const crew of [0, 4]) expect(pass(base({ reactor: 1, habitat: 1, well: 1 }, crew), 100).stores.oxygen).toBeGreaterThan(107)
  })

  it('low power still makes enough air for everyone', () => {
    const s = base({ reactor: 1, habitat: 1 }, 4, { water: 500, oxygen: 10 })
    get(s, 'reactor1').health = 6.6 / 40
    expect(flowOf(s).made.oxygen).toBeCloseTo(3.58)
  })

  it('is quick and leaves the state alone', () => {
    const s = storm(base({ solar: 20, reactor: 10, habitat: 6, greenhouse: 6, storage: 5, well: 6, fuel: 4, tanks: 4, garage: 3, antenna: 2, robot: 8, rover: 3, truck: 3 }, 4, { water: 9000, energy: 3000 }))
    expect(s.items).toHaveLength(80)
    const before = JSON.stringify(s)
    for (let i = 0; i < 50; i++) flowOf(s)
    const t = performance.now()
    for (let i = 0; i < 200; i++) flowOf(s)
    const each = (performance.now() - t) / 200
    console.log(`flowOf, 80 items: ${each.toFixed(3)} ms`)
    expect(each).toBeLessThan(2)
    expect(JSON.stringify(s)).toBe(before)
  })
})

describe('step', () => {
  it('never goes below 0 or above what the base holds, but keeps what a ship brought', () => {
    const s = pass(base({ reactor: 1, habitat: 1, well: 1 }, 4, { food: 20 }), 60)
    expect(s.stores.food).toBe(0)
    expect(s.stores.water).toBeCloseTo(capacity(s).water)
    const early = pass(base({}, 0, { oxygen: 300, water: 900, food: 5000, parts: 700 }), 5)
    expect(pass(base({ solar: 1 }, 0, { energy: 900 }), 1).stores.energy).toBe(400)
    expect(early.stores).toMatchObject({ oxygen: 300, water: 900, food: 5000, parts: 700 })
  })

  it('warns once when low and once when empty', () => {
    const s = pass(base({ reactor: 1, habitat: 1, well: 1 }, 4, { food: 9.56 * 40 }), 50)
    expect(s.log.filter((l) => /food/i.test(l.text)).map((l) => l.tone)).toEqual(['warn', 'bad'])
    expect(s.log).toHaveLength(2)
    expect(s.log[0].day).toBeGreaterThan(9.5)
    expect(s.log[0].day).toBeLessThan(11)
  })
})

describe('switch', () => {
  it('turns things off and on', () => {
    const s = base({ reactor: 1, storage: 1, starship: 1 })
    expect(flip(s, 'storage1', true)).toBeUndefined()
    expect(get(s, 'storage1').off).toBe(true)
    expect(s.log.at(-1)).toMatchObject({ text: 'Storage 1 is now off.', by: 'p' })
    expect(flip(s, 'storage1', false)).toBeUndefined()
    expect(get(s, 'storage1').off).toBeUndefined()
  })
  it('says why not', () => {
    const s = base({ habitat: 1, starship: 1, reactor: 1 }, 4)
    get(s, 'reactor1').built = 0.5
    for (const id of ['nope', 'starship1', 'reactor1', 'habitat1']) expect(flip(s, id, true)).toBeTypeOf('string')
    expect(flip(s, 'habitat1', 'yes' as never)).toBeTypeOf('string')
    expect(s.items.some((p) => p.off)).toBe(false)
  })
})
