import { describe, expect, it } from 'vitest'
import type { Kind, Placed } from './catalog'
import { berth, linkWindow, load, people, payloadOf, soil, stages, tonnes, town, windowNear, WINDOWS, type Ship } from './growth'
import type { Link, LinkKind } from './links'
import { shift } from './route'
import { START } from './settings'
import { WINDOW } from './supply'

const site = { lon: -167.95, lat: 39.82 }, S = START
let n = 0
const add = (ship: string, kind: Kind, count = 1): Placed[] => Array.from({ length: count }, () => ({ id: `${kind}${++n}`, kind, n, ...shift(site, n * 40, 0), heading: 0, ship }))
const join = (kind: LinkKind, items: Placed[]): Link[] => items.slice(1).map((p, i) => ({ id: `${kind}-${items[i].id}-${p.id}`, kind, n: i, from: items[i].id, to: p.id, pts: [] }))
const wire = (items: Placed[]) => {
  const of = (...k: Kind[]) => items.filter((p) => k.includes(p.kind))
  return [...join('cable', of('reactor', 'solar', 'habitat', 'greenhouse', 'storage', 'well')), ...join('water', of('well', 'habitat', 'greenhouse'))]
}
const A: Ship = { id: 'a', window: 0, crew: 0 }, B: Ship = { id: 'b', window: 1, crew: 12 }, C: Ship = { id: 'c', window: 2, crew: 0 }
const starter = (ship = 'a') => [...add(ship, 'habitat', 3), ...add(ship, 'reactor', 2), ...add(ship, 'well'), ...add(ship, 'storage', 2)]
const helpers = () => [...add('a', 'robot', 4), ...add('a', 'digger', 3)]

describe('ships', () => {
  it('fills a ship before using another', () => {
    const items = add('a', 'fuel'), cap = { packed: 15, payload: 100 }
    expect(tonnes('fuel')).toBeCloseTo(63.5, 1)
    expect(berth('greenhouse', 0, items, [A], cap).ship).toBe('a')
    const b = berth('fuel', 0, items, [A], cap)
    expect(b.ships).toHaveLength(2); expect(b.ship).not.toBe('a')
    expect(berth('robot', 1, items, [A], cap).ships[1].window).toBe(1)
  })
  it('spreads an old plan over as many ships as it needs', () => {
    const d = load(add('', 'fuel', 3).map(({ ship: _, ...p }) => p), [B], S)
    expect(d.ships).toHaveLength(4)
    expect(d.ships.slice(1).every((s) => s.window === 0)).toBe(true)
  })
  it('counts people who have landed', () => { expect([0, 1, 2].map((w) => people([A, B, { ...C, crew: 5 }], w))).toEqual([0, 12, 17]) })
  it('lists launch windows about 26 months apart', () => {
    const t = WINDOWS.map((w) => Date.parse(w.leaves))
    t.slice(1).forEach((v, i) => { const d = (v - t[i]) / 864e5; expect(d).toBeGreaterThan(700); expect(d).toBeLessThan(860) })
  })
})

describe('building', () => {
  it('counts ships that are too heavy', () => { expect(stages(add('a', 'fuel', 2), [], [A], S)[0].heavy).toBe(1); expect(stages(add('a', 'fuel'), [], [A], S)[0].heavy).toBe(0) })
  it('builds nothing without robots or people', () => {
    const [s] = stages(starter(), [], [A], S)
    expect(s.days).toBe(Infinity); expect(s.late).toHaveLength(8); expect(s.ready.size).toBe(0)
  })
  it('adds up the work by hand', () => {
    const items = [...add('a', 'reactor'), ...add('a', 'robot'), ...add('a', 'digger')], [s] = stages(items, [], [A], S)
    expect(s.hours).toBe(16); expect(s.dig).toBe(2.7)
    expect(s.days).toBeCloseTo(Math.max((10 * 20) / 16, soil('reactor') / 2.7))
    expect(s.late).toEqual([])
  })
  it('carries unfinished work over to the next window', () => {
    const items = [...add('a', 'pad'), ...add('a', 'digger')], need = soil('pad') / 2.7
    expect(need).toBeLessThan(WINDOW)
    const slow = { ...S, dig: soil('pad') / WINDOW / 1.5 }, [one, two] = stages([...items, ...add('b', 'robot')], [], [A, B], slow)
    expect(one.late).toMatchObject([{ why: 'diggers' }]); expect(two.late).toEqual([])
    expect(two.days).toBeCloseTo(WINDOW / 2)
  })
  it('takes crop work away from building work', () => {
    const g = [...starter(), ...helpers(), ...add('a', 'greenhouse')], s = stages(g, wire(g), [A, B], S)
    expect(s[1].hours).toBeCloseTo(4 * 16 + 48 - (285 * 13.1) / 365)
  })
  it('lays a line only when everything it joins has landed', () => {
    const [x, y] = [...add('a', 'habitat'), ...add('c', 'reactor')], [l] = join('cable', [x, y])
    expect(linkWindow(l, [x, y], [A, B, C])).toBe(2)
    expect(linkWindow({ ...l, kind: 'road', from: null, to: null, window: 1 }, [x, y], [A, B, C])).toBe(1)
    const [p, q] = add('a', 'habitat', 2), [m] = join('cable', [p, q])
    expect(linkWindow({ ...m, window: 2 }, [p, q], [A, B, C])).toBe(0)
  })
})

