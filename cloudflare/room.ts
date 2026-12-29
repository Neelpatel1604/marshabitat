// Rooms for playing together. Each room is one Durable Object that owns the game and sends it to everybody in it. See docs/game/server.md.
// Browsers only ask for things. The engine decides, and nothing from a browser is used before it is checked here.
import { KINDS } from '../src/plan/catalog'
import { LINK_KINDS, type Spot } from '../src/plan/links'
import { apply, join, makeGame, tick } from '../src/game/engine'
import { diff, wire } from '../src/game/net/patch'
import { DAYS_PER_SECOND, JOBS, RESOURCES, SPEEDS, type Command, type CommandType, type GameState, type ToClient } from '../src/game/types'

// The few parts of Cloudflare that a room uses, so the project needs no extra types and tests can stand in for them.
export interface Socket { readyState: number; accept?(): void; send(text: string): void; close(code?: number, reason?: string): void; serializeAttachment(v: unknown): void; deserializeAttachment(): unknown }
export interface Storage { get(key: string): Promise<unknown>; put(key: string, v: unknown): Promise<void>; setAlarm(at: number): Promise<void>; deleteAlarm(): Promise<void>; deleteAll(): Promise<void> }
export interface Context { storage: Storage; acceptWebSocket(ws: Socket): void; getWebSockets(): Socket[]; blockConcurrencyWhile(f: () => Promise<void>): Promise<void> }
export interface Env { ROOMS?: { idFromName(name: string): unknown; get(id: never): { fetch(r: Request): Promise<Response> } }; LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> } }
declare const WebSocketPair: new () => { 0: Socket; 1: Socket }

export const TICK = 500, SAVE = 5000, SAVE_IDLE = 1000, KEEP = 24 * 3600 * 1000, HELLO = 15000
export const MOST = 16 * 1024
/** Sockets in one room, and for one player: a few tabs, or an old connection that hasn't noticed it is dead. */
const SOCKETS = 16, TABS = 3
const OPEN = 1

// ---- Checking what browsers send

type Any = Record<string, unknown>
const thing = (v: unknown): v is Any => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && v >= a && v <= b
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 60
const text = (v: unknown, most: number): v is string => typeof v === 'string' && v.length <= most
const oneOf = (list: readonly unknown[], v: unknown) => list.includes(v)
export const spotOf = (v: unknown): Spot | null => (thing(v) && num(v.lon, -360, 360) && num(v.lat, -90, 90) ? { lon: v.lon, lat: v.lat } : null)
const heading = (v: unknown) => num(v, -36000, 36000)
/** Only the names we know, each with a sensible amount. Null when anything is off. */
function amounts(v: unknown, names: readonly string[], most: number, whole: boolean) {
  if (!thing(v)) return null
  return Object.entries(v).every(([k, n]) => names.includes(k) && num(n, 0, most) && (!whole || Number.isInteger(n))) ? { ...v } : null
}

const SHAPES: Record<CommandType, (c: Any) => Any | null> = {
  join: () => null, // Joining is done by hello.
  leave: () => ({}),
  start: () => ({}),
  rename: (c) => (text(c.name, 200) ? { name: c.name } : null),
  job: (c) => (c.job === null || oneOf(JOBS, c.job) ? { job: c.job } : null),
  ready: (c) => (typeof c.ready === 'boolean' ? { ready: c.ready } : null),
  speed: (c) => (oneOf(SPEEDS, c.speed) ? { speed: c.speed } : null),
  place: (c) => {
    const at = spotOf(c)
    return at && oneOf(KINDS, c.kind) && heading(c.heading) && (c.slope === undefined || num(c.slope, 0, 90)) ? { kind: c.kind, ...at, heading: c.heading, ...(c.slope !== undefined && { slope: c.slope }) } : null
  },
  move: (c) => { const at = spotOf(c); return at && id(c.id) && heading(c.heading) ? { id: c.id, ...at, heading: c.heading } : null },
  remove: (c) => (id(c.id) ? { id: c.id } : null),
  link: (c) => {
    if (!oneOf(LINK_KINDS, c.kind) || !(c.from === null || id(c.from)) || !(c.to === null || id(c.to)) || !Array.isArray(c.pts)) return null
    const pts = c.pts.map(spotOf)
    return pts.every(Boolean) ? { kind: c.kind, from: c.from, to: c.to, pts } : null
  },
  unlink: (c) => (id(c.id) ? { id: c.id } : null),
  switch: (c) => (id(c.id) && typeof c.off === 'boolean' ? { id: c.id, off: c.off } : null),
  send: (c) => { const to = c.to === null ? null : spotOf(c.to); return id(c.unit) && (to || c.to === null) ? { unit: c.unit, to } : null },
  assign: (c) => (id(c.unit) && (c.task === null || id(c.task)) ? { unit: c.unit, task: c.task } : null),
  first: (c) => (id(c.task) ? { task: c.task } : null),
  repair: (c) => (id(c.id) ? { id: c.id } : null),
  clean: (c) => (id(c.id) ? { id: c.id } : null),
  order: (c) => {
    const m = c.manifest
    if (!thing(m) || !num(m.crew, 0, 100) || !Number.isInteger(m.crew)) return null
    const kinds = amounts(m.kinds, KINDS, 1000, true), stores = amounts(m.stores, RESOURCES, 1e8, false)
    return kinds && stores ? { manifest: { kinds, stores, crew: m.crew } } : null
  },
  crew: (c) => (num(c.crew, 0, 100) && Number.isInteger(c.crew) ? { crew: c.crew } : null),
  chat: (c) => (text(c.text, 2000) ? { text: c.text } : null),
}
/** A command with only the fields it should have, or null. */
export function commandOf(v: unknown): Command | null {
  if (!thing(v) || typeof v.type !== 'string' || !Object.hasOwn(SHAPES, v.type)) return null
  const c = SHAPES[v.type as CommandType](v)
  return c && ({ type: v.type, ...c } as Command)
}

