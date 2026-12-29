import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../rules/start'
import { DAYS_PER_SECOND, type Command, type GameState, type Player, type ToClient } from '../types'
import { makeClient, type Engine, type Socket, type Wires } from './client'
import { linkTo, roomFrom } from './link'

const site = { lon: -167.95, lat: 39.82 }, CODE = 'ABC234'
const who = (id: string, online = true): Player => ({ id, name: id, job: null, seat: 0, ready: false, online })
const game = (...ids: string[]): GameState => ({ ...newGame(CODE, 1, site), players: ids.map((id) => who(id)) })
/** A small engine, so that these tests don't hang on the rules. */
const engine: Engine = {
  makeGame: newGame,
  join: (s, id, name) => ({ state: s.players.some((p) => p.id === id) ? s : { ...s, host: id, players: [...s.players, { ...who(id), name }] } }),
  apply: (s, _id, c) => (c.type === 'start' ? { state: { ...s, phase: 'playing', speed: 1 } } : c.type === 'speed' ? { state: { ...s, speed: c.speed } } : c.type === 'rename' ? { state: s } : { state: s, why: 'No.' }),
  tick: (s, days) => (s.phase === 'playing' && days > 0 ? { ...s, day: s.day + days } : s),
}
class Fake implements Socket {
  onopen: Socket['onopen'] = null; onmessage: Socket['onmessage'] = null; onclose: Socket['onclose'] = null
  sent: { t: string; key?: string; at?: unknown; c?: Command; name?: string }[] = []; closed = false
  constructor(public path: string) {}
  send(t: string) { this.sent.push(JSON.parse(t)) }
  close() { this.closed = true }
  say(m: ToClient) { this.onmessage?.({ data: JSON.stringify(m) }) }
  all(t: string) { return this.sent.filter((m) => m.t === t) }
}
let socks: Fake[], disk: Map<string, string>, hidden: boolean, watchers: Set<() => void>, clock: number, answer: () => Promise<Response>, asked: RequestInit[]
const last = () => socks.at(-1)!
const client = (more: Partial<Wires> = {}) => makeClient({
  engine, open: (p) => { const s = new Fake(p); socks.push(s); return s }, fetch: (_p, init) => { asked.push(init); return answer() }, now: () => clock, random: () => 0.5, secret: () => `key-${++keys}`,
  store: { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => void disk.set(k, v), removeItem: (k) => void disk.delete(k) },
  hidden: () => hidden, watch: (f) => { watchers.add(f); return () => watchers.delete(f) }, ...more,
})
let keys = 0
const pass = (ms: number) => { for (let left = ms; left > 0; left -= 25) { clock += Math.min(25, left); vi.advanceTimersByTime(Math.min(25, left)) } }
const show = (v: boolean) => { hidden = !v; watchers.forEach((f) => f()) }
const enter = (c: ReturnType<typeof client>) => { c.joinRoom(CODE, 'Ada'); last().onopen!(); last().say({ t: 'welcome', you: 'a', state: game('a', 'b') }) }
beforeEach(() => { vi.useFakeTimers(); socks = []; disk = new Map(); hidden = false; watchers = new Set(); clock = 1000; keys = 0; asked = []; answer = async () => Response.json({ code: CODE }) })
afterEach(() => { vi.useRealTimers() })

