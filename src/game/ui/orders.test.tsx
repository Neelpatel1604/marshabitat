import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apply, flowOf, join, makeGame, tick } from '../engine'
import { useGame } from '../net/room'
import { goalsOf } from '../rules/crew'
import { massOf, roomOf } from '../rules/shipping'
import type { Command, GameState } from '../types'
import { Cargo, lacking, makeDesk, type Key } from './Cargo'
import { doing, Robots } from './Robots'

const site = { lon: 77.4, lat: 18.4 }
function start(names = ['a']) {
  let s = makeGame('ABCDEF', 7, site)
  for (const n of names) s = join(s, n, n).state
  return apply(s, names[0], { type: 'start' }).state
}

/** A server and a few browsers, with a delay each way. */
function world(names: string[], delay: number[], dice = 5) {
  let s = start(names), no = 0
  const views = names.map(() => s)
  const desks = names.map((id, i) => makeDesk({
    get: () => ({ state: views[i], live: true }), now: () => Date.now(), random: () => ((dice = (dice * 7 + 3) % 101) / 101),
    send: (c: Command) => { setTimeout(() => { const r = apply(s, id, c); if (r.why) { no++; setTimeout(() => desks[i].refused(), delay[i]) } else say(r.state) }, delay[i]) },
  }))
  const say = (to: GameState) => { s = to; names.forEach((_, i) => setTimeout(() => { views[i] = to; desks[i].hear(to) }, delay[i])) }
  desks.forEach((d) => d.hear(s))
  return { desks, order: () => s.order, day: (d: number) => say({ ...s, day: d }), no: () => no }
}

describe('editing an order together', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('keeps both changes when two people tap at the same moment', () => {
    const w = world(['a', 'b'], [80, 120])
    w.desks[0].add([['kinds.robot', 1]]); w.desks[1].add([['stores.food', 500]])
    vi.advanceTimersByTime(5000)
    expect(w.order()).toMatchObject({ kinds: { robot: 1 }, stores: { food: 500 } })
  })
  it.each(Array.from({ length: 40 }, (_, n) => n))('settles with four people tapping different things for a while, %i', (dice) => {
    const w = world(['a', 'b', 'c', 'd'], [30, 90, 160, 220].map((d) => d + ((dice * 13) % 50)), dice), mine: Key[] = ['kinds.robot', 'kinds.digger', 'stores.food', 'stores.parts']
    for (let n = 0; n < 12; n++) { w.desks.forEach((d, i) => { setTimeout(() => d.add([[mine[i], i < 2 ? 1 : 100]]), i * 37) }); vi.advanceTimersByTime(310) }
    vi.advanceTimersByTime(20000)
    expect(w.order()).toMatchObject({ kinds: { robot: 12, digger: 12 }, stores: { food: 1200, parts: 1200 } })
    for (const d of w.desks) expect(d.total()).toEqual(w.order())
  })
  it('lets a friend take something off again', () => {
    const w = world(['a', 'b'], [50, 50])
    w.desks[0].add([['kinds.rover', 1]]); vi.advanceTimersByTime(600)
    w.desks[1].add([['kinds.rover', -1]]); vi.advanceTimersByTime(8000)
    expect(w.order().kinds.rover ?? 0).toBe(0)
  })
  it('leaves a friend’s later change alone, also when it comes with another', () => {
    const w = world(['a', 'b'], [50, 50])
    w.desks[0].add([['kinds.rover', 1]]); vi.advanceTimersByTime(10000)
    w.desks[1].add([['kinds.rover', -1], ['kinds.robot', 1]]); vi.advanceTimersByTime(8000)
    expect(w.order().kinds).toEqual({ robot: 1 })
  })
  it.each([[30, 120], [120, 30]])('adds up two changes to the same number, %i and %i ms away', (a, b) => {
    const w = world(['a', 'b'], [a, b])
    w.desks[0].add([['kinds.robot', 5]]); w.desks[1].add([['kinds.robot', 1]])
    vi.advanceTimersByTime(8000)
    expect(w.order().kinds.robot).toBe(6)
  })
  it('shows a tap at once, and goes back when the server says no', () => {
    const w = world(['a'], [50])
    w.desks[0].add([['kinds.habitat', 11]])
    expect(w.desks[0].value('kinds.habitat')).toBe(11)
    vi.advanceTimersByTime(2000)
    expect(w.no()).toBe(1); expect(w.desks[0].value('kinds.habitat')).toBe(0)
  })
  it('sends nothing once the order has closed', () => {
    const w = world(['a'], [20])
    w.desks[0].add([['kinds.robot', 1]]); w.day(601)
    vi.advanceTimersByTime(3000)
    expect(w.order().kinds).toEqual({}); expect(w.no()).toBe(0); expect(w.desks[0].value('kinds.robot')).toBe(0)
  })
})

it('suggests what the goals lack, and nothing more after that', () => {
  const s = start()
  s.stock = {}; s.stores.food = 1000; s.stores.parts = 0
  const { add, full } = lacking(s, s.order)
  expect([...add.keys()].sort()).toEqual(['kinds.antenna', 'kinds.habitat', 'kinds.reactor', 'kinds.well', 'stores.food', 'stores.parts'])
  expect(add.size).toBeGreaterThan(0); expect(full).toBe(false)
  const order = { kinds: {} as Record<string, number>, stores: {} as Record<string, number>, crew: 0 }
  for (const [k, n] of add) { const [part, name] = k.split('.'); order[part as 'kinds' | 'stores'][name] = n }
  expect(massOf(order)).toBeLessThanOrEqual(roomOf(s))
  expect(apply(s, 'a', { type: 'order', manifest: order }).why).toBeUndefined()
  expect(lacking(s, order).add.size).toBe(0)
  expect(goalsOf(s, flowOf(s)).some((g) => !g.ok)).toBe(true)
})

it('draws both screens, before and after the order closes', () => {
  let s = start()
  s.stores.food = 0
  const draw = () => {
    // The server renderer reads the first state of a store, and zustand gives that object itself.
    useGame.getInitialState().state = s
    return [renderToString(<Cargo onClose={() => {}} />), renderToString(<Robots onClose={() => {}} onFly={() => {}} />)].map((h) => h.replaceAll('<!-- -->', ''))
  }
  const [cargo, robots] = draw()
  expect(cargo).toContain('Add what’s missing'); expect(cargo).toContain('of 200 tonnes'); expect(cargo).not.toMatch(/NaN|undefined|Landing pad|Infinity/)
  expect(robots).toContain('Robot team 1'); expect(robots).not.toMatch(/NaN|undefined/)
  s = apply(s, 'a', { type: 'place', kind: 'habitat', lon: site.lon, lat: site.lat, heading: 0 }).state
  s = tick(s, 1)
  expect(s.units.map((u) => doing(s, u)).join()).toMatch(/Habitat 1/)
  expect(draw()[1]).toContain('Habitat 1')
  s = { ...s, day: 620 }
  expect(draw()[0]).toContain('The order closed on day 600')
  useGame.getInitialState().state = null
})
