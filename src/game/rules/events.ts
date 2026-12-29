import { CATALOG, title, type Kind } from '../../plan/catalog'
import { BEDS } from '../../plan/supply'
import { LAST_DAY, WINDOW_DAYS, type EventKind, type GameEvent, type GameItem, type GameState, type Rule, type Tick } from '../types'
import { clamp, nextId, running } from './kit'

/**
 * Things that go wrong. Every number without a link is our own guess, chosen to make a good game.
 *
 * Why a storm never ends the game at once for a sensible base:
 * - It is announced 4 to 8 days ahead, so there is time to clean panels, fill stores and switch things off.
 * - Reactors don't mind dust, so one reactor or full stores carry the base through.
 * - Strength 1 stands for a dustiness of 5, the bad storm that plan/supply tests. Panels then still make some power, as the ground gets about a
 *   quarter of the light. The 2018 storm reached 10.8, but we leave that out: https://www.jpl.nasa.gov/news/opportunity-hunkers-down-during-dust-storm/
 * - The longest is 75 days, less than the 120 the planner uses, and long ones only come after day 400.
 * - When something does run out, rules/crew gives people a reserve of some days before anyone is hurt.
 */

/** Nothing goes wrong before this day. */
const CALM = 40
/** Most troubles at once. Late ships are not counted, as they harm nothing by themselves. */
const MOST = 2
/** Repaired means at least this healthy. */
const FIXED = 0.99

/** Expected days between faults for one object. All guesses: nobody has run these on Mars. Things that move or dig wear out first.
 *  A big base would break all the time, so MOST_FAULTS limits the total, and then this only decides what breaks. */
export const FAULTS: Partial<Record<Kind, number>> = {
  digger: 500, robot: 700, truck: 900, rover: 1000, well: 1000, fuel: 1200, greenhouse: 2000, solar: 2500, antenna: 3000, habitat: 3000, garage: 4000, reactor: 5000, tanks: 5000, storage: 8000,
}
const MOST_FAULTS = 0.0029
/** With people there the base works much harder. Playing it through showed that fewer faults than this never put anyone in danger. */
const BUSY = 2.5
/** Share of its health that a damaged thing loses each day until it is repaired, so that a fault can't be ignored. */
export const WORSE = 0.012

/** Chance a day of each trouble in the middle of the game. Storms are for the dusty season, flares for when people are there, and delays for ships on their way. */
const RATE = { storm: 0.0048, leak: 0.0013, flare: 0.0022, quake: 0.0006, delay: 0.0025 }

/** Where Mars is on its way round the sun, in degrees: 0 is spring in the north, 270 midwinter.
 *  Day 0 is taken as 31 May 2029: the 2028 launch window in plan/growth plus a flight of 180 days. Mars is then closest to the sun on day 212. */
export function seasonOn(day: number) {
  const e = 0.0934, m = ((day - 212) / 687) * 2 * Math.PI
  return (((251 + ((m + 2 * e * Math.sin(m) + 1.25 * e * e * Math.sin(2 * m)) * 180) / Math.PI) % 360) + 360) % 360
}
/** How likely storms are, 0 to 1. The Mars rovers saw little dust from 0 to 135 degrees, small storms after that, and large ones around 220 and 315:
 *  https://arxiv.org/abs/1403.4234. Large storms come at about the same times each year: https://www.jpl.nasa.gov/news/nasa-mars-orbiters-reveal-seasonal-dust-storm-pattern/ */
export const stormy = (day: number) => { const l = seasonOn(day); return l < 135 ? 0.03 : l < 200 ? 0.5 : l < 340 ? 1 : 0.4 }

/** Harder as days pass: from 0.75 to 1.25. */
const ramp = (day: number) => 0.75 + 0.5 * clamp((day - CALM) / (LAST_DAY - CALM))
/** No new trouble at the start, or while the first people settle in. */
const quiet = (day: number) => day < CALM || (day >= WINDOW_DAYS - 10 && day < WINDOW_DAYS + 20)

/** Share of sunlight lost to dust each day: 0.28% a Mars day on Pathfinder, from https://arxiv.org/abs/1403.4234. Four times that in a full storm is a guess. */
const SETTLE = 0.0028 / 1.027
/** Wind cleaned Spirit's panels now and then: https://science.nasa.gov/photojournal/solar-panel-dust-accumulation-and-cleanings/. How often is a guess. */
const GUST = 1 / 120

/** kg a day lost by a leak of strength 1. Four people breathe 3.6 kg of oxygen a day. */
export const LEAK = { oxygen: 4, water: 40 }
/** mSv for a person in the open during a whole flare of strength 1. Curiosity measured 8.1 mGy in the largest it has seen, and that is not deadly:
 *  https://www.jpl.nasa.gov/news/nasa-watches-mars-light-up-during-epic-solar-storm. That is another unit, and we allow for worse ones. */
