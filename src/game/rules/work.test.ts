import { describe, expect, it } from 'vitest'
import { metresApart } from '../../plan/checks'
import { covers, shift } from '../../plan/route'
import type { Command, CommandOf, Flow, GameState, Handler, Tick } from '../types'
import { begin } from './shipping'
import { newGame } from './start'
import { addTask, buildHours, digHours, TEAM, work } from './work'

const site = { lon: 175, lat: 40 }, player = { id: 'p', name: 'Ann', job: null, seat: 0, ready: true, online: true }
/** A Starship 1.5 km west, and whatever is wanted in stock. */
function base(stock: GameState['stock'] = {}): GameState {
  const s = newGame('ABCDEF', 1, site)
  s.phase = 'playing'; s.stock = { ...stock }; s.stores.parts = 500
  s.items.push({ id: 'starship-a', kind: 'starship', n: 1, ...shift(site, -1500, 0), heading: 0, built: 1, health: 1 })
  return s
}
let said: string[] = []
const ask = { player, log: (_: string, text: string) => { said.push(text) } }
const act = <C extends Command>(s: GameState, c: C) => (work.commands![c.type] as Handler<C['type']>)(s, c as unknown as CommandOf<C['type']>, ask)
const put = (s: GameState, kind: CommandOf<'place'>['kind'], e: number, n: number, slope?: number) => act(s, { type: 'place', kind, ...shift(site, e, n), heading: 0, slope })
const ok = (why: string | void) => expect(why).toBeUndefined()
const flow = { works: {} } as Flow
function run(s: GameState, days: number, each = 1, works: Record<string, number> = {}) {
  for (let left = days; left > 1e-9; left -= each) {
    const d = Math.min(each, left), t: Tick = { days: d, random: () => 0.5, flow: { ...flow, works }, log: ask.log }
    s.day += d
    work.step!(s, t)
    // These hold after every tick.
    const units = new Set(s.units.map((u) => u.id)), tasks = new Set(s.tasks.map((k) => k.id))
    for (const k of s.tasks) { expect(Number.isFinite(k.done)).toBe(true); expect(k.units.every((u) => units.has(u))).toBe(true) }
    for (const u of s.units) {
      expect(u.task === null || tasks.has(u.task)).toBe(true)
      expect([u.lon, u.lat, u.heading].every(Number.isFinite) && u.charge >= 0 && u.charge <= 1).toBe(true)
      if (u.state === 'working') expect(s.items.some((p) => covers(p, u))).toBe(false)
    }
  }
}
const last = (s: GameState) => s.items.at(-1)!

describe('placing', () => {
  it('takes one from stock and plans the work', () => {
    const s = base({ habitat: 2 })
    ok(put(s, 'habitat', 0, 0))
    expect(s.stock.habitat).toBe(1)
    expect(last(s)).toMatchObject({ kind: 'habitat', n: 1, built: 0, health: 1 })
    expect(s.tasks.map((t) => t.kind)).toEqual(['dig', 'build'])
    expect(s.tasks[1].hours).toBeCloseTo(386)
  })
  it('makes a unit with the same id at once', () => {
    const s = base({ robot: 1 })
    ok(put(s, 'robot', 0, 0))
    expect(last(s).built).toBe(1)
    expect(s.units[0]).toMatchObject({ id: last(s).id, kind: 'robot', state: 'idle', charge: 1 })
    expect(s.tasks).toEqual([])
    expect(s.stock.robot).toBeUndefined()
  })
  it('says why not', () => {
    const s = base({ habitat: 3, reactor: 1, starship: 1 })
    expect(put(s, 'well', 0, 0)).toMatch(/no ice well/)
    expect(put(s, 'starship', 0, 0)).toMatch(/by themselves/)
    expect(put(s, 'habitat', 0, 5100)).toMatch(/5 km/)
    expect(put(s, 'habitat', -900, 0)).toMatch(/Too close to Starship 1/)
    expect(put(s, 'habitat', 0, 0, 16)).toMatch(/Too steep/)
    ok(put(s, 'habitat', 0, 0, 14))
    expect(put(s, 'habitat', 10, 0)).toMatch(/Overlaps/)
    expect(put(s, 'reactor', 500, 0)).toMatch(/radiation/)
    expect(act(s, { type: 'place', kind: 'habitat', lon: NaN, lat: 0, heading: 0 })).toBeTruthy()
    expect(act(s, { type: 'place', kind: 'toString' as never, ...site, heading: 0 })).toBeTruthy()
    expect(s.stock.habitat).toBe(2)
  })
  it('needs no stock for a landing pad, which only needs digging', () => {
    const s = base({ digger: 4 })
    ok(put(s, 'pad', 1500, 0))
    const pad = last(s)
    expect(s.tasks.map((t) => t.kind)).toEqual(['dig'])
    for (let i = 0; i < 4; i++) ok(put(s, 'digger', 20 * i, 0))
    run(s, 60)
    expect(pad.built).toBeGreaterThan(0.2); expect(pad.built).toBeLessThan(1)
    run(s, 200)
    expect(pad.built).toBe(1)
    expect(s.tasks).toEqual([])
  })
})

