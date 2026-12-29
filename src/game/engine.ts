import type { Spot } from '../plan/links'
import { crew } from './rules/crew'
import { economy, flowOf } from './rules/economy'
import { events } from './rules/events'
import { addLog, randomFrom } from './rules/kit'
import { begin, shipping } from './rules/shipping'
import { newGame } from './rules/start'
import { work } from './rules/work'
import { JOBS, LAST_DAY, MAX_PLAYERS, SPEEDS, type Command, type GameState, type Handler, type Handlers, type Rule } from './types'

export { flowOf, newGame }
export const makeGame = (code: string, seed: number, site: Spot) => newGame(code, seed, site)

const clean = (name: unknown) => (typeof name === 'string' ? name.replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 20) : '')

const room: Handlers = {
  leave: (s, _c, { player }) => { s.players = s.players.filter((p) => p.id !== player.id); if (s.host === player.id) s.host = s.players[0]?.id ?? '' },
  rename: (s, c, { player }) => { const n = clean(c.name); if (!n) return 'Type a name first.'; s.players.find((p) => p.id === player.id)!.name = n },
  job: (s, c, { player }) => { if (c.job !== null && !JOBS.includes(c.job)) return 'There is no such job.'; s.players.find((p) => p.id === player.id)!.job = c.job },
  ready: (s, c, { player }) => { s.players.find((p) => p.id === player.id)!.ready = !!c.ready },
  start: (s, _c, { player, log }) => {
    if (s.phase !== 'lobby') return 'The game has already started.'
    if (s.host !== player.id) return 'Only the person who made the room can start.'
    s.phase = 'playing'; s.speed = 1; begin(s); log('info', 'The first Starship is coming in to land.')
  },
  speed: (s, c) => { if (!SPEEDS.includes(c.speed)) return 'There is no such speed.'; s.speed = c.speed },
  chat: (_s, c, { player, log }) => { const t = typeof c.text === 'string' ? c.text.trim().slice(0, 200) : ''; if (!t) return 'Type something first.'; log('info', t, player.id) },
}
const RULES: Rule[] = [economy, shipping, work, events, crew]
const COMMANDS: Handlers = Object.assign({}, ...RULES.map((r) => r.commands ?? {}), room)
/** Allowed before the game starts. The rest only work while it runs. */
const EARLY = new Set(['leave', 'rename', 'job', 'ready', 'start', 'chat'])

/** Adds a player, or brings one back. */
export function join(old: GameState, id: string, name: string): { state: GameState; why?: string } {
  const s = structuredClone(old), known = s.players.find((p) => p.id === id)
  if (known) { known.online = true; return { state: s } }
  if (s.players.length >= MAX_PLAYERS) return { state: old, why: 'This room is full.' }
  const seat = [0, 1, 2, 3].find((n) => !s.players.some((p) => p.seat === n)) ?? 0
  s.players.push({ id, name: clean(name) || `Player ${seat + 1}`, job: null, seat, ready: false, online: true })
  s.host ||= id
  addLog(s, 'info', `${s.players.at(-1)!.name} joined.`)
  return { state: s }
}

/** Does what a player asks, or says why not. The old state is never changed. */
export function apply(old: GameState, id: string, c: Command): { state: GameState; why?: string } {
  const player = old.players.find((p) => p.id === id)
  if (!player) return { state: old, why: 'You are not in this room.' }
  const f = Object.hasOwn(COMMANDS, c?.type) ? (COMMANDS[c.type] as Handler<typeof c.type> | undefined) : undefined
  if (!f) return { state: old, why: 'That can’t be done.' }
  if (old.phase !== 'playing' && !EARLY.has(c.type)) return { state: old, why: old.phase === 'lobby' ? 'The game hasn’t started yet.' : 'The game is over.' }
  const s = structuredClone(old)
  try {
    const why = f(s, c as never, { player, log: (tone, text, by) => addLog(s, tone, text, by) })
    return why ? { state: old, why } : { state: s }
  } catch { return { state: old, why: 'That can’t be done.' } }
}

/** Lets time pass, in steps of at most a day so that nothing is skipped. */
export function tick(old: GameState, days: number): GameState {
  if (old.phase !== 'playing' || !(days > 0)) return old
  const s = structuredClone(old)
  for (let left = Math.min(days, 30); left > 1e-9 && s.phase === 'playing';) {
    const d = Math.min(1, left)
    left -= d
    const random = randomFrom(s.seed ^ Math.imul(Math.round(s.day * 1000), 0x9e3779b1))
    s.day = Math.min(LAST_DAY, s.day + d)
    const t = { days: d, random, flow: flowOf(s), log: (tone: 'info' | 'good' | 'warn' | 'bad', text: string, by?: string) => addLog(s, tone, text, by) }
    for (const r of RULES) r.step?.(s, t)
  }
  return s
}
