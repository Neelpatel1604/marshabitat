import { CATALOG, title, type Kind, type Placed } from './catalog'
import { linkTitle, type Link } from './links'
import { course, lengthOf } from './route'
import { START, type Settings } from './settings'
import { lampPower, report, supplies, TENDING, BEDS, BEDS_AREA, OXYGEN, PACKED, PLANT_FUEL, REACTOR, WATER_FOR_OXYGEN, WELL, WELL_KW, WINDOW, CROP_WATER, type Line } from './supply'

export interface LaunchWindow { year: number; leaves: string; /** Counted on from the last date in the handbook. */ guess?: true }
/** Lowest-energy launch dates from NASA's handbook. The 2026 one has passed. */
const HANDBOOK: LaunchWindow[] = [
  { year: 2028, leaves: '2 December 2028' }, { year: 2031, leaves: '23 February 2031' }, { year: 2033, leaves: '28 April 2033' },
  { year: 2035, leaves: '21 April 2035' }, { year: 2037, leaves: '18 June 2037' }, { year: 2039, leaves: '15 July 2039' },
  { year: 2041, leaves: '19 October 2041' }, { year: 2043, leaves: '15 November 2043' }, { year: 2046, leaves: '22 January 2046' },
]
/** Days until Earth and Mars line up again, on average. Real gaps are up to about 50 days shorter or longer. */
const LINE_UP = 779.94, LAST_YEAR = 3028
const dated = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
/** Every launch window for about 1,000 years. */
export const WINDOWS: LaunchWindow[] = [...HANDBOOK]
for (let t = Date.UTC(2046, 0, 22) + LINE_UP * 864e5; new Date(t).getUTCFullYear() <= LAST_YEAR; t += LINE_UP * 864e5) {
  WINDOWS.push({ year: new Date(t).getUTCFullYear(), leaves: dated.format(t), guess: true })
}
/** The window nearest to a year. */
export function windowNear(year: number): number {
  let best = 0
  WINDOWS.forEach((w, i) => { if (Math.abs(w.year - year) < Math.abs(WINDOWS[best].year - year)) best = i })
  return best
}
/** One Starship flight. window is its place in WINDOWS, and crew is how many people it brings. payload is what it can carry, if not the usual. */
export interface Ship { id: string; window: number; crew: number; payload?: number }
export const MAX_CREW = 100, MIN_PAYLOAD = 10, MAX_PAYLOAD = 300
/** Tonnes this ship can carry. */
export const payloadOf = (ship: Ship | undefined, s: Pick<Settings, 'payload'>) => ship?.payload ?? s.payload
/** The Starship on the map that is this ship. Ships without one are not on the map yet. */
export const standing = (ship: string, items: Placed[]) => items.find((p) => p.kind === 'starship' && p.ship === ship)
/** Nothing can be built before a Starship has brought it. */
export const hasStarship = (items: Placed[]) => items.some((p) => p.kind === 'starship')
/** The ship that new things go on: the chosen one, else the first with room, else the last. */
export function loadingShip(chosen: string | null, need: number, items: Placed[], ships: Ship[], s: Pick<Settings, 'packed' | 'payload'>): Ship | undefined {
  return ships.find((o) => o.id === chosen) ?? ships.find((o) => cargo(o.id, items, s) + need <= payloadOf(o, s) + 1e-6) ?? ships.at(-1)
}

const SHELF = 5, PERSON = 4, LINE_HOURS = 0.1, SOIL = 1.5, LEVEL = 0.3, ROAD_SOIL = 8 * 0.1 * SOIL

/** Tonnes one object adds to a ship. Starships fly themselves, and pads are made from Mars soil. */
export function tonnes(k: Kind, s: Pick<Settings, 'packed'> = START): number {
  switch (k) {
    case 'habitat': return 19.3
    case 'greenhouse': return (101.5 * BEDS_AREA) / 1000
    case 'storage': return SHELF + s.packed
    case 'solar': return 5.5
    case 'reactor': return 10
    case 'well': return 4.8
    case 'fuel': return ((PLANT_FUEL / 2) * 75 * 1.1) / 1000
    case 'tanks': return 12
    case 'garage': return 8
    case 'rover': return 5.2
    case 'truck': return 3
    case 'antenna': return 1.5
    case 'digger': return 0.5
    case 'robot': return 0.3
    default: return 0
  }
}
/** Square metres of habitat roof that get covered: the two side modules. */
const ROOF = 150
/** Tonnes of soil to move before something can be used. */
export function soil(k: Kind, s: Pick<Settings, 'cover'> = START) {
  const { foot, parts, mobile } = CATALOG[k]
  if (!foot || parts || mobile || k === 'starship') return 0
  return (foot.round ? Math.PI * (foot.w / 2) ** 2 : foot.w * foot.d) * LEVEL * SOIL + (k === 'habitat' ? ROOF * s.cover * SOIL : 0)
}