describe('moving and packing away', () => {
  it('works until robots have started', () => {
    const s = base({ solar: 1, robot: 1 })
    ok(put(s, 'solar', 0, 0))
    const p = last(s)
    ok(act(s, { type: 'move', id: p.id, ...shift(site, 100, 0), heading: 450 }))
    expect(p.heading).toBe(90); expect(metresApart(p, shift(site, 100, 0))).toBeLessThan(0.1)
    ok(act(s, { type: 'remove', id: p.id }))
    expect(s.stock.solar).toBe(1); expect(s.tasks).toEqual([])
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'robot', 60, 0))
    run(s, 1)
    const q = s.items.find((o) => o.kind === 'solar')!
    expect(act(s, { type: 'move', id: q.id, ...shift(site, 100, 0), heading: 0 })).toMatch(/started/)
    expect(act(s, { type: 'remove', id: q.id })).toMatch(/started/)
    expect(act(s, { type: 'remove', id: 'starship-a' })).toBeTruthy()
  })
  it('takes unstarted lines along, and never makes free pads', () => {
    const s = base({ solar: 1, habitat: 1 })
    ok(put(s, 'solar', 0, 0)); const a = last(s).id
    ok(put(s, 'habitat', 200, 0)); const b = last(s).id
    ok(act(s, { type: 'link', kind: 'cable', from: a, to: b, pts: [] }))
    const t = s.tasks.at(-1)!, before = t.hours
    ok(act(s, { type: 'move', id: b, ...shift(site, 400, 0), heading: 0 }))
    expect(t.hours).toBeCloseTo(before + 20, 0)
    ok(act(s, { type: 'remove', id: b }))
    expect(s.links).toEqual([]); expect(s.tasks.every((o) => o.target === a)).toBe(true)
    ok(put(s, 'pad', 1500, 0)); ok(act(s, { type: 'remove', id: last(s).id }))
    expect(s.stock.pad).toBeUndefined()
  })
  it('moves the home of a robot team, even with work going on', () => {
    const s = base({ robot: 1 })
    ok(put(s, 'robot', 0, 0))
    ok(act(s, { type: 'move', id: last(s).id, ...shift(site, 300, 0), heading: 0 }))
    run(s, 1)
    expect(metresApart(s.units[0], shift(site, 300, 0))).toBeLessThan(1)
  })
})

