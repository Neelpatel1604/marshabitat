// The room with a stand-in for Cloudflare: sockets, storage and alarms. The engine is the one the game uses.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { patch, wire } from '../src/game/net/patch'
import { DAYS_PER_SECOND, type GameState, type Part } from '../src/game/types'
import { commandOf, HELLO, KEEP, MOST, newCode, Room, rooms, type Context, type Socket } from './room'

const site = { lon: 77.5, lat: 18.4 }, KEY = (n: number) => `key-${n}-0123456789abcdef`
type Said = { t: string; you?: string; state?: GameState; part?: Part; n?: number; why?: string; at?: unknown; who?: string }

class Ws implements Socket {
  readyState = 1; said: Said[] = []; raw: string[] = []; kept: unknown = null; code = 0
  send(s: string) { if (this.readyState !== 1) throw new Error('closed'); this.raw.push(s); this.said.push(JSON.parse(s)) }
  close(code = 1000) { this.readyState = 2; this.code ||= code }
  serializeAttachment(v: unknown) { this.kept = structuredClone(v) }
  deserializeAttachment() { return structuredClone(this.kept) }
  /** The game as this player has it, from the first message and every change since. */
  get now() { return this.said.reduce<GameState | null>((s, m) => m.state ?? (m.part && s ? patch(s, m.part) : s), null)! }
  get last() { return this.said.at(-1)! }
}
class World implements Context {
  data = new Map<string, unknown>(); at: number | null = null; sockets: Ws[] = []; puts = 0; ready: Promise<void> = Promise.resolve()
  storage = {
    get: async (k: string) => structuredClone(this.data.get(k)),
    put: async (k: string, v: unknown) => { this.puts++; this.data.set(k, structuredClone(v)) },
    setAlarm: async (t: number) => { this.at = t }, deleteAlarm: async () => { this.at = null }, deleteAll: async () => { this.data.clear() },
  }
  acceptWebSocket(ws: Socket) { this.sockets.push(ws as Ws) }
  getWebSockets() { return this.sockets.filter((w) => w.readyState < 3) }
  blockConcurrencyWhile(f: () => Promise<void>) { return (this.ready = f()) }
}

let world: World, room: Room
const make = async (w = world) => { const r = new Room(w); await w.ready; return r }
const post = (r: Room) => r.fetch(new Request('https://room/ABCDEF', { method: 'POST', body: JSON.stringify(site) }))
const tell = (ws: Ws, m: unknown, r = room) => r.webSocketMessage(ws, typeof m === 'string' ? m : JSON.stringify(m))
const ask = (ws: Ws, c: unknown, n = 1) => tell(ws, { t: 'do', n, c })
async function enter(n: number, name = `P${n}`, r = room) { const ws = new Ws(); r.enter(ws); await tell(ws, { t: 'hello', key: KEY(n), name }, r); return ws }
const leave = (ws: Ws, r = room) => { ws.readyState = 3; r.webSocketClose(ws) }
const saved = () => (world.data.get('room') as { state: GameState } | undefined)?.state