/** Lets through `rate` a second, and up to `most` at once. */
function bucket(rate: number, most: number) {
  let left = most, at = Date.now()
  return () => { const now = Date.now(); left = Math.min(most, left + ((now - at) / 1000) * rate); at = now; if (left < 1) return false; left--; return true }
}
const limits = () => ({ all: bucket(30, 300), talk: bucket(10, 30), point: bucket(10, 20) })

async function fingerprint(s: string) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const say = (ws: Socket, m: ToClient) => { try { ws.send(JSON.stringify(m)) } catch { /* It has just gone. */ } }
const shut = (ws: Socket, code = 1000, why = '') => { try { ws.close(code, why) } catch { /* Already closed. */ } }
const bye = (ws: Socket, why: Extract<ToClient, { t: 'bye' }>['why']) => { say(ws, { t: 'bye', why }); shut(ws, 1000, why) }
const upgraded = (webSocket: Socket) => new Response(null, { status: 101, webSocket } as ResponseInit)
/** A browser can't read why a WebSocket was refused, so it is let in, told and closed. */
function turnAway(why: 'gone' | 'busy' | 'old') {
  const pair = new WebSocketPair()
  pair[1].accept?.(); bye(pair[1], why)
  return upgraded(pair[0])
}

// ---- One room

interface Kept { state: GameState; /** When somebody was last here. */ seen: number }

/** A plain class: only calling its methods from outside would need Cloudflare's base class, and that can't be loaded in tests. */
export class Room {
  state: GameState | null = null
  /** What the players have. */
  private sent: GameState | null = null
  private seen = 0
  private last = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private saving: ReturnType<typeof setTimeout> | null = null
  private limits = new WeakMap<Socket, ReturnType<typeof limits>>()
  private greeting = new WeakSet<Socket>()
  private ctx: Context

