import { expect, it } from 'vitest'
import type { Kind } from '../plan/catalog'
import type { LinkKind } from '../plan/links'
import { apply, flowOf, join, makeGame, tick } from './engine'
import { goalsOf } from './rules/crew'
import { CREW, type Command, type GameState } from './types'

const site = { lon: -167.9, lat: 39.8 }, M = 1 / 59274
/** Metres east and north of the middle. */
const at = (e: number, n: number) => ({ lon: site.lon + (e * M) / Math.cos((site.lat * Math.PI) / 180), lat: site.lat + n * M })
const begun = (seed: number) => {
  let s = makeGame('ABC234', seed, site)
  s = join(s, 'a', 'Ann').state; s = join(s, 'b', 'Bo').state
  return s
}
const ask = (s: GameState, c: Command) => { const r = apply(s, 'a', c); expect(r.why, JSON.stringify(c)).toBeUndefined(); return r.state }
/** Places and joins the starter kit as a sensible player would. */
function settle(s: GameState) {
  const put = (kind: Kind, e: number, n: number) => { s = ask(s, { type: 'place', kind, ...at(e, n), heading: 0, slope: 2 }) }
  const id = (kind: Kind, i = 0) => s.items.filter((p) => p.kind === kind)[i].id
  const line = (kind: LinkKind, a: string, b: string) => { s = ask(s, { type: 'link', kind, from: a, to: b, pts: [] }) }
  put('habitat', 0, 0); put('storage', 60, 0); put('garage', 0, -70); put('well', -80, 40); put('antenna', 80, 60)
  put('solar', -110, -90); put('solar', 110, -100); put('reactor', 0, 1080)
  line('water', id('well'), id('habitat'))
  for (const k of ['storage', 'garage', 'well', 'antenna', 'reactor'] as Kind[]) line('cable', id('habitat'), id(k))
  line('cable', id('garage'), id('solar', 0)); line('cable', id('garage'), id('solar', 1))
  return s
}
const run = (s: GameState, until: number, each: (s: GameState) => GameState = (x) => x) => { while (s.phase === 'playing' && s.day < until) s = each(tick(s, 1)); return s }
/** Repairs what is broken and cleans dusty panels, as the play screen asks for. */
const care = (s: GameState) => {
  for (const p of s.items) if (!s.tasks.some((t) => t.target === p.id)) {
    if (p.built >= 1 && p.health < 0.6) s = apply(s, 'a', { type: 'repair', id: p.id }).state
    else if ((p.dust ?? 0) > 0.3) s = apply(s, 'b', { type: 'clean', id: p.id }).state
  }
  return s
}

it('can be won by building the starter kit, ordering supplies and keeping up repairs', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    let s = settle(tick(ask(begun(seed), { type: 'start' }), 0.5))
    s = ask(s, { type: 'order', manifest: { kinds: { reactor: 1, habitat: 1, storage: 1, well: 1 }, stores: { food: 12000, parts: 3000, water: 2000, oxygen: 1000 }, crew: 0 } })
    s = ask(s, { type: 'crew', crew: CREW })
    s = run(s, 595, care)
    expect(s.items.filter((p) => p.built < 1).map((p) => p.kind), `seed ${seed}`).toEqual([])
    expect(goalsOf(s, flowOf(s)).filter((g) => !g.ok).map((g) => g.id), `seed ${seed}`).toEqual([])
    s = run(s, 2000, care)
    expect([s.phase, s.ending, s.crew.there], `seed ${seed}`).toEqual(['won', s.ending, CREW])
  }
}, 60000)
it('refuses ground steeper than the limits the planner uses', () => {
  const s = tick(ask(begun(1), { type: 'start' }), 0.5), put = (kind: Kind, slope: number) => apply(s, 'a', { type: 'place', kind, ...at(0, 0), heading: 0, slope }).why
  expect(put('habitat', 14.9)).toBeUndefined(); expect(put('habitat', 15.1)).toContain('Too steep')
  expect(put('pad', 4.9)).toBeUndefined(); expect(put('pad', 5.1)).toContain('Too steep')
})
it('is lost when nobody does anything', () => {
  const s = run(ask(begun(1), { type: 'start' }), 2000)
  expect(s.phase).toBe('lost'); expect(s.day).toBeLessThan(900)
})
it('gives the same game for the same seed, and never changes the state it was given', () => {
  const a = settle(tick(ask(begun(9), { type: 'start' }), 0.5)), was = JSON.stringify(a)
  expect(JSON.stringify(run(a, 200))).toBe(JSON.stringify(run(a, 200))); expect(JSON.stringify(a)).toBe(was)
})
it('is safe against nonsense', () => {
  const s = ask(begun(1), { type: 'start' })
  for (const c of [{}, null, { type: 'constructor' }, { type: 'place' }, { type: 'order' }, { type: 'link', pts: 5 }, { type: 'move', id: 'x' }]) expect(apply(s, 'a', c as never).why).toBeTruthy()
  expect(apply(s, 'stranger', { type: 'chat', text: 'hi' }).why).toBeTruthy()
})
