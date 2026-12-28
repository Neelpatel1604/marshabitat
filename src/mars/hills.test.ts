import { expect, test } from 'vitest'
import type { Vec3 } from './geo'
import { grid, lightAt } from './hills'

/** A wall 100 m high, 500 m east of the middle. */
const wall = (x: number) => (x > 500 ? 100 : 0)
const sun = (up: number, east = 1): Vec3 => [east * Math.cos((up * Math.PI) / 180), 0, Math.sin((up * Math.PI) / 180)]
const lit = (x: number, up: number, east = 1) => lightAt((a) => wall(a), x, 0, wall(x) + 0.25, sun(up, east), 5, 9000, 100)

test('a hill throws a shadow as long as its height and the sun say', () => {
  // 100 m high with the sun 10 degrees up: about 567 m long.
  expect(lit(0, 10)).toBe(0)
  expect(lit(-300, 10)).toBe(1)
  expect(lit(0, 34)).toBe(1)
  expect(lit(400, 34)).toBe(0)
  expect(lit(0, 10, -1)).toBe(1)
  expect(lit(600, 10)).toBe(1)
})

test('level ground never shades itself, not even in a low sun', () => { expect(lightAt(() => 0, 0, 0, 0.25, sun(2), 5, 9000, 0)).toBeGreaterThan(0.99) })

test('heights are read between cells, and are unknown outside', () => {
  const h = grid(Float32Array.from({ length: 16 }, (_, i) => i % 4), 4, 10)
  expect(h(0, 0)).toBeCloseTo(1.5); expect(h(5, 0)).toBeCloseTo(2); expect(h(40, 0)).toBeNull()
})