test('links and codes', () => {
  expect(linkTo({ origin: 'https://x.test', pathname: '/mars/' }, CODE)).toBe('https://x.test/mars/#play=ABC234')
  for (const t of ['#play=ABC234', 'https://x.test/mars/#play=abc234', ' abc234 ', '#a=1&play=ABC234']) expect(roomFrom(t)).toBe(CODE)
  for (const t of ['', '#', '#play=', '#play=ABC23', '#play=ABC2345', '#play=ABC10L', '#ABC234', '#plan=ABC234']) expect(roomFrom(t)).toBe(null)
})
test('making a room joins it', async () => {
  const c = client(), p = c.createRoom('Ada', site)
  expect(c.useGame.getState().status).toBe('joining')
  expect(await p).toBe(CODE)
  expect(JSON.parse(asked[0].body as string)).toEqual({ site })
  expect(last().path).toBe('/api/rooms/ABC234')
  last().onopen!()
  expect(last().sent).toEqual([{ t: 'hello', key: 'key-1', name: 'Ada' }])
  last().say({ t: 'welcome', you: 'a', state: game('a') })
  expect(c.useGame.getState()).toMatchObject({ status: 'live', you: 'a', alone: false, error: null })
})
test('a room that can’t be made says so', async () => {
  const c = client()
  answer = async () => Response.json({ error: 'off' }, { status: 503 })
  await expect(c.createRoom('Ada', site)).rejects.toThrow('play alone')
  expect(c.useGame.getState()).toMatchObject({ status: 'off', error: expect.stringContaining('play alone') })
  answer = async () => new Response('<html>', { status: 404 })
  await expect(c.createRoom('Ada', site)).rejects.toThrow('play alone')
  answer = async () => { throw new Error('offline') }
  await expect(c.createRoom('Ada', site)).rejects.toThrow('internet')
  c.useGame.getState().clearError()
  expect(c.useGame.getState().error).toBe(null)
})
test('leaving while a room is being made stays left', async () => {
  const c = client(), p = c.createRoom('Ada', site)
  c.leaveRoom()
  await expect(p).rejects.toThrow()
  expect(socks).toHaveLength(0)
  expect(c.useGame.getState()).toMatchObject({ status: 'off', error: null })
})
test('comes back with the same key after a drop and after a reload', () => {
  const c = client()
  enter(c)
  last().onclose!()
  expect(c.useGame.getState()).toMatchObject({ status: 'lost', you: 'a' })
  pass(700); last().onopen!()
  expect(socks).toHaveLength(2)
  expect(last().sent[0].key).toBe('key-1')
  const d = client()
  d.joinRoom(CODE, ''); last().onopen!()
  expect(last().sent[0].key).toBe('key-1')
})
test('keeps its key when nothing can be stored', () => {
  const no = () => { throw new Error('blocked') }, c = client({ store: { getItem: no, setItem: no, removeItem: no } })
  enter(c); last().onclose!(); pass(700); last().onopen!()
  expect(last().sent[0].key).toBe('key-1')
})
test('pauses grow, and start over after a welcome', () => {
  const c = client()
  enter(c)
  const waits = () => { last().onclose!(); const n = socks.length; let ms = 0; while (socks.length === n) { pass(25); ms += 25 } return ms }
  expect([waits(), waits(), waits()]).toEqual([500, 1000, 2000])
  for (let i = 0; i < 6; i++) waits()
  expect(waits()).toBe(15_000)
  last().onopen!(); last().say({ t: 'welcome', you: 'a', state: game('a') })
  expect(waits()).toBe(500)
  last().onclose!(); show(true)
  expect(last().closed).toBe(false)
  expect(socks.filter((s) => !s.closed)).toHaveLength(1)
})
test('gives up on a room that never answers', () => {
  const c = client()
  c.joinRoom(CODE, 'Ada')
  for (let i = 0; i < 4; i++) { last().onclose!(); pass(5000) }
  expect(socks).toHaveLength(4)
  expect(c.useGame.getState()).toMatchObject({ status: 'off', error: expect.stringContaining('reach this room') })
})
test('a goodbye is final', () => {
  for (const why of ['full', 'gone', 'busy', 'old'] as const) {
    const c = client()
    enter(c)
    const n = socks.length, s = last()
    s.say({ t: 'bye', why }); s.onclose?.(); pass(60_000)
    expect(socks).toHaveLength(n)
    expect(s.closed).toBe(true)
    expect(c.useGame.getState()).toMatchObject({ status: 'off', state: null, error: expect.stringMatching(/\w+\./) })
  }
})
test('too busy while coming back only means waiting longer', () => {
  const c = client()
  enter(c); last().onclose!(); pass(700)
  last().onopen!(); last().say({ t: 'bye', why: 'busy' })
  expect(c.useGame.getState()).toMatchObject({ status: 'lost', state: { code: CODE } })
  pass(1500)
  expect(socks).toHaveLength(3)
})
test('a silent connection is made again, one that answers is kept', () => {
  const c = client()
  enter(c)
  for (let i = 0; i < 5; i++) { pass(10_000); last().say({ t: 'pong', at: 0 }) }
  expect(socks).toHaveLength(1)
  expect(last().all('ping')).toHaveLength(5)
  pass(20_000)
  expect(socks[0].closed).toBe(true)
  expect(c.useGame.getState().status).toBe('lost')
})
test('commands, and the reason when one is refused', () => {
  const c = client()
  enter(c)
  c.send({ type: 'ready', ready: true })
  expect(last().all('do')).toEqual([{ t: 'do', n: 1, c: { type: 'ready', ready: true } }])
  last().say({ t: 'no', n: 1, why: 'Not now.' })
  expect(c.useGame.getState().error).toBe('Not now.')
  last().onmessage!({ data: 'not json' })
  last().onclose!()
  c.send({ type: 'ready', ready: true })
  expect(c.useGame.getState().error).toContain('not connected')
})
test('points at most 8 times a second, and always tells the last one', () => {
  const c = client()
  enter(c)
  for (let i = 0; i < 40; i++) { c.point({ lon: i, lat: 0 }); pass(25) }
  c.point(null); pass(200)
  const sent = last().all('point')
  expect(sent.length).toBeLessThanOrEqual(10)
  expect(sent.at(-1)!.at).toBe(null)
})
test('others’ points come and go', () => {
  const c = client()
  enter(c)
  last().say({ t: 'point', who: 'b', at: site }); last().say({ t: 'point', who: 'a', at: site })
  expect(c.useGame.getState().points).toEqual({ b: site })
  last().say({ t: 'state', state: { ...game('a'), players: [who('a'), who('b', false)] } })
  expect(c.useGame.getState().points).toEqual({})
})
test('leaving gives up the seat, and joining twice opens one socket', () => {
  const c = client()
  enter(c); c.joinRoom(CODE, 'Ada')
  expect(socks).toHaveLength(1)
  c.leaveRoom()
  expect(last().all('do').at(-1)!.c).toEqual({ type: 'leave' })
  expect(last().closed).toBe(true)
  expect(disk.size + watchers.size + vi.getTimerCount()).toBe(0)
  expect(c.useGame.getState()).toMatchObject({ status: 'off', state: null, you: null })
})
test('alone: time follows the speed, and stops while hidden', () => {
  const c = client(), day = () => c.useGame.getState().state!.day
  c.playAlone('Ada', site)
  expect(c.useGame.getState()).toMatchObject({ status: 'live', alone: true, you: 'me', state: { phase: 'lobby', host: 'me' } })
  pass(2000); expect(day()).toBe(0)
  c.send({ type: 'start' }); pass(10_000)
  expect(day()).toBeCloseTo(10 * DAYS_PER_SECOND)
  c.send({ type: 'speed', speed: 4 }); pass(10_000)
  expect(day()).toBeCloseTo(50 * DAYS_PER_SECOND)
  show(false); pass(60_000); show(true)
  expect(day()).toBeCloseTo(50 * DAYS_PER_SECOND)
  clock += 3_600_000; pass(500)
  expect(day()).toBeLessThan(60 * DAYS_PER_SECOND)
  c.send({ type: 'clean', id: 'x' })
  expect(c.useGame.getState().error).toBe('No.')
})
test('alone: a reload goes on, leaving starts over, and a damaged save is ignored', () => {
  const c = client()
  c.playAlone('Ada', site); c.send({ type: 'start' }); pass(10_000); show(false)
  const { day } = c.useGame.getState().state!
  hidden = false
  const d = client()
  d.playAlone('Ada', { lon: 0, lat: 0 })
  expect(d.useGame.getState().state).toMatchObject({ day, site, phase: 'playing' })
  d.leaveRoom()
  d.playAlone('Ada', site)
  expect(d.useGame.getState().state).toMatchObject({ day: 0, phase: 'lobby' })
  for (const bad of ['{', 'null', '{"version":1,"phase":"playing"}']) {
    disk.set('mars-game-alone', bad)
    const e = client()
    e.playAlone('Ada', site)
    expect(e.useGame.getState().state!.phase).toBe('lobby')
  }
})
