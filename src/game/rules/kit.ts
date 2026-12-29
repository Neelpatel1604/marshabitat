import type { GameState, LogLine } from '../types'

/** A new id that is the same on every machine. */
export const nextId = (s: GameState, kind: string) => `${kind}-${++s.made}`
/** Random numbers that repeat for the same seed. */
export function randomFrom(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export function addLog(s: GameState, tone: LogLine['tone'], text: string, by?: string) {
  s.log.push({ id: ++s.made, day: s.day, tone, text, ...(by && { by }) })
  if (s.log.length > 60) s.log.splice(0, s.log.length - 60)
}
/** Works at all: finished, not broken and not switched off. */
export const running = (p: { built: number; health: number; off?: boolean }) => p.built >= 1 && p.health > 0 && !p.off
