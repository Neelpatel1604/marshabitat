import { expect, it } from 'vitest'
import { newGame } from '../rules/start'
import type { GameItem, GameState } from '../types'
import { diff, patch, wire } from './patch'

const item = (id: string, more = {}): GameItem => ({ id, kind: 'solar', n: 1, lon: 1.123456789, lat: 2, heading: 0, built: 1, health: 1, dust: 0, ...more })
const over = (a: GameState, b: GameState) => { const p = diff(a, b); return p ? patch(a, JSON.parse(wire(p))) : a }
const start = { ...newGame('ABC234', 77, { lon: 1, lat: 2 }), items: [item('a'), item('b'), item('c')] }

it('rebuilds the new state from what changed', () => {
  const next = structuredClone(start)
  next.day = 3.5; next.items = [next.items[2], { ...next.items[0], off: true }, item('d')]; next.stock = { well: 1 }; next.stores.water = 12.345678
  expect(wire(over(start, next))).toBe(wire(next))
  // A key that goes away again goes away on the other side too.
  const later = structuredClone(next); delete later.items[1].off; later.stock = {}
  expect(wire(over(next, later))).toBe(wire(later))
})
it('sends nothing when nothing can be seen, and keeps what stays', () => {
  const next = structuredClone(start); next.items[0].dust = 0.00001
  expect(diff(start, next)).toBeNull()
  next.items[1].health = 0.5
  const p = diff(start, next)!
  expect(p).toEqual({ lists: { items: { set: [next.items[1]] } } })
  expect(patch(start, p).items[0]).toBe(start.items[0])
})
it('never tells the seed', () => { expect(wire(start)).not.toContain('77'); expect(wire(diff(start, { ...start, seed: 5 }))).toBe('{"whole":{"seed":0}}') })
