import { describe, expect, it } from 'vitest'
import { example } from './example'
import { stages, type Ship } from './growth'
import { moving, pose, scenes } from './play'
import { START } from './settings'

type Base = ReturnType<typeof example>
const play = (b: Base) => scenes(b.items, b.links, b.ships, stages(b.items, b.links, b.ships, START))

describe('playing the example', () => {
  const b = example(), l = play(b)
  it('starts with one Starship alone, and then its robots', () => {
    expect([...l[0].shown]).toEqual(['ex-starship-1']); expect(l[0].how).toBe('land')
    expect(l[1].text).toMatch(/^Robots, diggers and a rover come out/); expect(l[1].links).toHaveLength(0)
  })
  it('builds power before anything that needs it, homes before people', () => {
    const at = (t: RegExp) => l.findIndex((s) => t.test(s.text))
    const order = [/set up power/, /drill for ice/, /landing pad/, /first homes/, /nobody there/, /first 4 people/, /greenhouse/, /whole base/].map(at)
    expect(order).not.toContain(-1); expect(order).toEqual([...order].sort((x, y) => x - y))
  })
  it('brings everything once, and never a line before both its ends', () => {
    const all = l.flatMap((s) => [...s.fresh]); expect(new Set(all).size).toBe(all.length); expect(l.at(-1)!.shown.size).toBe(b.items.length)
    expect(l.at(-1)!.links).toHaveLength(b.links.length); expect(l.at(-1)!.freshLinks.size).toBe(0)
    for (const s of l) for (const k of s.links) for (const id of [k.from, k.to]) if (id) expect(s.shown.has(id), `${s.text} ${k.id}`).toBe(true)
  })
  it('moves things into place and leaves them there', () => {
    const s = l[0], ship = (ms: number) => pose(b.items, b.ships, s, ms).find((p) => p.id === 'ex-starship-1')!
    expect(ship(0).lift).toBeGreaterThan(300); expect(ship(moving(s))).toEqual(b.items.find((p) => p.id === 'ex-starship-1'))
    expect(pose(b.items, b.ships, l.at(-1)!, 0)).toEqual(b.items)
  })
})
describe('playing other plans', () => {
  const ship = (id: string, window: number, crew = 0): Ship => ({ id, window, crew }), b = example()
  it('says what waits when there are no robots', () => {
    const items = b.items.filter((p) => p.id === 'ex-starship-1' || p.id === 'ex-reactor-1').map((p) => ({ ...p, ship: 'x' })), l = play({ items, links: [], ships: [ship('x', 1)] })
    expect(l.some((s) => /^Power is here, but still needs more robots/.test(s.text))).toBe(true); expect(l.at(-1)!.shown.size).toBe(2)
  })
  it('works without any Starship on the map, centuries ahead, and for nothing at all', () => {
    const items = b.items.filter((p) => p.kind === 'habitat').map((p) => ({ ...p, ship: 'x' })), l = play({ items, links: [], ships: [ship('x', 394, 2)] })
    expect(l.length).toBeLessThan(6); expect(l.at(-1)!.shown.size).toBe(2); expect(pose(items, [ship('x', 394)], l.at(-1)!, 0)).toHaveLength(2)
    expect(play({ items: [], links: [], ships: [] })).toEqual([])
  })
})
