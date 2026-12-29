import { describe, expect, it } from 'vitest'
import type { Kind } from '../../plan/catalog'
import type { LinkKind } from '../../plan/links'
import { PACKED, SHIP_FUEL } from '../../plan/supply'
import { DAYS_PER_SECOND, LAST_DAY, RESOURCES, type Flow, type GameItem, type GameState, type Resource } from '../types'
import { crew, DAILY_DOSE, FLIGHT_DOSE, goalsOf, LATEST, RESERVE, winGoals, type CrewState } from './crew'
import { economy, flowOf } from './economy'
import { addLog } from './kit'
import { newGame } from './start'

const all = (v: number) => Object.fromEntries(RESOURCES.map((r) => [r, v])) as Record<Resource, number>
const item = (kind: Kind, n = 1): GameItem => ({ id: `${kind}${n}`, kind, n, lon: 0, lat: 10, heading: 0, built: 1, health: 1 })
/** A base that meets every goal: all joined by cables and pipes to the habitat. */
function base(): GameState {
  const s = newGame('ABCDEF', 1, { lon: 0, lat: 10 })
  s.phase = 'playing'
  s.items = [item('habitat'), item('reactor'), item('reactor', 2), item('well'), item('antenna')]
  const join = (kind: LinkKind, to: string) => ({ id: `${kind}-${to}`, kind, from: 'habitat1', to, pts: [], n: 1, built: 1 })
  s.links = [join('cable', 'reactor1'), join('cable', 'reactor2'), join('cable', 'well1'), join('cable', 'antenna1'), join('water', 'well1')]
  s.stores = { ...all(0), oxygen: 1000, water: 1000, food: 10000, parts: 1000 }
  return s
}
const flow = (s: GameState, change: Partial<Flow> = {}): Flow => ({ made: all(0), used: all(0), power: { made: 80, need: 24, share: 1 }, left: all(Infinity), beds: 4, works: Object.fromEntries(s.items.map((p) => [p.id, 1])), ...change })
function run(s: GameState, days: number, f: Partial<Flow> | (() => Partial<Flow>) = {}, step = 1) {
  for (let left = days; left > 1e-9 && s.phase === 'playing'; left -= step) {
    const d = Math.min(step, left)
    s.day += d
    crew.step!(s, { days: d, random: () => 0.5, flow: flow(s, typeof f === 'function' ? f() : f), log: (tone, text) => addLog(s, tone, text) })
  }
  return s
}
const landed = (change: (s: GameState) => void = () => {}) => { const s = base(); s.day = 780; s.crew.there = 4; change(s); return s }
const goal = (s: GameState, id: string) => goalsOf(s, flow(s)).find((g) => g.id === id)!
const cold = { works: {} }

