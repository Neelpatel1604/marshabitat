import { title, type Kind, type Placed } from '../../plan/catalog'
import { START } from '../../plan/settings'
import { day, YEAR } from '../../plan/sun'
import { BEDS, lampPower, networks, OXYGEN, PACKED, PLANT_FUEL, REACTOR, solarPower, supplies, WATER_FOR_OXYGEN, WELL } from '../../plan/supply'
import { RESOURCES, type Flow, type GameItem, type GameState, type LogLine, type Resource, type Rule } from '../types'
import { clamp, running } from './kit'

// What each kind needs comes from the planner itself: ask it about a base with only that object.
const one = (kind: Kind): Placed => ({ id: kind, kind, n: 1, lon: 0, lat: 0, heading: 0 })
const need = (...kinds: Kind[]) => supplies(kinds.map(one), []).power
/** kW drawn all the time, on a normal day. */
const KW: Partial<Record<Kind, number>> = {}
for (const k of ['habitat', 'antenna', 'well', 'storage', 'garage'] as const) KW[k] = need(k).year.need
/** kW to charge one of each, on average. Garages share the work. */
const CHARGE: Partial<Record<Kind, number>> = {}
for (const k of ['robot', 'digger', 'truck', 'rover'] as const) CHARGE[k] = need('garage', k).year.need - KW.garage!
/** Share of its normal power that a habitat needs to keep people alive. */
const KEEP = need('habitat').storm.need / KW.habitat!
const garden = supplies([one('greenhouse')], []), CROP_WATER = garden.water.crops, FEEDS = garden.food.could
/** For 1 kg of fuel: kWh, and kg of water. */
const FUEL_KWH = START.energy, FUEL_WATER = supplies([one('fuel')], []).fuel.water / PLANT_FUEL
/** As in plan/supply, which keeps these to itself: how much of a battery one night may use, and the dustiness of a bad storm. */
const NIGHT_USE = 0.6, STORM = 5

/** Extra oxygen a habitat can make for the store, as a share of what its people breathe. Our guess: without it an empty store could never fill again. */
const EXTRA = 0.5
/** Below this share of a full battery, charging comes before grow lights and fuel. */
const CHARGED = 0.9
/** Kg of water kept for people before crops and fuel may take all they want. Our choice: well over the 530 kg that 4 people lose in 120 days. */
const WATER_FIRST = 1000

/** What one finished object holds. All our own guesses and on the generous side, except the batteries, which are the planner's.
 *  Fuel tanks are measured from our model, as fuelTonnes in specs/supplies: a full Starship load takes three sets. A Starship holds its payload, half food and half parts. */
const HOLDS: Partial<Record<Kind, Partial<Record<Resource, number>>>> = {
  solar: { energy: START.battery },
  habitat: { water: 2000, oxygen: 500, food: 1000 },
  tanks: { fuel: 557000, water: 5000, oxygen: 5000 },
  storage: { food: 70000, parts: 20000 },
  starship: { food: START.payload * 500, parts: START.payload * 500 },
}
const zero = () => Object.fromEntries(RESOURCES.map((r) => [r, 0])) as Record<Resource, number>

/** The most of each store the base can hold. Broken things still hold what is in them. */
export function capacity(s: GameState) {
  const out = zero()
  for (const p of s.items) if (p.built >= 1) { const h = HOLDS[p.kind]; if (h) for (const r in h) out[r as Resource] += h[r as Resource]! }
  return out
}

const nights = new Map<number, number>()
/** Hours of dark, averaged over the year. */
function dark(lat: number) {
  const la = Math.round(lat * 4) / 4
  let v = nights.get(la)
  if (v === undefined) nights.set(la, (v = YEAR.reduce((a, x) => a + day(la, x, 1).dark, 0) / YEAR.length))
  return v
}
/** Dust in the air today. In steps of a half, because the planner remembers its sums for each value. */
function hazeOf(s: GameState) {
  const worst = s.events.reduce((a, e) => (e.kind === 'storm' && e.from <= s.day && s.day < e.until ? Math.max(a, clamp(e.strength)) : a), 0)
  return worst ? Math.round((START.haze + worst * (STORM - START.haze)) * 2) / 2 : START.haze
}

/** One group joined by cables. left: kW for fuel. lit: share of grow lights met. */
interface Net { items: GameItem[]; made: number; met: number; flex: number; battery: boolean; left: number; lit: number }

/** Rates per day for the base as it is now. Never changes the state.
 *  power.need is what keeps the base running. Grow lights and fuel plants only get what is left, as in the planner. */
