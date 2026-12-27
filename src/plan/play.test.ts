import { describe, expect, it } from 'vitest'
import { CATALOG } from './catalog'
import { metresApart } from './checks'
import { example, wavesOf, WAVES } from './example'
import { stages, type Ship } from './growth'
import { camAt, clock, DOOR, over, posed, sceneOf, scenes, usePlay, type Cam, type Posed, type Scene } from './play'
import { START } from './settings'

type Base = Omit<ReturnType<typeof example>, 'settings'>
const play = (b: Base) => scenes(b.items, b.links, b.ships, stages(b.items, b.links, b.ships, START), wavesOf(b.ships))
const first: Cam = { lon: -167.94, lat: 39.85, up: 0, range: 620, heading: 0, tilt: 52 }

describe('playing the example', () => {
  const b = example(), l = play(b), at = (t: RegExp, from = 0) => l.findIndex((s, i) => i >= from && t.test(s.text))
  it('follows the steps of SpaceX: 5 ships, 20, then part of 100 and of 500', () => {
    expect([0, 1].map((w) => b.ships.filter((s) => s.window === w).length)).toEqual([WAVES[0].ships, WAVES[1].ships])
    const order = [/first 5 Starships will land inside the blue rings/, /first 5 Starships land, with up to 10 tonnes/, /lift brings robots, diggers and a rover/, /drive 1.1 km/, /20 more Starships land, with up to 75/, /truck takes the cargo/, /set up power/, /drill for ice/, /landing pad/,
      /^100 Starships.*These 3 bring cargo/, /first homes/, /^500 Starships.*300 tonnes/, /nobody there/, /first 4 people/, /whole base/].map((t) => at(t))
    expect(order).not.toContain(-1); expect(order).toEqual([...order].sort((x, y) => x - y))
  })
  it('builds nothing with the first five', () => { expect(l.filter((s) => s.window === 0).some((s) => s.how === 'build' || s.links.length)).toBe(false) })
  it('brings everything once, and never a line before both its ends', () => {
    const all = l.flatMap((s) => [...s.fresh]); expect(l.at(-1)!.shown.size).toBe(b.items.length); expect(new Set(all).size).toBe(all.length)
    expect(l.at(-1)!.links).toHaveLength(b.links.length); expect(l.at(-1)!.freshLinks.size).toBe(0)
    for (const s of l) for (const k of s.links) for (const id of [k.from, k.to]) if (id) expect(s.shown.has(id), `${s.text} ${k.id}`).toBe(true)
  })
  it('sets ships down without a jolt, and leaves them in their place', () => {
    const s = l[1], up = (ms: number) => posed(b.items, l, 1, ms).find((p) => p.id === [...s.fresh][0])!.lift ?? 0
    let last = Infinity, speed = Infinity
    for (let t = 2500; t < 8300; t += 100) { const h = up(t), v = last - h; if (Number.isFinite(last)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(speed + 1e-6); if (Number.isFinite(v)) speed = v } last = h }
    expect(up(0)).toBeGreaterThan(500); expect(up(s.ms)).toBe(0); expect(speed).toBeLessThan(0.5)
  })
  it('brings robots down on the lift, from the door to the ground', () => {
    const s = l[2], id = [...s.shown].find((i) => /robot/.test(i))!, rides = [...Array(400)].map((_, i) => posed(b.items, l, 2, (i / 400) * s.ms).find((p) => p.id === id)!.ride?.up).filter((u) => u !== undefined)
    expect(rides[0]).toBeCloseTo(DOOR); expect(Math.min(...rides)).toBeLessThan(0.1)
  })
  // The view and all things go on from where they were, at every moment and from step to step.
  it('never jumps', () => {
    const show = (i: number, ms: number) => ({ cam: camAt(l, i, ms, first), s: l[i], ms })
    let old: { cam: Cam; s: Scene; ms: number } | null = null
    l.forEach((s, i) => {
      for (let ms = 0; ms < s.ms; ms += 50) {
        const now = show(i, ms)
        if (old) {
          const by = (now.cam.heading - old.cam.heading) % 360, turned = Math.min(Math.abs(by), 360 - Math.abs(by))
          expect(metresApart(now.cam, old.cam) / Math.max(now.cam.range, old.cam.range), `${s.text} ${ms}`).toBeLessThan(0.16)
          expect(turned, `${s.text} ${ms}`).toBeLessThan(6); expect(Math.abs(Math.log(now.cam.range / old.cam.range)), `${s.text} ${ms}`).toBeLessThan(0.16)
        }
        old = now
      }
    })
  })
})
it('robots, trucks and lifts never jump while the view is near them', () => {
  const b = example(), l = play(b); let old: Map<string, Posed> | null = null
  l.forEach((s, i) => {
    for (let ms = 0; ms < s.ms; ms += 50) {
      const now = new Map(posed(b.items, l, i, ms).filter((p) => s.shown.has(p.id) && (CATALOG[p.kind].mobile || p.kind === 'starship')).map((p) => [p.id, p])), cam = camAt(l, i, ms, first)
      if (old) for (const [id, p] of now) {
        const q = old.get(id)
        if (!q) continue
        expect(Math.abs((p.up ?? 0) - (q.up ?? 0)), `${s.text} ${ms} lift of ${id}`).toBeLessThan(2.5)
        const moved = metresApart(p, q)
        // A long move happens at once, away from the middle of the view or where things are only dots.
        if (moved > 25 && cam.range < 700) expect(Math.min(metresApart(p, cam), metresApart(q, cam)) / cam.range, `${s.text} ${ms} ${id} moved ${moved.toFixed(0)}`).toBeGreaterThan(0.45)
      }
      old = now
    }
  })
})
describe('playing other plans', () => {
  const ship = (id: string, window: number, crew = 0): Ship => ({ id, window, crew }), b = example()
  it('says what waits when there are no robots, and doesn’t speak of SpaceX’s steps', () => {
    const items = b.items.filter((p) => p.id === 'ex-starship-1' || p.id === 'ex-reactor-1').map((p) => ({ ...p, ship: 'x' })), l = play({ items, links: [], ships: [ship('x', 1)] })
    expect(l.some((s) => /^Power is here, but still needs more robots/.test(s.text))).toBe(true); expect(l.at(-1)!.shown.size).toBe(2); expect(l.some((s) => /tonnes|SpaceX|flat/.test(s.text))).toBe(false)
  })
  it('works without any Starship on the map, centuries ahead, and for nothing at all', () => {
    const items = b.items.filter((p) => p.kind === 'habitat').map((p) => ({ ...p, ship: 'x' })), l = play({ items, links: [], ships: [ship('x', 394, 2)] })
    expect(l.length).toBeLessThan(6); expect(l.at(-1)!.shown.size).toBe(2); expect(posed(items, l, l.length - 1, 0)).toHaveLength(2)
    for (const s of l) for (const v of Object.values(s.cam(500))) expect(Number.isFinite(v)).toBe(true)
    expect(play({ items: [], links: [], ships: [] })).toEqual([])
  })
})
it('the clock pauses exactly, goes on to the next step, and stops at the end', () => {
  const l = play(example()).slice(0, 2), s = usePlay.getState
  s().start(l, first); s().tick(l[0].ms - 10); s().run(false); s().tick(500); expect(clock.ms).toBe(l[0].ms - 10); expect(sceneOf(s())).toBe(l[0])
  s().run(true); s().tick(30); expect(s().at).toBe(1); expect(clock.ms).toBeCloseTo(20)
  s().tick(l[1].ms); expect(over(s())).toBe(true); s().stop(); expect(sceneOf(s())).toBe(null)
})
