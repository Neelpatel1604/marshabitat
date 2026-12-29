import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOG } from '../../plan/catalog'
import { check, metresApart, padUnder } from '../../plan/checks'
import type { GameState, Goal, Manifest, Player, Tick } from '../types'
import { addLog } from './kit'
import { begin, massOf, roomOf, shipping } from './shipping'
import { newGame } from './start'

const goals = vi.hoisted(() => ({ ok: true }))
vi.mock('./crew', async (real) => ({ ...(await real<object>()), goalsOf: (): Goal[] => [{ id: 'x', text: 'x', ok: goals.ok, part: 0 }] }))
beforeEach(() => { goals.ok = true })

const site = { lon: -170, lat: 40 }
const start = (day = 0, at = site) => { const s = newGame('ABCDEF', 1, at); s.phase = 'playing'; begin(s); s.day = day; return s }
const run = (s: GameState, to: number, days = 1) => {
  while (s.day < to - 1e-7) {
    const d = Math.min(days, to - s.day)
    s.day += d
    shipping.step!(s, { days: d, random: () => 0.5, flow: {} as Tick['flow'], log: (tone, text) => addLog(s, tone, text) })
  }
  return s
}
const ask = (s: GameState) => ({ player: { id: 'a' } as Player, log: (tone: 'info' | 'good' | 'warn' | 'bad', text: string, by?: string) => addLog(s, tone, text, by) })
const order = (s: GameState, m: unknown) => shipping.commands!.order!(s, { type: 'order', manifest: m as Manifest }, ask(s))
const people = (s: GameState, n: number) => shipping.commands!.crew!(s, { type: 'crew', crew: n }, ask(s))
const says = (s: GameState, text: string) => s.log.filter((l) => l.text.includes(text)).length
const load = (kinds: Manifest['kinds'], stores: Manifest['stores'] = {}, crew = 0): Manifest => ({ kinds, stores, crew })

describe('the first landing', () => {
  it('brings a starter base within the mass limit', () => {
    const s = start()
    expect(s.ships).toHaveLength(2)
    for (const o of s.ships) { expect(o).toMatchObject({ window: 0, lands: 0, landed: true }); expect(massOf(o.manifest)).toBeLessThanOrEqual(roomOf(s) / 2) }
    expect(s.stock).toMatchObject({ reactor: 1, well: 1, habitat: 1, garage: 1, storage: 1 })
    expect(s.stock.robot).toBeUndefined()
    expect(s.stores.food).toBe(3000)
    expect(new Set([...s.items, ...s.ships].map((p) => p.id)).size).toBe(s.items.length + 2)
  })
  it.each([site, { lon: 179.999, lat: 0 }, { lon: 0, lat: -65 }])('keeps safe distances at %o', (at) => {
    const s = start(0, at)
    for (const p of s.items) expect(check(p, s.items, () => undefined)).toEqual([])
    for (const p of s.items.filter((o) => o.kind === 'starship')) {
      expect(metresApart(p, at)).toBeGreaterThan(1000); expect(metresApart(p, at)).toBeLessThan(2200)
    }
  })
  it('parks the machines by the ship, each with a unit of the same id', () => {
    const s = start(), moving = s.items.filter((p) => CATALOG[p.kind].mobile)
    expect(s.units.map((u) => u.id)).toEqual(moving.map((p) => p.id))
    expect(s.units.filter((u) => u.kind === 'robot')).toHaveLength(3)
    for (const p of moving) expect(metresApart(p, s.items.find((o) => o.kind === 'starship' && o.ship === p.ship)!)).toBeLessThan(60)
  })
})

