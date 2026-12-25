import type { Kind, Placed } from './catalog'
import type { Ship } from './growth'
import type { Link, LinkKind } from './links'
import { shift } from './route'

const SITE = { lon: -167.94, lat: 39.85 }

/** A robots-first base at Erebus Montes for a crew of 4. Robots come in 2031, homes in 2035 and people in 2039. */
export function example(): { items: Placed[]; links: Link[]; ships: Ship[] } {
  const ships: Ship[] = [
    { id: 'ex-a', window: 1, crew: 0 }, { id: 'ex-b', window: 2, crew: 0 }, { id: 'ex-c', window: 2, crew: 0 },
    { id: 'ex-d', window: 3, crew: 0 }, { id: 'ex-e', window: 5, crew: 4 }, { id: 'ex-f', window: 6, crew: 0 }, { id: 'ex-g', window: 6, crew: 0 },
  ]
  const items: Placed[] = [], links: Link[] = [], next = (kind: string, all: { kind: string }[]) => all.filter((o) => o.kind === kind).length + 1
  const put = (ship: string, kind: Kind, e: number, north: number, heading = 0) => {
    const n = next(kind, items), id = `ex-${kind}-${n}`
    items.push({ id, kind, n, ...shift(SITE, e, north), heading, ship: `ex-${ship}` })
    return id
  }
  const join = (kind: LinkKind, from: string | null, to: string | null, ...pts: [number, number][]) => {
    const n = next(kind, links)
    links.push({ id: `ex-${kind}-${n}`, kind, n, from, to, pts: pts.map(([e, m]) => shift(SITE, e, m)), window: 1 })
  }
  // 2031: robots, first power and water, and a pad for the next ships. 2033: more power, and fuel for the way home.
  const power = Array.from({ length: 25 }, (_, i) => put(i < 5 ? 'a' : i < 13 ? 'b' : i < 15 ? 'f' : 'g', 'reactor', -1050 - 30 * Math.floor(i / 3), -150 - 30 * (i % 3)))
  const well = put('a', 'well', -120, 40, 90), spare = put('b', 'well', -120, 0, 90), third = put('f', 'well', -160, 20, 90), garage = put('a', 'garage', 130, -40)
  put('a', 'rover', 90, -62, 90)
  for (let i = 0; i < 4; i++) put('a', 'robot', 20 + i * 9, -30)
  for (let i = 0; i < 6; i++) put('a', 'digger', 30 + (i % 3) * 14, 36 + Math.floor(i / 3) * 12, 40)
  const fuel = put('c', 'fuel', 200, 60), tanks = put('c', 'tanks', 280, 60), pad = put('a', 'pad', 1100, -550)
  put('c', 'starship', 1100, -550)
  // 2035: homes and food, which then run empty. 2041: a greenhouse, and enough power to fill a ship in every window.
  const home = put('d', 'habitat', 0, 0), second = put('d', 'habitat', 60, 0), store = put('d', 'storage', 75, 75)
  const crops = put('f', 'greenhouse', 0, 75)

  power.slice(1).forEach((id, i) => join('cable', power[i], id))
  join('cable', power[0], spare, [-500, -120]); join('cable', spare, well); join('cable', spare, garage, [-60, -60], [60, -75]); join('cable', garage, fuel)
  join('cable', fuel, tanks); join('cable', spare, home); join('cable', home, second); join('cable', second, store); join('cable', home, crops, [-30, 30])
  join('cable', well, third); join('water', well, third); join('water', spare, well); join('water', well, fuel, [-60, 125], [40, 125], [170, 110]); join('water', spare, home); join('water', home, second); join('water', well, crops)
  join('gas', fuel, tanks); join('gas', tanks, pad, [560, -170], [880, -60])
  join('road', garage, pad, [165, -5], [500, -192], [900, -75]); join('road', null, home, [165, -5], [110, 38], [30, 38]); join('road', null, well, [30, 38], [-60, 38])
  return { items, links, ships }
}
