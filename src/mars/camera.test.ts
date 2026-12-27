import { beforeEach, expect, it, vi } from 'vitest'
import { OrbitView } from './camera'

type Fn = (e: unknown) => void
/** A stand-in for the map, which sends made-up pointer events. */
function setup() {
  const on = new Map<string, Fn[]>(), add = (k: string, f: Fn) => on.set(k, [...(on.get(k) ?? []), f]), caught = new Set<number>()
  const el: Record<string, unknown> = {
    clientWidth: 1360, clientHeight: 760, addEventListener: add, removeEventListener: () => {}, closest: () => el,
    getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture: (id: number) => caught.add(id), hasPointerCapture: (id: number) => caught.has(id),
  }
  const o = new OrbitView()
  o.ground = () => 0
  o.minRange = () => 40
  o.view = { lon: 10, lat: 20, range: 600, heading: 0, tilt: 55 }
  o.attach(el as unknown as HTMLElement, 48)
  o.update(0); o.update(16)
  const send = (type: string, x: number, y: number, more = {}) => on.get(type)?.forEach((f) => f({ type, target: el, clientX: x, clientY: y, pointerId: 1, button: 0, preventDefault() {}, ...more }))
  const tap = (x: number, y: number) => { send('pointerdown', x, y); send('pointerup', x, y); send('click', x, y) }
  return { o, send, tap }
}
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: true })) })

it('turns around the middle of the view, without zooming or sliding', () => {
  for (const y of [120, 380, 700]) for (const way of [-1, 1]) {
    const { o, send } = setup(), was = { ...o.view }
    send('pointerdown', 900, y, { button: 2 })
    for (let i = 1; i <= 20; i++) { send('pointermove', 900 + i * 3, y + way * i * 3, { button: -1 }); o.update(16 + i * 16) }
    send('pointerup', 960, y + way * 60, { button: 2 })
    expect(o.view.range).toBe(was.range)
    expect([o.view.lon, o.view.lat]).toEqual([was.lon, was.lat])
    expect(o.view.tilt).toBeCloseTo(55 - way * 18); expect(o.view.heading).toBeCloseTo(18)
  }
})

it('carries an object instead of moving the ground', () => {
  const { o, send, tap } = setup(), was = { ...o.view }, moves: number[][] = [], drops: boolean[] = []
  let taps = 0
  o.onHold = () => true; o.onCarry = (x, y) => moves.push([x, y]); o.onDrop = (ok) => drops.push(ok); o.onTap = () => taps++
  tap(500, 400)
  expect([taps, moves.length, drops.length]).toEqual([1, 0, 0])
  send('pointerdown', 500, 400); send('pointermove', 504, 400); expect(moves).toEqual([])
  send('pointermove', 520, 410); send('pointermove', 540, 410); send('pointerup', 540, 410); send('click', 540, 410)
  expect(moves).toEqual([[520, 410], [540, 410]]); expect(drops).toEqual([true]); expect(taps).toBe(1); expect(o.view).toEqual(was)
  send('pointerdown', 500, 400); send('pointermove', 540, 400); send('pointercancel', 540, 400); expect(drops).toEqual([true, false])
  send('pointerdown', 500, 400); send('pointermove', 540, 400); send('pointerdown', 700, 400, { pointerId: 2 }); expect(drops).toEqual([true, false, false])
})

it('does not ask to carry while turning, and pans when nothing is held', () => {
  const { o, send } = setup(), hold = vi.fn(() => false), was = { ...o.view }
  o.onHold = hold
  send('pointerdown', 500, 400, { button: 2 }); send('pointerup', 500, 400, { button: 2 }); expect(hold).not.toHaveBeenCalled()
  send('pointerdown', 500, 400); send('pointermove', 560, 400); send('pointerup', 560, 400)
  expect(hold).toHaveBeenCalledTimes(1); expect(o.view.lon).not.toBe(was.lon)
})

it('notices a double press, but not two far apart or after a drag', () => {
  const { o, send, tap } = setup(), double = vi.fn()
  o.onDouble = double
  tap(300, 300); tap(500, 300); expect(double).not.toHaveBeenCalled()
  tap(502, 301); expect(double).toHaveBeenCalledTimes(1)
  tap(502, 301); expect(double).toHaveBeenCalledTimes(1)
  send('pointerdown', 502, 301); send('pointermove', 530, 301); send('pointermove', 502, 301); send('pointerup', 502, 301); send('click', 502, 301)
  expect(double).toHaveBeenCalledTimes(1)
})