describe('people', () => {
  it('stay well when nothing is missing', () => {
    const s = run(landed(), 100)
    expect(s.crew).toMatchObject({ there: 4, lost: 0, health: 1 })
    expect(s.log).toEqual([])
  })
  it.each([
    ['oxygen', (s: GameState) => { s.stores.oxygen = 0 }, {}, 1, 'oxygen'],
    ['water', (s: GameState) => { s.stores.water = 0 }, {}, 3, 'water'],
    ['food', (s: GameState) => { s.stores.food = 0 }, {}, 35, 'food'],
    ['heat', () => {}, cold, 4, 'cold'],
  ] as const)('die without %s, after a fair warning', (_n, change, f, days, word) => {
    const s = landed(change)
    s.speed = 4
    run(s, 1, f)
    expect(s.speed).toBe(1)
    expect(s.log).toHaveLength(1)
    expect(s.log[0].tone).toBe('bad')
    run(s, RESERVE - 1, f)
    expect(s.crew.health).toBe(1)
    expect(s.day - 780).toBeCloseTo(RESERVE)
    expect(RESERVE / DAYS_PER_SECOND).toBeGreaterThan(20)
    run(s, 200, f)
    expect(s.day - 780).toBe(RESERVE + days)
    expect(s.phase).toBe('lost')
    expect(s.crew).toMatchObject({ there: 3, lost: 1, health: 0 })
    expect(s.ending).toContain(word)
  })
  it('give the same warning time in short and long ticks', () => {
    const a = run(landed((s) => { s.stores.water = 0 }), 100, {}, 1), b = run(landed((s) => { s.stores.water = 0 }), 100, {}, 0.05)
    expect(Math.abs(a.day - b.day)).toBeLessThan(0.2)
  })
  it('warn once, and let players speed up again', () => {
    const s = run(landed((x) => { x.stores.food = 0 }), 1)
    s.speed = 4
    run(s, 5)
    expect(s.speed).toBe(4)
    expect(s.log).toHaveLength(1)
  })
  it('live on what is made, with nothing in store', () => {
    const s = run(landed((x) => { x.stores = all(0) }), 100, { made: { ...all(0), oxygen: 4, water: 5, food: 10 } })
    expect(s.crew.health).toBe(1)
    expect(s.log).toEqual([])
  })
  it('last twice as long on half of what they need', () => {
    const s = run(landed((x) => { x.stores.food = 0 }), 2 * RESERVE, { made: { ...all(0), food: 2 * PACKED } })
    expect(s.crew.health).toBeCloseTo(1)
    run(s, 10, { made: { ...all(0), food: 2 * PACKED } })
    expect(s.crew.health).toBeLessThan(1)
  })
  it('stay warm on the lower power of a storm', () => expect(run(landed(), 50, { works: { habitat1: 0.54 } }).log).toEqual([]))
  it('get better slowly, with a full reserve for the next problem', () => {
    const s = run(landed((x) => { x.stores.water = 0 }), RESERVE + 2)
    const low = s.crew.health
    expect(low).toBeCloseTo(1 / 3)
    s.stores.water = 500
    run(s, 5)
    expect(s.crew.health).toBeGreaterThan(low)
    expect(s.crew.health).toBeLessThan(0.6)
    expect(s.log.at(-1)!.tone).toBe('good')
    expect((s.crew as CrewState).low).toEqual({})
    s.stores.water = 0
    run(s, RESERVE)
    expect(s.phase).toBe('playing')
  })
  it('can’t be saved by a supply that flickers', () => {
    let n = 0
    expect(run(landed(), 100, () => (n++ % 2 ? {} : cold)).phase).toBe('lost')
  })
  it('keep their alarms when the state is sent as JSON', () => {
    const s = run(landed((x) => { x.stores.oxygen = 0 }), RESERVE)
    const copy = JSON.parse(JSON.stringify(s)) as GameState
    expect(run(copy, 5).day).toBe(780 + RESERVE + 1)
  })
  it('take radiation in flight and every day', () => {
    expect(FLIGHT_DOSE).toBeCloseTo(324)
    expect(DAILY_DOSE).toBeGreaterThan(0.2)
    expect(DAILY_DOSE).toBeLessThan(0.64)
    expect(run(landed(), 10).crew.dose).toBeCloseTo(FLIGHT_DOSE + 10 * DAILY_DOSE)
    expect(run(base(), 10).crew.dose).toBe(0)
  })
})

describe('with the resource rules', () => {
  /** Days pass with the sums of rules/economy, a day at a time. */
  function days(s: GameState, n: number) {
    for (let i = 0; i < n && s.phase === 'playing'; i++) {
      s.day++
      const t = { days: 1, random: () => 0.5, flow: flowOf(s), log: (tone: 'info' | 'good' | 'warn' | 'bad', text: string) => addLog(s, tone, text) }
      economy.step!(s, t); crew.step!(s, t)
    }
    return s
  }
  it('a good base keeps everyone alive to the end', () => {
    const s = days(landed(), 780)
    expect(s).toMatchObject({ phase: 'won', crew: { health: 1, lost: 0 } })
    expect((s.crew as CrewState).low).toEqual({})
  })
  it('people are fine in a long storm in a slightly worn habitat', () => {
    const s = landed((x) => { x.items[0].health = 0.95; x.events = [{ id: 'e', kind: 'storm', from: 780, until: 900, strength: 1, text: '' }] })
    expect(days(s, 120).crew.health).toBe(1)
    expect((s.crew as CrewState).low).toEqual({})
  })
  it('a base with no power kills people, but only after the warning', () => {
    const s = days(landed((x) => { for (const p of x.items) if (p.kind === 'reactor') p.health = 0 }), 100)
    expect(s.phase).toBe('lost')
    expect(s.day - 780).toBeGreaterThan(RESERVE)
  })
  it('the goals are all met with its numbers', () => expect(goalsOf(base(), flowOf(base())).filter((g) => !g.ok)).toEqual([]))
})

