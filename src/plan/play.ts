import { create } from 'zustand'
import { CATALOG, type Kind, type Placed } from './catalog'
import { metresApart } from './checks'
import { people, standing, windowOf, WINDOWS, type Ship, type Stage } from './growth'
import type { Link } from './links'
import { shift } from './route'
import { WINDOW } from './supply'

type Spot = { lon: number; lat: number }
export interface Scene {
  window: number
  /** Days after landing when this is finished, or null when it isn't about building. */
  day: number | null
  text: string
  /** What arrives now, and everything there so far with it. */
  fresh: Set<string>
  shown: Set<string>
  links: Link[]
  /** Lines that only appear once the new things stand. */
  freshLinks: Set<string>
  /** land comes down from the sky, out drives out of a Starship, build slides into place. */
  how: 'land' | 'out' | 'build' | 'rest'
  /** Where robots, diggers and rovers are in this scene, when that isn't their own place. */
  crewAt: Map<string, Spot>
  /** What to look at, or null to see all there is. */
  view: (Spot & { range: number; tilt: number }) | null
}

/** What gets built, as one step each. The words after "Robots": the first time, and for more of the same. */
const WORK: { kinds: Kind[]; first: string; more: string; arrives: string }[] = [
  { kinds: ['reactor', 'solar'], first: 'set up power', more: 'add more power', arrives: 'Power' },
  { kinds: ['well'], first: 'drill for ice, to make water', more: 'drill another ice well', arrives: 'An ice well' },
  { kinds: ['garage'], first: 'put up a garage', more: 'put up another garage', arrives: 'A garage' },
  { kinds: ['habitat'], first: 'build the first homes', more: 'build more homes', arrives: 'Homes' },
  { kinds: ['storage'], first: 'set up storage for food and tools', more: 'add more storage', arrives: 'Storage' },
  { kinds: ['greenhouse'], first: 'build a greenhouse', more: 'build another greenhouse', arrives: 'A greenhouse' },
  { kinds: ['fuel', 'tanks'], first: 'build the fuel plant, for the way home', more: 'make room for more fuel', arrives: 'A fuel plant' },
  { kinds: ['pad'], first: 'clear a landing pad', more: 'clear another landing pad', arrives: 'A landing pad' },
]
const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '')

/** How long the view takes to get to a new step. Things only move once it is nearly there. In milliseconds. */
export const FLY = 1100
const WAIT = 850
/** How long things take to get into place, and to follow one another. */
const SLIDE = 1200, NEXT = 90, MOST = 700
const LAND = 2200

function around(items: Placed[], tilt: number, least: number): Scene['view'] {
  if (!items.length) return null
  const lon = items.map((p) => p.lon), lat = items.map((p) => p.lat), [w, e, s, n] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)]
  const size = metresApart({ lon: w, lat: s }, { lon: e, lat: n }) + Math.max(...items.map((p) => Math.max(CATALOG[p.kind].radius * 2, CATALOG[p.kind].height)))
  return { lon: (w + e) / 2, lat: (s + n) / 2, range: Math.min(6000, Math.max(least, size * 1.7)), tilt }
}
/** Spots in a part of a circle round a place, on the side that faces the camera. */
const ring = (at: Spot, metres: number, i: number, of: number, from = 120, to = 240): Spot => { const a = ((from + ((to - from) * (i + 0.5)) / of) * Math.PI) / 180; return shift(at, Math.sin(a) * metres, Math.cos(a) * metres) }

