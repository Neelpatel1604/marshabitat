import { describe, expect, it } from 'vitest'
import type { Kind } from './catalog'
import { example } from './example'
import { cargo, FIRST_CARGO, firstCargo, moveCrew, soil, stages, WINDOWS } from './growth'
import { dose, DOSE_ONLY, safety, underSoil, withDose, type Check } from './safety'
import { SETTING_KEYS, SETTINGS, START, type Settings } from './settings'
import { WINDOW } from './supply'

type Base = Omit<ReturnType<typeof example>, 'settings'>
const run = (b: Base, set: Partial<Settings> = {}) => { const s = { ...START, ...set }; return safety(b.items, b.links, b.ships, s, stages(b.items, b.links, b.ships, s)) }
const failing = (l: Check[]) => l.filter((c) => !c.ok).map((c) => c.name)
/** The example, without some of its objects. */
const without = (kind: Kind, keep = 0): Base => {
  const b = example(), gone = new Set(b.items.filter((p) => p.kind === kind).slice(keep).map((p) => p.id))
  return { ...b, items: b.items.filter((p) => !gone.has(p.id)), links: b.links.filter((l) => !gone.has(l.from!) && !gone.has(l.to!)) }
}

const land = (b: Base, window: number, ...ids: string[]) => { b.ships.forEach((s) => { if (ids.includes(s.id)) s.window = window }); return b }

describe('radiation', () => {
  it('matches the study’s soil depths', () => {
    expect(underSoil(1.55) * 250).toBeCloseTo(100); expect(underSoil(2.15) * 250).toBeCloseTo(50)
    for (const d of [0, 0.2, 0.4, 0.7]) expect(underSoil(d)).toBe(1)
  })
  it('adds up a trip by hand', () => {
    const d = dose({ ...START, cover: 0 })
    expect(d.flights).toBeCloseTo(648); expect(d.stay).toBeCloseTo(320); expect(d.ok).toBe(false)
  })
  it('gives a flight time that just passes', () => {
    const n = dose(START).longest!
    expect(dose({ ...START, flight: n }).ok).toBe(true); expect(dose({ ...START, flight: n + 1 }).ok).toBe(false)
    expect(dose({ ...START, limit: 100 }).longest).toBe(null)
  })
  it('makes deeper soil cost more digging', () => { expect(soil('habitat', { cover: 3 }) - soil('habitat', { cover: 1 })).toBeCloseTo(450); expect(soil('well', { cover: 3 })).toBe(soil('well')) })
})

describe('changing only the trip', () => {
  it('gives the same answers as working everything out again', () => {
    const values = { stay: 30, shelter: 24, space: 0.5, ground: 0.2, limit: 1500 }, b = without('well', 1), first = run(b)
    for (const k of DOSE_ONLY) { const set = { [k]: values[k as keyof typeof values] }; expect(withDose(first, { ...START, ...set })).toEqual(run(b, set)) }
  })
})

describe('sums kept from before', () => {
  it('are never used after a setting that changes them', () => {
    // Each answer is worked out twice: after other settings on the same plan, and on a fresh copy.
    const b = example()
    for (const k of SETTING_KEYS) for (const v of [SETTINGS[k].min, SETTINGS[k].max]) expect(run(b, { [k]: v }), `${k} ${v}`).toEqual(run(example(), { [k]: v }))
  })
})

describe('the example base', () => {
  it('fits on its ships and passes everything except radiation', () => {
    const b = example(), s = run(b)
    for (const o of b.ships) expect(cargo(o.id, b.items)).toBeLessThanOrEqual(o.payload ?? 100)
    expect(s.crews.map((c) => [c.window, c.crew])).toEqual([[4, 4]])
    expect(failing(s.crews[0].checks)).toEqual(['Radiation']); expect(s.earliest).toBe(4)
  })
  it('passes everything with the flights it opens with', () => { const b = example(); expect(failing(run(b, b.settings).crews[0].checks)).toEqual([]) })
})

