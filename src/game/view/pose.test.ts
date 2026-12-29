import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toXYZ } from '../../mars/geo'
import type { Planet } from '../../mars/planet'
import { metresApart } from '../../plan/checks'
import { newGame } from '../rules/start'
import type { GameItem, GameState, Unit } from '../types'
import { GameView } from './GameView'
import { FALL, Glide, posedItems } from './pose'

const M = 1 / 59274.6 // degrees of latitude in a metre
const item = (id: string, kind: GameItem['kind'], more: Partial<GameItem> = {}): GameItem => ({ id, kind, n: 1, lon: 0, lat: 0, heading: 0, built: 1, health: 1, ...more })
const unit = (id: string, more: Partial<Unit> = {}): Unit => ({ id, kind: 'rover', lon: 0, lat: 0, heading: 0, charge: 1, task: null, goal: null, state: 'idle', ...more })
const game = (day: number, more: Partial<GameState> = {}): GameState => ({ ...newGame('ABCDEF', 1, { lon: 0, lat: 0 }), phase: 'playing', speed: 1, day, ...more })
const rover = (day: number, north: number, more: Partial<Unit> = {}) => game(day, { items: [item('r', 'rover')], units: [unit('r', { lat: north * M, ...more })] })
const y = (s: GameState, g: Glide, now: number) => posedItems(s, g, now)[0].lat / M

describe('posed items', () => {
  let g: Glide
  beforeEach(() => { g = new Glide() })

  it('glides to the new place, never past it or back', () => {
    g.take(rover(1, 0), 0)
    const s = rover(1.3, 100); g.take(s, 500)
    let last = y(s, g, 500)
    expect(last).toBeCloseTo(0, 3)
    for (let t = 500; t < 5000; t += 16) { const v = y(s, g, t); expect(v).toBeGreaterThanOrEqual(last - 1e-6); expect(v).toBeLessThanOrEqual(100 + 1e-6); last = v }
    expect(last).toBeCloseTo(100, 5); expect(g.busy(5000)).toBe(false)
  })
  it('keeps going smoothly when messages come unevenly', () => {
    let s = rover(1, 0), i = 0, shown = 0, most = 0
    g.take(s, 0)
    const times = [500, 900, 1700, 2100, 2750, 3100, 3900, 4300]
    for (let t = 0; t < 8000; t += 10) {
      if (t === times[i]) { i++; s = rover(1 + i * 0.3, i * 10); g.take(s, t) }
      const v = y(s, g, t)
      expect(v).toBeGreaterThanOrEqual(shown - 1e-6); expect(v).toBeLessThanOrEqual(i * 10 + 1e-6)
      most = Math.max(most, v - shown); shown = v
    }
    expect(shown).toBeCloseTo(80, 4); expect(most).toBeLessThan(0.6)
  })
  it('is not disturbed by a message in between that moves nothing', () => {
    g.take(rover(1, 0), 0)
    const a = rover(1.3, 100); g.take(a, 500)
    const v = y(a, g, 700), b = rover(1.3, 100, { charge: 0.5 }); g.take(b, 700)
    expect(y(b, g, 700)).toBeCloseTo(v, 6); expect(y(b, g, 1300)).toBeCloseTo(100, 4)
  })
  it('jumps when the way is too long, or in another room', () => {
    g.take(rover(1, 0), 0)
    const s = rover(1.3, 9000); g.take(s, 500)
    expect(y(s, g, 500)).toBeCloseTo(9000, 3)
    const o = { ...rover(1, 9100), code: 'GHJKMN' }; g.take(o, 900)
    expect(y(o, g, 900)).toBeCloseTo(9100, 3)
  })
  it('faces the way it goes, turning the short way', () => {
    g.take(rover(1, 0, { heading: 350 }), 0)
    const s = game(1.3, { items: [item('r', 'rover')], units: [unit('r', { lon: 100 * M, lat: 100 * M, heading: 45 })] }); g.take(s, 500)
    for (let t = 500; t < 1100; t += 20) { const h = posedItems(s, g, t)[0].heading; expect(h).toBeGreaterThanOrEqual(350 - 1e-6); expect(h).toBeLessThanOrEqual(405.1) }
    expect(posedItems(s, g, 1100)[0].heading % 360).toBeCloseTo(45, 1)
  })
  it('crosses the date line the short way', () => {
    const at = (day: number, lon: number) => game(day, { items: [item('r', 'rover')], units: [unit('r', { lon })] })
    g.take(at(1, 179.9995), 0)
    const s = at(1.3, -179.9995); g.take(s, 500)
    expect(metresApart(posedItems(s, g, 700)[0], { lon: 180, lat: 0 })).toBeLessThan(31)
  })
  it('grows with what is built', () => {
    const at = (day: number, built: number) => game(day, { items: [item('h', 'habitat', { built })] })
    const a = at(1, 0); g.take(a, 0); expect(posedItems(a, g, 0)[0].grow).toBeCloseTo(0.03)
    const b = at(1.3, 0.5); g.take(b, 500)
    const half = posedItems(b, g, 700)[0].grow!; expect(half).toBeGreaterThan(0.03); expect(half).toBeLessThan(0.5)
    expect(posedItems(b, g, 3000)[0].grow).toBeCloseTo(0.5)
    const c = at(1.6, 1); g.take(c, 3000); expect(posedItems(c, g, 6000)[0].grow).toBeUndefined()
  })
  const landed = (day: number) => game(day, {
    items: [item('s', 'starship'), item('r', 'rover')], units: [unit('r')],
    ships: [{ id: 'ship', window: 0, lands: 0, landed: true, item: 's', manifest: { kinds: {}, stores: {}, crew: 0 } }],
  })
  it('lets a new Starship come down once, with its cargo inside', () => {
    g.take(game(0), 0)
    const s = landed(0.3); g.take(s, 500)
    const at = (t: number) => posedItems(s, g, t)
    expect(at(500)).toHaveLength(1); expect(at(500)[0].lift).toBeCloseTo(900)
    expect(at(2000)[0].lift!).toBeLessThan(at(1000)[0].lift!)
    expect(at(500 + FALL)).toHaveLength(2); expect(at(500 + FALL)[0].lift).toBeCloseTo(0)
    expect(at(10000)[0].lift).toBeUndefined(); expect(g.busy(10000)).toBe(false)
    const n = landed(0.6); g.take(n, 10500); expect(posedItems(n, g, 10500)[0].lift).toBeUndefined()
  })
  it('shows no old landing to somebody who comes in later, and no motion to those who want none', () => {
    const s = landed(50); g.take(s, 0); expect(posedItems(s, g, 0)[0].lift).toBeUndefined()
    const q = new Glide(); q.still = true
    q.take(rover(1, 0), 0); const m = rover(1.3, 100); q.take(m, 500); expect(y(m, q, 500)).toBeCloseTo(100, 4); expect(q.busy(500)).toBe(false)
  })
  it('never changes the state', () => {
    const s = landed(0); const was = JSON.stringify(s); g.take(s, 0); posedItems(s, g, 100); expect(JSON.stringify(s)).toBe(was)
  })
})

