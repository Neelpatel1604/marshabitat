import { describe, expect, it } from 'vitest'
import { loadMissions, loadTrip } from '../missions/missions'
import { GROUND, groundAt, linksTo, linkTo, type Ref } from './cite'
import { loadPlaces, sites } from './places'

const good = (refs: readonly Ref[] | undefined, id: string) => {
  expect(refs?.length, id).toBeGreaterThan(0)
  expect(new Set(refs!.map((r) => r[0])).size, id).toBe(refs!.length)
  for (const [url, text] of refs!) { expect(new URL(url).protocol, id).toBe('https:'); expect(text, id).not.toBe('') }
}

describe('sources', async () => {
  const p = await loadPlaces(), all = await loadMissions()
  it('come with every place', () => {
    for (const i of [...sites, ...p.names, ...p.zones, ...p.ice, ...p.glaciers, ...p.lands, ...p.targets]) good(i.refs, i.id)
  })
  it('come with every mission, its advice, and every stop', async () => {
    for (const m of all) {
      good(linksTo(m.refs), m.id)
      if (m.lesson) good(linksTo(m.lessonRefs), m.id)
      const trip = await loadTrip(m.id)
      const known = trip.refs.map(linkTo)
      good(known, m.id)
      for (const s of trip.stops) {
        if (!s.refs.length || s.refs.some((r) => !known[r])) throw new Error(`No source for ${m.id} ${s.id}`)
        for (const x of s.pictures) if (!(x.page ?? x.url).startsWith('https://')) throw new Error(`No page for a picture at ${m.id} ${s.id}`)
      }
    }
  })
  it('say where the ground comes from, near a base and anywhere else', () => {
    const box = [-170, 38, -165, 41] as [number, number, number, number]
    const zones = [{ id: 'ap1', box: [-158.1, 39.6, -157.8, 40] as [number, number, number, number], max: 16 }]
    expect(groundAt({ lon: -157.9, lat: 39.8 }, zones, box)).toBe(GROUND.ap1)
    for (const at of [{ lon: 0, lat: 0 }, { lon: -168, lat: 39.5 }]) { const g = groundAt(at, zones, box); good(g.photo, 'photo'); good(g.heights, 'heights') }
    for (const [id, g] of Object.entries(GROUND)) { good(g.photo, id); good(g.heights, id) }
  })
  it('have different names in one list', () => {
    const l = linksTo(['https://doi.org/1', 'https://doi.org/2', 'https://www.esa.int/x'])
    expect(l.map((r) => r[1])).toEqual(['Science paper (1)', 'Science paper (2)', 'European Space Agency'])
  })
})
