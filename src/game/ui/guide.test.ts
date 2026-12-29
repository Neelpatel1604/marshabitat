import { describe, expect, it, vi } from 'vitest'
import { newGame } from '../rules/start'
import type { GameItem, GameState } from '../types'
import { currentStep, guideSteps } from './Guide'

vi.mock('../net/room', () => ({ useGame: () => null }))
vi.mock('../engine', () => ({ flowOf: () => ({}) }))
vi.mock('../rules/crew', () => ({ goalsOf: () => [] }))

const item = (kind: GameItem['kind'], built = 0): GameItem => ({ id: kind, kind, n: 1, lon: 0, lat: 0, heading: 0, built, health: 1 })
const game = (v: Partial<GameState> = {}): GameState => ({ ...newGame('ABCDEF', 1, { lon: 0, lat: 0 }), phase: 'playing', stock: { reactor: 1, well: 1, habitat: 1 }, ...v })
const at = (s: GameState, ticked: string[] = []) => currentStep(guideSteps(s, ticked))?.id
const cable = (from: string | null, to: string | null) => ({ id: 'c', kind: 'cable' as const, n: 1, from, to, pts: [], built: 0 })

describe('guide', () => {
  it('leads through the steps as the state changes', () => {
    const s = game()
    expect(at(s)).toBe('stock')
    expect(at(s, ['stock'])).toBe('reactor')
    s.items.push(item('reactor')); expect(at(s)).toBe('well')
    s.items.push(item('well')); expect(at(s)).toBe('cable')
    s.links.push(cable('well', 'reactor')); expect(at(s)).toBe('build')
    s.items[0].built = 1; expect(at(s)).toBe('habitat')
    s.items.push(item('habitat')); expect(at(s)).toBe('cargo')
    s.order.kinds.solar = 1; expect(at(s)).toBe('people')
    s.order.crew = 4; expect(at(s)).toBe('people')
    const green = [{ id: 'a', text: '', ok: true, part: 1 }]
    expect(currentStep(guideSteps(s, [], green))).toBeNull()
    s.crew.there = 4; expect(at(s)).toBeUndefined()
  })
  it('skips what isn’t unpacked yet, and comes back to it', () => {
    const s = game({ stock: { reactor: 1, well: 1 }, items: [item('reactor', 1), item('well', 1)], links: [cable('reactor', 'well')] })
    expect(at(s)).toBe('cargo')
    s.stock.habitat = 1; expect(at(s)).toBe('habitat')
  })
  it('counts only a cable that joins the reactor at one end and something at the other', () => {
    const s = game({ items: [item('reactor'), item('well')], links: [cable('reactor', null)] })
    expect(at(s)).toBe('cable')
  })
  it('keeps ticked steps done after something is removed', () => expect(at(game(), ['stock', 'reactor', 'well'])).not.toBe('reactor'))
  it('counts the goals before people fly', () => {
    const text = (ok: boolean) => guideSteps(game(), [], [{ id: 'a', text: '', ok: true, part: 1 }, { id: 'b', text: '', ok, part: 0 }]).at(-1)!.text
    expect(text(false)).toContain('1 of 2')
    expect(text(true)).toContain('All goals are green')
  })
})