describe('people landing', () => {
  it('is safe when everything was finished before', () => {
    const items = [...starter(), ...helpers()], s = stages(items, wire(items), [A, B], S)
    expect(s[0].missing).toBe(null); expect(s[0].late).toEqual([]); expect(s[1].missing).toEqual([])
  })
  it('warns when their homes land with them', () => {
    const items = [...starter('b'), ...helpers()], s = stages(items, wire(items), [A, B], S)
    expect(s[1].missing!.map((l) => l.name)).toEqual(['Room', 'Oxygen', 'Water'])
  })
  it('warns when a cable passes through something that comes later', () => {
    const items = [...starter(), ...helpers()], mid = add('c', 'storage')[0], links = wire(items).filter((l) => l.kind === 'water')
    const power = items.filter((p) => p.kind === 'reactor'), homes = items.filter((p) => ['habitat', 'well', 'storage'].includes(p.kind))
    const cut = [...links, ...join('cable', [...power, mid, ...homes])], s = stages([...items, mid], cut, [A, B, C], S)
    expect(s[1].missing!.map((l) => l.name)).toContain('Power')
  })
  it('brings back the food that was eaten, every window', () => {
    const items = [...starter(), ...helpers()], s = stages(items, wire(items), [A, B, C, { id: 'd', window: 3, crew: 1 }], S)
    const eaten = (12 * 2.39 * WINDOW) / 1000
    expect(s.map((x) => x.refill)).toEqual([0, 0, expect.closeTo(eaten), expect.closeTo(eaten)])
    expect(s[2].extra).toBe(0)
    expect(stages(items, wire(items), [A, B, { id: 'd', window: 3, crew: 1 }], S)[2].extra).toBe(1)
  })
})

describe('a town', () => {
  it('grows in step with its people', () => {
    const a = town(1000, 39.85, S)
    expect(a.habitats).toBe(250); expect(a.greenhouses).toBe(376)
    expect(a.shipped.food).toBeCloseTo(1864, 0)
    expect(a.ships).toBeGreaterThan(a.shipped.ships)
    expect(town(10000, 39.85, S).ships / a.ships).toBeCloseTo(10, 0)
  })
})

describe('a thousand years', () => {
  it('has a launch window about every 26 months until 3028, estimated after 2046', () => {
    expect(WINDOWS.at(-1)!.year).toBeGreaterThan(3025); expect(WINDOWS.findIndex((w) => w.guess)).toBe(9); expect(WINDOWS[9].year).toBe(2048)
    expect(WINDOWS[windowNear(2500)].year).toBeGreaterThan(2497); expect(windowNear(1900)).toBe(0); expect(windowNear(9999)).toBe(WINDOWS.length - 1)
    expect(new Set(WINDOWS.map((w) => w.year)).size).toBe(WINDOWS.length)
  })
  it('gives the same answer in an idle window as working it out would', () => {
    const late: Ship = { id: 'z', window: 60, crew: 0 }, items = [...starter(), ...helpers(), ...add('z', 'habitat')], links = wire(items.slice(0, -1))
    const all = stages(items, links, [A, B, late], S)
    expect(all).toHaveLength(61); expect(all.map((x) => x.window)).toEqual(all.map((_, i) => i))
    expect(all[59].people).toBe(12); expect(all[59].ready.size).toBe(all[20].ready.size); expect(all[60].cargo).toBeCloseTo(19.3); expect(all[59].cargo).toBe(0)
  })
  it('uses what each ship can carry', () => {
    const big: Ship = { ...A, payload: 150 }
    expect(payloadOf(big, S)).toBe(150); expect(payloadOf(A, S)).toBe(100)
    expect(stages(add('a', 'fuel', 2), [], [big], S)[0].heavy).toBe(0)
  })
})

it('gives each Starship of an older plan its own ship', () => {
  const [a, b] = add('old', 'starship', 2), home = add('old', 'habitat')[0]
  const d = load([a, b, home], [{ id: 'old', window: 3, crew: 4 }], S)
  expect(d.items.map((p) => p.ship)).toEqual(['old', d.ships[1].id, 'old'])
  expect(d.ships).toEqual([{ id: 'old', window: 3, crew: 4 }, { id: d.ships[1].id, window: 3, crew: 0 }])
  expect(load(d.items, d.ships, S)).toEqual(d)
})
