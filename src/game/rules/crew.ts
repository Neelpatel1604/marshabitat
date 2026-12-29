import type { Kind } from '../../plan/catalog'
import { dose } from '../../plan/safety'
import { START } from '../../plan/settings'
import { BEDS, OXYGEN, PACKED, REACTOR, report, SHIP_FUEL, supplies, WATER_FOR_OXYGEN, type Supply } from '../../plan/supply'
import { CREW, LAST_DAY, WINDOW_DAYS, type Crew, type Flow, type GameItem, type GameState, type Goal, type Resource, type Rule, type Tick } from '../types'
import { clamp, running } from './kit'

/** People have to be on Mars by this day. */
export const LATEST = WINDOW_DAYS + 60

export type Need = 'oxygen' | 'water' | 'food' | 'heat'
/** How long the emergency reserve lasts, in days, when nothing is coming in.
 *  Without it, one empty tank would end the game in under two seconds, as a day of play takes about 1.5 seconds.
 *  So suits, bottles, rations and spare batteries last 14 days, which is over 20 seconds at speed 1. The 14 days are for a fair game, not from a study.
 *  Only after that does health fall, about as fast as it really would. */
export const RESERVE = 14
/** Days without trouble before the reserve is filled again and the alarm ends. Stops a flickering supply from resetting it. */
const CALM = 3
/** Days for health to come back from 0 to 1. Our guess. */
const HEAL = 30
/** Smaller shortages than this don't count: rounding errors, and for heat a habitat with a little wear, as people can put on a jumper. */
const SMALL: Record<Need, number> = { oxygen: 0.02, water: 0.02, food: 0.02, heat: 0.15 }
/** Share of its normal power that keeps a habitat warm and its air clean, as for a storm in plan/supply. */
const KEEP_ALIVE = 8 / 14.9

/** days: how long people live once the reserve is gone. Rough rules of thumb: a day on the last air, 3 without water, 5 weeks without food, 4 in the cold. */
const NEEDS: Record<Need, { days: number; start: string; gone: string; end: string }> = {
  oxygen: { days: 1, start: `Oxygen is running out. Emergency bottles last about ${RESERVE} days. Get habitats power and water.`, gone: 'The emergency oxygen is gone. People have about a day.', end: 'Someone died because the oxygen ran out.' },
  water: { days: 3, start: `Water is running out. Emergency bottles last about ${RESERVE} days. Get an ice well working.`, gone: 'The emergency water is gone. People have about 3 days.', end: 'Someone died because the water ran out.' },
  food: { days: 35, start: `Food is running out. Emergency rations last about ${RESERVE} days. Get a greenhouse growing.`, gone: 'The emergency rations are gone. People have a few weeks.', end: 'Someone died because the food ran out.' },
  heat: { days: 4, start: `The crew has no working habitat for everyone. Suits and spare batteries last about ${RESERVE} days. Get habitats running.`, gone: 'The spare batteries are empty. People have about 4 days in the cold.', end: 'Someone died of cold because the habitats stopped working.' },
}
const ORDER = Object.keys(NEEDS) as Need[]
const BACK: Record<Need, string> = { oxygen: 'There is enough oxygen again.', water: 'There is enough water again.', food: 'There is enough food again.', heat: 'The habitats are warm again.' }

/** An alarm for one need. used: days of reserve used up. calm: days since it was last short. */
export interface Alarm { used: number; calm: number }
/** The contract has no place for alarms, so they travel along inside crew. It is plain data, so it copies and sends like the rest. */
export type CrewState = Crew & { low?: Partial<Record<Need, Alarm>> }

/** Kg a person takes from the stores in a day. Water is what is lost after recycling. */
const LOST_WATER = START.wash * (1 - START.recycle / 100) + OXYGEN * WATER_FOR_OXYGEN
const EACH = { oxygen: OXYGEN, water: LOST_WATER, food: PACKED }

/** How much of each need is missing now, 0 to 1. */
export function missing(s: GameState, flow: Flow): Record<Need, number> {
  const n = s.crew.there
  const store = (r: 'oxygen' | 'water' | 'food') => {
    const need = n * EACH[r]
    // Under a hundredth of a day counts as empty.
    return !n || s.stores[r] > need * 0.01 ? 0 : clamp(1 - flow.made[r] / need)
  }
  const warm = s.items.reduce((a, p) => a + (p.kind === 'habitat' && running(p) ? BEDS * clamp((flow.works[p.id] ?? 0) / KEEP_ALIVE) : 0), 0)
  return { oxygen: store('oxygen'), water: store('water'), food: store('food'), heat: n ? clamp(1 - warm / n) : 0 }
}

/** mSv a day on Mars, with the usual time under soil, and for the flight there. */
const trip = dose(START)
export const DAILY_DOSE = trip.stay / START.stay, FLIGHT_DOSE = trip.flights / 2

function lose(s: GameState, t: Tick, why: string) { s.phase = 'lost'; s.ending = why; t.log('bad', why) }

