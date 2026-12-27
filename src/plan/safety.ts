import { title, type Kind, type Placed } from './catalog'
import { padUnder } from './checks'
import { firstCargo, moveCrew, people, stages, windowOf, WINDOWS, type Ship, type Stage } from './growth'
import type { Link } from './links'
import type { SettingKey, Settings } from './settings'
import { networks, PACKED, report, SHIP_FUEL, supplies, WINDOW, type Line, type Supply } from './supply'

/** Mars radiation under this much soil, compared with open ground.
 *  From Zhang and others, 2022, with a quiet sun: 250 mSv a year in the open, 100 at 1.55 m and 50 at 2.15 m.
 *  Shallow soil can make it worse, so it gets no credit until that curve drops below the open-ground level. */
export const underSoil = (metres: number) => Math.min(1, (100 * 2 ** ((1.55 - metres) / 0.6)) / 250)

export interface Dose { flights: number; stay: number; total: number; ok: boolean; /** Longest flight that keeps the trip under the limit, or null if none does. */ longest: number | null }
/** Radiation one person gets from the whole trip, in mSv. Solar storms are not counted. */
export function dose(s: Settings): Dose {
  const inside = s.shelter / 24, stay = s.stay * s.ground * (1 - inside + inside * underSoil(s.cover)), flights = 2 * s.flight * s.space, total = flights + stay
  const longest = Math.floor((s.limit - stay) / (2 * s.space))
  return { flights, stay, total, ok: total <= s.limit, longest: longest >= 60 ? longest : null }
}

export type CheckName = 'Landing works' | 'The base ran empty' | 'The way home is ready' | 'Something can break' | 'A supply ship can be lost' | 'Radiation'
export interface Check { name: CheckName; ok: boolean; text: string; fix?: string }

const VITAL = ['Room', 'Oxygen', 'Power', 'Water']
const plain = new Intl.NumberFormat('en'), n0 = (v: number) => plain.format(Math.round(v))
const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '')
const some = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

interface Plan { items: Placed[]; links: Link[]; ships: Ship[]; s: Settings }
/** What was finished by a certain day. */
function by(day: number, { items, links }: Plan, done: Map<string, number>) {
  const ok = (o: { id: string }) => (done.get(o.id) ?? Infinity) <= day + 1e-6
  return { items: items.filter(ok), links: links.filter(ok) }
}
/** Settings that change when things are finished, or the trip, but not what a finished base makes. */
const NOT_SUPPLY: SettingKey[] = ['flight', 'cover', 'setup', 'dig', 'payload', 'first', 'stay', 'shelter', 'space', 'ground', 'limit']
let kept: { items: Placed[]; links: Link[]; sums: Map<string, { supply: Supply; short?: Line[] }> } | null = null
/** Supplies with one part of a plan finished, and one thing broken if asked. The same part comes up again and again, so each is worked out once. */
function sumsOf(plan: Plan, b: { items: Placed[]; links: Link[] }, crew: number, broken?: Placed) {
  if (kept?.items !== plan.items || kept.links !== plan.links || kept.sums.size > 2000) kept = { items: plan.items, links: plan.links, sums: new Map() }
  const set = Object.entries(plan.s).flatMap(([k, v]) => (NOT_SUPPLY.includes(k as SettingKey) ? [] : [k, v]))
  const key = JSON.stringify([crew, broken?.id, set, b.items.map((p) => p.id), b.links.map((l) => l.id)])
  let one = kept.sums.get(key)
  // A broken thing still passes on power and water, like a pad would.
  if (!one) kept.sums.set(key, (one = { supply: supplies(broken ? b.items.map((o) => (o === broken ? { ...o, kind: 'pad' as const } : o)) : b.items, b.links, { ...plan.s, crew }) }))
  return one
}
function vital(plan: Plan, b: { items: Placed[]; links: Link[] }, crew: number, broken?: Placed): Line[] {
  const one = sumsOf(plan, b, crew, broken)
  return (one.short ??= report(one.supply).filter((l) => VITAL.includes(l.name) && l.state === 'short'))
}

