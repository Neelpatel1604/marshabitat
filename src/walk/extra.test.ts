import { expect, test } from 'vitest'
import { chance } from './extra'

test('made-up rocks keep their place and are spread evenly', () => {
  expect(chance(12, -7, 3)).toBe(chance(12, -7, 3))
  const all = Array.from({ length: 10000 }, (_, i) => chance((i % 100) - 50, Math.floor(i / 100) - 50, 0))
  expect(all.every((c) => c >= 0 && c <= 1)).toBe(true)
  expect(all.reduce((a, b) => a + b) / all.length).toBeCloseTo(0.5, 1)
  for (let k = 0; k < 10; k++) expect(Math.abs(all.filter((c) => c >= k / 10 && c < (k + 1) / 10).length - 1000)).toBeLessThan(150)
})