export const FLARE = 30
/** Share that gets through to somebody inside a habitat. */
const INSIDE = 0.2

const happens = (t: Tick, rate: number) => t.random() < 1 - Math.exp(-rate * t.days)
const within = (t: Tick, a: number, b: number) => a + (b - a) * t.random()
const days = (n: number) => `${Math.max(1, Math.round(n))} ${Math.round(n) > 1 ? 'days' : 'day'}`
const add = (s: GameState, kind: EventKind, from: number, until: number, strength: number, text: string, target?: string) =>
  s.events.push({ id: nextId(s, 'event'), kind, from, until, strength, text, ...(target && { target }) })
/** Finished, not broken, and without trouble already. */
const sound = (s: GameState) => s.items.filter((p) => p.built >= 1 && p.health > 0 && !s.events.some((e) => e.target === p.id))
/** Lowers health. The last working one of its kind never stops fully, so a base with no spare can still recover. */
function hurt(s: GameState, p: GameItem, by: number) {
  const spare = s.items.some((o) => o !== p && o.kind === p.kind && running(o))
  p.health = clamp(p.health - by, spare ? 0 : Math.min(0.2, p.health))
}

function pick(t: Tick, list: GameItem[], weight: (p: GameItem) => number) {
  let r = t.random() * list.reduce((a, p) => a + weight(p), 0)
  return list.find((p) => (r -= weight(p)) < 0) ?? list.at(-1)
}

/** Effects of an event that is going on, for the part of this tick it covers. */
function suffer(s: GameState, t: Tick, e: GameEvent) {
  const part = Math.min(s.day, e.until) - Math.max(s.day - t.days, e.from)
  if (part <= 0) return
  if (e.kind === 'leak') {
    const what = s.items.find((p) => p.id === e.target)?.kind === 'greenhouse' ? 'water' : 'oxygen'
    s.stores[what] = Math.max(0, s.stores[what] - LEAK[what] * e.strength * part)
  } else if (e.kind === 'flare' && s.crew.there > 0) {
    const beds = s.items.filter((p) => p.kind === 'habitat' && running(p)).length * BEDS, inside = Math.min(1, beds / s.crew.there)
    s.crew.dose += FLARE * e.strength * (part / (e.until - e.from)) * (1 - inside + inside * INSIDE)
  }
}

/** Starts storms that were announced, and drops what is over. */
function carryOn(s: GameState, t: Tick) {
  s.events = s.events.filter((e) => {
    // rules/shipping holds the ship until the event ends, and lands it itself.
    if (e.kind === 'delay') return s.day < e.until && (!e.target || s.ships.some((o) => o.id === e.target && !o.landed))
    const p = e.target === undefined ? undefined : s.items.find((o) => o.id === e.target)
    if (e.target !== undefined && !p) return false
    if (e.kind === 'storm' && e.strength === 0 && s.day >= e.from) {
      // Regional storms last up to three weeks (the JPL page above). The largest last weeks or even months.
      const big = s.day > 400 && t.random() < 0.15, long = big ? within(t, 35, 75) : within(t, 8, 21)
      e.strength = big ? within(t, 0.75, 1) : clamp(within(t, 0.3, 0.55) * ramp(s.day))
      e.until = e.from + long
      e.text = `A ${big ? 'huge ' : ''}dust storm will dim the sun for about ${days(long)}, so switch off what you can spare.`
      t.log('bad', e.text)
    }
    suffer(s, t, e)
    // rules/work says so when a repair is done.
    if (p && (e.kind === 'breakdown' || e.kind === 'leak') && p.health >= FIXED) return false
    if (s.day < e.until) return true
    if (e.kind === 'storm') t.log('good', 'The dust storm has passed, so clean the solar fields.')
    if (e.kind === 'flare') t.log('good', 'The solar flare is over, so it is safe to go outside.')
    // Left alone, it stops counting as new trouble, so that ignoring faults doesn't keep others away. The damage stays.
    if (e.kind === 'breakdown' && p) t.log('warn', `${title(p)} still needs a repair.`)
    return false
  })
}

function settle(s: GameState, t: Tick) {
  const storm = s.events.find((e) => e.kind === 'storm' && e.strength > 0)?.strength ?? 0, fields = s.items.filter((p) => p.kind === 'solar' && p.built >= 1)
  if (!fields.length) return
  const keep = Math.exp(-SETTLE * (1 + 3 * storm) * t.days)
  for (const p of fields) p.dust = clamp(1 - (1 - (p.dust ?? 0)) * keep)
  if (s.day < CALM || !happens(t, GUST)) return
  const before = fields.reduce((a, p) => a + p.dust!, 0) / fields.length
  for (const p of fields) p.dust! *= within(t, 0.2, 0.5)
  if (before > 0.05) t.log('good', 'A gust of wind blew dust off the solar fields.')
}

