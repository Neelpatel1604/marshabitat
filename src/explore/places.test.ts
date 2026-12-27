import { describe, expect, it } from 'vitest'
import { loadMissions, loadTrip } from '../missions/missions'
import { loadPlaces, readPosition, search, sites } from './places'

describe('typed positions', () => {
  it('reads latitude first', () => expect(readPosition('39.85, -167.94')).toEqual({ lat: 39.85, lon: -167.94 }))
  it('reads letters, in either order', () => {
    expect(readPosition('4.59° S, 137.44° E')).toEqual({ lat: -4.59, lon: 137.44 })
    expect(readPosition('137.44E 4.59S')).toEqual({ lat: -4.59, lon: 137.44 })
    expect(readPosition('39.85 N 168 W')).toEqual({ lat: 39.85, lon: -168 })
  })
  it('takes east up to 360', () => expect(readPosition('39.85 192')).toEqual({ lat: 39.85, lon: -168 }))
  it('refuses what is not a position', () => { for (const t of ['', '39.85', 'Gale', '95, 10', '10, 400', '10N 20N', '1 2 3', '3985']) expect(readPosition(t), t).toBeNull() })
})

describe('search', async () => {
  const p = await loadPlaces(), all = await loadMissions(), first = (q: string) => search(q, all, p)[0]
  it('finds every mission and base site by its own name first', () => {
    for (const m of all) expect(first(m.name)?.item.id).toBe(m.id)
    for (const s of sites) expect(first(s.name)?.item.id).toBe(s.id)
  })
  it('finds named places without the word crater or accents', () => {
    expect(first('jezero')?.item.name).toBe('Jezero Crater')
    expect(first('Olympus')?.item.name).toBe('Olympus Mons')
  })
  it('finds places along a rover path', () => expect(first('Van Zyl')?.stop?.name).toMatch(/Van Zyl/))
  it('says nothing for one letter or nonsense', () => { expect(search('a', all, p)).toEqual([]); expect(search('zzqx', all, p)).toEqual([]) })
})

describe('place data', async () => {
  const p = await loadPlaces(), all = await loadMissions()
  it('has the lists we collected', () => expect([p.names.length, p.zones.length, p.ice.length, p.glaciers.length]).toEqual([1779, 48, 22, 1309]))
  it('gives every place its own id and a real position', () => {
    const every = [...p.names, ...p.zones, ...p.ice, ...p.glaciers, ...p.lands.slice(1), ...p.targets, ...sites]
    expect(new Set(every.map((i) => i.id)).size).toBe(every.length)
    for (const i of every) { expect(Math.abs(i.lat), i.id).toBeLessThanOrEqual(90); expect(Math.abs(i.lon), i.id).toBeLessThanOrEqual(180); expect(i.name).not.toMatch(/\ufffd/) }
  })
  it('has the seven parts of Jezero, close to the crater, and says that aims are not landings', () => {
    expect(p.lands.map((l) => l.name)).toEqual(['Jezero Crater', 'Jezero’s western delta', 'Jezero’s northern delta', 'Jezero’s Western Breach', 'Jezero’s western inflow channel', 'Jezero’s northern inflow channel', 'Jezero’s outflow channel'])
    for (const l of p.lands) expect(Math.hypot(l.lon - 77.7, l.lat - 18.4), l.name).toBeLessThan(1.1)
    expect(p.names).toContain(p.lands[0])
    for (const t of p.targets) expect(t.note).toMatch(/not where it landed/)
  })
  it('points only at stops and pictures that exist', async () => {
    for (const m of all) {
      const { stops } = await loadTrip(m.id), ids = new Set(stops.map((s) => s.id))
      for (const s of p.stops) if (s[0] === m.id) expect(ids.has(s[1]), s[2]).toBe(true)
      const c = p.covers[m.id]
      if (c) expect(stops.find((s) => s.id === c[0])?.pictures.some((x) => x.title === c[1] && x.credit === c[2] && (x.page ?? x.url) === c[3])).toBe(true)
    }
  })
})