/** The plan as a string of small steps: a Starship lands, robots come out, and things get built in the order they are finished. */
export function scenes(items: Placed[], links: Link[], ships: Ship[], stages: Stage[]): Scene[] {
  const out: Scene[] = [], done = stages[0]?.done ?? new Map<string, number>()
  const mobile = (p: Placed) => !!CATALOG[p.kind].mobile, built = items.filter((p) => !mobile(p) && p.kind !== 'starship')
  /** The window something is finished in. What never is, comes with its own ship. */
  const when = (p: Placed) => (done.has(p.id) ? Math.floor(done.get(p.id)! / WINDOW + 1e-6) : windowOf(p, ships))
  const windows = [...new Set([...ships.map((s) => s.window), ...items.map((p) => windowOf(p, ships)), ...built.map(when)])].sort((a, b) => a - b)
  const shown = new Set<string>(), laid = new Set<string>(), seen = new Set<string>(), moved = new Set<Kind>()
  const roads = links.filter((l) => l.kind === 'road'), lines = links.filter((l) => l.kind !== 'road')

  const add = (s: Pick<Scene, 'window' | 'text' | 'how'> & Partial<Scene>, fresh: Placed[] = [], lay: Link[] = []) => {
    fresh.forEach((p) => shown.add(p.id)); lay.forEach((l) => laid.add(l.id))
    // Everything together: the middle of the base, without power and landing places, which stand far away.
    const close = built.filter((p) => shown.has(p.id) && !CATALOG[p.kind].nuclear && !CATALOG[p.kind].landing && p.kind !== 'solar')
    out.push({ day: null, crewAt: new Map(), view: around(close, 52, 420), ...s, fresh: new Set(fresh.map((p) => p.id)), shown: new Set(shown), links: links.filter((l) => laid.has(l.id)), freshLinks: new Set(lay.map((l) => l.id)) })
  }
  const joined = (l: Link) => [l.from, l.to].every((id) => !id || shown.has(id))

  for (const window of windows) {
    const here = ships.filter((s) => s.window === window), crew = here.reduce((n, s) => n + s.crew, 0), before = people(ships, window - 1)
    const land = items.filter((p) => p.kind === 'starship' && windowOf(p, ships) === window), brought = items.filter((p) => p.kind !== 'starship' && windowOf(p, ships) === window)
    if (crew && !before && built.some((p) => p.kind === 'habitat' && shown.has(p.id))) add({ window, how: 'rest', text: 'The base first runs with nobody there, to prove it is safe.' })
    if (here.length) {
      const first = !out.length, many = here.length > 1, some = `${crew} ${crew === 1 ? 'person' : 'people'}`
      const text = crew ? `${before ? `${crew} more ${crew === 1 ? 'person' : 'people'}` : crew === 1 ? 'The first person' : `The first ${some}`} ${crew === 1 ? 'lands' : 'land'}${many ? `, with ${here.length} Starships` : ''}.`
        : first ? many ? `The first ${here.length} Starships land.` : 'The first Starship lands. Nothing else is here yet.'
          : many ? `${here.length} more Starships land with cargo.` : 'Another Starship lands with cargo.'
      add({ window, how: 'land', text, view: around(land.slice(0, 1), 74, 230) }, land)
    }
    const out2 = brought.filter(mobile), by = land.find((p) => out2.some((o) => o.ship === p.ship)) ?? land[0]
    // The first ones get a step of their own. Later ones just join the work.
    if (out2.some((p) => !moved.has(p.kind))) {
      out2.forEach((p) => moved.add(p.kind))
      const has = (k: Kind) => out2.some((p) => p.kind === k), names = [has('robot') && 'Robots', has('digger') && 'diggers', has('rover') && 'a rover'].filter((x): x is string => !!x)
      const list = and(names), spots = new Map(by ? out2.map((p, i) => [p.id, ring(by, 20 + (i % 2) * 9, i, out2.length)] as [string, Spot]) : [])
      add({ window, how: 'out', crewAt: spots, view: by ? around([by], 62, 120) : around(out2, 62, 120),
        text: `${list[0]?.toUpperCase()}${list.slice(1)} ${names.length > 1 || !has('rover') ? 'come' : 'comes'} out${seen.size ? '.' : ' to check the ground and start the work.'}` }, out2)
    }

    // Each kind of work, in the order it is finished.
    const mine = built.filter((p) => when(p) === window), dayOf = (id: string) => done.get(id)
    const works = WORK.map((w) => ({ w, list: mine.filter((p) => w.kinds.includes(p.kind) && done.has(p.id)) })).filter((x) => x.list.length)
      .map((x) => ({ ...x, day: Math.max(...x.list.map((p) => dayOf(p.id)!)) - window * WINDOW })).sort((a, b) => a.day - b.day)
    out2.forEach((p) => shown.add(p.id))
    const robots = items.filter((p) => p.kind === 'robot' && shown.has(p.id)), diggers = items.filter((p) => p.kind === 'digger' && shown.has(p.id))
    const who = robots.length ? 'Robots' : people(ships, window) ? 'The crew' : 'Machines'
    const verbs = (t: string) => (who === 'The crew' ? t.replace(/^(\w+)/, (v) => (v === 'put' ? 'puts' : `${v}s`)) : t)
    /** Robots stand round what they are building, and diggers too. */
    const atWork = (p: Placed) => { const r = CATALOG[p.kind].radius + 5, team = [...robots.slice(0, 4), ...diggers.slice(0, 3)]; return new Map(team.map((o, i) => [o.id, ring(p, r + (i % 2) * 3, i, team.length)] as [string, Spot])) }
    works.forEach(({ w, list, day }, i) => {
      list.forEach((p) => shown.add(p.id))
      const lay = lines.filter((l) => !laid.has(l.id) && joined(l) && (dayOf(l.id) ?? Infinity) <= (i === works.length - 1 ? (window + 1) * WINDOW : window * WINDOW + day + 1))
      const mid = around(list, 58, 150)!, close = [...list].sort((a, b) => metresApart(a, mid) - metresApart(b, mid))[0]
      add({ window, day: Math.max(1, Math.ceil(day)), how: 'build', text: `${w.arrives === 'A landing pad' && diggers.length ? 'Diggers' : who} ${verbs(seen.has(w.arrives) ? w.more : w.first)}.`, crewAt: atWork(close), view: mid }, list, lay)
      seen.add(w.arrives)
    })
    const lay = [...roads, ...lines].filter((l) => !laid.has(l.id) && joined(l) && done.has(l.id) && dayOf(l.id)! < (window + 1) * WINDOW - 1e-6), road = lay.some((l) => l.kind === 'road')
    if (lay.length) add({ window, day: Math.max(1, Math.ceil(Math.max(...lay.map((l) => dayOf(l.id)!)) - window * WINDOW)), how: 'rest', text: road ? `${diggers.length ? 'Diggers clear' : 'They clear'} ${seen.has('roads') ? 'more roads' : 'roads between the buildings'}.` : `${who} ${verbs('join')} everything with cables and pipes.` }, [], lay)

    if (road) seen.add('roads')
    const waiting = mine.filter((p) => !done.has(p.id))
    if (waiting.length) {
      const names = WORK.filter((w) => waiting.some((p) => w.kinds.includes(p.kind))).map((w) => w.arrives), list = and(names.map((n, i) => (i ? n[0].toLowerCase() + n.slice(1) : n)))
      const only = names.length === 1 && !/^(Homes)$/.test(list)
      add({ window, how: 'build', text: `${list} ${only ? 'is' : 'are'} here, but still ${only ? 'needs' : 'need'} more robots or diggers to be finished.`, view: around(waiting, 58, 150) }, waiting, lines.filter((l) => !laid.has(l.id) && [l.from, l.to].every((id) => !id || shown.has(id) || waiting.some((p) => p.id === id))))
    }
  }
  if (out.length > 1) add({ window: windows.at(-1)!, how: 'rest', text: 'This is the whole base.' }, items.filter((p) => !shown.has(p.id)), links.filter((l) => !laid.has(l.id)))
  return out
}