describe('lines', () => {
  function two() {
    const s = base({ solar: 1, habitat: 1, storage: 1, robot: 1, digger: 1 })
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'habitat', 300, 0))
    return { s, a: s.items[1].id, b: s.items[2].id }
  }
  it('checks what it joins', () => {
    const { s, a, b } = two(), link = (c: Partial<CommandOf<'link'>>) => act(s, { type: 'link', kind: 'cable', from: a, to: b, pts: [], ...c })
    expect(link({ from: null })).toMatch(/join two/)
    expect(link({ kind: 'water' })).toMatch(/can’t be joined/)
    expect(link({ to: 'nothing' })).toBeTruthy()
    expect(link({ kind: 'rope' as never })).toBeTruthy()
    expect(link({ pts: 'x' as never })).toBeTruthy()
    expect(link({ pts: [shift(site, 0, 6000)] })).toMatch(/5 km/)
    expect(link({ to: a })).toBeTruthy()
    ok(link({})); expect(link({ from: b, to: a })).toMatch(/already joined/)
    expect(put(s, 'storage', 150, 0)).toMatch(/through a building/)
    ok(put(s, 'storage', 150, 200))
    expect(link({ kind: 'road', pts: [shift(site, 150, 200)] })).toMatch(/Goes through Storage/)
  })
  it('has robots lay cables and diggers make roads', () => {
    const { s, a, b } = two()
    ok(act(s, { type: 'link', kind: 'cable', from: a, to: b, pts: [] }))
    ok(act(s, { type: 'link', kind: 'road', from: null, to: null, pts: [shift(site, 0, 100), shift(site, 20, 100)] }))
    expect(s.tasks.slice(-2).map((t) => t.kind)).toEqual(['link', 'dig'])
    s.tasks = s.tasks.slice(-2)
    ok(put(s, 'robot', 0, 60)); ok(put(s, 'digger', 50, 60))
    run(s, 1)
    expect(s.links[0].built).toBeGreaterThan(0.3); expect(s.links[0].built).toBeLessThan(1)
    run(s, 12)
    expect(s.links.map((l) => l.built)).toEqual([1, 1])
    ok(act(s, { type: 'unlink', id: s.links[0].id }))
    expect(s.links).toHaveLength(1)
  })
})