export const windowOf = (p: Placed, ships: Ship[]) => ships.find((s) => s.id === p.ship)?.window ?? 0
/** A line can be laid once everything it joins has landed. Only a road with an open end has a window of its own. */
export function linkWindow(l: Link, items: Placed[], ships: Ship[]) {
  const end = (id: string | null) => { const p = id && items.find((o) => o.id === id); return p ? windowOf(p, ships) : 0 }
  const own = l.from && l.to ? 0 : l.window ?? 0
  return Math.max(own, end(l.from), end(l.to))
}
export const cargo = (ship: string, items: Placed[], s: Pick<Settings, 'packed'> = START) => items.filter((p) => p.ship === ship).reduce((a, p) => a + tonnes(p.kind, s), 0)
export const people = (ships: Ship[], window: number) => ships.reduce((a, s) => a + (s.window <= window ? s.crew : 0), 0)

/** The window of the first ship that brings cargo, or null before there is any. */
export function firstCargo(items: Placed[], ships: Ship[]) { return items.length ? Math.min(...items.map((p) => windowOf(p, ships))) : null }
/** Where a new plan starts: the 2028 window. SpaceX says that cargo flights to Mars start no earlier than that. */
export const FIRST_CARGO = 0
/** Moves the first crew to another window. Later crews that would now go before it go with it, and cargo stays on its ship. */
export function moveCrew(items: Placed[], ships: Ship[], to: number, first: number): Ship[] {
  const crewed = ships.filter((s) => s.crew)
  if (!crewed.length) return [...ships, newShip(to, first)]
  const from = Math.min(...crewed.map((s) => s.window))
  return ships.flatMap((s) => {
    if (!s.crew || s.window === to || !(s.window === from || s.window < to)) return [s]
    // A Starship with only people on board is simply sent later.
    return items.some((p) => p.ship === s.id && p.kind !== 'starship') ? [{ ...s, crew: 0 }, newShip(to, s.crew)] : [{ ...s, window: to }]
  })
}

let made = 0
export const newShip = (window: number, crew = 0): Ship => ({ id: `ship-${Date.now().toString(36)}-${++made}`, window, crew })

/** The first ship in this window with room, or a new one. */
export function berth(kind: Kind, window: number, items: Placed[], ships: Ship[], s: Pick<Settings, 'packed' | 'payload'>): { ship: string; ships: Ship[] } {
  const need = tonnes(kind, s), fits = ships.find((o) => o.window === window && cargo(o.id, items, s) + need <= payloadOf(o, s) + 1e-6)
  if (fits) return { ship: fits.id, ships }
  const fresh = newShip(window)
  return { ship: fresh.id, ships: [...ships, fresh] }
}
/** Older plans could have several Starships on one ship. Each gets its own, leaving in the same window. */
function apart(items: Placed[], ships: Ship[]) {
  const taken = new Set<string>(), more: Ship[] = []
  const out = items.map((p) => {
    if (p.kind !== 'starship' || !p.ship) return p
    if (!taken.has(p.ship)) { taken.add(p.ship); return p }
    const id = `ship-of-${p.id}`.slice(0, 80)
    more.push({ id, window: ships.find((s) => s.id === p.ship)?.window ?? 0, crew: 0 })
    return { ...p, ship: id }
  })
  return more.length ? { items: out, ships: [...ships, ...more] } : { items, ships }
}
/** Puts everything that has no ship on one. Plans from before there were ships land in the first window. */
export function load(items: Placed[], ships: Ship[], s: Pick<Settings, 'packed' | 'payload'>): { items: Placed[]; ships: Ship[] } {
  const known = new Set(ships.map((o) => o.id))
  if (items.every((p) => p.ship && known.has(p.ship))) return apart(items, ships)
  const done = items.filter((p) => p.ship && known.has(p.ship))
  const out = new Map(done.map((p) => [p.id, p]))
  for (const p of items) if (!out.has(p.id)) {
    const b = berth(p.kind, 0, done, ships, s), q = { ...p, ship: b.ship }
    ships = b.ships; done.push(q); out.set(p.id, q)
  }
  return apart(items.map((p) => out.get(p.id)!), ships)
}