/** Damage gets worse. Things that move keep enough to drive home, so there is always a robot left that can work. */
function decline(s: GameState, t: Tick) {
  for (const p of s.items) if (p.built >= 1 && p.health > 0 && p.health < 0.9) {
    const least = CATALOG[p.kind].mobile ? Math.min(0.2, p.health) : 0
    p.health = Math.max(least, p.health - WORSE * t.days)
    if (!p.health) t.log('bad', `${title(p)} has stopped working. Repair it to get it going again.`)
  }
}

/** One ship may run late, by 10 to 35 days. People still land well before the last day for them, and the small last ship is never late. */
function delay(s: GameState, t: Tick) {
  const coming = s.ships.filter((o) => !o.landed && o.lands > s.day && o.lands <= WINDOW_DAYS)
  if (!coming.length || s.events.some((e) => e.kind === 'delay') || !happens(t, RATE.delay)) return
  const ship = coming[Math.floor(t.random() * coming.length)], late = within(t, 10, 35)
  const text = `A Starship will land about ${days(late)} late, so make your stores last.`
  add(s, 'delay', s.day, ship.lands + late, 1, text, ship.id)
  t.log('warn', text)
}

/** Each may start one trouble. */
const START: ((s: GameState, t: Tick) => void)[] = [
  (s, t) => {
    if (s.events.some((e) => e.kind === 'storm') || !happens(t, RATE.storm * stormy(s.day) * ramp(s.day))) return
    // Strength stays 0 until it arrives, so nothing dims early.
    const wait = within(t, 4, 8), text = `A dust storm should arrive in about ${days(wait)}, so clean the solar fields and fill your stores.`
    add(s, 'storm', s.day + wait, s.day + wait + 14, 0, text)
    t.log('warn', text)
  },
  (s, t) => {
    const list = sound(s).filter((p) => FAULTS[p.kind]), rate = Math.min(MOST_FAULTS, list.reduce((a, p) => a + 1 / FAULTS[p.kind]!, 0))
    if (!happens(t, rate * ramp(s.day) * (s.crew.there ? BUSY : 1))) return
    const p = pick(t, list, (o) => 1 / FAULTS[o.kind]!)
    if (!p) return
    const strength = clamp(within(t, 0.4, 0.8) * ramp(s.day))
    hurt(s, p, strength)
    const text = `${title(p)} ${p.health > 0 ? 'has a fault and works badly' : 'broke down'}, so send robots with spare parts to repair it.`
    add(s, 'breakdown', s.day, s.day + 30, strength, text, p.id)
    t.log('bad', text)
  },
  (s, t) => {
    const list = sound(s).filter((p) => p.kind === 'habitat' || p.kind === 'greenhouse')
    if (!list.length || !happens(t, RATE.leak * ramp(s.day))) return
    const p = pick(t, list, () => 1)!, strength = clamp(within(t, 0.25, 0.7) * ramp(s.day))
    // Some damage, so that there is something to repair.
    hurt(s, p, 0.15)
    const text = `${title(p)} is leaking ${p.kind === 'greenhouse' ? 'water' : 'oxygen'}, so repair it soon.`
    // Goes on until it is repaired. Far past the last day, so that the screen shows no end date, and not Infinity, which JSON can't hold.
    add(s, 'leak', s.day, s.day + 2 * LAST_DAY, strength, text, p.id)
    t.log('bad', text)
  },
  (s, t) => {
    if (!s.crew.there || s.events.some((e) => e.kind === 'flare') || !happens(t, RATE.flare * ramp(s.day))) return
    const text = 'A solar flare is sending radiation, so everyone needs a bed in a working habitat to shelter.'
    // The one in 2017 lasted more than two days: https://www.jpl.nasa.gov/news/large-solar-storm-sparks-global-aurora-and-doubles-radiation-levels-on-the-martian-surface/
    add(s, 'flare', s.day, s.day + within(t, 2, 3), clamp(within(t, 0.3, 0.8) * ramp(s.day)), text)
    t.log('bad', text)
  },
  (s, t) => {
    // The largest found so far was 4.7, so quakes stay small: https://newsroom.ucla.edu/releases/marsquake
    if (!happens(t, RATE.quake * ramp(s.day))) return
    const strength = within(t, 0.1, 0.3), p = t.random() < 0.7 ? pick(t, sound(s).filter((o) => FAULTS[o.kind]), () => 1) : undefined
    if (p) hurt(s, p, strength)
    const text = p ? `A small quake damaged ${title(p)}, so repair it when you can.` : 'A small quake shook the base but broke nothing, so just carry on.'
    add(s, 'quake', s.day, s.day + 2, strength, text, p?.id)
    t.log(p ? 'warn' : 'info', text)
  },
]

export const events: Rule = {
  step(s, t) {
    carryOn(s, t)
    settle(s, t)
    decline(s, t)
    if (quiet(s.day)) return
    delay(s, t)
    for (const start of START) if (s.events.filter((e) => e.kind !== 'delay').length < MOST) start(s, t)
  },
}