describe('robots', () => {
  it('build at the planned rate, and helpers add less each', () => {
    const days = (n: number, truck = 0) => {
      const s = base({ reactor: 1, robot: n, truck })
      ok(put(s, 'reactor', 0, 0)); s.tasks = s.tasks.filter((t) => t.kind === 'build')
      for (let i = 0; i < n; i++) ok(put(s, 'robot', 30 + 10 * i, 0))
      if (truck) ok(put(s, 'truck', 30, 30))
      let d = 0
      while (s.tasks.length && d < 100) { run(s, 0.25, 0.25); d += 0.25 }
      return d
    }
    const one = days(1), two = days(2)
    expect(one).toBeGreaterThan(200 / TEAM); expect(one).toBeLessThan((200 / TEAM) * 1.3)
    expect(two).toBeLessThan(one); expect(two).toBeGreaterThan(one / 2)
    expect(days(1, 1)).toBeLessThan(one)
  })
  it('gives about the same result whatever the size of the tick', () => {
    const done = (each: number) => {
      const s = base({ reactor: 1, habitat: 1, robot: 2, digger: 1 })
      ok(put(s, 'reactor', 1200, 0)); ok(put(s, 'habitat', 0, 0))
      ok(put(s, 'robot', 40, 0)); ok(put(s, 'robot', 50, 0)); ok(put(s, 'digger', 60, 0))
      run(s, 12, each)
      return s.tasks.reduce((a, t) => a + t.done, 0) + (s.tasks.some((t) => t.kind === 'build' && t.target === s.items[1].id) ? 0 : buildHours('reactor'))
    }
    const big = done(1)
    expect(Math.abs(done(0.1) - big) / big).toBeLessThan(0.05)
    expect(Math.abs(done(0.02) - big) / big).toBeLessThan(0.05)
  })
  it('do what they are told, then go back to work', () => {
    const s = base({ solar: 2, robot: 1, digger: 1, truck: 1 })
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'solar', 100, 0)); ok(put(s, 'robot', 0, 60)); ok(put(s, 'digger', 20, 60)); ok(put(s, 'truck', 40, 60))
    const [r, d, k] = s.units, [t1, t2] = s.tasks
    expect(act(s, { type: 'assign', unit: d.id, task: t1.id })).toMatch(/can’t do that/)
    expect(act(s, { type: 'assign', unit: k.id, task: t1.id })).toMatch(/robots there first/)
    ok(act(s, { type: 'assign', unit: r.id, task: t2.id }))
    run(s, 1)
    expect(t1.done).toBe(0); expect(t2.done).toBeGreaterThan(10)
    expect(k.task).toBe(t2.id)
    const to = shift(site, 0, 500)
    expect(act(s, { type: 'send', unit: r.id, to: shift(site, 0, 9000) })).toBeTruthy()
    ok(act(s, { type: 'send', unit: r.id, to }))
    run(s, 2)
    expect(metresApart(r, to)).toBeLessThan(1); expect(r.state).toBe('idle')
    ok(act(s, { type: 'send', unit: r.id, to: null }))
    run(s, 1)
    expect(r.task).toBe(t1.id)
    ok(act(s, { type: 'first', task: t2.id }))
    expect(r.task).toBe(t2.id)
  })
  it('take time to travel', () => {
    const s = base({ digger: 1 })
    ok(put(s, 'digger', 0, 0))
    ok(act(s, { type: 'send', unit: s.units[0].id, to: shift(site, 0, 3000) }))
    run(s, 0.05, 0.05)
    expect(s.units[0].state).toBe('moving')
    expect(metresApart(s.units[0], site)).toBeCloseTo(0.05 * 86400 * 0.3, -1)
  })
  it('charge at a garage with power, or else at a Starship', () => {
    for (const power of [1, 0]) {
      const s = base({ garage: 1, robot: 1 })
      ok(put(s, 'garage', 0, 0)); s.tasks = []; const g = last(s)
      g.built = 1
      ok(put(s, 'robot', 60, 0)); s.units[0].charge = 0.1
      run(s, 0.1, 0.1, { [g.id]: power })
      expect(s.units[0].state).toBe('charging')
      expect(metresApart(s.units[0], power ? g : s.items[0])).toBeLessThan(40)
      run(s, 1, 0.1, { [g.id]: power })
      expect(s.units[0].charge).toBeGreaterThan(0.9)
    }
  })
  it('let go when their work is removed', () => {
    const s = base({ solar: 2, robot: 1 })
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'robot', 0, 60))
    run(s, 1)
    s.items = s.items.filter((p) => p.kind !== 'solar')
    run(s, 1)
    expect(s.tasks).toEqual([]); expect(s.units[0].task).toBeNull()
  })
})

