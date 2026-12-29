import { CATALOG } from '../../plan/catalog'
import { metresApart } from '../../plan/checks'
import type { Spot } from '../../plan/links'
import { DOOR, type Posed } from '../../plan/play'
import type { GameState } from '../types'

/** Further than this in one message, in metres, a unit changes place at once instead of racing across the map. */
export const FAR = 5000
/** A Starship comes down from this high, in metres, in this many milliseconds. Then its lift comes down too. */
const HIGH = 900
export const FALL = 6000
const LOWER = 2500, STAGGER = 700
/** Milliseconds: how long a way or a turn is spread over at least and at most. */
const LEAST = 150, MOST = 3000, TURN = 450
/** Metres a second on the screen, at most, until MOST is reached. */
const FAST = 250

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const turn = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
const soft = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x) }
/** The short way round, also across the date line. */
const between = (a: Spot, b: Spot, t: number): Spot => ({ lon: turn(a.lon + turn(b.lon - a.lon) * t), lat: mix(a.lat, b.lat, t) })
/** The direction from one spot to another, in degrees from north. */
export const bearing = (a: Spot, b: Spot) => (Math.atan2(turn(b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI

interface Way { from: Spot; to: Spot; since: number; ms: number; /** Heading before and after the turn. */ a: number; b: number; turned: number }
interface Growth { from: number; to: number; since: number; ms: number }
export interface Where extends Spot { heading: number; moving: boolean }

const along = (w: Way, now: number): Where => {
  const k = clamp((now - w.since) / w.ms)
  return { ...(k >= 1 ? w.to : between(w.from, w.to, k)), heading: w.a + turn(w.b - w.a) * soft((now - w.turned) / TURN), moving: k < 1 }
}
const grown = (g: Growth, now: number) => mix(g.from, g.to, clamp((now - g.since) / g.ms))

/**
 * Remembers where everything was drawn, so that it moves smoothly from there to where the newest state says.
 * It always goes towards the last known place and stops there, so it can be a little late but never too far.
 */
export class Glide {
  /** For people who asked their computer for less motion: everything changes at once. */
  still = false
  private state: GameState | null = null
  private when = 0
  /** Usual time between two messages, in milliseconds. */
  private gap = 500
  private ways = new Map<string, Way>()
  private built = new Map<string, Growth>()
  private ships = new Set<string>()
  /** When each Starship began to come down, by its item. */
  private falls = new Map<string, number>()
  /** What came with a Starship stays out of sight until this moment. */
  private aboard = new Map<string, number>()

  private clear() { this.state = null; this.gap = 500; for (const m of [this.ways, this.built, this.ships, this.falls, this.aboard]) m.clear() }

  /** Takes in a state. The same one again changes nothing. */
  take(s: GameState, now: number) {
    if (s === this.state) return
    if (this.state && (s.code !== this.state.code || s.seed !== this.state.seed || s.day < this.state.day - 1e-6)) this.clear()
    const old = this.state, pause = now - this.when
    // Only time that passes in the game tells how often messages come. A chat line in between doesn't.
    if (old && s.day > old.day) { if (pause < 3000) this.gap = mix(this.gap, Math.max(50, pause), 0.3); this.when = now }
    else if (!old) this.when = now
    const usual = Math.min(MOST, Math.max(LEAST, this.gap * 1.15))
    // After a long break there is nothing to show of what happened meanwhile.
    const jump = this.still || !old || pause > 15000

    const units = new Set(s.units.map((u) => u.id))
    for (const id of this.ways.keys()) if (!units.has(id)) this.ways.delete(id)
    for (const u of s.units) {
      const to = { lon: u.lon, lat: u.lat }, w = this.ways.get(u.id)
      if (!w || jump || metresApart(along(w, now), to) > FAR) { this.ways.set(u.id, { from: to, to, since: now - 1, ms: 1, a: u.heading, b: u.heading, turned: 0 }); continue }
      const at = along(w, now), left = metresApart(at, to), same = metresApart(w.to, to) < 0.01
      if (same) {
        // Standing still, it looks where the state says.
        if (!at.moving && Math.abs(turn(u.heading - w.b)) > 0.5) Object.assign(w, { a: at.heading, b: u.heading, turned: now })
        continue
      }
      const b = left > 0.5 ? bearing(at, to) : u.heading, straight = Math.abs(turn(b - w.b)) < 0.5
      this.ways.set(u.id, { from: { lon: at.lon, lat: at.lat }, to, since: now, ms: Math.min(MOST, Math.max(usual, (left / FAST) * 1000)), a: straight ? w.a : at.heading, b: straight ? w.b : b, turned: straight ? w.turned : now })
    }

    const items = new Set(s.items.map((p) => p.id))
    for (const m of [this.built, this.falls, this.aboard]) for (const id of m.keys()) if (!items.has(id)) m.delete(id)
    const fresh = s.items.filter((p) => !this.built.has(p.id))
    for (const p of s.items) {
      const g = this.built.get(p.id), to = clamp(p.built)
      if (g?.to === to) continue
      const from = g ? grown(g, now) : to
      this.built.set(p.id, { from: jump || to < from ? to : from, to, since: now, ms: usual })
    }

    let n = 0
    for (const { id, landed, item, lands } of s.ships) {
      if (!landed || !item || !items.has(item) || this.ships.has(id)) continue
      this.ships.add(id)
      // Somebody who comes in later doesn't see old landings again.
      if (this.still || (old ? pause > 15000 : s.day - lands > 1)) continue
      this.falls.set(item, now + n++ * STAGGER)
    }
    if (n) for (const p of fresh) if (CATALOG[p.kind].mobile) this.aboard.set(p.id, now + (n - 1) * STAGGER + FALL)
    this.state = s
  }

  /** Where a unit is drawn, or null for something that never moves. */
  at(id: string, now: number): Where | null { const w = this.ways.get(id); return w ? along(w, now) : null }
  /** How far something is built, from 0 to 1. */
  part(id: string, now: number) { const g = this.built.get(id); return g ? grown(g, now) : 1 }
  /** Metres above the ground, and how high the lift hangs, for a Starship that is landing. */
  fall(id: string, now: number): { lift: number; up: number } | null {
    const since = this.falls.get(id)
    if (since === undefined) return null
    const t = now - since
    if (t >= FALL + LOWER) { this.falls.delete(id); return null }
    return { lift: HIGH * (1 - clamp(t / FALL)) ** 2.4, up: DOOR * (1 - soft((t - FALL) / LOWER)) }
  }
  /** Still inside a Starship that is coming down. */
  inside(id: string, now: number) { const t = this.aboard.get(id); if (t === undefined) return false; if (now < t) return true; this.aboard.delete(id); return false }
  /** Whether anything still moves, so that another picture is needed. */
  busy(now: number) {
    for (const w of this.ways.values()) if (now < w.since + w.ms || (now < w.turned + TURN && w.a !== w.b)) return true
    for (const g of this.built.values()) if (g.from !== g.to && now < g.since + g.ms) return true
    for (const t of this.falls.values()) if (now < t + FALL + LOWER) return true
    return false
  }
}

/** Every object as it should be drawn at this moment, for PlanView. Call previous.take(state, now) first: this only looks. */
export function posedItems(state: GameState, previous: Glide, now: number): Posed[] {
  const loads = new Set(state.units.filter((u) => u.kind === 'truck' && u.task && (u.state === 'moving' || u.state === 'working') && state.tasks.some((t) => t.id === u.task && t.kind === 'unload')).map((u) => u.id))
  const out: Posed[] = []
  for (const p of state.items) {
    if (previous.inside(p.id, now)) continue
    const at = previous.at(p.id, now), part = previous.part(p.id, now), fall = p.kind === 'starship' ? previous.fall(p.id, now) : null
    out.push({
      ...p, ...(at && { lon: at.lon, lat: at.lat, heading: at.heading }),
      // Something just placed already shows a little, so that people see where it will be.
      ...(part < 1 && { grow: Math.max(0.03, part) }), ...fall, ...(loads.has(p.id) && { load: true }),
    })
  }
  return out
}
