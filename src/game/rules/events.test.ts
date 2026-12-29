import { describe, expect, it } from 'vitest'
import type { Kind } from '../../plan/catalog'
import { LAST_DAY, WINDOW_DAYS, type GameEvent, type GameItem, type GameShip, type GameState, type Tick } from '../types'
import { events, FLARE, LEAK, seasonOn, stormy } from './events'
import { addLog, randomFrom } from './kit'
import { newGame } from './start'

const SMALL: Kind[] = ['starship', 'reactor', 'solar', 'habitat', 'well', 'storage', 'robot', 'digger', 'antenna']
const LARGE: Kind[] = [...SMALL, ...SMALL, 'solar', 'solar', 'greenhouse', 'greenhouse', 'fuel', 'tanks', 'garage', 'truck', 'rover', 'robot', 'robot', 'digger', 'habitat']

function base(kinds: Kind[], seed = 1): GameState {
  const s = newGame('ABCDEF', seed, { lon: 0, lat: 40 }), n: Partial<Record<Kind, number>> = {}
  s.phase = 'playing'
  s.items = kinds.map((kind, i): GameItem => ({ id: `i${i}`, kind, n: (n[kind] = (n[kind] ?? 0) + 1), lon: 0, lat: 40, heading: 0, built: 1, health: 1 }))
  Object.assign(s.stores, { oxygen: 1000, water: 10000 })
  return s
}
const ship = (id: string, lands = WINDOW_DAYS): GameShip => ({ id, window: 1, lands, landed: false, manifest: { kinds: {}, stores: {}, crew: 0 }, item: null })
/** Only this rule, with random numbers made as in engine.ts. */
function step(s: GameState, days: number, random?: () => number) {
  const r = random ?? randomFrom(s.seed ^ Math.imul(Math.round(s.day * 1000), 0x9e3779b1))
  s.day = Math.min(LAST_DAY, s.day + days)
  events.step!(s, { days, random: r, flow: {} as Tick['flow'], log: (tone, text, by) => addLog(s, tone, text, by) })
}
const never = () => 0.999999
/** Plays a whole game. Damage is repaired after some days, unless nobody cares. */
function play(kinds: Kind[], seed: number, days = 1, fix = 12, watch?: (s: GameState) => void) {
  const s = base(kinds, seed), seen = new Map<string, GameEvent>(), hurt = new Map<string, number>()
  while (s.day < LAST_DAY - 1e-6) {
    if (s.day >= 600 && !s.ships.length) s.ships = [ship('ship-1'), ship('ship-2')]
    if (s.day >= WINDOW_DAYS) s.crew.there = 4
    step(s, days)
    for (const e of s.events) seen.set(e.id, { ...e })
    for (const p of s.items) {
      if (p.health >= 1) { hurt.delete(p.id); continue }
      if (!hurt.has(p.id)) hurt.set(p.id, s.day)
      if (s.day - hurt.get(p.id)! >= fix) p.health = 1
    }
    watch?.(s)
  }
  return { s, all: [...seen.values()] }
}
const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1)
/** Whole games on the large base, played once for all tests. */
let games: ReturnType<typeof play>[] = []
const large = () => (games.length ? games : (games = SEEDS.map((seed) => play(LARGE, seed))))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const event = (e: Partial<GameEvent>): GameEvent => ({ id: 'e', kind: 'leak', from: 100, until: 200, strength: 0.5, text: '', ...e })

