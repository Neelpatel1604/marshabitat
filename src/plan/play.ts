import { create } from 'zustand'
import { CATALOG, title, type Kind, type Placed } from './catalog'
import { metresApart } from './checks'
import { people, windowOf, WINDOWS, type Ship, type Stage } from './growth'
import type { Link, Spot } from './links'
import { course, legs, offset, shift, walk } from './route'
import { WINDOW } from './supply'

/** Where the camera looks: a spot, metres above the ground there, and how far off, which way and how low it looks. */
export interface Cam extends Spot { up: number; range: number; heading: number; tilt: number }
/** Something while the plan plays. It can be in the air, on a Starship's lift, half built, or loaded with cargo. */
export type Posed = Placed & {
  /** Metres above where it will stand. */ lift?: number
  /** Standing on the lift of this Starship, this many metres up. */ ride?: { ship: string; up: number }
  /** How far it is built, from 0 to 1. */ grow?: number
  /** For a truck: with a cargo box on its deck. */ load?: boolean
  /** For a Starship: how high its lift hangs, and a cargo box on its way from the lift, 0, to a truck, 1. */ up?: number; box?: number
}
export interface Scene {
  window: number
  /** Days after landing when this is finished, or null when it isn't about building. */
  day: number | null
  text: string
  /** How long it lasts, in milliseconds. */
  ms: number
  how: 'mark' | 'land' | 'unload' | 'drive' | 'build' | 'rest'
  /** What arrives now, and everything there so far with it. */
  fresh: Set<string>
  shown: Set<string>
  links: Link[]
  /** Lines that only appear at this moment, once the new things stand. */
  freshLinks: Set<string>
  linesAt: number
  /** Landing spots to draw a ring round. */
  marks: Spot[]
  /** Whether everything in view matters, so that a narrow screen must show the whole width. */
  wide?: boolean
  /** Things that are not simply in their own place at this moment. */
  pose: (ms: number) => Map<string, Partial<Posed>>
  cam: (ms: number) => Cam
}
/** Ships and tonnes in each step of a bigger plan that this one shows a part of. */
export type Waves = Record<number, { ships: number; tonnes: number; /** What it is for, to say at the end. */ goal?: string }>