describe('each check fails for its own reason', () => {
  const at = (b: Base, set = {}) => failing(run(b, { flight: 120, ...set }).crews[0].checks)
  it('cargo in one window only', () => { const b = example(); b.ships.forEach((s) => { if (!s.crew && s.window < 4) s.window = 1 }); expect(at(b)).toEqual(['Landing works', 'The way home is ready']) })
  it('homes that come one window too late', () => { const b = land(example(), 3, 'ex-later2', 'ex-later3'); expect(at(b)).toEqual(['The base ran empty']) })
  it('no Starship to fill', () => expect(at(without('starship'))).toEqual(['The way home is ready']))
  it('a pad that is finished after its Starship lands', () => { const b = example(); b.items = b.items.map((p) => (p.kind === 'pad' ? { ...p, ship: 'ex-later2' } : p)); expect(at(b)).toEqual(['The way home is ready']) })
  it('no pipe to the pad', () => { const b = example(); b.links = b.links.filter((l) => l.id !== 'ex-gas-2'); expect(at(b)).toEqual(['The way home is ready']) })
  it('one well', () => { const b = example(); b.items = b.items.map((p) => (p.kind === 'well' && p.n > 1 ? { ...p, kind: 'tanks' as const } : p)); expect(at(b)).toContain('Something can break') })
  it('one habitat', () => { const b = example(); b.items = b.items.map((p) => (p.id === 'ex-habitat-2' ? { ...p, kind: 'storage' as const } : p)); expect(at(b)).toEqual(['Something can break']) })
  it('too little food', () => expect(at(without('greenhouse'), { packed: 10 })).toEqual(['A supply ship can be lost']))
  it('fuel not full on the day they leave', () => {
    // A plant that needs the whole gap between windows is a flight time short when it starts one window before.
    const b = land(example(), 3, 'ex-later1')
    expect(at(b)).toEqual(['The way home is ready'])
  })
})

describe('a spare', () => {
  it('has to be joined to the part that needs it', () => {
    // Cutting the cable to the far reactors leaves one reactor for everything, and it has no spare.
    const b = example(); b.links = b.links.filter((l) => l.id !== 'ex-cable-1')
    const c = run(b, { flight: 120 }).crews[0].checks.find((x) => x.name === 'Something can break')!
    expect(c.ok).toBe(false)
  })
  it('is asked for by name', () => {
    const b = example(); b.items = b.items.map((p) => (p.kind === 'well' && p.n !== 2 ? { ...p, kind: 'tanks' as const } : p))
    const c = run(b).crews[0].checks.find((x) => x.name === 'Something can break')!
    expect(c.text).toContain('Ice well 2'); expect(c.text).not.toContain('Reactor'); expect(c.fix).toContain('spare ice well')
  })
})

describe('the crew date', () => {
  it('moves later when the plan is late', () => { expect(run(land(example(), 3, 'ex-later2', 'ex-later3')).earliest).toBe(5) })
  it('is null when the base never works', () => expect(run(without('well')).earliest).toBe(null))
  it('does not depend on radiation', () => expect(run(example(), { flight: 250 }).crews[0].checks.at(-1)!.ok).toBe(false))
  it('is the same when the crew is planned too early, and holds once they move', () => {
    const b = land(example(), 2, 'ex-crew1')
    const e = run(b).earliest!
    expect(e).toBe(4); expect(failing(run({ ...b, ships: moveCrew(b.items, b.ships, e, 4) }).crews[0].checks)).toEqual(['Radiation'])
  })
  it('works with nobody on a ship yet', () => { const b = example(); b.ships.at(-1)!.crew = 0; const s = run(b); expect(s.crews).toEqual([]); expect(s.earliest).toBe(4); expect(s.next.crew).toBe(4) })
  it('has something to show for an empty plan', () => { const s = run({ items: [], links: [], ships: [] }); expect(s.earliest).toBe(null); expect(failing(s.next.checks)).toContain('Landing works') })
})

describe('moving a plan', () => {
  it('leaves cargo behind when a crew moves', () => {
    const b = example(); b.ships.find((s) => s.id === 'ex-grow1')!.crew = 3
    const s = moveCrew(b.items, b.ships, 4, 4)
    expect(s.find((o) => o.id === 'ex-grow1')).toMatchObject({ window: 3, crew: 0 }); expect(s.filter((o) => o.window === 4).reduce((a, o) => a + o.crew, 0)).toBe(7)
  })
  it('starts in 2028, and can take a crew from 2037', () => {
    const b = example()
    expect(WINDOWS[firstCargo(b.items, b.ships)!].year).toBe(2028); expect(firstCargo(b.items, b.ships)).toBe(FIRST_CARGO)
    expect(WINDOWS[run(b).earliest!].year).toBe(2037); expect(WINDOW).toBe(780)
  })
})
