import { describe, expect, it } from 'vitest'
import { example } from './example'
import { stages, WINDOWS } from './growth'
import { safety } from './safety'
import { START, type Settings } from './settings'
import { story } from './story'
import type { Warning } from './checks'

type Base = Omit<ReturnType<typeof example>, 'settings'>
const tell = (b: Base, set: Partial<Settings> = {}, w = new Map<string, Warning[]>()) => {
  const s = { ...START, ...set }, steps = stages(b.items, b.links, b.ships, s)
  return story(b.items, b.links, b.ships, set, steps, safety(b.items, b.links, b.ships, s, steps), w)
}
const lone = (window = 1): Base => { const b = example(), p = b.items.find((x) => x.kind === 'starship')!; return { ...b, items: [p], links: [], ships: [{ ...b.ships.find((s) => s.id === p.ship)!, window, crew: 0 }] } }

describe('the story of a plan', () => {
  it('tells the example year by year', () => {
    const t = tell(example())
    expect(t.steps.map((s) => s.year)).toEqual([2028, 2031, 2033, 2035, 2037])
    expect(t.steps[0].text).toBe('robots and rover'); expect(t.steps[4].text).toBe('first 4 people')
    expect(t.steps[1].text).toBe('power, water and more robots')
    expect(t.supplies).toEqual({ ok: true, text: 'Enough food, water, air and power' })
  })
  it('only says ready when every check passes', () => {
    const t = tell(example())
    expect(t.headline).toBe('Could be ready for people in 2037'); expect(t.ready).toBe(false)
    expect(t.fix).toMatchObject({ text: 'Too much radiation on the trip.', to: { open: 'safety' } })
    const ok = tell(example(), { limit: 1000 })
    expect(ok.headline).toBe('Ready for people in 2037'); expect(ok.ready).toBe(true); expect(ok.fix).toBe(null)
  })
  it('puts a badly placed object first, and never calls that ready', () => {
    const b = example(), p = b.items[3], t = tell(b, { limit: 1000 }, new Map([[p.id, [{ type: 'distance', text: 'Too close to Habitat 1: 90 m apart.' }]]]))
    expect(t.ready).toBe(false); expect(t.fix!.to).toEqual({ select: p.id }); expect(t.fix!.text).toMatch(/: too close to Habitat 1\.$/)
  })
  it('says when a ship is too heavy', () => {
    const b = example(), id = b.items.find((p) => p.kind === 'reactor')!.ship
    const t = tell({ ...b, ships: b.ships.map((s) => (s.id === id ? { ...s, payload: 20 } : s)) })
    expect(t.fix!.text).toMatch(/too heavy\.$/); expect(t.ready).toBe(false)
  })
  it('says what to add to a lone Starship', () => {
    const t = tell(lone())
    expect(t.headline).toBe('Not ready for people yet'); expect(t.steps).toHaveLength(1); expect(t.supplies).toBe(null)
    expect(t.fix).toMatchObject({ button: 'Add power', to: { build: 'Power' } })
  })
  it('sends people who go too early to the safety check', () => {
    const b = example(), t = tell({ ...b, ships: b.ships.map((s) => (s.crew ? { ...s, window: s.window - 1 } : s)) })
    expect(t.headline).toBe('Not ready for people yet'); expect(t.fix!.text).toContain('but the base is ready in 2037')
  })
  it('lists only years with ships, even centuries ahead', () => {
    const t = tell(lone(394))
    expect(t.steps).toEqual([{ window: 394, year: WINDOWS[394].year, text: 'nothing on board yet' }])
  })
})