/** What gets built, as one step each. The words after "Robots": the first time, and for more of the same. */
const WORK: { kinds: Kind[]; first: string; more: string; arrives: string }[] = [
  { kinds: ['reactor', 'solar'], first: 'set up power', more: 'add more power', arrives: 'Power' },
  { kinds: ['well'], first: 'drill for ice, to make water', more: 'drill another ice well', arrives: 'An ice well' },
  { kinds: ['antenna'], first: 'put up an antenna, to talk to Earth', more: 'put up another antenna', arrives: 'An antenna' },
  { kinds: ['garage'], first: 'put up a garage, to charge in', more: 'put up another garage', arrives: 'A garage' },
  { kinds: ['habitat'], first: 'build the first homes', more: 'build more homes', arrives: 'Homes' },
  { kinds: ['storage'], first: 'set up storage for food and tools', more: 'add more storage', arrives: 'Storage' },
  { kinds: ['greenhouse'], first: 'build a greenhouse', more: 'build another greenhouse', arrives: 'A greenhouse' },
  { kinds: ['fuel', 'tanks'], first: 'build the fuel plant, for the way home', more: 'make room for more fuel', arrives: 'A fuel plant' },
  { kinds: ['pad'], first: 'clear a landing pad', more: 'clear another landing pad', arrives: 'A landing pad' },
]
const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '')
const far = (m: number) => (m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1).replace('.0', '')} km`)

const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** Starts and stops gently. */
const soft = (t: number) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10) }
const during = (ms: number, from: number, to: number) => soft((ms - from) / (to - from))
/** Gathers speed, keeps it, and slows down again. */
const cruise = (ms: number, from: number, to: number) => { const x = clamp((ms - from) / (to - from)), r = 0.3, v = 1 / (1 - r); return x < r ? (v * x * x) / (2 * r) : x > 1 - r ? 1 - (v * (1 - x) ** 2) / (2 * r) : v * (x - r / 2) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const turn = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
const between = (a: Spot, b: Spot, t: number): Spot => ({ lon: mix(a.lon, b.lon, t), lat: mix(a.lat, b.lat, t) })
/** The direction from one spot to another, in degrees from north. */
const towards = (a: Spot, b: Spot) => { const [e, n] = offset(a, b); return (Math.atan2(e, n) * 180) / Math.PI }
/** A spot seen from an object: metres to its right and out of its front. */
const beside = (p: Placed, x: number, y: number): Spot => { const a = (p.heading * Math.PI) / 180; return shift(p, x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)) }
const round = (at: Spot, metres: number, degrees: number): Spot => { const a = (degrees * Math.PI) / 180; return shift(at, Math.sin(a) * metres, Math.cos(a) * metres) }

/** Between two views. Far trips rise in the middle, so that the ground doesn't rush by. */
export function blend(a: Cam, b: Cam, t: number): Cam {
  const k = soft(t), way = Math.hypot(...offset(a, b)), top = Math.max(0, Math.log(Math.max(1, Math.min(way * 1.35, 4e6)) / Math.max(a.range, b.range)))
  // It moves sideways while it is high: first when it comes closer, and last when it goes further off.
  const closer = Math.log(a.range / b.range), early = Math.min(0.32, Math.abs(closer) * 0.16), slide = soft(closer > 0 ? t / (1 - early) : (t - early) / (1 - early))
  return { ...between(a, { lon: a.lon + turn(b.lon - a.lon), lat: b.lat }, slide), up: mix(a.up, b.up, k), tilt: mix(a.tilt, b.tilt, k), heading: a.heading + turn(b.heading - a.heading) * k,
    range: Math.exp(mix(Math.log(a.range), Math.log(b.range), k) + top * Math.sin(Math.PI * k)) }
}
/** How long the view takes to go from one step to the next, while the old one goes on. Longer for a big turn, a long way, and from close by to far off. */
const HANDOVER = 2200
const handover = (a: Cam, b: Cam) => HANDOVER + Math.max(0, Math.abs(turn(b.heading - a.heading)) - 40) * 16 + Math.max(0, Math.abs(Math.log(b.range / a.range)) - 2.5) * 500 + Math.min(2600, (Math.hypot(...offset(a, b)) / Math.max(a.range, b.range)) * 170)
/** How long the change to this step takes. Never longer than the step itself. */
export const change = (list: Scene[], at: number) => Math.min(list[at].ms - 100, at ? handover(list[at - 1].cam(list[at - 1].ms), list[at].cam(0)) : 3200)
/** The view at a moment of the play. first is where the view was before it. */
export function camAt(list: Scene[], at: number, ms: number, first: Cam): Cam {
  const to = list[at].cam(ms), long = change(list, at)
  if (ms >= long) return to
  return blend(at ? list[at - 1].cam(list[at - 1].ms + ms) : first, to, ms / long)
}

/** How high the lift hangs at the cargo door, and its middle, measured out from the ship. The same as in models/objects/lift.py. */
export const DOOR = 30.7
const DECK = 7.9
/** Where a truck stands to be loaded, measured out from the ship. */
export const DOCK = 17
/** The descent, and one trip of the lift: roll on, go down, roll off, and up again for the next. */
const FALL = 6000, ON = 1000, DOWN = 3400, OFF = 1500, UP = 1500, TRIP = ON + DOWN + OFF
const HIGH = 900
/** Fast at first, then slower and slower, down to nothing at the ground. */
const height = (t: number) => HIGH * (1 - clamp(t)) ** 2.4

function around(items: Placed[], tilt: number, least: number, heading = 0): Cam | null {
  if (!items.length) return null
  const lon = items.map((p) => p.lon), lat = items.map((p) => p.lat), [w, e, s, n] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)]
  const size = metresApart({ lon: w, lat: s }, { lon: e, lat: n }) + Math.max(...items.map((p) => Math.max(CATALOG[p.kind].radius * 2, CATALOG[p.kind].height)))
  return { lon: (w + e) / 2, lat: (s + n) / 2, range: Math.min(9000, Math.max(least, size * 1.55)), tilt, heading, up: 0 }
}
/** A view that slowly goes round what it looks at. */
const drift = (c: Cam, by: number, ms: number) => (t: number): Cam => ({ ...c, heading: c.heading + by * (Math.min(t, ms + HANDOVER) / ms - 0.5) })

/** The whole plan as a string of scenes: Starships land, the lift brings robots and cargo down, trucks take it to the base, and robots build. */
export function scenes(items: Placed[], links: Link[], ships: Ship[], stages: Stage[], waves: Waves = {}): Scene[] {
  const out: Scene[] = [], done = stages[0]?.done ?? new Map<string, number>()
  const mobile = (p: Placed) => !!CATALOG[p.kind].mobile, built = items.filter((p) => !mobile(p) && p.kind !== 'starship')
  /** The window something is finished in. What never is, comes with its own ship. */
  const when = (p: Placed) => (done.has(p.id) ? Math.floor(done.get(p.id)! / WINDOW + 1e-6) : windowOf(p, ships))
  const windows = [...new Set([...ships.map((s) => s.window), ...items.map((p) => windowOf(p, ships)), ...built.map(when)])].sort((a, b) => a - b)
  const shown = new Set<string>(), laid = new Set<string>(), seen = new Set<string>()
  const roads = links.filter((l) => l.kind === 'road'), lines = links.filter((l) => l.kind !== 'road')
  const isClose = (p: Placed) => !CATALOG[p.kind].nuclear && !CATALOG[p.kind].landing && p.kind !== 'solar'
  /** The middle of the base, without power and landing places, which stand far away. */
  const home = around(built.filter(isClose), 0, 0) ?? around(built, 0, 0)

  type New = Pick<Scene, 'window' | 'text' | 'how' | 'ms' | 'cam'> & Partial<Scene> & { /** Everything goes to its own place. */ home?: boolean }
  /** Where robots and trucks were left. They stay there until something calls them, or something else needs the ground. */
  const left = new Map<string, Posed>()
  const add = (s: New, fresh: Placed[] = [], lay: Link[] = []) => {
    fresh.forEach((p) => shown.add(p.id)); lay.forEach((l) => laid.add(l.id))
    const solid = items.filter((p) => !mobile(p) && shown.has(p.id))
    for (const [id, at] of left) if (solid.some((p) => metresApart(p, at) < (p.kind === 'starship' ? (fresh.includes(p) ? 100 : 9) : CATALOG[p.kind].radius + 3))) left.delete(id)
    const stay = s.home ? [] : [...left], own = s.pose, pose = (ms: number) => { const m = own?.(ms) ?? new Map<string, Partial<Posed>>(); for (const [id, at] of stay) if (!m.has(id)) m.set(id, { ...at }); return m }
    // Never shorter than it takes to read.
    out.push({ day: null, marks: [], linesAt: 0, ...s, pose, ms: Math.max(s.ms, 2600 + s.text.length * 32), fresh: new Set(fresh.map((p) => p.id)), shown: new Set(shown), links: links.filter((l) => laid.has(l.id)), freshLinks: new Set(lay.map((l) => l.id)) })
    const end = pose(out.at(-1)!.ms)
    for (const p of items) if (mobile(p) && end.has(p.id)) { const { lon, lat, heading, load } = { ...p, ...end.get(p.id) } as Posed; left.set(p.id, { ...p, lon, lat, heading, load }) }
  }
  const wide = (heading = 0, ms = 6000, by = 16) => {
    const c = around(built.filter((p) => shown.has(p.id) && isClose(p)), 58, 380, heading) ?? around(items.filter((p) => shown.has(p.id)), 58, 380, heading)!
    return { ms, cam: drift({ ...c, range: c.range * 0.72 }, by, ms) }
  }
  const joined = (l: Link) => [l.from, l.to].every((id) => !id || shown.has(id))

  /** Unloading is shown for the first few landings only, as it looks the same after that. */
  let unloads = 0
  for (const window of windows) {
    const here = ships.filter((s) => s.window === window), crew = here.reduce((n, s) => n + s.crew, 0), before = people(ships, window - 1), first = !out.length
    const land = items.filter((p) => p.kind === 'starship' && windowOf(p, ships) === window), brought = items.filter((p) => p.kind !== 'starship' && windowOf(p, ships) === window)
    if (crew && !before && built.some((p) => p.kind === 'habitat' && shown.has(p.id))) add({ window, how: 'rest', text: 'The base first runs with nobody there, to prove it is safe.', ...wide(20) })
    const riders = (p: Placed) => brought.filter((o) => o.ship === p.ship && mobile(o))
    // The ship to watch is the one that brings the most kinds of robots and vehicles.
    const kindsOn = (p: Placed) => new Set(riders(p).map((o) => o.kind)).size + (!first && riders(p).some((o) => o.kind === 'truck') ? 3 : 0)
    const main = [...land].sort((a, b) => kindsOn(b) - kindsOn(a))[0], wave = waves[window], n = here.length
    if (n) {
      const part = !!wave && wave.ships > n, some = `${crew} ${crew === 1 ? 'person' : 'people'}`
      const what = crew ? `${before ? `${crew} more ${crew === 1 ? 'person' : 'people'}` : crew === 1 ? 'The first person' : `The first ${some}`} ${crew === 1 ? 'lands' : 'land'}${n > 1 ? `, with ${n} Starships` : ''}.`
        : part ? `${wave.ships} Starships land on Mars, with up to ${wave.tonnes} tonnes each. ${n === 1 ? 'This one brings' : `These ${n} bring`} cargo for our base.`
          : `${first ? n > 1 ? `The first ${n}` : 'The first' : n > 1 ? `${n} more` : 'Another'} ${n > 1 ? 'Starships land' : 'Starship lands'}${wave ? `, with up to ${wave.tonnes} tonnes of cargo each` : first ? '' : ' with cargo'}.`
      if (!main) add({ window, how: 'rest', text: what, ...(shown.size ? wide() : { ms: 4000, cam: () => ({ lon: items[0]?.lon ?? 0, lat: items[0]?.lat ?? 0, up: 0, range: 600, heading: 0, tilt: 55 }) }) })
      else {
        const near = land.filter((p) => metresApart(p, main) < 12000), gone = home ? metresApart(home, main) : 0
        if (first) {
          const c = around([...near, ...(home && gone < 12000 ? [{ ...main, ...home }] : [])], 48, 500)!
          const list = near.length > 1 ? `The first ${near.length} Starships will land inside the blue rings.` : 'The first Starship will land inside the blue ring.'
          add({ window, how: 'mark', wide: true, ms: 6000, marks: near, text: `${list} ${home && gone > 300 && gone < 12000 ? `${wave ? 'The ground there is flat, and' : near.length > 1 ? 'They are' : 'It is'}${wave || near.length > 1 ? ' at least' : ''} ${far(Math.min(...near.map((p) => metresApart(p, home))))} from where the base will stand.` : ''}`.trim(), cam: drift(c, 12, 6000) })
        }
        const others = near.filter((p) => p !== main), many = others.length > 4
        /** Ships come down one after another. */
        const falling = (list: Placed[], start: number, gap: number) => (ms: number) => new Map(list.map((p, i) => [p.id, { lift: height((ms - start - i * gap) / FALL), up: DOOR }] as [string, Partial<Posed>]))
        if (many) {
          const gap = Math.min(700, 9000 / others.length), ms = 1200 + FALL + gap * others.length + 800, c = around(near, 66, 900)!
          add({ window, how: 'land', wide: true, ms, marks: near, text: what, pose: falling(others, 1200, gap), cam: drift({ ...c, range: c.range * 0.8 }, 22, ms) }, others)
        }
        const last = many ? [main] : [main, ...others], fall = falling(last, 2400, 900), ms = 2400 + FALL + 900 * (last.length - 1) + 1400
        // Seen from the side, with the cargo door towards the camera.
        const side = main.heading + 180 + 38
        const sky = (t: number) => { const h = height((t - 2400) / FALL); return Math.min(h, 160) }
        add({ window, how: 'land', ms, marks: last, text: many ? `${title(main)} comes down ${home && gone < 12000 ? `${far(gone)} from the base` : 'too'}.` : what, pose: fall,
          cam: (t) => ({ lon: main.lon, lat: main.lat, up: 27 + sky(t) * 0.55, range: 175 + sky(t) * 1.1, tilt: 82, heading: side + 10 * during(t, 0, ms + HANDOVER) }) }, last)
      }
    }

    // The lift: first the small ones together, then rovers and trucks one at a time. Without any, a cargo box.
    const mine = built.filter((p) => when(p) === window), site = [...mine].filter((p) => done.has(p.id)).sort((a, b) => done.get(a.id)! - done.get(b.id)!)[0]
    const rest = brought.filter((p) => mobile(p)), stand = new Map<string, Placed>()
    let truck = items.find((p) => p.kind === 'truck' && shown.has(p.id))
    if (main && !crew && brought.length && unloads++ < 3) {
      const own = riders(main), small = own.filter((p) => p.kind === 'robot' || p.kind === 'digger').slice(0, 4), large = own.filter((p) => p.kind === 'rover' || p.kind === 'truck').slice(0, 2)
      const trips: Placed[][] = [...(small.length ? [small] : []), ...large.map((p) => [p])], box = !large.some((p) => p.kind === 'truck') && brought.some((p) => !mobile(p)) && !first
      truck = large.find((p) => p.kind === 'truck') ?? truck
      const carries = !!truck && brought.some((p) => !mobile(p)), count = trips.length + (box ? 1 : 0)
      const long = (i: number) => i * (TRIP + UP)
      const lift = (t: number) => {
        const i = Math.min(count - 1, Math.max(0, Math.floor(t / (TRIP + UP)))), s = t - long(i)
        const down = DOOR * (1 - during(s, ON, ON + DOWN))
        return i < count - 1 ? Math.max(down, DOOR * during(s, TRIP, TRIP + UP)) : down
      }
      /** Where each one stands at the end, spread out in front of the lift. */
      const spots = new Map<string, { x: number; y: number }>()
      trips.forEach((l, i) => l.forEach((p, k) => { const s = { x: (k - (l.length - 1) / 2) * 4.6 + (large.includes(p) ? [-9, 9, 0][i % 3] : 0), y: 21 + (k % 2) * 3 + i * 2 }; spots.set(p.id, s); stand.set(p.id, { ...p, ...beside(main, s.x, s.y), heading: main.heading }) }))
      if (box && truck) stand.set(truck.id, { ...truck, ...beside(main, 0, DOCK), heading: main.heading })
      if (count) {
        const total = long(count - 1) + TRIP + 1100, names = [small.some((p) => p.kind === 'robot') && 'robots', small.some((p) => p.kind === 'digger') && 'diggers', large.some((p) => p.kind === 'rover') && 'a rover', large.some((p) => p.kind === 'truck') && (carries ? 'a truck with cargo' : 'a truck'), box && 'the cargo'].filter((x): x is string => !!x)
        const start = 700, side = main.heading + 180
        add({
          window, how: 'unload', ms: start + total, text: `The lift brings ${and(names)} down from the cargo door.`,
          pose: (real) => {
            const t = real - start, m = new Map<string, Partial<Posed>>(land.map((p) => [p.id, { up: DOOR }]))
            const s = t - long(count - 1), slide = during(s, ON + DOWN + 200, TRIP + 300)
            m.set(main.id, { up: lift(t), ...(box && s > -600 && slide < 1 ? { box: slide } : {}) })
            trips.forEach((l, i) => l.forEach((p, k) => {
              const s = t - long(i), big = large.includes(p), x0 = big ? 0 : (k - (l.length - 1) / 2) * 1.25, y0 = big ? DECK : DECK + (k % 2 ? 1.2 : -1.2), end = spots.get(p.id)!
              const y = s < ON + DOWN ? mix(-0.5, y0, during(s, 0, ON)) : mix(y0, end.y, during(s, ON + DOWN, TRIP)), x = mix(x0, end.x, during(s, ON + DOWN + 500, TRIP + 100))
              const at = { ...beside(main, x, y), heading: main.heading, load: carries && p.kind === 'truck' }
              m.set(p.id, y < 11 ? { ...at, ride: { ship: main.id, up: lift(t) } } : { ...at, lift: 0.62 * (1 - clamp((y - 11) / 3)) })
            }))
            // The truck backs up to the lift.
            if (box && truck) m.set(truck.id, { ...beside(main, 0, DOCK + 150 * (1 - during(real, 0, start + long(count - 1) + ON + DOWN))), heading: main.heading, load: slide >= 1 })
            return m
          },
          // Close to the door first, then down along with the lift.
          cam: (real) => {
            const t = Math.min(real - start, total), h = lift(t) / DOOR, at = beside(main, 0, 9)
            return { ...at, up: 2 + h * (DOOR + 0.5), range: mix(40, 33, h), tilt: mix(76, 83, h), heading: side + 34 + 16 * during(real, 0, start + total + HANDOVER) }
          },
        }, [...own, ...(box ? [] : [])])
      }
    }
    rest.forEach((p) => shown.add(p.id))

    // From the ship to the base: the truck with cargo, or the first robots and their rover.
    const goal = first && !site ? home && { ...home, r: 0 } : site && { ...site, r: CATALOG[site.kind].radius }
    if (main && goal && !crew && stand.size) {
      const lead = truck && stand.has(truck.id) && !first ? truck : [...stand.values()].sort((a, b) => CATALOG[b.kind].radius - CATALOG[a.kind].radius)[0], way = metresApart(main, goal)
      if (lead && way > 150 && way < 9000) {
        const loaded = lead.kind === 'truck', from = stand.get(lead.id) ?? lead, head = towards(from, goal), to = round(goal, goal.r + 14, head + 180), ms = Math.min(14000, Math.max(8000, way * 9))
        const where = site?.kind === 'reactor' ? 'where the reactors will stand' : site?.kind === 'solar' ? 'where the solar panels will stand' : site && home && metresApart(site, home) > 500 ? 'the building site' : 'the base'
        const team = [...stand.values()].filter((p) => p.id !== lead.id)
        add({
          window, how: 'drive', ms, text: loaded ? `The truck takes the cargo to ${where}, ${far(way)} away.` : `They ${lead.kind === 'robot' ? 'walk' : 'drive'} ${far(way)} to where the base will stand. There they check the ground and look for buried ice.`,
          pose: (t) => {
            const k = cruise(t, 300, ms - 500), m = new Map<string, Partial<Posed>>()
            m.set(lead.id, { ...between(from, to, k), heading: from.heading + turn(head - from.heading) * during(t, 0, 1700), load: loaded })
            team.forEach((p, i) => {
              const goalAt = round(to, 9 + i * 3.2, head + 180 + (i % 2 ? 48 : -48)), q = cruise(t, 500 + i * 160, ms - 300)
              m.set(p.id, { ...between(p, goalAt, q), heading: p.heading + turn(head - p.heading) * during(t, 0, 1700) })
            })
            return m
          },
          cam: (t) => ({ ...between(from, to, cruise(t, 300, ms - 500)), up: 1.5, range: mix(34, 52, during(t, 0, ms)) * (lead.kind === 'robot' ? 0.6 : 1) + Math.min(lead.kind === 'robot' ? 25 : 80, way / 14) * Math.sin(Math.PI * clamp(t / ms)) ** 2, tilt: 72, heading: head + mix(148, 38, during(t, 0, ms + HANDOVER)) }),
        })
      }
    }

    // Each kind of work, in the order it is finished.
    const dayOf = (id: string) => done.get(id)
    const works = WORK.map((w) => ({ w, list: mine.filter((p) => w.kinds.includes(p.kind) && done.has(p.id)) })).filter((x) => x.list.length)
      .map((x) => ({ ...x, day: Math.max(...x.list.map((p) => dayOf(p.id)!)) - window * WINDOW })).sort((a, b) => a.day - b.day)
    const robots = items.filter((p) => p.kind === 'robot' && shown.has(p.id)), diggers = items.filter((p) => p.kind === 'digger' && shown.has(p.id))
    const who = robots.length ? 'Robots' : people(ships, window) ? 'The crew' : 'Machines'
    const verbs = (t: string) => (who === 'The crew' ? t.replace(/^(\w+)/, (v) => (v === 'put' ? 'puts' : `${v}s`)) : t)
    const carrier = items.find((p) => p.kind === 'truck' && shown.has(p.id))
    /** Things rise while robots move round them. The view starts close and ends with all of it. */
    const atWork = (list: Placed[], cargoToo: boolean, start: number) => {
      const wideAll = around(list, 60, 110)!, all = { ...wideAll, range: Math.max(95, wideAll.range * 0.78) }, close = [...list].sort((a, b) => metresApart(a, all) - metresApart(b, all))[0], { radius, height: tall, nuclear } = CATALOG[close.kind]
      const order = [...list].sort((a, b) => metresApart(a, close) - metresApart(b, close)), each = 2800, gap = Math.min(500, 4200 / list.length), ms = start + each + gap * (list.length - 1) + 1900
      const r = (nuclear ? 6 : Math.max(CATALOG[close.kind].foot?.w ?? 0, CATALOG[close.kind].foot?.d ?? 0) / 2) + 4, team = [...robots.slice(0, 4), ...diggers.slice(0, 2)]
      const tight = Math.max(38, radius * 2.7, tall * 2.7), view: Cam = { lon: close.lon, lat: close.lat, up: tall * 0.3, range: tight, tilt: 70, heading: all.heading - 18 }
      return {
        ms, linesAt: ms - 1900,
        pose: (t: number) => {
          const m = new Map<string, Partial<Posed>>(order.map((p, i) => [p.id, { grow: during(t, start + i * gap, start + i * gap + each) }]))
          team.forEach((o, i) => {
            const a = 112 + (136 * (i + 0.5)) / team.length + 13 * Math.sin(t / 1700 + i * 2.1), at = round(close, r + (i % 2) * 2.5, a)
            m.set(o.id, { ...at, heading: a + 180 })
          })
          if (cargoToo && carrier) m.set(carrier.id, { ...round(close, r + 9, 262), heading: 340, load: t < start + 500 })
          return m
        },
        cam: (t: number): Cam => { const k = during(t, start + each * 0.5, ms); return { ...blend(view, { ...all, up: 0 }, k), heading: view.heading + 30 * clamp(t / (ms + HANDOVER)) } },
      }
    }
    works.forEach(({ w, list, day }, i) => {
      list.forEach((p) => shown.add(p.id))
      const lay = lines.filter((l) => !laid.has(l.id) && joined(l) && (dayOf(l.id) ?? Infinity) <= (i === works.length - 1 ? (window + 1) * WINDOW : window * WINDOW + day + 1))
      add({ window, day: Math.max(1, Math.ceil(day)), how: 'build', text: `${w.arrives === 'A landing pad' && diggers.length ? 'Diggers' : who} ${verbs(seen.has(w.arrives) ? w.more : w.first)}.`, ...atWork(list, w.arrives !== 'A landing pad', i ? 1500 : 2800) }, list, lay)
      seen.add(w.arrives)
      // Nobody waits next to a landing pad.
      if (w.arrives === 'A landing pad') for (const [id, at] of left) if (list.some((p) => metresApart(p, at) < 200)) left.delete(id)
    })
    const lay = [...roads, ...lines].filter((l) => !laid.has(l.id) && joined(l) && done.has(l.id) && dayOf(l.id)! < (window + 1) * WINDOW - 1e-6), road = lay.filter((l) => l.kind === 'road').map((l) => course(l, items)).sort((a, b) => sum(legs(b)) - sum(legs(a)))[0]
    if (lay.length) {
      const day = Math.max(1, Math.ceil(Math.max(...lay.map((l) => dayOf(l.id)!)) - window * WINDOW)), text = road ? `${diggers.length ? 'Diggers clear' : 'They clear'} ${seen.has('roads') ? 'more roads' : 'roads between the buildings'}.` : `${who} ${verbs('join')} everything with cables and pipes.`
      const path = road && diggers.length ? walk(road, 4) : []
      if (path.length > 2) {
        const ms = 7500, along = (k: number) => { const f = clamp(k) * 0.8 * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)); return { ...between(path[i].at, path[i + 1].at, f - i), heading: towards(path[i].at, path[i + 1].at) } }
        add({ window, day, how: 'rest', text, ms,
          pose: (t) => new Map(diggers.slice(0, 3).map((d, i) => { const at = along(during(t, 0, ms) - 0.012 * (i + 1)); return [d.id, { ...round(at, 2.2, at.heading + (i % 2 ? 90 : -90)), heading: at.heading }] })),
          cam: (t) => ({ ...along(during(t, 0, ms)), up: 0, range: mix(60, 190, during(t, 0, ms)), tilt: 64, heading: along(0.5).heading + mix(35, 5, during(t, 0, ms + HANDOVER)) }) }, [], lay)
      } else add({ window, day, how: 'rest', text, ...wide(10) }, [], lay)
      if (road) seen.add('roads')
    }

    const waiting = mine.filter((p) => !done.has(p.id))
    if (waiting.length) {
      const names = WORK.filter((w) => waiting.some((p) => w.kinds.includes(p.kind))).map((w) => w.arrives), list = and(names.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)))
      const only = names.length === 1 && !/^(Homes)$/.test(list)
      add({ window, how: 'rest', ms: 5500, text: `${list} ${only ? 'is' : 'are'} here, but still ${only ? 'needs' : 'need'} more robots or diggers to be finished.`, cam: drift(around(waiting, 60, 110)!, 14, 5500) }, waiting, lines.filter((l) => !laid.has(l.id) && [l.from, l.to].every((id) => !id || shown.has(id) || waiting.some((p) => p.id === id))))
    }
  }
  if (out.length > 1) {
    const goal = Object.entries(waves).filter(([w]) => +w <= windows.at(-1)!).map(([, w]) => w.goal).at(-1)
    items.forEach((p) => shown.add(p.id))
    add({ window: windows.at(-1)!, how: 'rest', home: true, text: `This is the whole base.${goal ? ` ${goal}` : ''}`, ...wide(-10, 7000, 30) }, [], links.filter((l) => !laid.has(l.id)))
  }
  return out
}
/** Metres that robots and trucks move in view between two steps. */
const NEARBY = 300
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)

/** Every object where it is at this moment. What hasn't come yet keeps its place, and is hidden by the map. */
export function posed(items: Placed[], list: Scene[], at: number, ms: number): Posed[] {
  const s = list[at], m = s.pose(ms), old = at ? list[at - 1] : null, long = old ? change(list, at) : 0
  // What was there in the step before goes on from its place then. It drives a short way, and for a long one it changes place while the view is halfway between.
  if (old && ms < long) {
    const was = old.pose(old.ms), k = cruise(ms, 0, long), view = camAt(list, at, ms, old.cam(0))
    for (const p of items) {
      if (!old.shown.has(p.id) || !(was.has(p.id) || m.has(p.id))) continue
      const a: Posed = { ...p, ...was.get(p.id) }, b: Posed = { ...p, ...m.get(p.id) }
      if (p.kind === 'starship') { if ((a.up ?? 0) !== (b.up ?? 0)) m.set(p.id, { ...m.get(p.id), up: mix(a.up ?? 0, b.up ?? 0, k) }); continue }
      if (!CATALOG[p.kind].mobile || b.ride) continue
      const way = metresApart(a, b)
      if (way > NEARBY) { if (metresApart(a, view) < metresApart(b, view)) m.set(p.id, { ...a }) }
      else if (way > 0.05) {
        // It turns to where it goes, and at the end to where it should look.
        const head = way > 4 ? a.heading + turn(towards(a, b) - a.heading) * during(ms, 0, long * 0.25) : a.heading
        m.set(p.id, { ...b, ...between(a, b, k), heading: head + turn(b.heading - head) * during(ms, long * 0.7, long) })
      }
    }
  }
  return m.size ? items.map((p) => { const q = m.get(p.id); return q ? { ...p, ...q } : p }) : items
}

/** How far the play is. Kept out of the store, as it changes with every picture and the page doesn't need to know. */
export const clock = { ms: 0 }
interface State {
  list: Scene[] | null
  at: number
  running: boolean
  /** Where the view was before it began. */
  first: Cam
  start(list: Scene[], first: Cam): void
  /** Moves the clock on, and to the next scene when it is time. */
  tick(ms: number): void
  go(at: number, ms?: number): void
  run(on: boolean): void
  stop(): void
}
export const usePlay = create<State>((set, get) => ({
  list: null, at: 0, running: false, first: { lon: 0, lat: 0, up: 0, range: 1000, heading: 0, tilt: 0 },
  start: (list, first) => { clock.ms = 0; set(list.length ? { list, at: 0, running: true, first } : { list: null, running: false }) },
  tick: (ms) => {
    const { list, at, running } = get()
    if (!list || !running) return
    clock.ms += ms
    if (clock.ms < list[at].ms) return
    if (at === list.length - 1) { clock.ms = list[at].ms; set({ running: false }) } else { clock.ms -= list[at].ms; set({ at: at + 1 }) }
  },
  go: (at, ms = 0) => { if (get().list?.[at]) { clock.ms = ms; set({ at }) } },
  run: (running) => { if (get().running !== running) set({ running }) },
  stop: () => { if (get().list) set({ list: null, running: false }) },
}))
/** The scene that shows now, or null when nothing plays. */
export const sceneOf = (s: Pick<State, 'list' | 'at'>) => s.list?.[s.at] ?? null
/** Whether it has played to the end. */
export const over = (s: Pick<State, 'list' | 'at' | 'running'>) => !!s.list && !s.running && s.at === s.list.length - 1 && clock.ms >= s.list[s.at].ms
/** How much has played, from 0 to 1. */
export const played = ({ list, at }: Pick<State, 'list' | 'at'>) => (list ? (sum(list.slice(0, at).map((s) => s.ms)) + clock.ms) / sum(list.map((s) => s.ms)) : 0)
/** The year a scene is in. Ships that leave late in a year land in the next one. */
export function yearOf(s: Scene, flight = 180) {
  const { year, leaves } = WINDOWS[s.window], lands = new Date(Date.parse(`${leaves} UTC`) + flight * 864e5).getUTCFullYear()
  return lands > year ? `${year}–${String(lands).slice(2)}` : `${year}`
}
