import { useEffect } from 'react'
import { useGame } from '../net/room'
import type { EventKind, GameState } from '../types'

export type SoundName = 'click' | 'placed' | 'done' | 'warn' | 'alarm' | 'landing' | 'won' | 'lost' | 'message'

/** One tone, or filtered noise when it has no wave. Seconds and Hz. */
interface Note { at: number; long: number; from: number; to?: number; loud: number; wave?: OscillatorType }
const tone = (at: number, from: number, long: number, loud: number, wave: OscillatorType = 'sine', to?: number): Note => ({ at, from, long, loud, wave, to })
const hiss = (at: number, from: number, to: number, long: number, loud: number): Note => ({ at, from, to, long, loud })

const SOUNDS: Record<SoundName, Note[]> = {
  click: [tone(0, 900, .04, .12, 'triangle', 600)],
  placed: [tone(0, 170, .18, .5, 'sine', 70), hiss(0, 900, 200, .14, .3)],
  done: [tone(0, 660, .16, .22), tone(.11, 990, .3, .22)],
  warn: [tone(0, 440, .18, .26, 'triangle'), tone(.22, 370, .3, .26, 'triangle')],
  alarm: [0, .5, 1].flatMap((t) => [tone(t, 720, .2, .22, 'triangle'), tone(t + .22, 540, .22, .22, 'triangle')]),
  landing: [hiss(0, 90, 420, 3.2, .9), hiss(2.6, 420, 60, 3, .9), tone(0, 38, 5.4, .5, 'sine', 30)],
  won: [523, 659, 784, 1047].map((f, i) => tone(i * .17, f, i === 3 ? 1.3 : .35, .26, 'triangle')),
  lost: [392, 330, 262, 196].map((f, i) => tone(i * .3, f, i === 3 ? 1.6 : .5, .26, 'triangle')),
  message: [tone(0, 740, .09, .2), tone(.09, 880, .16, .2)],
}
const length = (n: SoundName) => Math.max(...SOUNDS[n].map((x) => x.at + x.long))
/** The short ones may repeat sooner, but never twice for one tap. */
const GAP: Partial<Record<SoundName, number>> = { click: .06, placed: .12, done: .8, message: .5 }

const KEY = 'mars-sound', LOUD = .35
let off = (() => { try { return localStorage.getItem(KEY) === 'off' } catch { return false } })()
let ctx: AudioContext | null = null, out: GainNode, noise: AudioBuffer, breeze: GainNode | null = null
/** How hard the wind blows, 0 to 1, or null for none. */
let wind: number | null = null
const busy = new Map<SoundName, number>()

function open() {
  const c = new AudioContext()
  out = c.createGain(); out.gain.value = LOUD
  // Holds the loudest moments down when several sounds meet.
  const limit = c.createDynamicsCompressor()
  out.connect(limit); limit.connect(c.destination)
  noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return c
}

/** Browsers allow sound only after a tap or a key, so this runs on each of them. */
function wake() {
  if (off || document.hidden) return
  try {
    ctx ??= open()
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
    blow()
  } catch { /* No sound on this device. */ }
}

function sound(c: AudioContext, n: Note) {
  const t = c.currentTime + n.at, end = t + n.long, g = c.createGain()
  g.gain.setValueAtTime(.0001, t)
  g.gain.exponentialRampToValueAtTime(n.loud, t + Math.min(n.wave ? .012 : n.long * .3, n.long / 3))
  g.gain.exponentialRampToValueAtTime(.0001, end)
  g.connect(out)
  if (n.wave) {
    const o = c.createOscillator()
    o.type = n.wave
    o.frequency.setValueAtTime(n.from, t)
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, end)
    o.connect(g); o.start(t); o.stop(end)
    return
  }
  const s = c.createBufferSource(), f = c.createBiquadFilter()
  s.buffer = noise; s.loop = true; f.type = 'lowpass'
  f.frequency.setValueAtTime(n.from, t)
  if (n.to) f.frequency.exponentialRampToValueAtTime(n.to, end)
  s.connect(f); f.connect(g); s.start(t); s.stop(end)
}