describe('a whole game', () => {
  it.each([['small', SMALL], ['large', LARGE]] as const)('has about 10 to 18 events on a %s base', (_name, kinds) => {
    const counts = (kinds === LARGE ? large() : SEEDS.map((seed) => play([...kinds], seed))).map((g) => g.all.length).sort((a, b) => a - b), at = (p: number) => counts[Math.floor(counts.length * p)]
    expect(mean(counts)).toBeGreaterThan(10)
    expect(mean(counts)).toBeLessThan(18)
    // Chance spreads single games out, but few are empty or hopeless.
    expect(at(0.05)).toBeGreaterThanOrEqual(5)
    expect(at(0.95)).toBeLessThanOrEqual(23)
  }, 60000)
  it('gives every kind of trouble, and more of it later', () => {
    const all = large().flatMap((g) => g.all)
    for (const k of ['storm', 'breakdown', 'leak', 'flare', 'quake', 'delay']) expect(all.filter((e) => e.kind === k).length / SEEDS.length).toBeGreaterThan(0.2)
    expect(all.filter((e) => e.from > WINDOW_DAYS).length).toBeGreaterThan(all.filter((e) => e.from <= WINDOW_DAYS).length)
  }, 60000)
  it('doesn’t depend on the size of a tick', () => {
    const some = SEEDS.slice(0, 150), a = mean(large().slice(0, 150).map((g) => g.all.length)), b = mean(some.map((seed) => play(LARGE, seed, 0.1625).all.length))
    expect(Math.abs(a - b)).toBeLessThan(1.3)
  }, 60000)
  it('is the same again for the same seed', () => expect(play(LARGE, 5).s).toEqual(play(LARGE, 5).s))
  it.each([12, Infinity])('is calm at first and never has more than two at once, with repairs after %s days', (fix) => {
    let bad = 0
    for (const seed of SEEDS.slice(0, 100)) play(LARGE, seed, 1, fix, (s) => {
      if (s.day < 40 && (s.events.length || s.log.length)) bad++
      if (s.events.filter((e) => e.kind !== 'delay').length > 2) bad++
      if (s.events.some((e) => !(e.until > s.day) || !Number.isFinite(e.until) || e.strength < 0 || e.strength > 1)) bad++
    })
    expect(bad).toBe(0)
  }, 60000)
  it('stops buildings that nobody repairs, but always leaves a robot that can work', () => {
    let least = 1, robots = 1
    for (const seed of SEEDS.slice(0, 100)) play(LARGE, seed, 1, Infinity, (s) => {
      for (const p of s.items) least = Math.min(least, p.health)
      robots = Math.min(robots, Math.max(...s.items.filter((p) => p.kind === 'robot').map((p) => p.health)))
    })
    expect(least).toBe(0); expect(robots).toBeGreaterThan(0)
  }, 60000)
  it('writes one plain sentence for each', () => {
    for (const e of large().flatMap((g) => g.all)) expect(e.text).toMatch(/^[A-Z][^.]+, so [^.]+\.$/)
  })
})

describe('storms', () => {
  it('knows the season', () => {
    // Mars year 40 begins on 17 August 2028, 287 days before day 0, and the next one 687 days later.
    for (const d of [-287, 400]) expect(Math.min(seasonOn(d), 360 - seasonOn(d))).toBeLessThan(1.5)
    expect(stormy(212)).toBe(1)
    expect(stormy(600)).toBeLessThan(0.1)
  })
  it('come mostly in the dusty season, and none is too long', () => {
    const all = large().flatMap((g) => g.all).filter((e) => e.kind === 'storm')
    expect(all.filter((e) => stormy(e.from) >= 0.4).length / all.length).toBeGreaterThan(0.9)
    for (const e of all) expect(e.until - e.from).toBeLessThanOrEqual(e.from < 399 ? 21 : 75)
  }, 60000)
  it('are announced days before they dim anything', () => {
    const s = base(LARGE)
    s.day = 212
    step(s, 1, () => 0)
    const e = s.events.find((o) => o.kind === 'storm')!
    expect(e.from - s.day).toBeGreaterThanOrEqual(4)
    expect(e.strength).toBe(0)
    expect(s.log.some((l) => l.tone === 'warn' && l.text === e.text)).toBe(true)
    while (s.day + 0.5 < e.from) { step(s, 0.5, never); expect(e.strength).toBe(0) }
    step(s, 0.5, never)
    expect(e.strength).toBeGreaterThan(0)
    const until = e.until
    while (s.day < until) step(s, 1, never)
    expect(s.events.some((o) => o.kind === 'storm')).toBe(false)
    expect(s.log.some((l) => l.text.includes('storm has passed'))).toBe(true)
  })
})