describe('the end', () => {
  it('is lost when nobody has landed in time', () => {
    const s = base()
    s.day = 779
    run(s, LATEST - 780)
    expect(s.phase).toBe('playing')
    expect(s.log.filter((l) => l.tone === 'warn')).toHaveLength(1)
    run(s, 1)
    expect(s).toMatchObject({ day: LATEST, phase: 'lost' })
  })
  it('is won on the last day with all four alive', () => {
    const s = run(landed(), 779)
    expect(s.phase).toBe('playing')
    run(s, 1)
    expect(s).toMatchObject({ day: LAST_DAY, phase: 'won' })
    expect(winGoals(s, flow(s)).filter((g) => g.id !== 'home').every((g) => g.ok)).toBe(true)
  })
  it('is not won with fewer than four', () => expect(run(landed((s) => { s.crew.there = 2 }), 800).phase).toBe('lost'))
})

describe('goals', () => {
  it('are all met by a good base', () => expect(goalsOf(base(), flow(base())).filter((g) => !g.ok)).toEqual([]))
  it('are all open at the start, each with a fix', () => {
    const s = newGame('ABCDEF', 1, { lon: 0, lat: 10 })
    for (const g of goalsOf(s, flow(s))) { expect(g.ok, g.id).toBe(false); expect(g.fix, g.id).toBeTruthy(); expect(g.part, g.id).toBe(0) }
  })
  it('need finished, working things', () => {
    for (const change of [{ built: 0.9 }, { health: 0 }, { off: true }]) {
      const s = base()
      Object.assign(s.items[0], change)
      expect(goal(s, 'beds').ok).toBe(false)
    }
    const s = base()
    s.links.find((l) => l.kind === 'water')!.built = 0.5
    expect(goal(s, 'air').ok).toBe(false)
    expect(goal(s, 'well').ok).toBe(false)
  })
  it('need a second power source that is joined up', () => {
    const s = base()
    s.links = s.links.filter((l) => l.to !== 'reactor2')
    expect(goal(s, 'spare').ok).toBe(false)
    s.items = s.items.filter((p) => p.id !== 'reactor2')
    expect(goal(s, 'spare')).toMatchObject({ ok: false, part: 0.5 })
    expect(goal(s, 'power').ok).toBe(true)
  })
  it('count food that is growing or on its way', () => {
    const s = base()
    s.stores.food = 0
    expect(goal(s, 'food').part).toBe(0)
    s.items.push(item('greenhouse'))
    s.links.push({ id: 'c', kind: 'cable', from: 'habitat1', to: 'greenhouse1', pts: [], n: 1, built: 1 }, { id: 'w', kind: 'water', from: 'habitat1', to: 'greenhouse1', pts: [], n: 1, built: 1 })
    expect(goal(s, 'food').part).toBeGreaterThan(0)
    s.order.stores.food = 8000
    expect(goal(s, 'food').ok).toBe(true)
  })
  it('keep every part between 0 and 1', () => {
    for (const s of [base(), landed()]) for (const g of [...goalsOf(s, flow(s)), ...winGoals(s, flow(s))]) { expect(g.part).toBeGreaterThanOrEqual(0); expect(g.part).toBeLessThanOrEqual(1) }
  })
  it('say that fuel for home is a bonus, and how hard it is', () => {
    const s = base(), home = () => winGoals(s, flow(s)).find((g) => g.id === 'home')!
    expect(home().text).toContain('Bonus')
    expect(home().fix).toContain('about 10 reactors')
    s.stores.fuel = SHIP_FUEL
    expect(home().ok).toBe(true)
  })
})