/** Ships in the order people see them, with a number within their window. */
export function fleet(ships: Ship[], window: number) { return ships.filter((s) => s.window === window) }
export const shipName = (s: Ship, ships: Ship[]) => `${WINDOWS[s.window].year}, ship ${fleet(ships, s.window).indexOf(s) + 1}`

interface Job { id: string; name: string; hours: number; soil: number; rank: number }
/** What gets built first: power, then water, then homes. */
const ORDER: Kind[] = ['reactor', 'solar', 'well', 'antenna', 'habitat', 'storage', 'garage', 'greenhouse', 'tanks', 'fuel', 'pad']

export interface Stage {
  window: number
  /** People on Mars once these ships have landed, and how many of them are new. */
  people: number
  landing: number
  ships: number
  /** Ships carrying more than they can. */
  heavy: number
  cargo: number
  /** Tonnes of packed food brought to refill what was eaten, and ships needed for what does not fit. */
  refill: number
  extra: number
  /** Work that can be done each day, and days until everything is finished. Infinity if it never is at this rate. */
  hours: number
  dig: number
  days: number
  /** Things still not finished when the next ships arrive. */
  late: { id: string; name: string; why: 'robots' | 'diggers' }[]
  /** Everything that works by the time the next ships arrive. */
  ready: Set<string>
  /** The day each thing was finished, counted from when the first window’s ships land. */
  done: Map<string, number>
  /** What is missing for the people landing now. Empty when it is safe, null when nobody lands. */
  missing: Line[] | null
}

/** Lengths of lines, kept until something in the plan moves. */
let measured: { items: Placed[]; long: WeakMap<Link, number> } | null = null
function lengthOfLink(l: Link, items: Placed[]) {
  if (measured?.items !== items) measured = { items, long: new WeakMap() }
  let long = measured.long.get(l)
  if (long === undefined) measured.long.set(l, (long = lengthOf(course(l, items))))
  return long
}

