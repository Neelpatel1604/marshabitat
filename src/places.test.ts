import { expect, test } from 'vitest'
import { placeAt, PLACES } from './places'

const name = (lon: number, lat: number, range: number) => { const p = placeAt({ lon, lat, range }); return p && p !== 'planet' ? p.id : p }

test('every button lights its own place, at its own and the phone distance', () => {
  for (const p of PLACES) for (const range of [p.view.range, Math.max(p.view.range, 620000)]) expect(placeAt({ ...p.view, range })).toBe(p)
})
test('zooming keeps the place, and far out is the whole planet', () => {
  expect(name(-167.952, 39.858, 20)).toBe('erebus')
  expect(name(-167.952, 39.858, 1e6)).toBe('erebus')
  expect(name(-167.952, 39.858, 8e6)).toBe('planet')
})
test('moving away clears it', () => expect(name(-160, 30, 5000)).toBe(null))
test('works on both sides of the date line numbering', () => expect(name(192.048, 39.858, 5000)).toBe('erebus'))
