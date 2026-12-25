import { expect, test } from 'vitest'
import { reading, square, words } from './ice'

test('finds the right square anywhere on the map', () => {
  expect(square(-180, 60)).toEqual({ c: 0, r: 0 })
  expect(square(180, 59.99)).toEqual({ c: 0, r: 0 })
  expect(square(192.048, 39.858)).toEqual(square(-167.952, 39.858))
  expect(square(-167.952, 39.858)).toEqual({ c: 240, r: 402 })
  expect(square(0, 61)).toBe(null)
  expect(square(0, -60.1)).toBe(null)
})
test('reads values, and keeps no data apart from no signs', () => {
  expect(reading(0)).toBe(null)
  expect(reading(1)).toBe(-1)
  expect(reading(101)).toBe(0)
  expect(reading(201)).toBe(1)
  expect(words(null)).toBe('No data')
  expect(words(0)).toBe('No clear signs either way')
  expect(words(0.45)).toBe('Signs of ice')
  expect(words(-0.4)).toBe('Signs against ice')
})