/** How long a scene stays, and how long its things move, in milliseconds. */
export const moving = (s: Scene) => (s.how === 'rest' || !s.fresh.size ? 0 : WAIT + (s.how === 'land' ? LAND : SLIDE) + Math.min(MOST, (s.fresh.size - 1) * NEXT))
export const lasts = (s: Scene) => Math.max(2500, 1000 + s.text.length * 24, moving(s) + 600)

export type Posed = Placed & { /** Metres above where it will stand. */ lift?: number }
const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

/** Where everything in a scene is, this long after it began. */
export function pose(items: Placed[], ships: Ship[], s: Scene, ms: number): Posed[] {
  let turn = 0
  return items.map((p) => {
    if (!s.shown.has(p.id)) return p
    const goal = s.crewAt.get(p.id), to: Placed = goal ? { ...p, ...goal } : p, fresh = s.fresh.has(p.id)
    if (!fresh && !(goal && s.how === 'build')) return to
    const t = ease((ms - WAIT - (fresh ? Math.min(MOST, turn++ * NEXT) : 0)) / (s.how === 'land' ? LAND : SLIDE))
    if (t >= 1) return to
    if (p.kind === 'starship') return { ...to, lift: (1 - t) * 420 }
    const ship = standing(windowShip(p, ships), items)
    // Out of the Starship itself, or the last part of the way from it.
    if (s.how === 'out' && ship) return { ...to, lon: ship.lon + (to.lon - ship.lon) * t, lat: ship.lat + (to.lat - ship.lat) * t }
    const far = ship ? metresApart(ship, to) : 0, part = ship && far > 1 ? Math.min(1, (CATALOG[p.kind].mobile ? 30 : 70) / far) * (1 - t) : 0
    return ship ? { ...to, lon: to.lon + (ship.lon - to.lon) * part, lat: to.lat + (ship.lat - to.lat) * part } : { ...to, ...shift(to, 0, -40 * (1 - t)) }
  })
}
const windowShip = (p: Placed, ships: Ship[]) => ships.find((o) => o.id === p.ship)?.id ?? ''

interface State {
  list: Scene[] | null
  at: number
  running: boolean
  /** When this scene began. */
  since: number
  start(list: Scene[]): void
  go(at: number): void
  run(on: boolean): void
  stop(): void
}
export const usePlay = create<State>((set, get) => ({
  list: null, at: 0, running: false, since: 0,
  start: (list) => set(list.length ? { list, at: 0, running: true, since: performance.now() } : { list: null }),
  go: (at) => { const { list } = get(); if (list?.[at]) set({ at, since: performance.now() }) },
  run: (running) => set({ running }),
  stop: () => set({ list: null, running: false }),
}))
/** The scene that shows now, or null when nothing plays. */
export const sceneOf = (s: Pick<State, 'list' | 'at'>) => s.list?.[s.at] ?? null
export const yearOf = (s: Scene) => WINDOWS[s.window].year