/** A Starship that can be filled: one that landed on a finished pad, which fuel pipes join to a fuel plant and tanks. */
function filling(b: { items: Placed[]; links: Link[] }, done: Map<string, number>) {
  const docked = new Set(b.items.flatMap((p) => { const pad = padUnder(p, b.items); return pad && done.get(pad.id)! <= done.get(p.id)! ? [pad.id] : [] }))
  return networks('gas', b.items, b.links).some((l) => l.some((p) => p.kind === 'fuel') && l.some((p) => p.kind === 'tanks') && l.some((p) => docked.has(p.id)))
}
/** Fuel made a day, from each day that something is finished. Each day is worked out once, and only when it is asked for. */
const known = new WeakMap<Map<string, number>, { from: number; perDay?: number }[]>()
function made(from: number, plan: Plan, done: Map<string, number>) {
  const b = by(from, plan, done)
  if (!b.items.some((p) => p.kind === 'fuel') || !filling(b, done)) return 0
  return sumsOf(plan, b, people(plan.ships, Math.floor(from / WINDOW))).supply.fuel.perDay
}
/** Tonnes of fuel made for the trip home by a certain day. */
function fuelBy(day: number, plan: Plan, done: Map<string, number>) {
  let list = known.get(done), sum = 0
  if (!list) known.set(done, (list = [...new Set(done.values())].sort((a, b) => a - b).map((from) => ({ from }))))
  for (const [i, r] of list.entries()) {
    if (r.from >= day) break
    sum += (r.perDay ??= made(r.from, plan, done)) * (Math.min(day, list[i + 1]?.from ?? day) - r.from)
  }
  return sum / 1000
}

const BREAKS: Kind[] = ['reactor', 'solar', 'habitat', 'well']
/** Everything the base cannot do without. A broken thing still passes on power and water. */
function weak(plan: Plan, b: { items: Placed[]; links: Link[] }, crew: number) {
  // Two of a kind on the same cables and pipes are interchangeable, so one test answers for both.
  const group = new Map<string, string>(), tested = new Map<string, boolean>()
  for (const line of ['cable', 'water'] as const) networks(line, b.items, b.links).forEach((l, i) => l.forEach((p) => group.set(p.id, `${group.get(p.id) ?? ''} ${i}`)))
  return b.items.filter((p) => {
    if (!BREAKS.includes(p.kind)) return false
    const key = `${p.kind}${group.get(p.id)}`
    let bad = tested.get(key)
    if (bad === undefined) tested.set(key, (bad = vital(plan, b, crew, p).length > 0))
    return bad
  })
}

