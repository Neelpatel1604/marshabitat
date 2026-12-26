import { describe, expect, it } from 'vitest'
import { loadMissions, loadTrip, compass, lookingAt, position, step, type Stop } from './missions'

describe('mission helpers', () => {
  it('names compass directions', () => {
    expect([0, 44, 91, 359, -90, 225].map(compass)).toEqual(['north', 'north-east', 'east', 'north', 'west', 'south-west'])
  })
  it('finds the direction across a wide picture, also past north', () => {
    expect(lookingAt([0, 360], 0.5)).toBe(180)
    expect(lookingAt([300, 60], 0.5)).toBe(0)
    expect(lookingAt([210, 150], 0)).toBe(210)
  })
  it('steps over stops without a name when asked', () => {
    const s = [{ name: 'a' }, { name: null }, { name: 'b' }] as Stop[]
    expect(step(s, 0, 1, true)).toBe(2)
    expect(step(s, 0, 1, false)).toBe(1)
    expect(step(s, 2, 1, true)).toBeNull()
  })
  it('writes positions the way NASA does', () => expect(position(-5.52552, -1.94817)).toBe('1.94817° S, 354.47448° E'))
})

describe('mission data', async () => {
  const all = await loadMissions()
  it('has every mission once', () => { expect(all.length).toBeGreaterThanOrEqual(8); expect(new Set(all.map((m) => m.id)).size).toBe(all.length) })
  it.each(all.map((m) => [m.id, m] as const))('%s is complete and in the right place', async (_, m) => {
    const { path, stops } = await loadTrip(m.id)
    expect(stops.length).toBe(m.stops)
    expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length)
    for (const s of stops) {
      // No craft here ever got further than 60 km from where it landed.
      expect(Math.hypot((s.lon - m.lon) * Math.cos((m.lat * Math.PI) / 180), s.lat - m.lat) * 59.274, s.id).toBeLessThan(60)
      for (const p of s.pictures) { expect(p.url).toMatch(/^https?:\/\//); expect(p.credit).toBeTruthy(); if (p.at !== null) expect(s.file).toBeTruthy() }
    }
    for (const [lon, lat] of path) expect(Math.hypot((lon - m.lon) * Math.cos((m.lat * Math.PI) / 180), lat - m.lat) * 59.274).toBeLessThan(60)
    expect(m.named).toBe(stops.filter((s) => s.name).length)
  })
})