beforeEach(async () => { vi.useFakeTimers({ now: 1.8e12 }); world = new World(); room = await make(); expect((await post(room)).status).toBe(201) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

it('makes a room once', async () => {
  expect((await post(room)).status).toBe(409)
  expect(saved()).toMatchObject({ code: 'ABCDEF', site, phase: 'lobby' }); expect(world.at).toBe(Date.now() + KEEP)
})
it('welcomes players and never shows or keeps a key', async () => {
  const a = await enter(1), b = await enter(2)
  expect(a.said[0]).toMatchObject({ t: 'welcome' }); expect(b.now.players.map((p) => p.name)).toEqual(['P1', 'P2']); expect(a.now.players).toHaveLength(2)
  expect(a.said[0].you).toMatch(/^[0-9a-f]{24}$/); expect(a.said[0].you).not.toBe(b.said[0].you)
  const all = JSON.stringify([...world.data]) + a.raw.join() + b.raw.join() + JSON.stringify([a.kept, b.kept])
  expect(all).not.toContain('0123456789abcdef')
})
it('keeps the seed to itself', async () => { const a = await enter(1); expect(a.now.seed).toBe(0); expect(a.raw.join()).not.toContain(String(saved()!.seed)); expect(wire({ ...saved()!, day: 1.23456789123 })).toContain('"day":1.2346') })
it('needs a hello with a proper key first', async () => {
  const ws = new Ws(); room.enter(ws)
  await ask(ws, { type: 'chat', text: 'hi' }); await tell(ws, { t: 'hello', key: 'short', name: 'x' }); await tell(ws, { t: 'hello', key: 5 })
  expect(ws.said).toEqual([]); expect(room.state!.players).toEqual([])
  vi.advanceTimersByTime(HELLO); expect(ws.readyState).toBe(2)
})
it('gives the same seat to the same key, and turns away a fifth player', async () => {
  const a = await enter(1); for (const n of [2, 3, 4]) await enter(n)
  const fifth = await enter(5); expect(fifth.last).toEqual({ t: 'bye', why: 'full' }); expect(fifth.readyState).toBe(2)
  leave(a); expect(room.state!.players[0].online).toBe(false)
  const back = await enter(1); expect(back.said[0].you).toBe(a.said[0].you); expect(back.now.players).toHaveLength(4); expect(back.now.players[0].online).toBe(true)
})
it('does not seat somebody who left while saying hello', async () => {
  const ws = new Ws(); room.enter(ws); const p = tell(ws, { t: 'hello', key: KEY(1), name: 'A' }); leave(ws); await p
  expect(room.state!.players).toEqual([])
})
it('two hellos at once make one player', async () => {
  const ws = new Ws(); room.enter(ws)
  await Promise.all([tell(ws, { t: 'hello', key: KEY(1), name: 'A' }), tell(ws, { t: 'hello', key: KEY(2), name: 'B' })])
  expect(room.state!.players).toHaveLength(1)
})
it('stays online in a second tab', async () => {
  const a = await enter(1), again = await enter(1); leave(a)
  expect(room.state!.players[0].online).toBe(true); leave(again); expect(room.state!.players[0].online).toBe(false)
})
it('does commands, says why not, and ignores nonsense', async () => {
  const a = await enter(1), b = await enter(2), count = a.said.length
  await ask(a, { type: 'job', job: 'power' }); expect(b.now.players[0].job).toBe('power')
  await ask(b, { type: 'start' }, 7); expect(b.last).toMatchObject({ t: 'no', n: 7 }); expect(a.said).toHaveLength(count + 1)
  await ask(a, { type: 'constructor' }, 8); expect(a.last).toMatchObject({ t: 'no', n: 8 })
  const before = room.state
  for (const bad of ['{', 'null', '[]', '5', '{"t":"do"}', '{"t":"what"}', `{"t":"do","n":1,"c":{"type":"chat","text":"${'é'.repeat(MOST / 2)}"}}`]) await tell(a, bad)
  await room.webSocketMessage(a, new ArrayBuffer(4))
  expect(room.state).toBe(before); expect(a.readyState).toBe(1)
})
it('passes pointing on to the others only, and answers a ping', async () => {
  const a = await enter(1), b = await enter(2), count = a.said.length
  await tell(a, { t: 'point', at: { ...site, extra: 1 } }); expect(b.last).toEqual({ t: 'point', who: a.said[0].you, at: site }); expect(a.said).toHaveLength(count)
  await tell(a, { t: 'point', at: { lon: 'x', lat: 0 } }); expect(b.last.at).toEqual(site)
  await tell(a, { t: 'ping', at: 5 }); expect(a.last).toEqual({ t: 'pong', at: 5 })
})
it('slows down a socket that asks too much, then closes it', async () => {
  const a = await enter(1), b = await enter(2)
  for (let i = 0; i < 40; i++) await ask(a, { type: 'ready', ready: true }, i)
  expect(a.last).toMatchObject({ t: 'no', n: 39 }); expect(a.readyState).toBe(1)
  for (let i = 0; i < 300; i++) await tell(a, 'junk')
  expect(a.last).toEqual({ t: 'bye', why: 'busy' }); expect(a.readyState).toBe(2); expect(b.readyState).toBe(1)
})
it('lets time pass only while somebody is there', async () => {
  const a = await enter(1), b = await enter(2); await ask(a, { type: 'start' }); expect(room.state!.phase).toBe('playing')
  vi.advanceTimersByTime(10_000); expect(b.now.day).toBeCloseTo(10 * DAYS_PER_SECOND, 5)
  await ask(b, { type: 'speed', speed: 4 }); vi.advanceTimersByTime(1000); expect(b.now.day).toBeCloseTo(14 * DAYS_PER_SECOND, 5)
  await ask(b, { type: 'speed', speed: 0 }); const paused = a.said.length; vi.advanceTimersByTime(60_000); expect(a.said).toHaveLength(paused)
  expect(vi.getTimerCount()).toBe(0) // Nothing keeps the object awake.
  await ask(b, { type: 'speed', speed: 1 }); leave(a); leave(b)
  const { day } = room.state!; expect(vi.getTimerCount()).toBe(0); vi.advanceTimersByTime(3600_000); expect(room.state!.day).toBe(day); expect(saved()!.day).toBe(day)
  await enter(1); vi.advanceTimersByTime(1000); expect(room.state!.day).toBeCloseTo(day + DAYS_PER_SECOND, 5)
})
it('survives being thrown out of memory', async () => {
  const a = await enter(1), b = await enter(2); await ask(a, { type: 'start' }); vi.advanceTimersByTime(6000)
  const { day } = saved()!; expect(day).toBeGreaterThan(3); vi.clearAllTimers(); b.readyState = 3
  room = await make(); expect(room.state!.day).toBe(day); expect(room.state!.players.map((p) => p.online)).toEqual([true, false])
  vi.advanceTimersByTime(1000); expect(a.now.day).toBeCloseTo(day + DAYS_PER_SECOND, 5)
})
it('does not write more than it has to', async () => {
  const a = await enter(1); await ask(a, { type: 'start' }); const { puts } = world
  for (let i = 0; i < 20; i++) await ask(a, { type: 'ready', ready: i % 2 > 0 }, i)
  vi.advanceTimersByTime(60_000); expect(world.puts - puts).toBeLessThanOrEqual(12); expect(world.puts - puts).toBeGreaterThanOrEqual(10)
})
it('saves a change in the lobby within a second', async () => {
  const a = await enter(1); await ask(a, { type: 'job', job: 'robots' }); vi.advanceTimersByTime(1000); expect(saved()!.players[0].job).toBe('robots')
})
it('gives the seat up on leaving, and the host to somebody who is there', async () => {
  const a = await enter(1), b = await enter(2), c = await enter(3)
  leave(a); expect(b.now.host).toBe(b.said[0].you)
  await ask(b, { type: 'leave' }); expect(b.readyState).toBe(2); expect(c.now.players.map((p) => p.name)).toEqual(['P1', 'P3'])
  leave(b); expect(room.state!.players).toHaveLength(2)
})
it('is deleted a day after the last player left, not before', async () => {
  const a = await enter(1); vi.advanceTimersByTime(KEEP); await room.alarm(); expect(room.state).not.toBeNull(); expect(world.at).toBe(Date.now() + KEEP)
  vi.advanceTimersByTime(1000); leave(a); expect(world.at).toBe(Date.now() + KEEP)
  vi.advanceTimersByTime(KEEP / 2); await room.alarm(); expect(room.state).not.toBeNull(); expect(world.at).toBe(Date.now() + KEEP / 2)
  vi.advanceTimersByTime(KEEP / 2); await room.alarm(); expect(room.state).toBeNull(); expect(world.data.size).toBe(0); expect(world.at).toBeNull()
})

it('checks the shape of every command', () => {
  const at = { ...site, heading: 90 }
  for (const c of [{ type: 'place', kind: 'solar', ...at, slope: 3 }, { type: 'move', id: 'a', ...at }, { type: 'link', kind: 'cable', from: 'a', to: null, pts: [site, site] }, { type: 'send', unit: 'u', to: null }, { type: 'send', unit: 'u', to: site },
    { type: 'assign', unit: 'u', task: null }, { type: 'order', manifest: { kinds: { solar: 2 }, stores: { water: 10.5 }, crew: 4 } }, { type: 'switch', id: 'a', off: true }, { type: 'crew', crew: 4 }]) expect(commandOf({ ...c, more: 1 })).toEqual(c)
  for (const c of [null, [], {}, { type: 'join', name: 'x' }, { type: 'toString' }, { type: 'place', kind: '__proto__', ...at }, { type: 'place', kind: 'solar', lon: Infinity, lat: 0, heading: 0 }, { type: 'place', kind: 'solar', lon: '1', lat: 0, heading: 0 },
    { type: 'speed', speed: 100 }, { type: 'speed', speed: '1' }, { type: 'remove', id: { a: 1 } }, { type: 'link', kind: 'cable', from: null, to: null, pts: [{ lon: 1 }] }, { type: 'send', unit: 'u' },
    { type: 'order', manifest: { kinds: { solar: -1 }, stores: {}, crew: 0 } }, { type: 'order', manifest: { kinds: { solar: 1.5 }, stores: {}, crew: 0 } }, JSON.parse('{"type":"order","manifest":{"kinds":{"__proto__":1},"stores":{},"crew":0}}'), { type: 'crew', crew: 1e999 }]) expect(commandOf(c)).toBeNull()
})

const home = 'https://mars.example'
const call = (path: string, init: RequestInit = {}, env: object = {}) => rooms(new Request(home + path, { ...init, headers: { origin: home, 'cf-connecting-ip': '192.0.2.1', ...init.headers } }), env)
const server = (f: (r: Request) => Response | Promise<Response>) => ({ ROOMS: { idFromName: (n: string) => n, get: (n: string) => ({ fetch: (r: Request) => { seen.push(n); return Promise.resolve(f(r)) } }) } })
let seen: string[] = []
beforeEach(() => { seen = [] })
const body = JSON.stringify({ site })

it('makes codes of six clear letters', () => { for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^[2-9A-HJKMNP-Z]{6}$/) })
it('makes a room, and tries again when a code is taken', async () => {
  let n = 0; const r = await call('/api/rooms', { method: 'POST', body }, server(() => new Response(null, { status: n++ ? 201 : 409 })))
  expect(r.status).toBe(201); expect(seen).toHaveLength(2); expect(await r.json()).toEqual({ code: seen[1] })
})
it('refuses other sites, bad requests and busy visitors', async () => {
  const env = server(() => new Response(null, { status: 201 })), post = { method: 'POST', body }
  const status = async (...a: Parameters<typeof call>) => (await call(...a)).status
  expect(await status('/api/rooms', { ...post, headers: { origin: 'https://other.example' } }, env)).toBe(403)
  expect(await status('/api/rooms/ABCDEF', { headers: { origin: 'https://other.example', upgrade: 'websocket' } }, env)).toBe(403)
  expect(await status('/api/rooms', post)).toBe(503)
  expect(await status('/api/rooms', {}, env)).toBe(405); expect(await status('/api/rooms/ABCDEF', post, env)).toBe(405)
  expect(await status('/api/rooms/ABCDE0', {}, env)).toBe(404); expect(await status('/api/rooms/ABCDEF', {}, env)).toBe(426)
  expect(await status('/api/rooms', { method: 'POST', body: '{' }, env)).toBe(400); expect(await status('/api/rooms', { method: 'POST', body: 'x'.repeat(2000) }, env)).toBe(413)
  const limit = vi.fn(async () => ({ success: false })); expect(await status('/api/rooms', post, { ...env, LIMIT: { limit } })).toBe(429); expect(limit).toHaveBeenCalledWith({ key: '192.0.2.1' })
  expect(seen).toEqual([])
})
it('passes a join on in capitals, and says busy when Cloudflare refuses', async () => {
  const limit = vi.fn(async () => ({ success: true })), join = { headers: { upgrade: 'websocket' } }
  expect((await call('/api/rooms/abcdef', join, { ...server(() => new Response('ok')), LIMIT: { limit } })).status).toBe(200); expect(seen).toEqual(['ABCDEF']); expect(limit).toHaveBeenCalledWith({ key: 'join:192.0.2.1' })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect((await call('/api/rooms/ABCDEF', join, server(() => { throw new Error('limit') }))).status).toBe(503)
})