describe('late ships', () => {
  it('holds one ship that is on its way, and ends by itself', () => {
    const s = base([])
    s.day = 650
    step(s, 1, () => 0)
    expect(s.events.some((e) => e.kind === 'delay')).toBe(false)
    s.events = []
    s.ships = [ship('ship-1'), ship('ship-2')]
    step(s, 1, () => 0)
    const late = s.events.filter((e) => e.kind === 'delay')
    expect(late).toHaveLength(1)
    expect(late[0]).toMatchObject({ target: 'ship-1', from: 652 })
    expect(late[0].until).toBeGreaterThanOrEqual(790)
    expect(late[0].until).toBeLessThanOrEqual(815)
    expect(s.ships[0].lands).toBe(780)
    s.events = late
    while (s.day < 789) step(s, 1, never)
    expect(s.events).toHaveLength(1)
    while (s.day < 815) step(s, 1, never)
    expect(s.events).toEqual([])
  })
  it('never picks the last ship for people, and forgets one that landed', () => {
    const s = base([])
    s.day = 700
    s.ships = [ship('ship-1', 840)]
    step(s, 1, () => 0)
    expect(s.events.some((e) => e.kind === 'delay')).toBe(false)
    s.events = [event({ kind: 'delay', target: 'ship-1', until: 900 })]
    s.ships[0].landed = true
    step(s, 1, never)
    expect(s.events).toEqual([])
  })
  it('doesn’t count towards the limit of two', () => {
    const s = base(LARGE)
    s.day = 150
    s.events = [event({ kind: 'delay', until: 900 })]
    step(s, 1, () => 0)
    expect(s.events).toHaveLength(3)
  })
})

describe('damage', () => {
  it.each(['leak', 'breakdown'] as const)('ends a %s when repaired, or when the target is gone', (kind) => {
    const s = base(LARGE)
    s.day = 100
    s.items[3].health = 0.5
    s.events = [event({ kind, target: 'i3' })]
    step(s, 1, never)
    expect(s.events).toHaveLength(1)
    s.items[3].health = 1
    step(s, 1, never)
    expect(s.events).toEqual([])
    s.events = [event({ kind, target: 'gone' })]
    const { oxygen, water } = s.stores
    step(s, 1, never)
    expect(s.events).toEqual([])
    expect(s.stores).toMatchObject({ oxygen, water })
  })
  it.each([1, 0.25])('drains the store by the day, in ticks of %s', (d) => {
    const s = base(LARGE)
    s.day = 100
    const home = s.items.find((p) => p.kind === 'habitat')!, green = s.items.find((p) => p.kind === 'greenhouse')!
    home.health = green.health = 0.8
    s.events = [event({ target: home.id }), event({ id: 'f', target: green.id })]
    for (let i = 0; i < 4 / d; i++) step(s, d, never)
    expect(s.stores.oxygen).toBeCloseTo(1000 - LEAK.oxygen * 2)
    expect(s.stores.water).toBeCloseTo(10000 - LEAK.water * 2)
    s.stores.oxygen = 0.1
    step(s, 1, never)
    expect(s.stores.oxygen).toBe(0)
  })
  it.each([1, 0.3])('gives less radiation to people with a bed, in ticks of %s', (d) => {
    const taken = (kinds: Kind[]) => {
      const s = base(kinds)
      s.day = 900
      s.crew.there = 4
      s.events = [event({ kind: 'flare', from: 900, until: 902.5, strength: 1 })]
      for (let i = 0; i < 5 / d; i++) step(s, d, never)
      expect(s.events).toEqual([])
      return s.crew.dose
    }
    expect(taken(['robot'])).toBeCloseTo(FLARE)
    expect(taken(['robot', 'habitat'])).toBeCloseTo(FLARE * 0.2)
  })
})

describe('dust', () => {
  it.each([1, 0.2])('settles on panels alone, at the same speed in ticks of %s', (d) => {
    const s = base(SMALL)
    for (let i = 0; i < 100 / d; i++) step(s, d, never)
    expect(s.items.find((p) => p.kind === 'solar')!.dust).toBeCloseTo(1 - Math.exp((-0.0028 / 1.027) * 100), 6)
    expect(s.items.find((p) => p.kind === 'reactor')!.dust).toBeUndefined()
  })
  it('settles faster in a storm, and a gust takes most of it away', () => {
    const s = base(SMALL), field = s.items.find((p) => p.kind === 'solar')!
    s.day = 100
    step(s, 1, never)
    const plain = field.dust!
    field.dust = 0
    s.events = [event({ kind: 'storm', strength: 1 })]
    step(s, 1, never)
    expect(field.dust).toBeGreaterThan(plain * 3)
    field.dust = 0.5
    s.events = []
    step(s, 1, () => 0)
    expect(field.dust).toBeLessThan(0.15)
    expect(s.log.some((l) => l.text.includes('gust'))).toBe(true)
  })
})