export function flowOf(s: GameState): Flow {
  const built = s.items.filter((p) => p.built >= 1), links = s.links.filter((l) => l.built >= 1)
  const made = zero(), used = zero(), works: Record<string, number> = {}, cap = capacity(s), at = s.stores
  for (const p of s.items) works[p.id] = running(p) ? clamp(p.health) : 0

  // Power. Anything finished passes it on, even when broken or off.
  const haze = hazeOf(s), set = { ...START, haze }, cabled = networks('cable', built, links) as GameItem[][]
  const cells = (list: GameItem[]) => (list.length > 1 ? list.filter((p) => p.kind === 'solar' && running(p)) : [])
  const fields = cabled.reduce((a, l) => a + cells(l).length, 0), stored = Math.min(at.energy, cap.energy), full = cap.energy ? stored / cap.energy : 1
  let movers = 0, garages = 0
  for (const p of built) if (running(p)) { movers += CHARGE[p.kind] ?? 0; if (p.kind === 'garage') garages++ }
  const netOf = new Map<string, Net>(), nets: Net[] = []
  let kwMade = 0, kwNeed = 0, kwMet = 0
  for (const list of cabled) {
    const suns = cells(list)
    let out = 0, firm = 0
    for (const p of list) if (list.length > 1 && running(p)) {
      if (p.kind === 'reactor') { const kw = REACTOR * works[p.id]; out += kw; firm += kw }
      if (p.kind === 'solar') {
        const clean = works[p.id] * (1 - clamp(p.dust ?? 0)), each = solarPower(p.lat, 'year', set)
        out += each * clean
        works[p.id] = (clean * each) / Math.max(1e-9, solarPower(p.lat, 'year'))
        // The most a field can give all through the night.
        firm += (START.battery * NIGHT_USE) / dark(p.lat)
      }
    } else if (p.kind === 'reactor' || p.kind === 'solar') works[p.id] = 0

    // First what keeps people alive, then water and the radio, then the rest of the habitat, then robots.
    const wants = [0, 0, 0, 0]
    let lamps = 0
    for (const p of list) if (running(p)) {
      const kw = KW[p.kind] ?? 0
      if (p.kind === 'habitat') { wants[0] += kw * KEEP; wants[2] += kw * (1 - KEEP) }
      else if (p.kind === 'garage') wants[3] += kw + movers / garages
      else wants[1] += kw
      if (p.kind === 'greenhouse') lamps += lampPower(p.lat, 'year', set)
    }
    // A battery gives at most what would empty it in a day, so it fades out and doesn't flicker.
    let budget = Math.min(firm, out + (suns.length ? (stored * suns.length) / fields / 24 : 0)), met = 0
    const part = wants.map((w) => { const got = Math.min(w, budget); budget -= got; met += got; return w ? got / w : 1 })
    const spare = Math.max(0, out - met) * (suns.length ? clamp(full / CHARGED) : 1), light = Math.min(lamps, spare)
    const net: Net = { items: list, made: out, met, flex: light, battery: suns.length > 0, left: spare - light, lit: lamps ? light / lamps : out > 0 ? 1 : 0 }
    nets.push(net)
    for (const p of list) {
      netOf.set(p.id, net)
      if (p.kind === 'habitat') works[p.id] *= part[0] * KEEP + part[2] * (1 - KEEP)
      else if (p.kind === 'garage') works[p.id] *= part[3]
      else if (p.kind === 'well' || p.kind === 'storage' || p.kind === 'antenna') works[p.id] *= part[1]
    }
    kwMade += out; kwNeed += wants.reduce((a, w) => a + w, 0); kwMet += met
  }

  // Water. Habitats hold the store, so wells joined to one fill it. Other wells only serve what they are joined to.
  const homes = built.filter((p) => p.kind === 'habitat' && running(p)), people = s.crew.there
  const pools: { items: GameItem[]; home: boolean; got: number }[] = []
  let wells = 0
  for (const list of networks('water', built, links) as GameItem[][]) {
    const home = list.some((p) => p.kind === 'habitat'), joined = home || list.some((p) => p.kind === 'greenhouse' || p.kind === 'fuel')
    let got = 0
    for (const p of list) if (p.kind === 'well') { if (!joined) works[p.id] = 0; got += WELL * works[p.id] }
    if (home) wells += got
    pools.push({ items: list, home, got })
  }
  // People. A habitat on low power still keeps all its people alive.
  const alive = Math.min(people, homes.reduce((a, p) => a + BEDS * clamp(works[p.id] / KEEP), 0))
  const drink = START.wash * (people - (alive * START.recycle) / 100), air = alive * OXYGEN
  const forAir = Math.min(air * WATER_FOR_OXYGEN, Math.max(0, at.water + wells - drink))
  used.oxygen = people * OXYGEN; used.food = people * PACKED
  made.oxygen = forAir / WATER_FOR_OXYGEN
  made.water = wells; used.water = drink + forAir
  let extra = Math.max(0, wells - used.water)
  // Crops may drink from the store too, and fuel plants have to wait for it, but only fully once people have enough.
  const ready = clamp(at.water / WATER_FIRST)
  let reserve = Math.max(0, at.water + wells - used.water - extra) * ready
  const crops = (own: number, list: GameItem[], home: boolean) => {
    for (const p of list) if (p.kind === 'greenhouse') {
      const n = netOf.get(p.id)!, want = running(p) ? CROP_WATER : 0
      const fresh = Math.min(want, own), old = home ? Math.min(want - fresh, reserve) : 0
      own -= fresh; reserve -= old; used.water += fresh + old
      works[p.id] *= Math.min(want ? (fresh + old) / want : 0, n.lit)
      made.food += works[p.id] * FEEDS * PACKED
    }
    return own
  }
  const room = at.fuel < cap.fuel, piped = new Set<string>()
  for (const l of networks('gas', built, links)) if (l.some((p) => p.kind === 'tanks')) for (const p of l) piped.add(p.id)
  const fuel = (own: number, list: GameItem[]) => {
    for (const p of list) if (p.kind === 'fuel') {
      const n = netOf.get(p.id)!, rate = room && piped.has(p.id) ? Math.min(PLANT_FUEL * works[p.id], (n.left * 24) / FUEL_KWH, own / FUEL_WATER) : 0
      const kw = (rate * FUEL_KWH) / 24
      n.left -= kw; n.flex += kw; own -= rate * FUEL_WATER
      used.water += rate * FUEL_WATER; made.fuel += rate
      // With full tanks it rests, and nothing is wrong with it.
      if (room || !piped.has(p.id)) works[p.id] = rate / PLANT_FUEL
    }
    return own
  }
  for (const w of pools) if (w.home) extra = crops(extra, w.items, true)
  if (at.oxygen < cap.oxygen) {
    const most = homes.reduce((a, p) => a + BEDS * OXYGEN * works[p.id], 0) * (1 + EXTRA)
    const more = Math.min(Math.max(0, most - made.oxygen), extra / WATER_FOR_OXYGEN)
    made.oxygen += more; used.water += more * WATER_FOR_OXYGEN; extra -= more * WATER_FOR_OXYGEN
  }
  extra *= ready
  for (const w of pools) if (w.home) extra = fuel(extra, w.items)
  else {
    const before = used.water
    fuel(crops(w.got, w.items, false), w.items)
    made.water += used.water - before
  }

  for (const n of nets) {
    const out = (n.met + n.flex) * 24
    used.energy += out
    // Without batteries, power that nobody uses is simply not made.
    made.energy += n.battery ? n.made * 24 : out
  }
  const left = zero()
  for (const r of RESOURCES) { const down = used[r] - made[r]; left[r] = down > 1e-6 ? Math.max(0, at[r]) / down : Infinity }
  return { made, used, power: { made: kwMade, need: kwNeed, share: kwNeed ? clamp(kwMet / kwNeed) : 1 }, left, beds: homes.length * BEDS, works }
}

