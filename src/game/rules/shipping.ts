import { CATALOG, KINDS, type Kind } from '../../plan/catalog'
import { check, padUnder } from '../../plan/checks'
import { tonnes } from '../../plan/growth'
import type { Spot } from '../../plan/links'
import { shift } from '../../plan/route'
import { START } from '../../plan/settings'
import { CREW, RESOURCES, WINDOW_DAYS, type GameItem, type GameShip, type GameState, type Manifest, type Resource, type Rule, type Tick, type Unit } from '../types'
import { goalsOf } from './crew'
import { nextId, running } from './kit'

const SHIPS = 2, HOLD = START.payload * 1000
/** The order closes when the ships have to leave Earth. */
const CLOSES = WINDOW_DAYS - START.flight
/** The last day people can come, on a small ship that leaves 60 days after the others. */
const LATE = WINDOW_DAYS + 60, LATE_LEAVES = LATE - START.flight
/** Room for sums that don't come out exactly round. */
const BIT = 1e-6

/** A storage is weighed empty, because its food is counted in the stores. */
const kg = (k: Kind) => tonnes(k, { packed: 0 }) * 1000
export const massOf = (m: Manifest) => KINDS.reduce((a, k) => a + (m.kinds[k] ?? 0) * kg(k), 0) + RESOURCES.reduce((a, r) => a + (r === 'energy' ? 0 : m.stores[r] ?? 0), 0)
/** What all ships of one window can carry together, in kg. */
export const roomOf = (_s: GameState) => SHIPS * HOLD

const empty = (crew = 0): Manifest => ({ kinds: {}, stores: {}, crew })

/** Shares an order out over the ships, largest pieces first. null when it doesn't fit. */
function pack(m: Manifest): Manifest[] | null {
  const holds = Array.from({ length: SHIPS }, () => ({ m: empty(), left: HOLD }))
  for (const k of [...KINDS].sort((a, b) => kg(b) - kg(a))) for (let n = m.kinds[k] ?? 0; n > 0; n--) {
    const h = holds.find((o) => o.left + BIT >= kg(k))
    if (!h) return null
    h.m.kinds[k] = (h.m.kinds[k] ?? 0) + 1; h.left -= kg(k)
  }
  for (const r of RESOURCES) {
    let rest = m.stores[r] ?? 0
    for (const h of holds) {
      const part = Math.min(rest, Math.max(0, h.left))
      if (part > BIT) { h.m.stores[r] = part; h.left -= part; rest -= part }
    }
    if (rest > BIT) return null
  }
  return holds.map((h) => h.m).filter((o) => massOf(o) > 0)
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** A clean copy of what a player sent, or a reason why not. */
function read(d: unknown): Manifest | string {
  if (!isObject(d) || !isObject(d.kinds) || !isObject(d.stores)) return 'That order can’t be read.'
  if (d.crew !== 0 && d.crew !== CREW) return `Either nobody flies, or all ${CREW} people do.`
  const m = empty()
  for (const [k, n] of Object.entries(d.kinds)) {
    if (!KINDS.includes(k as Kind)) return 'There is no such thing to order.'
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) return 'Order whole pieces, 0 or more.'
    if (!n) continue
    if (k === 'starship') return 'You can’t order a Starship. Your cargo comes on two of them.'
    if (k === 'pad') return 'Landing pads are made from Mars soil, so they don’t need a ship.'
    // Stops a huge number before it is packed piece by piece.
    if (n * kg(k as Kind) > SHIPS * HOLD) return tooHeavy
    m.kinds[k as Kind] = n
  }
  for (const [r, n] of Object.entries(d.stores)) {
    if (!RESOURCES.includes(r as Resource)) return 'There is no such thing to order.'
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return 'Order 0 kg or more.'
    if (!n) continue
    if (r === 'energy') return 'Energy can’t be sent. Order solar fields or reactors.'
    m.stores[r as Resource] = n
  }
  return m
}
const tooHeavy = `That is too heavy. The two ships carry ${START.payload} tonnes each.`