/** The six checks for people who leave Earth in this window. */
export function checksFor(window: number, crew: number, plan: Plan, steps: Stage[]): Check[] {
  const { items, ships, s } = plan, done = steps[0]?.done ?? new Map<string, number>()
  // Ships land a flight time after they leave, so people set off before the previous window’s time is up.
  const leaves = window * WINDOW - s.flight, out: Check[] = []
  const add = (name: CheckName, ok: boolean, text: string, fix?: string) => out.push({ name, ok, text, fix: ok ? undefined : fix })

  const landed = [...new Set(items.map((p) => windowOf(p, ships)))].filter((w) => w < window).sort((a, b) => a - b)
  add('Landing works', landed.length >= 2, landed.length ? `Cargo ships land here in ${and(landed.map((w) => `${WINDOWS[w].year}`))} before people leave. All of them have to land well.` : 'No cargo ships land here before people leave.',
    'Send cargo in at least two earlier windows.')

  const old = vital(plan, by(leaves - WINDOW, plan, done), crew), now = vital(plan, by(leaves, plan, done), crew), bad = old.length ? old : now
  const late = !now.length
  add('The base ran empty', !bad.length, bad.length
    ? late ? `${and(old.map((l) => l.name))} ${old.length > 1 ? 'are' : 'is'} ready before people leave, but not for a full ${WINDOW} days first.` : `${and(now.map((l) => l.name))} ${now.length > 1 ? 'are' : 'is'} not enough for ${some(crew)} when they leave.`
    : `Room, oxygen, power and water for ${some(crew)} all work for at least ${WINDOW} days before they leave.`,
  late ? 'Send people one window later, or bring more robots and diggers to finish sooner.' : now.map((l) => l.fix).filter(Boolean).join(' '))

  const ready = by(leaves, plan, done), fuel = fuelBy(leaves, plan, done), full = SHIP_FUEL / 1000, pipes = filling(ready, done)
  add('The way home is ready', fuel >= full - 0.5, !ready.items.some((p) => p.kind === 'fuel') ? 'No fuel plant is working before people leave.'
    : !pipes ? 'The fuel plant can’t fill a Starship yet.' : `The base makes ${n0(Math.min(fuel, full))} of the ${n0(full)} tonnes that one Starship needs before people leave.`,
  !pipes ? 'It needs a fuel plant, tanks, and a Starship on a landing pad, all joined by fuel pipes. The pad has to be finished before that ship lands, so build it one window earlier.' : 'Add reactors and ice wells so it makes fuel faster, or send people later.')

  const lost = now.length ? null : weak(plan, ready, crew)
  add('Something can break', !!lost && !lost.length, !lost ? 'The base has to work before it can be tested with something broken.'
    : lost.length ? `Losing ${lost.length > 1 ? 'any one of these' : 'this'} leaves the crew short: ${lost.slice(0, 4).map(title).join(', ')}${lost.length > 4 ? ` and ${lost.length - 4} more` : ''}.` : 'Everyone still has room, oxygen, power and water if any one reactor, solar field, habitat or ice well fails.',
  lost ? `Add a spare ${and([...new Set(lost.map((p) => ({ reactor: 'reactor', solar: 'reactor', habitat: 'habitat', well: 'ice well' } as Partial<Record<Kind, string>>)[p.kind]!))])}, joined to the rest.` : 'Fix the check above first.')

  const pantry = items.filter((p) => p.kind === 'storage' && windowOf(p, ships) === window && !ready.items.includes(p))
  const food = sumsOf(plan, { items: [...ready.items, ...pantry], links: ready.links }, crew).supply.food, need = 2 * WINDOW
  add('A supply ship can be lost', food.days >= need, food.days === Infinity ? 'Greenhouses grow everything the crew eats.' : `Food lasts ${n0(food.days)} days. Missing one delivery means waiting ${n0(need)}.`,
    `Bring ${n0(Math.max(1, ((crew - food.fed) * PACKED * need - food.packed) / 1000))} more tonnes of packed food.`)

  return [...out, radiation(s)]
}
function radiation(s: Settings): Check {
  const d = dose(s)
  return { name: 'Radiation', ok: d.ok, text: `Each person gets about ${n0(d.total)} mSv: ${n0(d.flights)} in flight and ${n0(d.stay)} on Mars. The limit is ${n0(s.limit)}.`,
    fix: d.ok ? undefined : d.longest ? `Flights of ${d.longest} days or less each way would pass. Waiting longer doesn’t help.` : 'No flight time fixes this alone. Try more soil, more time under it, or a shorter stay.' }
}
/** Settings that only change the radiation check. The other five are slow to work out, and stay the same. */
export const DOSE_ONLY: SettingKey[] = ['stay', 'shelter', 'space', 'ground', 'limit']
/** The same answers with the radiation check done again. */
export function withDose(safe: Safety, s: Settings): Safety {
  const again = <T extends { checks: Check[] }>(c: T): T => ({ ...c, checks: c.checks.map((k) => (k.name === 'Radiation' ? radiation(s) : k)) })
  return { ...safe, crews: safe.crews.map(again), next: again(safe.next) }
}
/** The checks that depend on the base. Radiation depends on the trip, so waiting never fixes it. */
export const baseOk = (l: Check[]) => l.every((c) => c.ok || c.name === 'Radiation')

export interface Safety {
  /** Each window that brings people, with its checks. */
  crews: { window: number; crew: number; checks: Check[] }[]
  /** The first window when the base is ready, with the crew moved there, or null if there is none. */
  earliest: number | null
  /** What to show when no people are planned yet. */
  next: { window: number; crew: number; checks: Check[] }
}
/** How many windows after a delivery the base is tried for people. */
const SEARCH = 8
export function safety(items: Placed[], links: Link[], ships: Ship[], s: Settings, steps: Stage[]): Safety {
  const plan = { items, links, ships, s }
  const crews = steps.filter((x) => x.landing).map((x) => ({ window: x.window, crew: x.people, checks: checksFor(x.window, x.people, plan, steps) }))
  // Nobody is there before the first crew, so the search leaves everyone out.
  const none = ships.map((o) => ({ ...o, crew: 0 })), empty = { ...plan, ships: none }
  const from = firstCargo(items, ships) ?? 1, end = WINDOWS.length - 1
  // The base only gets better for a while after a delivery, so the search looks that far and no further.
  const used = [...new Set([from, ...ships.map((o) => o.window)])], tries = new Set(used.flatMap((u) => Array.from({ length: SEARCH }, (_, i) => Math.min(end, u + 1 + i))))
  const bare = stages(items, links, none, s, Math.max(...tries))
  let earliest: number | null = null, next: Safety['next'] | null = null
  for (const w of [...tries].sort((a, b) => a - b)) {
    if (earliest !== null) break
    if (w <= from && from < end) continue
    const crew = people(moveCrew(items, ships, w, s.first), w), checks = checksFor(w, crew, empty, bare), bad = checks.filter((c) => !c.ok).length
    if (baseOk(checks)) earliest = w
    if (earliest !== null || !next || bad < next.checks.filter((c) => !c.ok).length) next = { window: w, crew, checks }
  }
  return { crews, earliest, next: next! }
}
