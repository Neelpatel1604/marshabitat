// Keeps the browser's copy of the game: from the server when friends play, or from the engine here when somebody plays alone.
// Everything outside comes in through Wires, so that tests can bring their own socket, engine and clock.
import { create } from 'zustand'
import type { Spot } from '../../plan/links'
import { DAYS_PER_SECOND, type Command, type GameState, type ToClient, type ToServer } from '../types'
import { roomFrom } from './link'
import { patch } from './patch'

export interface Socket { send(text: string): void; close(): void; onopen: (() => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: (() => void) | null }
export interface Engine {
  makeGame(code: string, seed: number, site: Spot): GameState
  join(s: GameState, id: string, name: string): { state: GameState; why?: string }
  apply(s: GameState, id: string, c: Command): { state: GameState; why?: string }
  tick(s: GameState, days: number): GameState
}
export interface Wires {
  engine: Engine
  /** Opens a socket to a path such as /api/rooms/CODE. */
  open(path: string): Socket
  fetch(path: string, init: RequestInit): Promise<Response>
  /** Milliseconds that never jump back. */
  now(): number
  /** 0 to 1, for the pauses. */
  random(): number
  /** A long text that nobody can guess. */
  secret(): string
  store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  hidden(): boolean
  /** Tells when the tab is shown or hidden, is about to close, or gets its internet back. Gives back the way to stop. */
  watch(f: () => void): () => void
}

export interface Game {
  state: GameState | null
  /** The player's own id. */
  you: string | null
  /** lost: the connection dropped and is being made again. */
  status: 'off' | 'joining' | 'live' | 'lost'
  alone: boolean
  /** Where the others point. */
  points: Record<string, Spot>
  error: string | null
  clearError: () => void
}

const ALONE = 'mars-game-alone', ME = 'me'
const STEP = 500, SAVE = 5000, PING = 10_000, POINT = 125, TRIES = 4, WAIT = 15_000
const OFF = { state: null, you: null, status: 'off', alone: false, points: {} } as const
const BYE: Record<Extract<ToClient, { t: 'bye' }>['why'], string> = {
  full: 'This room is full. Four people can play together.',
  gone: 'This room is no longer there. Make a new one and send the link.',
  busy: 'That was too much at once. Close other tabs with this game, wait a minute, then join again.',
  old: 'This room is from an older version of the game. Make a new one and send the link.',
}
const NOT_HERE = 'Playing together isn’t available right now. You can still play alone.'
const NO_ROOM = 'Couldn’t make a room. Check your internet, then try again.'

export function makeClient(w: Wires) {
  const useGame = create<Game>()((set) => ({ ...OFF, error: null, clearError: () => set({ error: null }) }))
  const set = useGame.setState, get = useGame.getState
  /** Used when the browser doesn't let us store anything. */
  const kept = new Map<string, string>()
  const read = (k: string) => { try { return w.store.getItem(k) ?? kept.get(k) ?? null } catch { return kept.get(k) ?? null } }
  const write = (k: string, v: string) => { kept.set(k, v); try { w.store.setItem(k, v) } catch { /* private window */ } }
  const forget = (k: string) => { kept.delete(k); try { w.store.removeItem(k) } catch { /* private window */ } }

  /** What runs now, alone or online. Nothing left over from an earlier game may touch the store. */
  let now: { code?: string; send(c: Command): void; point?(at: Spot | null): void; stop(leave: boolean): void } | null = null
  let making = 0
  const stop = (leave: boolean) => { making++; const was = now; now = null; was?.stop(leave) }
  const quit = (error: string | null, leave = false) => { stop(leave); set({ ...OFF, error }) }

  function online(code: string, name: string) {
    const slot = `mars-room-${code}`, key = read(slot) ?? w.secret()
    write(slot, key)
    let ws: Socket | null = null, live = false, been = false, tries = 0, n = 0, asked = false
    let again: ReturnType<typeof setTimeout> | undefined, beat: ReturnType<typeof setInterval> | undefined, pointing: ReturnType<typeof setTimeout> | undefined
    let next: { at: Spot | null } | null = null
    const tell = (m: ToServer) => { try { ws?.send(JSON.stringify(m)) } catch { /* closing: onclose follows */ } }
    const shut = () => {
      clearTimeout(again); clearInterval(beat); clearTimeout(pointing)
      again = beat = pointing = undefined; next = null; live = false
      const old = ws
      ws = null
      if (old) { old.onopen = old.onmessage = old.onclose = null; try { old.close() } catch { /* closed already */ } }
    }
    const drop = () => {
      shut()
      tries++
      if (!been && tries >= TRIES) { quit('Couldn’t reach this room. Check the link and your internet, then try again.'); return }
      set({ status: been ? 'lost' : 'joining', points: {} })
      again = setTimeout(connect, Math.min(WAIT, 500 * 2 ** (tries - 1)) * (0.75 + w.random() / 2))
    }
    const connect = () => {
      shut()
      let s: Socket
      try { s = w.open(`/api/rooms/${code}`) } catch { drop(); return }
      ws = s; asked = false
      s.onopen = () => tell({ t: 'hello', key, name })
      s.onclose = drop
      s.onmessage = (e) => { asked = false; let m: ToClient; try { m = JSON.parse(String(e.data)) } catch { return } if (m) hear(m) }
      // Counts from a ping that really went out, as a hidden tab runs its timers late.
      beat = setInterval(() => { if (asked || !live) { drop(); return } asked = true; tell({ t: 'ping', at: w.now() }) }, PING)
    }
    const hear = (m: ToClient) => {
      if (m.t === 'welcome') { live = been = true; tries = 0; set({ state: m.state, you: m.you, status: 'live', points: {}, error: null }) }
      else if (m.t === 'state' || m.t === 'part') {
        const had = get().state
        if (m.t === 'part' && !had) return
        const state = m.t === 'part' ? patch(had!, m.part) : m.state, on = new Set(state.players.filter((p) => p.online).map((p) => p.id)), old = get().points
        set({ state, ...(Object.keys(old).some((id) => !on.has(id)) && { points: Object.fromEntries(Object.entries(old).filter(([id]) => on.has(id))) }) })
      } else if (m.t === 'no') set({ error: m.why })
      else if (m.t === 'point') {
        if (m.who === get().you) return
        const points = { ...get().points }
        if (m.at) points[m.who] = m.at; else delete points[m.who]
        set({ points })
      } else if (m.t === 'bye') {
        // Coming back too often is no reason to lose the game: wait longer instead.
        if (m.why === 'busy' && been && !live) { drop(); return }
        if (m.why === 'gone') forget(slot); quit(BYE[m.why] ?? 'The room closed.')
      }
    }
    // Back in the tab, or back on the internet: don't sit out the rest of the pause.
    const off = w.watch(() => { if (again && !w.hidden()) connect() })
    const flush = () => {
      pointing = undefined
      if (!next) return
      tell({ t: 'point', at: next.at }); next = null
      pointing = setTimeout(flush, POINT)
    }
    now = {
      code,
      send(c) { if (!live) { set({ error: 'You’re not connected right now. Try again in a moment.' }); return } tell({ t: 'do', n: ++n, c }) },
      point(at) { if (!live) return; next = { at }; if (!pointing) flush() },
      stop(leave) { off(); if (leave && live) { tell({ t: 'do', n: ++n, c: { type: 'leave' } }); forget(slot) } shut() },
    }
    set({ ...OFF, status: 'joining', error: null })
    connect()
  }

  /** The game that was going on when the page closed. */
  function saved(): GameState | null {
    try {
      const s = JSON.parse(read(ALONE) ?? 'null') as GameState | null
      return s?.version === 1 && s.phase === 'playing' && Number.isFinite(s.day) && [s.items, s.links, s.ships, s.tasks, s.units, s.events, s.log].every(Array.isArray) && s.players?.some((p) => p.id === ME) ? s : null
    } catch { return null }
  }

  function playAlone(name: string, site: Spot) {
    stop(false)
    const old = saved()
    let s = w.engine.join(old ?? w.engine.makeGame('ALONE', Math.floor(w.random() * 2 ** 31), site), ME, name).state
    if (old && name.trim()) s = w.engine.apply(s, ME, { type: 'rename', name }).state
    let last = w.now(), wrote = last
    const save = () => { wrote = w.now(); if (s.phase === 'playing') write(ALONE, JSON.stringify(s)); else forget(ALONE) }
    const show = (to: GameState) => { if (to !== s) { s = to; set({ state: s }) } }
    const pass = () => {
      const t = w.now(), sec = Math.min(2, (t - last) / 1000) // A computer that slept must not skip days.
      last = t
      if (!w.hidden()) show(w.engine.tick(s, sec * DAYS_PER_SECOND * s.speed))
    }
    const timer = setInterval(() => { const { phase } = s; pass(); if (s.phase !== phase || (s.phase === 'playing' && w.now() - wrote >= SAVE)) save() }, STEP)
    const off = w.watch(() => { last = w.now(); save() })
    now = {
      send(c) { pass(); const r = w.engine.apply(s, ME, c); show(r.state); if (r.why) set({ error: r.why }); else save() },
      stop(leave) { clearInterval(timer); off(); if (leave) forget(ALONE); else save() },
    }
    set({ state: s, you: ME, status: 'live', alone: true, points: {}, error: null })
  }

  function joinRoom(text: string, name: string) {
    const code = roomFrom(text)
    if (!code) { quit('That code doesn’t look right. It has 6 letters and numbers.'); return }
    if (now?.code !== code) { stop(false); online(code, name) }
  }

  async function createRoom(name: string, site: Spot): Promise<string> {
    stop(false)
    const mine = making
    set({ ...OFF, status: 'joining', error: null })
    let code: string | null = null, why = NO_ROOM
    try {
      const r = await w.fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site }), signal: AbortSignal.timeout(15_000) })
      const got = (await r.json().catch(() => null)) as { code?: unknown; error?: unknown } | null
      if (r.ok && typeof got?.code === 'string') code = roomFrom(got.code)
      else if (r.status === 429) why = 'Too many rooms were made just now. Wait a minute, then try again.'
      // A site without the server part answers with its own page, or with nothing.
      else if (r.status < 500 || got?.error === 'off') why = NOT_HERE
      else why = 'Couldn’t make a room just now. Try again in a minute.'
    } catch { /* no internet */ }
    if (mine !== making) throw new Error('You left before the room was ready.')
    if (!code) { quit(why); throw new Error(why) }
    online(code, name)
    return code
  }

  return {
    useGame, createRoom, joinRoom, playAlone,
    /** Asks for something. When the answer is no, the reason is in error. */
    send(c: Command) { if (!now) return; if (c.type === 'leave') { quit(null, true); return } if (get().error) set({ error: null }); now.send(c) },
    /** Shows the others where you point, at most 8 times a second. The last place always arrives. */
    point(at: Spot | null) { now?.point?.(at) },
    /** Gives up the seat, or ends the game when alone. Closing the page doesn't. */
    leaveRoom() { quit(null, true) },
  }
}