describe('orders', () => {
  it('takes a good order and keeps the choice of people', () => {
    const s = start()
    expect(people(s, 4)).toBeUndefined()
    expect(order(s, load({ solar: 2, rover: 0 }, { food: 900.5 }))).toBeUndefined()
    expect(s.order).toEqual(load({ solar: 2 }, { food: 900.5 }, 4))
    expect(massOf(s.order)).toBeCloseTo(11900.5)
  })
  it('fits exactly two full ships, and no more', () => {
    const s = start()
    expect(order(s, load({}, { food: roomOf(s) }))).toBeUndefined()
    expect(order(s, load({ robot: 1 }, { food: roomOf(s) }))).toMatch(/too heavy/)
    expect(order(s, load({ fuel: 3 }))).toMatch(/don’t fit/)
  })
  it.each([
    null, 4, [], {}, { kinds: {}, stores: {} }, load({ solar: -1 }), load({ solar: 1.5 }), load({ solar: NaN }), load({ solar: Infinity }), load({ solar: 1e300 }), load({ solar: '2' as never }),
    load({ starship: 1 }), load({ pad: 1 }), load({ castle: 1 } as never), JSON.parse('{"kinds":{"__proto__":1},"stores":{},"crew":0}'),
    load({}, { food: -1 }), load({}, { food: NaN }), load({}, { energy: 5 }), load({}, { gold: 5 } as never), load({}, {}, 2),
  ])('refuses %j', (m) => {
    const s = start(), before = structuredClone(s)
    expect(order(s, m)).toEqual(expect.any(String))
    expect(s).toEqual(before)
  })
  it('takes nobody or four people', () => {
    const s = start()
    for (const n of [1, 5, -4, NaN]) expect(people(s, n)).toEqual(expect.any(String))
    expect(people(s, 4)).toBeUndefined(); expect(people(s, 0)).toBeUndefined()
    expect(s.order.crew).toBe(0)
  })
})

describe('the second window', () => {
  it.each([1, 0.13, 0.1, 0.065])('warns, leaves and lands once in steps of %d days', (d) => {
    const s = start(530)
    order(s, load({ fuel: 2, solar: 3, robot: 1 }, { food: 30000 }))
    const total = massOf(s.order), before = s.stores.food
    run(s, 601, d)
    expect([says(s, 'in 60 days'), says(s, 'in 14 days'), says(s, 'left Earth')]).toEqual([1, 1, 1])
    const sent = s.ships.filter((o) => o.window === 1)
    expect(sent).toHaveLength(2)
    expect(sent.reduce((a, o) => a + massOf(o.manifest), 0)).toBeCloseTo(total)
    for (const o of sent) { expect(massOf(o.manifest)).toBeLessThanOrEqual(100000.01); expect(o).toMatchObject({ lands: 780, landed: false }) }
    expect(s.order).toEqual(load({}))
    expect(order(s, load({ solar: 1 }))).toMatch(/closed/)
    run(s, 779.5, d)
    expect(s.stock.fuel).toBeUndefined()
    run(s, 800, d)
    expect(s.stock).toMatchObject({ fuel: 2, solar: s.ships.filter((o) => o.window === 0).reduce((a, o) => a + (o.manifest.kinds.solar ?? 0), 3) })
    expect(s.stores.food).toBeCloseTo(before + 30000)
    expect(s.units.filter((u) => u.kind === 'robot')).toHaveLength(4)
    for (const p of s.items.filter((o) => o.kind === 'starship')) expect(check(p, s.items, () => undefined)).toEqual([])
  })
  it('uses a finished, empty pad, and open ground for the other ship', () => {
    const s = start(599)
    const pad = (id: string, lat: number, built: number) => s.items.push({ id, kind: 'pad', n: 1, lon: site.lon, lat, heading: 0, built, health: 1 })
    pad('done', 40.05, 1); pad('half', 40.1, 0.5)
    order(s, load({ fuel: 2 }))
    run(s, 781)
    const [a, b] = s.ships.filter((o) => o.window === 1).map((o) => s.items.find((p) => p.id === o.item)!)
    expect(padUnder(a, s.items)?.id).toBe('done')
    expect(padUnder(b, s.items)).toBeNull()
    expect(check(b, s.items, () => undefined)).toEqual([])
  })
  it('sends no ship when nothing was ordered', () => {
    const s = run(start(599), 800)
    expect(s.ships).toHaveLength(2)
    expect(says(s, 'Nothing was ordered')).toBe(1)
  })
  it('waits for a delay to end, without adding it up', () => {
    const s = start(599)
    order(s, load({ solar: 1 })); run(s, 700)
    const e = { id: 'e', kind: 'delay' as const, from: 770, until: 800, strength: 1, text: '' }
    s.events.push({ ...e, target: 'another' }); run(s, 775)
    s.events.push(e); run(s, 799)
    expect(s.ships[2]).toMatchObject({ landed: false, lands: 800 })
    run(s, 800)
    expect(s.ships[2].landed).toBe(true)
  })
})