/** Brings the wind to the wanted strength over a few seconds. */
function blow() {
  if (!ctx) return
  if (!breeze) {
    if (wind === null) return
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gust = ctx.createOscillator(), depth = ctx.createGain()
    breeze = ctx.createGain(); breeze.gain.value = 0
    s.buffer = noise; s.loop = true
    f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = .8
    gust.frequency.value = .09; depth.gain.value = 130
    gust.connect(depth); depth.connect(f.frequency)
    s.connect(f); f.connect(breeze); breeze.connect(out)
    s.start(); gust.start()
  }
  breeze.gain.setTargetAtTime(wind === null ? 0 : .03 + .3 * wind, ctx.currentTime, 1.5)
}
function setWind(v: number | null) { if (v !== wind) { wind = v; blow() } }

/** Plays a sound, unless sound is off, nobody has tapped yet, or the same sound is still playing. */
export function play(name: SoundName) {
  if (off || !ctx || ctx.state !== 'running') return
  const t = ctx.currentTime, until = (n: SoundName) => busy.get(n) ?? 0
  if (t < until(name) || (name === 'warn' && t < until('alarm'))) return
  busy.set(name, t + (GAP[name] ?? length(name)))
  try { for (const n of SOUNDS[name]) sound(ctx, n) } catch { /* No sound on this device. */ }
}

export const muted = () => off
export function setMuted(b: boolean) {
  off = b
  try { localStorage.setItem(KEY, b ? 'off' : 'on') } catch { /* private window */ }
  if (b) ctx?.suspend().catch(() => {})
  else wake()
}

const BAD: EventKind[] = ['leak', 'flare']
/** What to play when the state changes. The first state after joining is silent. */
export function soundsFor(was: GameState | null, now: GameState | null, you: string | null): SoundName[] {
  if (!was || !now || was === now || was.code !== now.code || was.seed !== now.seed) return []
  if (was.phase !== now.phase && (now.phase === 'won' || now.phase === 'lost')) return [now.phase]
  const all = new Set<SoundName>()
  const last = was.log.at(-1)?.id ?? 0, had = new Set([...was.items, ...was.links, ...was.events].map((x) => x.id)), fresh = (x: { id: string }) => !had.has(x.id)
  if (now.ships.some((x) => x.landed && !was.ships.find((y) => y.id === x.id)?.landed)) all.add('landing')
  // Objects that a ship brings appear when it lands, and nobody placed those.
  const placed = !all.has('landing') && [...now.items, ...now.links].some(fresh)
  if (placed) all.add('placed')
  for (const e of now.events.filter(fresh)) all.add(BAD.includes(e.kind) ? 'alarm' : 'warn')
  for (const l of now.log) if (l.id > last) {
    if (l.tone === 'good') all.add('done')
    else if (l.tone === 'warn') all.add('warn')
    else if (l.tone === 'bad') all.add('alarm')
    // Chat is an info line with a name on it. So is a note about what a player placed, which has its own sound.
    else if (l.by && l.by !== you && !placed) all.add('message')
  }
  if (all.has('alarm')) { all.delete('warn'); all.delete('done') }
  if (all.has('landing')) all.delete('done')
  return [...all]
}

/** Strength of the wind for a state: a soft one always, more in a storm. JSON turns an endless storm's end into null. */
export const windOf = (s: GameState | null) => (s?.phase === 'playing' ? Math.min(1, Math.max(0, ...s.events.filter((e) => e.kind === 'storm' && e.from <= s.day && ((e.until as number | null) === null || e.until > s.day)).map((e) => e.strength))) : null)

/** Plays the sounds of the game while it is on screen. */
export function useSounds() {
  useEffect(() => {
    const tap = (e: Event) => { if (useGame.getState().state && (e.target as Element | null)?.closest?.('button, a, summary')) play('click') }
    const seen = () => { if (document.hidden) ctx?.suspend().catch(() => {}); else if (ctx) wake() }
    document.addEventListener('pointerup', wake, true)
    document.addEventListener('keydown', wake, true)
    document.addEventListener('click', tap, true)
    document.addEventListener('visibilitychange', seen)
    setWind(windOf(useGame.getState().state))
    const stop = useGame.subscribe((now, was) => {
      if (now.state === was.state) return
      setWind(windOf(now.state))
      for (const n of soundsFor(was.state, now.state, now.you)) play(n)
    })
    return () => {
      stop(); setWind(null)
      document.removeEventListener('pointerup', wake, true)
      document.removeEventListener('keydown', wake, true)
      document.removeEventListener('click', tap, true)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [])
}