function live(s: GameState, t: Tick) {
  const crew = s.crew as CrewState, now = missing(s, t.flow), low = (crew.low ??= {})
  let fall = 0, cause: Need | null = null
  for (const k of ORDER) {
    const bad = now[k] > SMALL[k]
    if (!bad) {
      const a = low[k]
      if (a && (a.calm += t.days) >= CALM) { delete low[k]; t.log('good', BACK[k]) }
      continue
    }
    if (!low[k]) { low[k] = { used: 0, calm: 0 }; s.speed = 1; t.log('bad', NEEDS[k].start) }
    const a = low[k]!, before = a.used
    a.calm = 0
    // Half a supply makes the reserve last twice as long.
    a.used += t.days * now[k]
    if (a.used <= RESERVE) continue
    if (before <= RESERVE) { s.speed = 1; t.log('bad', NEEDS[k].gone) }
    const f = (a.used - Math.max(before, RESERVE)) / NEEDS[k].days
    // Only the worst problem counts, so that two at once still leave time to act.
    if (f > fall) { fall = f; cause = k }
  }
  crew.health = clamp(crew.health - fall)
  if (cause && crew.health <= 1e-9) {
    crew.health = 0; crew.there--; crew.lost++
    return lose(s, t, `${NEEDS[cause].end} The mission is over, but you can always try again.`)
  }
  if (ORDER.every((k) => now[k] <= SMALL[k])) crew.health = clamp(crew.health + t.days / HEAL)
}

function radiation(s: GameState, t: Tick) {
  // Everyone who has flown has at least this much, so with less they have just landed. A flare may have added some already.
  if (s.crew.dose < FLIGHT_DOSE) s.crew.dose += FLIGHT_DOSE
  const before = s.crew.dose
  s.crew.dose += DAILY_DOSE * t.days
  if (before < START.limit && s.crew.dose >= START.limit) t.log('warn', `Each person has now taken ${START.limit} mSv of radiation, NASA’s limit for a whole career.`)
}

export const crew: Rule = {
  step: (s, t) => {
    if (s.phase !== 'playing') return
    if (s.crew.there > 0) { radiation(s, t); live(s, t); if ((s.phase as string) !== 'playing') return }
    else if (s.day >= LATEST - 1e-6) return lose(s, t, `Nobody landed by day ${LATEST}, so the mission was called off. The base wasn’t ready in time.`)
    else if (s.day >= WINDOW_DAYS && s.day - t.days < WINDOW_DAYS) t.log('warn', `Nobody has landed yet. People have to be here by day ${LATEST}.`)
    if (s.day < LAST_DAY - 1e-6) return
    if (s.crew.there < CREW || s.crew.lost) return lose(s, t, `The mission needed ${CREW} people living on Mars, and only ${s.crew.there} came.`)
    s.phase = 'won'
    s.ending = 'All four people are alive on Mars. You did it!'
    t.log('good', s.ending)
  },
}

const plain = new Intl.NumberFormat('en'), n0 = (v: number) => plain.format(Math.round(v))
const up = (v: number) => plain.format(Math.ceil(v - 1e-6))

/** Days of stores to have ready. A dust storm lasts up to 120 days in NASA's 2016 study, and wells are off in one. The 30 days of oxygen and the spare parts are our own choice. */
export const STOCK = { oxygen: 30, water: 120, food: WINDOW_DAYS, parts: 500 }

/** Finished things. Those that are broken or off still pass on power and water, like a pad would. */
const standing = (s: GameState) => s.items.filter((p) => p.built >= 1).map((p): GameItem => (running(p) ? p : { ...p, kind: 'pad' }))
const isSource = (k: Kind) => k === 'reactor' || k === 'solar'

/** On its way, or on the order for the same ships as the people. */
const coming = (s: GameState, r: Resource) => s.ships.reduce((a, h) => a + (h.landed ? 0 : h.manifest.stores[r] ?? 0), 0) + (s.order.stores[r] ?? 0)