describe('people', () => {
  it('fly when the base is ready, even without cargo', () => {
    const s = start(599)
    people(s, 4); run(s, 601)
    expect(people(s, 0)).toMatch(/on their way/)
    run(s, 779); expect(s.crew.there).toBe(0)
    run(s, 900); expect(s.crew.there).toBe(4)
    expect(s.ships).toHaveLength(3)
  })
  it('wait when it isn’t, while the cargo still flies, and come on day 840', () => {
    goals.ok = false
    const s = start(599)
    order(s, load({ solar: 1 })); people(s, 4); run(s, 781)
    expect(s.stock.solar).toBeGreaterThan(1)
    expect(s.crew.there).toBe(0)
    goals.ok = true
    run(s, 839); expect(s.crew.there).toBe(0)
    s.events.push({ id: 'e', kind: 'delay', from: 830, until: 870, strength: 1, text: '' })
    run(s, 840); expect(s.crew.there).toBe(4)
  })
  it('can’t land on day 840 when the base still isn’t ready', () => {
    goals.ok = false
    const s = start(599)
    people(s, 4); run(s, 845)
    expect(s.crew.there).toBe(0)
    expect(says(s, 'can’t land')).toBe(1)
  })
  it('can still be asked for until the small ship leaves', () => {
    const s = run(start(599), 650)
    expect(people(s, 4)).toBeUndefined()
    run(s, 840); expect(s.crew.there).toBe(4)
    const t = run(start(599), 661)
    expect(people(t, 4)).toMatch(/has left/)
  })
  it('are never delayed past their last day', () => {
    const s = start(599)
    people(s, 4); run(s, 779)
    s.events.push({ id: 'e', kind: 'delay', from: 770, until: 900, strength: 1, text: '' })
    run(s, 840); expect(s.crew.there).toBe(4)
  })
})

it('gives a kit that meets every safety goal but food, which players have to order', async () => {
  const { goalsOf } = await vi.importActual<typeof import('./crew')>('./crew')
  for (const lat of [-40, 0, 40]) {
    const s = start(0, { lon: 0, lat }), kinds = Object.entries(s.stock).flatMap(([k, n]) => Array.from({ length: n }, () => k as keyof typeof s.stock))
    const works: Record<string, number> = {}
    kinds.forEach((kind, i) => { s.items.push({ id: `b${i}`, kind, n: i, lon: i * 0.01, lat, heading: 0, built: 1, health: 1 }); works[`b${i}`] = 1 })
    const ids = s.items.filter((p) => works[p.id]), hub = ids.find((p) => p.kind === 'habitat')!.id
    for (const p of ids) if (p.id !== hub) for (const kind of ['cable', ...(p.kind === 'well' ? ['water'] : [])] as ('cable' | 'water')[]) s.links.push({ id: `${kind}${p.id}`, kind, n: 1, from: p.id, to: hub, pts: [], built: 1 })
    expect(goalsOf(s, { works } as Tick['flow']).filter((g) => !g.ok).map((g) => g.id)).toEqual(['food'])
  }
})