/** Works out every window in turn, up to the last one that is used or asked for. */
export function stages(items: Placed[], links: Link[], ships: Ship[], s: Settings, upTo = 0): Stage[] {
  const last = Math.max(upTo, ...ships.map((o) => o.window), ...links.map((l) => linkWindow(l, items, ships)))
  const when = new Map(items.map((p) => [p.id, windowOf(p, ships)])), out: Stage[] = [], ready = new Set<string>(), done = new Map<string, number>()
  const working = () => ({ items: items.filter((p) => ready.has(p.id)), links: links.filter((l) => ready.has(l.id)) })
  const due = new Map(links.map((l) => [l.id, linkWindow(l, items, ships)])), busy = new Set([...ships.map((o) => o.window), ...when.values(), ...due.values()])
  let todo: Job[] = [], eaten = 0
  /** The set that a stage keeps, made again only when something was finished. */
  let kept = new Set<string>(), fed = { size: -1, crew: 0, day: 0 }
  for (let w = 0; w <= last; w++) {
    const before = out.at(-1)
    // Between deliveries a base with no work left stays as it is. Plans can span a thousand years, so those windows are skipped.
    if (before && !busy.has(w) && !todo.length && !before.landing && !before.ships && !before.days) {
      out.push({ ...before, window: w, refill: eaten, extra: Math.max(0, Math.ceil(eaten / s.payload - 1e-6)) })
      continue
    }
    const landed = items.filter((p) => when.get(p.id) === w), here = fleet(ships, w), crew = people(ships, w), landing = here.reduce((a, o) => a + o.crew, 0)
    let missing: Line[] | null = null
    if (landing) {
      // Only what is finished before they land counts, apart from food, which can be eaten from the ship.
      const base = working(), store = landed.filter((p) => p.kind === 'storage')
      const all = report(supplies(base.items, base.links, { ...s, crew }))
      const food = report(supplies([...base.items, ...store], base.links, { ...s, crew })).find((l) => l.name === 'Food')!
      missing = [...all.filter((l) => ['Room', 'Oxygen', 'Power', 'Water'].includes(l.name)), food].filter((l) => l.state === 'short')
    }
    const refill = eaten, tending = working().items.filter((p) => p.kind === 'greenhouse').length * BEDS_AREA * TENDING
    for (const p of landed) {
      const hours = tonnes(p.kind, s) * s.setup
      if (CATALOG[p.kind].mobile || p.kind === 'starship') { ready.add(p.id); done.set(p.id, w * WINDOW) }
      else todo.push({ id: p.id, name: title(p), hours, soil: soil(p.kind, s), rank: ORDER.indexOf(p.kind) })
    }
    for (const l of links) if (due.get(l.id) === w) {
      const long = lengthOfLink(l, items), ends = [l.from, l.to].map((id) => ORDER.indexOf(items.find((p) => p.id === id)?.kind as Kind))
      todo.push(l.kind === 'road' ? { id: l.id, name: linkTitle(l), hours: 0, soil: long * ROAD_SOIL, rank: 20 }
        : { id: l.id, name: linkTitle(l), hours: long * LINE_HOURS, soil: 0, rank: Math.max(...ends) + 0.5 })
    }
    const count = (k: Kind) => items.filter((p) => p.kind === k && when.get(p.id)! <= w).length
    const hours = Math.max(0, count('robot') * 4 * s.robot + crew * PERSON - tending), dig = count('digger') * s.dig
    todo.sort((a, b) => a.rank - b.rank)
    let setup = hours * WINDOW, move = dig * WINDOW, h = 0, d = 0
    const left: Job[] = [], late: Stage['late'] = []
    for (const j of todo) {
      h += j.hours; d += j.soil
      const a = Math.min(setup, j.hours), b = Math.min(move, j.soil)
      setup -= a; move -= b
      if (j.hours - a < 1e-6 && j.soil - b < 1e-6) {
        ready.add(j.id)
        done.set(j.id, w * WINDOW + Math.max(j.hours ? h / hours : 0, j.soil ? d / dig : 0))
        continue
      }
      left.push({ ...j, hours: j.hours - a, soil: j.soil - b })
      late.push({ id: j.id, name: j.name, why: j.hours - a >= 1e-6 ? 'robots' : 'diggers' })
    }
    todo = left
    const load = here.reduce((a, o) => a + cargo(o.id, items, s), 0)
    const room = here.reduce((a, o) => a + Math.max(0, payloadOf(o, s) - cargo(o.id, items, s)), 0)
    if (kept.size !== ready.size) kept = new Set(ready)
    out.push({
      window: w, people: crew, landing, ships: here.length, heavy: here.filter((o) => cargo(o.id, items, s) > payloadOf(o, s) + 1e-6).length, cargo: load, refill, extra: Math.max(0, Math.ceil((refill - room) / s.payload - 1e-6)),
      hours, dig, days: Math.max(h ? h / hours : 0, d ? d / dig : 0), late, ready: kept, done, missing,
    })
    // What they eat until the next ships come has to be brought again.
    if (crew) {
      if (fed.size !== ready.size || fed.crew !== crew) { const b = working(); fed = { size: ready.size, crew, day: supplies(b.items, b.links, { ...s, crew }).food.fed } }
      const held = items.filter((p) => p.kind === 'storage' && when.get(p.id)! <= w).length * s.packed
      eaten = Math.min(held, ((crew - fed.day) * PACKED * WINDOW) / 1000)
    }
  }
  return out
}

/** Roughly what a self-sufficient town of this size needs, using the same numbers as the supply check. */
export function town(n: number, lat: number, s: Settings) {
  const habitats = Math.ceil(n / BEDS), greenhouses = Math.ceil((n * s.area) / BEDS_AREA), lost = 1 - s.recycle / 100
  const wells = Math.ceil((n * (s.wash * lost + OXYGEN * WATER_FOR_OXYGEN) + greenhouses * BEDS_AREA * CROP_WATER * lost) / WELL)
  // Crops need the most lamp light in midwinter.
  const homes = habitats * s.habitat + wells * WELL_KW, lamps = greenhouses * lampPower(lat, 'winter', s)
  const mass = (r: number, g: number) => habitats * tonnes('habitat') + g * tonnes('greenhouse') + wells * tonnes('well') + r * tonnes('reactor')
  const reactors = Math.ceil((homes + lamps) / REACTOR), few = Math.ceil(homes / REACTOR), food = (n * PACKED * WINDOW) / 1000
  return {
    habitats, greenhouses, wells, reactors, ships: Math.ceil(mass(reactors, greenhouses) / s.payload),
    /** The other way: no greenhouses, and all food sent from Earth. */
    shipped: { reactors: few, ships: Math.ceil(mass(few, 0) / s.payload), food, each: Math.ceil(food / s.payload) },
    robots: Math.ceil((greenhouses * BEDS_AREA * TENDING) / Math.max(0.01, s.robot)),
  }
}