/** A finished pad with nothing on it, or the nearest open ground that keeps every safe distance. */
function landingSpot(s: GameState, ship: GameItem): Spot {
  const pad = s.items.find((p) => p.kind === 'pad' && running(p) && !s.items.some((o) => padUnder(o, [p])))
  if (pad) return { lon: pad.lon, lat: pad.lat }
  // Starts in the west and goes round, so the ships stay near each other and leave the other side free.
  for (let far = 1500; far <= 8000; far += 100) for (let turn = 270; turn < 630; turn += 15) {
    const a = (turn * Math.PI) / 180, at = shift(s.site, Math.sin(a) * far, Math.cos(a) * far)
    if (!check({ ...ship, ...at }, s.items, () => undefined).length) return at
  }
  return shift(s.site, -8000, 0)
}

const add = (s: GameState, kind: Kind, at: Spot, heading: number, ship: string): GameItem => {
  const n = s.items.reduce((a, p) => (p.kind === kind ? Math.max(a, p.n) : a), 0) + 1
  const p: GameItem = { id: nextId(s, kind), kind, n, lon: at.lon, lat: at.lat, heading, ship, built: 1, health: 1 }
  s.items.push(p)
  return p
}

/** Puts a ship on the ground and unpacks it. */
function land(s: GameState, ship: GameShip) {
  const m = ship.manifest
  const at = landingSpot(s, { id: '', kind: 'starship', n: 0, ...s.site, heading: 0, built: 1, health: 1 })
  ship.item = add(s, 'starship', at, 0, ship.id).id
  ship.landed = true
  let spot = 0
  for (const k of KINDS) {
    const n = m.kinds[k] ?? 0
    if (!n) continue
    if (!CATALOG[k].mobile) { s.stock[k] = (s.stock[k] ?? 0) + n; continue }
    for (let i = 0; i < n; i++, spot++) {
      // Rings of 24 round the ship, wide enough apart that nothing touches, and clear of a pad.
      const far = 40 + 12 * Math.floor(spot / 24), turn = (spot % 24) * 15, a = (turn * Math.PI) / 180
      const p = add(s, k, shift(at, Math.sin(a) * far, Math.cos(a) * far), turn, ship.id)
      // A unit has the same id as its item.
      s.units.push({ id: p.id, kind: k as Unit['kind'], lon: p.lon, lat: p.lat, heading: turn, charge: 1, task: null, goal: null, state: 'idle' })
    }
  }
  for (const r of RESOURCES) s.stores[r] += m.stores[r] ?? 0
  if (m.crew) s.crew.there = m.crew
}

const launch = (s: GameState, window: number, lands: number, manifest: Manifest) => {
  const ship: GameShip = { id: nextId(s, 'ship'), window, lands, landed: false, manifest, item: null }
  s.ships.push(ship)
  return ship
}

/** Our own choice of what comes first: enough to start a base for four. The food lasts four people under a year, so players have to order more. */
const KIT: Manifest[] = [
  { kinds: { robot: 3, digger: 3, truck: 1, reactor: 1, solar: 2, well: 1, antenna: 1 }, stores: { parts: 2000 }, crew: 0 },
  { kinds: { habitat: 1, garage: 1, storage: 1 }, stores: { food: 3000, water: 1000, oxygen: 500 }, crew: 0 },
]
/** Lands the first two ships. */
export function begin(s: GameState) {
  for (const m of KIT) land(s, launch(s, 0, 0, structuredClone(m)))
}

/** True on the one tick that passes this day. The small shift keeps rounding from missing or repeating it. */
const passes = (s: GameState, t: Tick, day: number) => s.day >= day - BIT && s.day - t.days < day - BIT
const over = (s: GameState, day: number) => s.day >= day - BIT
const crewFlies = (s: GameState) => s.crew.there > 0 || s.ships.some((o) => o.manifest.crew > 0)
const open = (s: GameState, t: Tick) => goalsOf(s, t.flow).filter((g) => !g.ok).length