  constructor(ctx: Context) {
    this.ctx = ctx
    void ctx.blockConcurrencyWhile(async () => {
      const kept = (await ctx.storage.get('room')) as Kept | undefined
      if (!kept) return
      this.state = kept.state; this.seen = kept.seen
      // After a restart, only those whose connection is still open are here.
      const here = new Set(this.inside().map((w) => this.who(w)))
      for (const p of this.state.players) p.online = here.has(p.id)
      this.run()
    })
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      if (this.state) return new Response(null, { status: 409 })
      const site = spotOf(await request.json())
      if (!site) return new Response(null, { status: 400 })
      this.state = makeGame(new URL(request.url).pathname.slice(1), crypto.getRandomValues(new Uint32Array(1))[0], site)
      this.save()
      await this.ctx.storage.setAlarm(Date.now() + KEEP)
      return new Response(null, { status: 201 })
    }
    if (!this.state) return turnAway('gone')
    if (this.state.version !== 1) return turnAway('old')
    if (this.ctx.getWebSockets().filter((w) => w.readyState === OPEN).length >= SOCKETS) return turnAway('busy')
    const pair = new WebSocketPair()
    this.enter(pair[1])
    return upgraded(pair[0])
  }

  /** Lets a connection in. It has to say hello soon, or it is closed. */
  enter(ws: Socket) {
    this.ctx.acceptWebSocket(ws)
    setTimeout(() => { if (!this.who(ws)) shut(ws, 1008, 'no hello') }, HELLO)
  }

  async webSocketMessage(ws: Socket, raw: string | ArrayBuffer) {
    if (ws.readyState !== OPEN) return
    let mine = this.limits.get(ws)
    if (!mine) this.limits.set(ws, (mine = limits()))
    if (!mine.all()) return bye(ws, 'busy')
    if (typeof raw !== 'string' || raw.length > MOST || new TextEncoder().encode(raw).length > MOST) return
    let m: unknown
    try { m = JSON.parse(raw) } catch { return }
    if (!thing(m)) return
    if (m.t === 'hello') return this.hello(ws, m)
    const player = this.who(ws)
    if (!player || !this.state) return
    if (m.t === 'ping') { if (typeof m.at === 'number') say(ws, { t: 'pong', at: m.at }) }
    else if (m.t === 'point') {
      const at = spotOf(m.at)
      if ((at || m.at === null) && mine.point()) this.tell({ t: 'point', who: player, at }, player)
    } else if (m.t === 'do' && typeof m.n === 'number') {
      const c = commandOf(m.c), before = this.state
      if (!mine.talk()) return say(ws, { t: 'no', n: m.n, why: 'That was a bit fast. Try again.' })
      const { state, why } = c ? apply(before, player, c) : { state: before, why: 'That can’t be done.' }
      if (why || !c) return say(ws, { t: 'no', n: m.n, why: why ?? '' })
      if (c.type === 'leave') return this.leave(player, state)
      this.change(state, state.phase !== before.phase)
    }
  }

  private async hello(ws: Socket, m: Any) {
    if (this.who(ws) || this.greeting.has(ws) || !text(m.key, 200) || m.key.length < 16) return
    this.greeting.add(ws)
    // The code is part of it, so the same browser can't be recognised in another room.
    const player = this.state && (await fingerprint(`${this.state.code}:${m.key}`)).slice(0, 24)
    if (ws.readyState !== OPEN) return
    if (!player || !this.state) return bye(ws, 'gone')
    const { state, why } = join(this.state, player, text(m.name, 200) ? m.name : '')
    if (why) return bye(ws, 'full')
    const tabs = this.inside().filter((w) => this.who(w) === player)
    ws.serializeAttachment({ id: player })
    for (const old of tabs.slice(0, Math.max(0, tabs.length + 1 - TABS))) bye(old, 'busy')
    ws.send(`{"t":"welcome","you":"${player}","state":${wire(state)}}`)
    this.change(state, true, ws)
  }

  /** A player gives up their seat. */
  private leave(player: string, state: GameState) {
    const theirs = this.inside().filter((w) => this.who(w) === player)
    for (const ws of theirs) { ws.serializeAttachment(null); shut(ws, 1000, 'left') }
    this.tell({ t: 'point', who: player, at: null })
    this.after(state)
  }

  webSocketClose(ws: Socket) { this.lost(ws) }
  webSocketError(ws: Socket) { this.lost(ws); shut(ws, 1011) }

  /** A connection ended. The player is away once their last one has. */
  private lost(ws: Socket) {
    const player = this.who(ws)
    if (!player || !this.state) return
    try { ws.serializeAttachment(null) } catch { /* Closed for good. */ }
    if (this.inside().some((w) => w !== ws && this.who(w) === player)) return
    const state = structuredClone(this.state), p = state.players.find((x) => x.id === player)
    if (!p) return
    p.online = false
    // Only the host can start, so the others would be stuck without one.
    if (state.host === player) state.host = state.players.find((x) => x.online)?.id ?? player
    this.tell({ t: 'point', who: player, at: null })
    this.after(state)
  }
  /** Keeps the changed state, and starts the 24 hours if nobody is left. */
  private after(state: GameState) {
    const empty = !this.inside().length
    this.change(state, empty)
    if (empty) void this.ctx.storage.setAlarm(Date.now() + KEEP)
  }

  async alarm() {
    const now = Date.now()
    if (this.state && this.inside().length) return this.ctx.storage.setAlarm(now + KEEP)
    // After a crash the alarm may still be an earlier one.
    if (this.state && now - this.seen < KEEP) return this.ctx.storage.setAlarm(this.seen + KEEP)
    if (this.saving) clearTimeout(this.saving)
    this.saving = null; this.state = null; this.run()
    for (const ws of this.ctx.getWebSockets()) bye(ws, 'gone')
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }

  private who(ws: Socket): string | null { try { return (ws.deserializeAttachment() as { id?: string } | null)?.id ?? null } catch { return null } }
  /** Open connections of players who said hello. */
  private inside() { return this.ctx.getWebSockets().filter((w) => w.readyState === OPEN && this.who(w)) }
  private tell(m: ToClient, except?: string) { for (const ws of this.inside()) if (this.who(ws) !== except) say(ws, m) }

  private change(state: GameState, now: boolean, except?: Socket) {
    this.state = state
    this.run()
    // Whoever comes in gets the whole state first, so a change is enough for everybody.
    const part = this.sent && diff(this.sent, state), all = part ? `{"t":"part","part":${wire(part)}}` : this.sent ? null : `{"t":"state","state":${wire(state)}}`
    this.sent = state
    if (all) for (const ws of this.inside()) if (ws !== except) try { ws.send(all) } catch { /* It has just gone. */ }
    if (now) this.save()
    // Without a running game the object may be put to sleep, which forgets everything that isn't saved. A waiting timeout prevents that.
    else this.saving ??= setTimeout(() => this.save(), this.timer ? SAVE : SAVE_IDLE)
  }
  private save() {
    if (this.saving) clearTimeout(this.saving)
    this.saving = null
    if (!this.state) return
    this.seen = Date.now()
    this.ctx.storage.put('room', { state: this.state, seen: this.seen } satisfies Kept).catch((e) => console.error('room not saved', e))
  }

  /** The timer keeps the object awake, which costs, so it only runs while there is time to pass and somebody to see it. */
  private run() {
    const on = this.state?.phase === 'playing' && this.state.speed > 0 && this.inside().length > 0
    if (on && !this.timer) { this.last = Date.now(); this.timer = setInterval(() => this.step(), TICK) }
    if (!on && this.timer) { clearInterval(this.timer); this.timer = null }
  }
  private step() {
    if (!this.state) return
    const now = Date.now(), seconds = Math.min(2, (now - this.last) / 1000), before = this.state
    this.last = now
    if (seconds <= 0) return
    let state
    try { state = tick(before, seconds * DAYS_PER_SECOND * before.speed) } catch (e) { return console.error('tick failed', e) }
    this.change(state, state.phase !== before.phase)
  }
}