/** What has to be true before people may fly. */
export function goalsOf(s: GameState, flow: Flow): Goal[] {
  const items = standing(s), links = s.links.filter((l) => l.built >= 1)
  const now: Supply = supplies(items, links, { crew: CREW }), lines = new Map(report(now).map((l) => [l.name, l]))
  const out: Goal[] = []
  const add = (id: string, text: string, part: number, fix: string, ok = part >= 1 - 1e-6) => out.push({ id, text, ok, part: ok ? 1 : Math.min(0.99, clamp(part)), ...(!ok && { fix }) })
  const homes = now.beds > 0

  add('beds', `Beds for ${CREW} people`, now.beds / CREW, 'Build a habitat.')

  const { year, winter, storm } = now.power, normal = year.share < winter.share ? year : winter
  // What to add to the worst network, in the planner's words.
  const more = (p: typeof year) => (!homes ? 'Build a habitat and join it to a reactor with a power cable.'
    : p.cut && p.made >= p.need ? 'Join every building to a power source with cables.'
    : `Add ${p.reactors} more reactor${p.reactors === 1 ? '' : 's'} and join ${p.reactors === 1 ? 'it' : 'them'} with power cables.`)
  add('power', 'Power for a normal day and night', homes ? normal.share : 0, more(normal))
  add('storm', 'Power to stay alive in a dust storm', homes ? storm.share : 0, more(storm))

  add('air', `Life support for ${CREW} people`, now.oxygen.people / CREW, !homes ? 'Build a habitat.' : 'Join the habitat to power, and to an ice well with a water pipe.')
  add('well', 'A working ice well', now.water.people ? now.water.made / (now.water.people + now.water.crops) : 0,
    now.water.wells ? `Build ${now.water.wells} more ice well${now.water.wells === 1 ? '' : 's'}, with power and a water pipe.` : lines.get('Water')?.fix ?? 'Join the ice well to the habitat.', now.water.ok)
  if (!now.water.ok) out.at(-1)!.part = Math.min(out.at(-1)!.part, 0.9)

  const store = (id: 'oxygen' | 'water', name: string, fix: string) => {
    const need = CREW * EACH[id] * STOCK[id]
    add(id, `${name} for ${STOCK[id]} days in store`, s.stores[id] / need, `Store ${up(Math.max(1, need - s.stores[id]))} kg more. ${fix}`)
  }
  store('oxygen', 'Oxygen', 'Habitats with power and water make it, or bring some on a ship.')
  store('water', 'Water', 'Ice wells make it. They stop in a storm.')

  // What greenhouses can't grow has to be packed, until the end of the mission.
  const eat = (CREW - now.food.fed) * PACKED * STOCK.food, food = s.stores.food + coming(s, 'food')
  add('food', `Food for ${STOCK.food} days, in store or growing`, 1 - Math.max(0, eat - food) / (CREW * PACKED * STOCK.food), `Order ${((Math.ceil(Math.max(0, eat - food) / 100)) / 10).toFixed(1)} tonnes more food, or build a greenhouse.`)

  // Lose each source in turn. The rest have to run the habitats and wells, as in the planner's check "Something can break".
  const vital = items.map((p) => (isSource(p.kind) || p.kind === 'habitat' || p.kind === 'well' ? p : { ...p, kind: 'pad' as const })), sources = vital.filter((p) => isSource(p.kind))
  const worst = sources.length < 2 || !homes ? 0 : Math.min(...sources.map((p) => supplies(vital.map((o) => (o === p ? { ...o, kind: 'pad' as const } : o)), links, { crew: CREW }).power.year.share))
  add('spare', 'A spare power source', sources.length < 2 ? sources.length / 2 : homes ? 0.5 + worst / 2 : 0.5,
    sources.length < 2 ? `Build ${sources.length ? 'a second reactor' : 'two reactors'}, so that one can break.` : 'If one power source breaks, the rest can’t run the habitat and ice well. Add a reactor and join it with a cable.')

  const radios = s.items.filter((p) => p.kind === 'antenna' && running(p)), heard = radios.some((p) => (flow.works[p.id] ?? 0) > 0)
  add('radio', 'Contact with Earth', heard ? 1 : radios.length ? 0.5 : 0, radios.length ? 'Join the antenna to a power source with a cable.' : 'Build an antenna and give it power.')

  const parts = s.stores.parts + coming(s, 'parts')
  add('parts', `${n0(STOCK.parts)} kg of spare parts`, parts / STOCK.parts, `Order ${up(Math.max(1, STOCK.parts - parts))} kg more spare parts.`)
  return out
}

/** What it takes to win, and a bonus. Only the goal with the id "home" is not needed. */
export function winGoals(s: GameState, flow: Flow): Goal[] {
  const { there, lost } = s.crew, alive = there >= CREW && !lost, end = s.day >= LAST_DAY - 1e-6
  const made = s.stores.fuel / 1000, full = SHIP_FUEL / 1000, fuel = made >= full, days = Math.max(0, LAST_DAY - s.day)
  // Power to make the rest in the time left. From today on a full ship takes around ten reactors or more, which few games will have.
  const reactors = Math.ceil(((SHIP_FUEL - s.stores.fuel) * START.energy) / 24 / Math.max(1, days) / REACTOR)
  const rate = flow.made.fuel - flow.used.fuel
  return [
    { id: 'alive', text: `All ${CREW} people alive on Mars`, ok: alive, part: clamp(there / CREW), ...(!alive && { fix: lost ? 'Someone has died.' : there ? `Bring ${CREW - there} more.` : 'Meet the safety goals, then send people.' }) },
    { id: 'day', text: `Reach day ${n0(LAST_DAY)}`, ok: end, part: clamp(s.day / LAST_DAY), ...(!end && { fix: `Keep everyone alive for ${up(days)} more days.` }) },
    { id: 'home', text: `Bonus: fuel for the flight home, ${n0(made)} of ${n0(full)} tonnes`, ok: fuel, part: clamp(made / full),
      ...(!fuel && { fix: `Not needed to win, and very hard. ${days < 1 ? 'There is no time left to make more.' : rate * days >= SHIP_FUEL - s.stores.fuel ? 'You are on track, so keep the fuel plants running.' : `Finishing in time takes the power of about ${n0(reactors)} reactors for fuel alone.`}` }) },
  ]
}
