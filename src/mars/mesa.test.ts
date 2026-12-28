import { expect, test, vi } from 'vitest'
import { SIDE } from './heights'
import { mesaHeights, unpack } from './mesa'

test('a piece is put back together from its byte differences', () => {
  const side = 4, want = Float32Array.from({ length: 16 }, (_, i) => -2500.25 + i * 13.5), bytes = new Uint8Array(want.buffer), raw = new Uint8Array(64)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) for (let b = 0; b < 4; b++) raw[y * 16 + b * side + x] = bytes[y * 16 + x * 4 + 3 - b]
    for (let i = 15; i > 0; i--) raw[y * 16 + i] = (raw[y * 16 + i] - raw[y * 16 + i - 1]) & 255
  }
  expect([...unpack(raw, side)]).toEqual([...want])
})

test('without an answer the older heights are used, but never above their own detail', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('offline') })
  const old = new Float32Array(SIDE * SIDE).fill(5), r = mesaHeights({ minLevel: 7, maxLevel: 10, get: async () => old })
  expect(await r.get({ z: 8, x: 3, y: 60 })).toBe(old)
  expect(await r.get({ z: 10, x: 30, y: 400 })).toBe(old)
  expect(await r.get({ z: 12, x: 30, y: 1600 })).toBe(null)
  vi.unstubAllGlobals()
})