describe('repairs and cleaning', () => {
  it('uses parts, and comes before other work', () => {
    const s = base({ solar: 1, digger: 1, robot: 1 })
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'digger', 60, 0)); const d = last(s); ok(put(s, 'robot', 80, 0))
    run(s, 1)
    expect(act(s, { type: 'repair', id: d.id })).toMatch(/Nothing is wrong/)
    d.health = 0; s.stores.parts = 1
    run(s, 0.1, 0.1)
    expect(s.units[0].state).toBe('broken')
    expect(act(s, { type: 'repair', id: d.id })).toMatch(/spare parts/)
    s.stores.parts = 100
    ok(act(s, { type: 'repair', id: d.id }))
    expect(act(s, { type: 'repair', id: d.id })).toMatch(/already/)
    expect(s.stores.parts).toBeLessThan(100)
    run(s, 2)
    expect(d.health).toBe(1); expect(s.units[0].state).toBe('idle')
  })
  it('lets the only robot team repair itself, slowly', () => {
    const s = base({ robot: 1 })
    ok(put(s, 'robot', 0, 0)); last(s).health = 0
    ok(act(s, { type: 'repair', id: last(s).id }))
    run(s, 1); expect(last(s).health).toBe(0)
    run(s, 3); expect(last(s).health).toBe(1)
  })
  it('lets a damaged team repair itself where it stands, unless another can', () => {
    const s = base({ robot: 2 })
    ok(put(s, 'robot', 0, 0)); const p = last(s); p.health = 0.2
    ok(act(s, { type: 'repair', id: p.id }))
    expect(s.units[0].task).not.toBeNull()
    run(s, 0.5, 0.25)
    expect(s.units[0].state).toBe('working'); expect(metresApart(s.units[0], p)).toBeLessThan(1)
    run(s, 3); expect(p.health).toBe(1)
    ok(put(s, 'robot', 20, 0)); p.health = 0.5
    ok(act(s, { type: 'repair', id: p.id }))
    expect(s.units.map((u) => u.task !== null)).toEqual([false, true])
  })
  it('has damaged robots work more slowly', () => {
    const done = (health: number) => { const s = base({ solar: 1, robot: 1 }); ok(put(s, 'solar', 0, 0)); ok(put(s, 'robot', 60, 0)); last(s).health = health; run(s, 1); return s.tasks[0].done }
    expect(done(0.2)).toBeLessThan(done(1) * 0.5); expect(done(0.2)).toBeGreaterThan(0)
  })
  it('repairs a line only when something is wrong with it', () => {
    const s = base({ solar: 1, habitat: 1, robot: 1 })
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'habitat', 200, 0)); ok(act(s, { type: 'link', kind: 'cable', from: s.items[1].id, to: s.items[2].id, pts: [] }))
    const l = s.links[0]
    l.built = 1; s.tasks = []
    expect(act(s, { type: 'repair', id: l.id })).toMatch(/Nothing/)
    s.events.push({ id: 'e', kind: 'leak', from: 0, until: 99, target: l.id, strength: 1, text: '' })
    ok(act(s, { type: 'repair', id: l.id })); ok(put(s, 'robot', 0, 60))
    run(s, 2)
    expect(s.tasks).toEqual([]); expect(l.built).toBe(1)
  })
  it('cleans dust off panels', () => {
    const s = base({ solar: 1, robot: 1 })
    ok(put(s, 'solar', 0, 0)); ok(put(s, 'robot', 60, 0))
    const p = s.items[1]
    expect(act(s, { type: 'clean', id: p.id })).toMatch(/finished/)
    p.built = 1; s.tasks = []
    expect(act(s, { type: 'clean', id: p.id })).toMatch(/clean/)
    p.dust = 0.5
    ok(act(s, { type: 'clean', id: p.id }))
    run(s, 0.3, 0.3); expect(p.dust).toBeLessThan(0.5)
    run(s, 1); expect(p.dust).toBe(0)
  })
  it('keeps one task for the same work', () => {
    const s = base()
    expect(addTask(s, 'repair', 'starship-a', 5)).toBe(addTask(s, 'repair', 'starship-a', 9))
    expect(digHours(2.7)).toBeCloseTo(TEAM)
  })
})

describe('a whole base', () => {
  it('can be finished with the first ships, long before people may land', () => {
    const s = newGame('ABCDEF', 1, site)
    s.phase = 'playing'
    begin(s)
    ok(put(s, 'habitat', 0, 0)); ok(put(s, 'garage', 0, 80)); ok(put(s, 'storage', 80, 0)); ok(put(s, 'antenna', 60, 60))
    ok(put(s, 'solar', 0, -80)); ok(put(s, 'solar', 80, -80)); ok(put(s, 'reactor', 1100, 0)); ok(put(s, 'well', 160, 0))
    const id = (k: string) => s.items.find((p) => p.kind === k)!.id
    ok(act(s, { type: 'link', kind: 'cable', from: id('reactor'), to: id('well'), pts: [] }))
    ok(act(s, { type: 'link', kind: 'water', from: id('well'), to: id('habitat'), pts: [shift(site, 120, 40), shift(site, 40, 30)] }))
    let d = 0
    while (s.tasks.length && d < 780) { run(s, 1); d++ }
    expect(s.items.every((p) => p.built === 1) && s.links.every((l) => l.built === 1)).toBe(true)
    expect(d).toBeLessThan(500)
  })
})
