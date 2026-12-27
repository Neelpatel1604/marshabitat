import type { Kind, Placed } from './catalog'
import type { Ship } from './growth'
import type { Link, LinkKind, Spot } from './links'
import type { Waves } from './play'
import { offset, shift } from './route'

const SITE = { lon: -167.94, lat: 39.85 }

/**
 * SpaceX's own steps, from a slide in their May 2025 presentation, each moved one launch window later because no ship left in 2026:
 * 5 ships with 10 tonnes, 20 with 75, 100 with 150, and 500 with 300. The numbers are the windows in WINDOWS.
 */
export const WAVES: Waves = { 0: { ships: 5, tonnes: 10 }, 1: { ships: 20, tonnes: 75 }, 2: { ships: 100, tonnes: 150 }, 3: { ships: 500, tonnes: 300, goal: 'SpaceX’s aim is a city that needs less and less from Earth.' } }
/** The steps above, for plans that came from the example. */
export const wavesOf = (ships: Ship[]): Waves => (ships.some((s) => s.id.startsWith('ex-')) ? Object.fromEntries(Object.entries(WAVES).filter(([w]) => ships.some((s) => s.window === +w && s.id.startsWith('ex-')))) : {})

/** Flat ground for Starships, in metres east and north: less than 5 degrees, and at least 1 km from every building and from each other. Measured on the real heights. */
const TEST = [[100, -1100], [-500, 1000], [-900, -1400], [1000, -1700], [-1500, 1300]]
const FLEET = [[-2100, -800], [0, -2200], [-200, 2000], [-2300, 600], [1100, 2100], [2400, -800], [-1200, -2400], [2300, 1300], [-2100, -1900], [-1200, 2400],
  [1000, -2800], [2900, 100], [300, 2900], [-2400, 1800], [2400, -2000], [-100, -3300], [2200, 2400], [-1700, -3300], [-2100, 2900], [-2600, -2800]]
const PAD: [number, number] = [1100, -550], LATER = [PAD, [1800, 300], [2300, -3100]], GROW = [[700, -4000]], CREW = [[700, 1100]]

/** A robots-first base at Erebus Montes for a crew of 4, built in the order of SpaceX's plan. People come once the base has run empty and passed the safety check. */
export function example(): { items: Placed[]; links: Link[]; ships: Ship[] } {
  const items: Placed[] = [], links: Link[] = [], ships: Ship[] = [], next = (kind: string, all: { kind: string }[]) => all.filter((o) => o.kind === kind).length + 1
  const put = (ship: string, kind: Kind, e: number, north: number, heading = 0) => {
    const n = next(kind, items), id = `ex-${kind}-${n}`
    items.push({ id, kind, n, ...shift(SITE, e, north), heading, ship: `ex-${ship}` })
    return id
  }
  const join = (kind: LinkKind, from: string | null, to: string | null, ...pts: [number, number][]) => {
    const n = next(kind, links)
    links.push({ id: `ex-${kind}-${n}`, kind, n, from, to, pts: pts.map(([e, m]) => shift(SITE, e, m)), window: 1 })
  }
  // Each cargo door faces the base.
  const facing = (at: Spot) => { const [e, n] = offset(at, SITE); return Math.round(((Math.atan2(e, n) * 180) / Math.PI + 360) % 360) }
  const fleet = (name: string, window: number, spots: number[][], crew = 0) => spots.forEach(([e, n], i) => {
    ships.push({ id: `ex-${name}${i + 1}`, window, crew, ...(WAVES[window] ? { payload: WAVES[window].tonnes } : {}) })
    put(`${name}${i + 1}`, 'starship', e, n, facing(shift(SITE, e, n)))
  })
  fleet('a', 0, TEST); fleet('b', 1, FLEET); fleet('c', 2, LATER); fleet('d', 3, GROW); fleet('e', 4, CREW, 4)

  // 2028: robots look round. Nothing gets built yet.
  put('a1', 'rover', 90, -62, 90)
  for (const [i, s] of ['a1', 'a1', 'a2', 'a4', 'b1', 'b1', 'b19', 'b20'].entries()) put(s, 'robot', 20 + (i % 4) * 9, -30 - Math.floor(i / 4) * 9)
  for (const [i, s] of ['a1', 'a2', 'a5', 'b1', 'b17', 'b18'].entries()) put(s, 'digger', 30 + (i % 3) * 14, 36 + Math.floor(i / 3) * 12, 40)
  for (const [i, s] of ['b1', 'a3', 'b16'].entries()) put(s, 'truck', 100 + i * 8, -85, 0)
  // 2031: power, water, an antenna, a garage, food for people and a landing pad. 2033: fuel, homes and more power. 2035: a greenhouse, and power to fill a ship in every window.
  const from = (i: number) => (i < 4 ? 'b1' : i < 20 ? `b${2 + Math.floor((i - 4) / 2)}` : 'd1')
  const power = Array.from({ length: 25 }, (_, i) => put(from(i), 'reactor', -1050 - 30 * Math.floor(i / 3), -150 - 30 * (i % 3)))
  const well = put('b10', 'well', -120, 40, 90), spare = put('b11', 'well', -120, 0, 90), third = put('b12', 'well', -160, 20, 90), garage = put('b13', 'garage', 130, -40)
  const radio = put('b14', 'antenna', 200, -78), pad = put('b13', 'pad', ...PAD), store = put('b15', 'storage', 75, 75)
  const fuel = put('c1', 'fuel', 200, 60), tanks = put('c1', 'tanks', 280, 60), home = put('c2', 'habitat', 0, 0), second = put('c3', 'habitat', 60, 0)
  const crops = put('d1', 'greenhouse', 0, 75)

  power.slice(1).forEach((id, i) => join('cable', power[i], id))
  join('cable', power[0], spare, [-500, -120]); join('cable', spare, well); join('cable', spare, garage, [-60, -60], [60, -75]); join('cable', garage, fuel)
  join('cable', fuel, tanks); join('cable', spare, home); join('cable', home, second); join('cable', garage, store, [100, 38]); join('cable', home, crops, [-30, 30])
  join('cable', well, third); join('cable', garage, radio); join('water', well, third); join('water', spare, well); join('water', well, fuel, [-60, 125], [40, 125], [170, 110]); join('water', spare, home); join('water', home, second); join('water', well, crops)
  join('gas', fuel, tanks); join('gas', tanks, pad, [560, -170], [880, -60])
  join('road', garage, pad, [165, -5], [500, -192], [900, -75]); join('road', null, home, [165, -5], [110, 38], [30, 38]); join('road', null, well, [30, 38], [-60, 38])
  return { items, links, ships }
}