describe('GameView', () => {
  const planet = { groundAt: () => ({ height: 0, slope: 0, level: 10 }) } as unknown as Planet, eye = toXYZ(0, 0, 200)
  const player = (id: string, seat: number) => ({ id, name: id, job: null, seat, ready: true, online: true })
  it('draws only what there is to say, and asks for more pictures only while something moves', () => {
    const v = new GameView(); v.onChange = vi.fn()
    v.update(planet, eye, rover(1, 0), {}, 0)
    expect(v.drawn).toEqual({ signs: 0, dust: false, storm: 0 }); expect(v.onChange).not.toHaveBeenCalled()
    v.update(planet, eye, rover(1.3, 50), {}, 500)
    expect(v.drawn.dust).toBe(true); expect(v.onChange).toHaveBeenCalledTimes(1)
    v.dispose()
  })
  it('shows pointers of others, progress, warnings, the way and storms', () => {
    const v = new GameView(); v.you = 'me'; v.selected = 'r'
    const s = game(5, {
      players: [player('me', 0), player('you', 1)], items: [item('r', 'rover'), item('h', 'habitat', { built: 0.4 }), item('w', 'well', { health: 0 })],
      units: [unit('r', { goal: { lon: 0, lat: 200 * M } })], events: [{ id: 'e', kind: 'storm', from: 4, until: 9, strength: 1, text: '' }],
    })
    v.update(planet, eye, { ...s, units: [unit('r')], events: [] }, { me: { lon: 0, lat: 0 }, you: { lon: 0, lat: 0 } }, 0)
    expect(v.drawn.signs).toBe(3)
    for (let t = 50; t < 5000; t += 50) v.update(planet, eye, s, new Map([['you', { lon: 0, lat: 0 }]]), t)
    expect(v.drawn.signs).toBeGreaterThan(10); expect(v.drawn.storm).toBeCloseTo(1)
    v.update(planet, eye, null, {}, 6000); expect(v.group.visible).toBe(false)
    v.dispose()
  })
})
