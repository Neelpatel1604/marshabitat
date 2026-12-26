import { expect, test } from 'vitest'
import { clock, dayAt, skyAt, type Light } from './light'

const at = (hour: number, season: Light['season'] = 'middle', lat = 39.85, lon = -167.94) => Math.asin(skyAt({ hour, season, storm: false }, lon, lat, 1).high) * 180 / Math.PI
test('the sun is highest at noon and lowest at midnight', () => {
  expect(at(12)).toBeCloseTo(90 - 39.85, 1)
  expect(at(12, 'summer')).toBeCloseTo(90 - 39.85 + 24.94, 1)
  expect(at(12, 'winter')).toBeCloseTo(90 - 39.85 - 24.94, 1)
  expect(at(0)).toBeCloseTo(-(90 - 39.85), 1)
})
test('seasons swap in the south', () => { expect(at(12, 'summer', -30)).toBeCloseTo(90 - 30 + 24.94, 1) })
test('the sun is on the horizon at the times given', () => {
  for (const season of ['summer', 'middle', 'winter'] as const) {
    const d = dayAt({ hour: 0, season, storm: false }, 39.85, 1)
    expect(at(d.rise, season)).toBeCloseTo(0, 1)
    expect(at(d.set, season)).toBeCloseTo(0, 1)
  }
})
test('the morning sun is in the east', () => {
  const s = skyAt({ hour: 7, season: 'middle', storm: false }, 0, 0, 1).sun, e = skyAt({ hour: 12, season: 'middle', storm: false }, 75, 0, 1).sun
  s.forEach((v, i) => expect(v).toBeCloseTo(e[i], 6))
})
test('a storm lets less light through', () => {
  const l: Light = { hour: 12, season: 'middle', storm: true }
  expect(dayAt(l, 39.85, 1).share).toBeGreaterThan(0.1)
  expect(dayAt(l, 39.85, 1).share).toBeLessThan(0.5)
  expect(skyAt(l, 0, 0, 1).beam).toBeLessThan(0.2)
})
test('the usual dust and sun height give the usual brightness', () => { expect(skyAt({ hour: 12, season: 'middle', storm: false }, 0, 56, 1)).toMatchObject({ dust: 1, beam: expect.closeTo(1, 5), glow: 1, night: 0 }) })
test('times are written plainly', () => { expect([clock(0), clock(6.5), clock(23.999), clock(24)]).toEqual(['0:00', '6:30', '0:00', '0:00']) })