// ---- /api/rooms

const reply = (status: number, body: unknown, more?: Record<string, string>) => new Response(JSON.stringify(body), {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json; charset=utf-8', ...more },
})
const no = (status: number, error: string, more?: Record<string, string>) => reply(status, { error }, more)

/** Without 0, O, 1, I and L, which look alike. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function newCode() {
  let code = ''
  // Bytes past the last full round are skipped, so that every letter is as likely.
  while (code.length < 6) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 248 && code.length < 6) code += LETTERS[b % 31]
  return code
}

/** The text of a small request, or null once it is larger than allowed, whatever its header says. */
async function read(request: Request, most: number) {
  if (!request.body) return ''
  const reader = request.body.getReader(), parts: Uint8Array<ArrayBuffer>[] = []
  for (let size = 0; ;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > most) { await reader.cancel(); return null }
    parts.push(value)
  }
  return new Blob(parts).text()
}

async function answer(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), code = url.pathname.match(/^\/api\/rooms(?:\/([A-Za-z0-9]{6}))?$/)
  if (!code || (code[1] && [...code[1].toUpperCase()].some((c) => !LETTERS.includes(c)))) return no(404, 'gone')
  const allowed = code[1] ? 'GET' : 'POST'
  if (request.method !== allowed) return no(405, 'method', { Allow: allowed })
  // Browsers say which site opens a WebSocket too, and nothing else stops other sites from doing it.
  if (request.headers.get('origin') !== url.origin) return no(403, 'refused')
  if (!env.ROOMS) return no(503, 'off')
  const joining = !!code[1]
  if (joining && request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return no(426, 'upgrade', { Upgrade: 'websocket' })
  // Joining has its own count. It also stops anyone from trying codes until one works. The address is never stored here.
  const visitor = request.headers.get('cf-connecting-ip') ?? 'unknown'
  if (env.LIMIT && !(await env.LIMIT.limit({ key: joining ? `join:${visitor}` : visitor })).success) return joining ? turnAway('busy') : no(429, 'busy', { 'Retry-After': '60' })

  const rooms = env.ROOMS, room = (c: string) => rooms.get(rooms.idFromName(c) as never)
  if (joining) return room(code[1].toUpperCase()).fetch(request)
  const body = await read(request, 1024)
  if (body === null) return no(413, 'big')
  let site: Spot | null = null
  try { site = spotOf(JSON.parse(body)?.site) } catch { /* refused below */ }
  if (!site) return no(400, 'site')
  for (let i = 0; i < 5; i++) {
    const made = newCode(), r = await room(made).fetch(new Request(`https://room/${made}`, { method: 'POST', body: JSON.stringify(site) }))
    if (r.status === 201) return reply(201, { code: made })
    if (r.status !== 409) break
  }
  return no(503, 'busy')
}

/** Answers everything under /api/rooms. */
export async function rooms(request: Request, env: Env): Promise<Response> {
  try { return await answer(request, env) } catch (e) {
    // Over the free daily limits Cloudflare throws, and the same is true when it is down.
    console.error('rooms', e)
    return no(503, 'busy')
  }
}