const LOW = 30
/** Days before the same warning may come again. */
const AGAIN = 60
const WORDS: Record<Resource, [low: string, gone: string]> = {
  oxygen: [`Oxygen is low: less than ${LOW} days left.`, 'The oxygen store is empty.'],
  water: [`Water is low: less than ${LOW} days left.`, 'The water store is empty.'],
  food: [`Food is low: less than ${LOW} days left.`, 'The food store is empty.'],
  fuel: [`Fuel is low: less than ${LOW} days left.`, 'The fuel tanks are empty.'],
  energy: ['The batteries are draining. The base uses more power than it makes.', 'The batteries are empty.'],
  parts: [`Spare parts are low: less than ${LOW} days left.`, 'There are no spare parts left.'],
}
const said = (log: LogLine[], text: string, since: number) => log.some((l) => !l.by && l.text === text && l.day > since)

export const economy: Rule = {
  step: (s, t) => {
    const { made, used, left } = t.flow, cap = capacity(s)
    for (const r of RESOURCES) {
      const old = Math.max(0, s.stores[r]), change = (made[r] - used[r]) * t.days, [low, gone] = WORDS[r], since = s.day - AGAIN
      // A store that is already too full, as when a ship has just brought more, isn't thrown away. It just doesn't grow.
      // Power has nowhere to be without batteries.
      let now = Math.max(0, Math.min(old + change, r === 'energy' ? cap[r] : Math.max(cap[r], old)))
      // Batteries fade out, so call the last bit empty.
      if (now < 1e-6 || (r === 'energy' && change < 0 && now < cap[r] * 0.005)) now = 0
      s.stores[r] = now
      const short = used[r] - made[r] > 1e-6
      if (!short) continue
      if (now <= 0) { if (!said(s.log, gone, since)) t.log('bad', gone) }
      else if (left[r] < LOW && !said(s.log, low, since) && !said(s.log, gone, since)) t.log('warn', low)
    }
  },
  commands: {
    switch: (s, c, { player, log }) => {
      const p = s.items.find((o) => o.id === c.id)
      if (!p) return 'That is not there any more.'
      if (typeof c.off !== 'boolean') return 'Choose on or off.'
      if (p.kind === 'starship' || p.kind === 'pad') return 'That has no switch.'
      if (p.built < 1) return 'It isn’t finished yet.'
      if (!!p.off === c.off) return
      if (c.off && p.kind === 'habitat' && running(p) && (s.items.filter((o) => o.kind === 'habitat' && running(o)).length - 1) * BEDS < s.crew.there) return 'People live there, and there is no room for them anywhere else.'
      if (c.off) p.off = true
      else delete p.off
      log('info', `${title(p)} is now ${c.off ? 'off' : 'on'}.`, player.id)
    },
  },
}
