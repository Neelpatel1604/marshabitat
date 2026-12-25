import { describe, expect, it } from 'vitest'
import { day, YEAR } from './sun'

describe('sunlight', () => {
  // Table IV of the NASA report: energy on level ground at the Viking 1 lander, in Mars-day units.
  it.each([[69, 0.65, 3340, 13.34], [120, 0.4, 3860, 13.24], [153, 0.5, 3882, 12.62], [249, 1.4, 1900, 10.66], [299, 3.25, 1024, 10.75]])(
    'matches the NASA table at season %i', (season, dust, wh, hours) => {
      const d = day(22.3, season, dust)
      expect(Math.abs((d.flat * 1000 * 24) / 24.65 / wh - 1)).toBeLessThan(0.04)
      expect(((24.65 - d.dark) * 24) / 24.65).toBeCloseTo(hours, 1)
    })
  it('gives less in winter and much less in a dust storm', () => {
    const summer = day(39.85, 90, 1, 28).tilted, winter = day(39.85, 270, 1, 28).tilted, storm = day(39.85, 270, 5, 28).tilted
    expect(winter).toBeLessThan(summer * 0.7)
    expect(storm).toBeLessThan(winter * 0.5)
  })
  it('gains from tilting towards the sun in winter', () => {
    const d = day(39.85, 270, 0.5, 28)
    expect(d.tilted).toBeGreaterThan(d.flat * 1.2)
    expect(day(-39.85, 90, 0.5, 28).tilted).toBeGreaterThan(day(-39.85, 90, 0.5).flat)
  })
  it('spends longer near the far part of the orbit', () => {
    expect(YEAR.filter((s) => s < 180).length).toBeGreaterThan(YEAR.filter((s) => s >= 180).length)
  })
})
