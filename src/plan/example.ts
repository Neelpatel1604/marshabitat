import type { Kind, Placed } from './catalog'
import type { Ship } from './growth'
import type { Link, LinkKind } from './links'
import { shift } from './route'

const SITE = { lon: -167.94, lat: 39.85 }

/** Flat ground for each Starship, in metres east and north: at least 1 km from every building and from each other. The fifth lands on the pad. */
const LAND: Record<string, [number, number]> = { a: [-200, -1100], b: [-400, 1100], c: [700, 1100], d: [1100, -550], e: [1800, 300], f: [700, -1600], g: [-1300, -1300], h: [-1500, 1000] }

/**
 * A robots-first base at Erebus Montes for a crew of 4. The order follows SpaceX's slide from May 2025: prove the landing with a
 * small load, then first equipment and landing areas, then fuel, roads, homes and more power. The years are this app's own timeline.
 */
export function example(): { items: Placed[]; links: Link[]; ships: Ship[] } {
  const ships: Ship[] = [['a', 1], ['b', 2], ['c', 2], ['d', 3], ['e', 3], ['f', 5, 4], ['g', 6], ['h', 6]].map(([id, window, crew = 0]) => ({ id: `ex-${id}`, window: Number(window), crew: Number(crew) }))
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
  for (const [id, [e, n]] of Object.entries(LAND)) put(id, 'starship', e, n)
  // 2031: a test landing with robots and a rover. 2033: power, water, a garage and a pad. 2035: more power, fuel for the way home, and homes that then run empty.
  const power = Array.from({ length: 25 }, (_, i) => put(i < 8 ? 'b' : i < 12 ? 'c' : i < 14 ? 'd' : i < 18 ? 'e' : i < 20 ? 'g' : 'h', 'reactor', -1050 - 30 * Math.floor(i / 3), -150 - 30 * (i % 3)))
  const well = put('c', 'well', -120, 40, 90), spare = put('c', 'well', -120, 0, 90), third = put('g', 'well', -160, 20, 90), garage = put('c', 'garage', 130, -40)
  put('a', 'rover', 90, -62, 90)
  for (let i = 0; i < 4; i++) put('a', 'robot', 20 + i * 9, -30)
  for (let i = 0; i < 6; i++) put(i < 2 ? 'a' : 'b', 'digger', 30 + (i % 3) * 14, 36 + Math.floor(i / 3) * 12, 40)
  const fuel = put('d', 'fuel', 200, 60), tanks = put('d', 'tanks', 280, 60), pad = put('c', 'pad', 1100, -550)
  const home = put('e', 'habitat', 0, 0), second = put('e', 'habitat', 60, 0), store = put('e', 'storage', 75, 75)
  // 2041: a greenhouse, and enough power to fill a ship in every window.
  const crops = put('g', 'greenhouse', 0, 75)

  power.slice(1).forEach((id, i) => join('cable', power[i], id))
  join('cable', power[0], spare, [-500, -120]); join('cable', spare, well); join('cable', spare, garage, [-60, -60], [60, -75]); join('cable', garage, fuel)
  join('cable', fuel, tanks); join('cable', spare, home); join('cable', home, second); join('cable', second, store); join('cable', home, crops, [-30, 30])
  join('cable', well, third); join('water', well, third); join('water', spare, well); join('water', well, fuel, [-60, 125], [40, 125], [170, 110]); join('water', spare, home); join('water', home, second); join('water', well, crops)
  join('gas', fuel, tanks); join('gas', tanks, pad, [560, -170], [880, -60])
  join('road', garage, pad, [165, -5], [500, -192], [900, -75]); join('road', null, home, [165, -5], [110, 38], [30, 38]); join('road', null, well, [30, 38], [-60, 38])
  return { items, links, ships }
}