/** The order closes and the ships leave. People only come along when the base is ready. */
function leave(s: GameState, t: Tick) {
  const loads = pack(s.order) ?? [], wanted = s.order.crew > 0 && !crewFlies(s), missing = wanted ? open(s, t) : 0, fly = wanted && !missing
  if (fly) { if (!loads.length) loads.push(empty()); loads[0].crew = CREW }
  for (const m of loads) launch(s, 1, WINDOW_DAYS, m)
  // Those who wait stay on the list for the small ship.
  s.order = empty(fly ? 0 : s.order.crew)
  if (loads.length) t.log('info', `${loads.length === 1 ? 'One Starship has' : 'Two Starships have'} left Earth${fly ? ` with ${CREW} people` : ''}. Landing on day ${WINDOW_DAYS}.`)
  else t.log('warn', 'Nothing was ordered, so no cargo is coming.')
  if (missing) t.log('warn', `The base isn’t ready for people: ${missing} ${missing === 1 ? 'goal is' : 'goals are'} still open. They get one more chance on day ${LATE}.`)
  else if (!fly) t.log('warn', `No people are coming yet. You can still ask for them until day ${LATE_LEAVES}.`)
}

function step(s: GameState, t: Tick) {
  for (const left of [60, 14]) if (passes(s, t, CLOSES - left)) t.log('warn', `The next order closes in ${left} days.`)
  if (passes(s, t, CLOSES)) leave(s, t)
  if (passes(s, t, LATE_LEAVES) && !crewFlies(s)) {
    if (s.order.crew) {
      launch(s, 1, LATE, empty(CREW)); s.order.crew = 0
      t.log('info', `A small ship has left Earth with ${CREW} people. It can land on day ${LATE}, but only if the base is ready.`)
    } else t.log('bad', 'The last ship for people has left without them.')
  }
  for (const ship of s.ships) {
    if (ship.landed) continue
    const late = ship.lands >= LATE
    // The last ship for people is never held up, as no other would come.
    if (!late && over(s, ship.lands)) for (const e of s.events) {
      if (e.kind === 'delay' && e.from <= s.day && e.until > s.day && (!e.target || e.target === ship.id)) ship.lands = Math.max(ship.lands, ship.manifest.crew ? Math.min(e.until, LATE - 1) : e.until)
    }
    if (!over(s, ship.lands)) continue
    if (late && ship.manifest.crew && open(s, t)) {
      if (passes(s, t, LATE)) t.log('bad', 'The base isn’t ready, so the people can’t land.')
      continue
    }
    land(s, ship)
    t.log('good', ship.manifest.crew ? `A Starship landed with ${ship.manifest.crew} people.` : 'A Starship landed. Its cargo is ready to use.')
  }
}

export const shipping: Rule = {
  step,
  commands: {
    order: (s, c) => {
      if (over(s, CLOSES)) return 'The last cargo order has closed.'
      const m = read(c.manifest)
      if (typeof m === 'string') return m
      if (massOf(m) > roomOf(s) + BIT) return tooHeavy
      if (!pack(m)) return `The pieces don’t fit. Each ship carries ${START.payload} tonnes, and pieces can’t be split.`
      // People are chosen with the crew command, so that two players editing at once don't undo it.
      s.order = { ...m, crew: s.order.crew }
    },
    crew: (s, c, { player, log }) => {
      if (c.crew !== 0 && c.crew !== CREW) return `Either nobody flies, or all ${CREW} people do.`
      if (crewFlies(s)) return s.crew.there ? 'The people are already here.' : 'The people are already on their way.'
      if (over(s, LATE_LEAVES)) return 'The last ship for people has left.'
      if (s.order.crew === c.crew) return
      s.order.crew = c.crew
      log('info', c.crew ? `${CREW} people will fly on the next ship, if the base is ready.` : 'No people will fly on the next ship.', player.id)
    },
  },
}
