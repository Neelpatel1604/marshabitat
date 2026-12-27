import type { Kind, Placed } from './catalog'
import type { Link, LinkKind } from './links'
import { START, type Settings } from './settings'
import { day, SOL, YEAR } from './sun'

/** Days between launch windows. */
export const WINDOW = 780
export const SHIP_FUEL = 1200000
export const BEDS = 4
export const REACTOR = 40, WELL = 379, WELL_KW = 9.1
const PANEL_AREA = 1000, TILT = 28, BATTERY_USE = 0.6
export const BEDS_AREA = 285, CROP_WATER = 4, TENDING = 13.1 / 365
const CROP_LIGHT = 33, LAMP = 1.66, COVER = 0.7
/** Mol of light that plants can use in 1 kWh of sunlight. */
const LIGHT_IN_SUN = 7.2
export const OXYGEN = 0.895, WATER_FOR_OXYGEN = 1.125, PACKED = 2.39
export const PLANT_FUEL = SHIP_FUEL / WINDOW
const FUEL_WATER = 0.5
/** Share of its normal power that a habitat needs to keep people alive. */
const KEEP_ALIVE = 8 / 14.9
const STORM = 5

export type Weather = 'year' | 'winter' | 'storm'
export const WEATHERS: Weather[] = ['year', 'winter', 'storm']

const memo = new Map<string, { kw: number; flat: number; dark: number }>()
/** Light on a tilted m² (average kW), light on level ground (kWh per m² per Earth day), and hours of dark. */
function light(lat: number, weather: Weather, haze: number) {
  const la = Math.round(lat * 4) / 4, key = `${la}|${weather}|${haze}`
  let v = memo.get(key)
  if (!v) {
    const midwinter = la < 0 ? 90 : 270
    const days = weather === 'year' ? YEAR.map((s) => day(la, s, haze, TILT)) : [day(la, midwinter, weather === 'storm' ? STORM : haze, TILT)]
    const mean = (f: (d: (typeof days)[0]) => number) => days.reduce((a, d) => a + f(d), 0) / days.length
    v = { kw: mean((d) => d.tilted) / SOL, flat: (mean((d) => d.flat) / SOL) * 24, dark: mean((d) => d.dark) }
    memo.set(key, v)
  }
  return v
}

/** Average kW made by one solar field. */
export const solarPower = (lat: number, weather: Weather, s: Settings = START) => light(lat, weather, s.haze).kw * PANEL_AREA * (s.panels / 100)
/** Average kW for the grow lights in one greenhouse, after sunlight has done its part. */
export function lampPower(lat: number, weather: Weather, s: Settings = START) {
  const sun = light(lat, weather, s.haze).flat * LIGHT_IN_SUN * COVER
  return ((Math.max(0, CROP_LIGHT - sun) / LAMP) * BEDS_AREA) / 86400 * 1000
}

/** Groups of objects joined by one kind of line. Anything not joined is a group of its own. */
export function networks(kind: LinkKind, items: Placed[], links: Link[]): Placed[][] {
  const root = new Map(items.map((p) => [p.id, p.id]))
  const find = (id: string): string => { let r = root.get(id)!; if (r !== id) { r = find(r); root.set(id, r) } return r }
  for (const l of links) if (l.kind === kind && l.from && l.to && root.has(l.from) && root.has(l.to)) root.set(find(l.from), find(l.to))
  const out = new Map<string, Placed[]>()
  for (const p of items) { const r = find(p.id), list = out.get(r); if (list) list.push(p); else out.set(r, [p]) }
  return [...out.values()]
}

/** What one object draws all the time to keep the base running, in kW. Grow lights and fuel plants get what is left. */
function basic(k: Kind, weather: Weather, s: Settings) {
  const storm = weather === 'storm'
  if (k === 'habitat') return s.habitat * (storm ? KEEP_ALIVE : 1)
  if (k === 'storage') return 1
  if (k === 'garage') return storm ? 0 : 1
  // Our guess. The base has to be able to call for help in a storm too.
  if (k === 'antenna') return 2
  if (k === 'well') return storm ? 0 : WELL_KW
  return 0
}
const charging: Partial<Record<Kind, number>> = { rover: 4.85, truck: 3, robot: 1, digger: 1 }

export interface Power {
  /** kW made and kW needed to keep the base running, over the whole base. */
  made: number
  need: number
  /** Extra kW wanted by grow lights. */
  lamps: number
  /** Lowest share of basic needs met on any network, by day and night. */
  share: number
  /** True when it is the night that falls short. */
  night: boolean
  /** Reactors, or solar fields, that would fix the worst network. */
  reactors: number
  fields: number
  /** Buildings that need power and have no source at all. */
  cut: number
}
type Net = { items: Placed[]; reactors: number; suns: number; basic: number; share: number; night: boolean; lamps: number; left: number; fields: number }

function power(items: Placed[], cabled: Placed[][], weather: Weather, s: Settings) {
  const of = (list: Placed[], k: Kind) => list.filter((p) => p.kind === k)
  const garages = of(items, 'garage').length
  const charge = weather === 'storm' || !garages ? 0 : items.reduce((a, p) => a + (charging[p.kind] ?? 0), 0) / garages
  const nets = cabled.map((list): Net => {
    const lat = (of(list, 'solar')[0] ?? list[0]).lat, dark = light(lat, weather, s.haze).dark
    const need = list.reduce((a, p) => a + basic(p.kind, weather, s), 0) + of(list, 'garage').length * charge
    const lamps = weather === 'storm' ? 0 : of(list, 'greenhouse').reduce((a, p) => a + lampPower(p.lat, weather, s), 0)
    const solar = of(list, 'solar').length, each = solarPower(lat, weather, s)
    const met = (r: number, f: number) => {
      const made = r * REACTOR + f * each, stored = (f * s.battery * BATTERY_USE) / dark
      const all = need ? made / need : 1, night = need ? (r * REACTOR + stored) / need : 1
      return { share: Math.min(1, all, night), night: night < all && night < 1 }
    }
    const reactors = of(list, 'reactor').length, now = met(reactors, solar)
    // A field has to cover its share of the need on average and through the night.
    const field = Math.min(each, (s.battery * BATTERY_USE) / dark)
    const fields = now.share >= 1 ? 0 : field > 0 ? Math.min(400, Math.max(0, Math.ceil((need - reactors * REACTOR) / field - 1e-9) - solar)) : 400
    const made = reactors * REACTOR + solar * each
    return { items: list, reactors, suns: solar * each, basic: need, ...now, lamps, left: Math.max(0, made - need), fields }
  })
  const using = nets.filter((n) => n.basic > 0)
  const worst = using.reduce<Net | null>((a, n) => (!a || n.share < a.share ? n : a), null)
  const sum = (f: (n: Net) => number) => nets.reduce((a, n) => a + f(n), 0)
  const total: Power = {
    made: sum((n) => n.reactors * REACTOR + n.suns), need: sum((n) => n.basic), lamps: sum((n) => n.lamps),
    share: worst?.share ?? 1, night: worst?.night ?? false,
    reactors: worst && worst.share < 1 ? Math.max(1, Math.ceil(worst.basic / REACTOR - worst.reactors)) : 0, fields: worst?.fields ?? 0,
    cut: using.filter((n) => !n.reactors && !n.suns).reduce((a, n) => a + n.items.filter((p) => basic(p.kind, weather, s) > 0).length, 0),
  }
  return { nets, total }
}

export interface Supply {
  crew: number
  beds: number
  power: Record<Weather, Power>
  water: { made: number; people: number; crops: number; fuel: number; wells: number; ok: boolean }
  /** People whose habitat has the power and water to make oxygen, and kg a day. */
  oxygen: { people: number; need: number; ok: boolean }
  food: { fed: number; could: number; grown: number; packed: number; days: number; ok: boolean; tending: number; robots: number }
  fuel: { plants: number; perDay: number; days: number; goal: number; limit: 'power' | 'water' | 'plants' | 'store' | null; kw: number; water: number; ok: boolean }
}

export function supplies(items: Placed[], links: Link[], change: Partial<Settings & { crew: number }> = {}): Supply {
  const s = { ...START, crew: 12, ...change }, count = (k: Kind) => items.filter((p) => p.kind === k).length
  const cabled = networks('cable', items, links), { nets: year, total } = power(items, cabled, 'year', s), netOf = new Map(year.flatMap((n) => n.items.map((p) => [p.id, n] as const)))

  // Grow lights take power before fuel plants do.
  const lit = new Map<Net, number>()
  for (const n of year) { const g = n.lamps ? Math.min(1, n.left / n.lamps) : 1; lit.set(n, n.basic > 0 && n.share <= 0 ? 0 : g); n.left -= n.lamps * g }

  const lost = 1 - s.recycle / 100, each = s.wash * lost + OXYGEN * WATER_FOR_OXYGEN, crop = BEDS_AREA * CROP_WATER * lost
  const beds = count('habitat') * BEDS, living = Math.min(s.crew, beds) / Math.max(1, count('habitat'))
  let made = 0, breathing = 0, grown = 0, fuelWater = 0, perDay = 0, dry = false, thirsty = 0, hungry = 0
  const plants = count('fuel'), wantWater = plants * PLANT_FUEL * FUEL_WATER
  for (const list of networks('water', items, links)) {
    const homes = list.filter((p) => p.kind === 'habitat'), crops = list.filter((p) => p.kind === 'greenhouse')
    const got = list.filter((p) => p.kind === 'well').reduce((a, p) => a + WELL * netOf.get(p.id)!.share, 0)
    let left = got
    made += got
    for (const h of homes) {
      const need = living * each, part = need ? Math.min(1, left / need) : 1
      left -= need * part
      if (part < 0.999) dry = true
      breathing += living * Math.min(part, netOf.get(h.id)!.share)
    }
    for (const g of crops) {
      const part = Math.min(1, left / crop), n = netOf.get(g.id)!
      left -= crop * part
      if (part < 0.999) dry = true
      const powered = n.reactors + n.suns > 0 ? lit.get(n)! : 0
      grown += (BEDS_AREA / s.area) * Math.min(part, powered)
    }
    for (const f of list.filter((p) => p.kind === 'fuel')) {
      const n = netOf.get(f.id)!, kwEach = s.energy / 24
      const rate = Math.min(PLANT_FUEL, n.left / kwEach, left / FUEL_WATER)
      if (rate < PLANT_FUEL * 0.999) { if (left / FUEL_WATER <= n.left / kwEach) thirsty++; else hungry++ }
      n.left -= rate * kwEach
      left -= rate * FUEL_WATER
      fuelWater += rate * FUEL_WATER
      perDay += rate
    }
  }
  const people = s.crew * each, cropWater = count('greenhouse') * crop
  const fed = Math.min(s.crew, grown), packed = count('storage') * s.packed * 1000, eating = (s.crew - fed) * PACKED
  const days = eating > 0.01 ? packed / eating : Infinity
  const goal = s.ships * SHIP_FUEL, fuelDays = perDay > 0.01 ? goal / perDay : Infinity
  const tanks = networks('gas', items, links).some((l) => l.some((p) => p.kind === 'fuel') && l.some((p) => p.kind === 'tanks'))
  const short = people + cropWater - made
  const store = plants > 0 && !tanks
  let winter: Power | undefined, storm: Power | undefined
  return {
    crew: s.crew, beds,
    // Only worked out when asked for, because the safety check looks at a hundred versions of a base.
    power: { year: total, get winter() { return (winter ??= power(items, cabled, 'winter', s).total) }, get storm() { return (storm ??= power(items, cabled, 'storm', s).total) } },
    water: { made, people, crops: cropWater, fuel: wantWater, wells: Math.max(0, Math.ceil(short / WELL - 1e-6)), ok: beds > 0 && !dry && made >= people + cropWater - 1e-6 },
    oxygen: { people: Math.min(s.crew, breathing), need: s.crew * OXYGEN, ok: breathing >= s.crew - 1e-6 },
    food: { fed, could: (count('greenhouse') * BEDS_AREA) / s.area, grown, packed, days, ok: days >= WINDOW, tending: count('greenhouse') * BEDS_AREA * TENDING, robots: count('robot') * 4 * s.robot },
    fuel: {
      plants, perDay, days: goal ? fuelDays : 0, goal, kw: (goal / WINDOW) * (s.energy / 24), water: (goal / WINDOW) * FUEL_WATER,
      limit: !goal ? null : store ? 'store' : fuelDays <= WINDOW + 1e-6 ? null : thirsty && thirsty >= hungry ? 'water' : hungry ? 'power' : 'plants',
      ok: !goal || (!store && fuelDays <= WINDOW + 1e-6),
    },
  }
}

export interface Line { name: string; state: 'ok' | 'short'; text: string; fix?: string; have: number; need: number }

const plain = new Intl.NumberFormat('en'), n0 = (v: number) => plain.format(Math.round(v))
const kw = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} MW` : `${n0(v)} kW`)
const many = (n: number, one: string) => `${n} more ${one}${n === 1 ? '' : 's'}`
const span = (d: number) => (d >= 1500 ? `${n0(d / 365)} years` : `${n0(d)} days`)
const WHEN: Record<Weather, string> = { year: 'On an average day', winter: 'In midwinter', storm: 'In a dust storm' }

/** The answers in plain words, in the order people would run out. */
export function report(s: Supply): Line[] {
  const out: Line[] = []
  const add = (name: string, ok: boolean, have: number, need: number, text: string, fix?: string) => out.push({ name, state: ok ? 'ok' : 'short', have, need, text, fix: ok ? undefined : fix })
  add('Room', s.beds >= s.crew, s.beds, s.crew, `Beds for ${s.beds}. The crew is ${s.crew}.`, `Add ${many(Math.ceil((s.crew - s.beds) / BEDS), 'habitat')}.`)

  const o = s.oxygen
  add('Oxygen', o.ok, o.people, s.crew, `Made from water in the habitats, for ${Math.floor(o.people + 1e-6)} of ${s.crew} people. They breathe ${o.need.toFixed(1)} kg a day.`,
    s.beds < s.crew ? 'Add habitats first.' : 'Every habitat needs enough power and water.')

  const w = [...WEATHERS].reverse().reduce((a, b) => (s.power[b].share < s.power[a].share - 1e-6 ? b : a)), p = s.power[w], fine = p.share >= 1 - 1e-6
  add('Power', fine, p.share, 1, p.need === 0 ? 'Nothing needs power yet.'
    : p.cut ? `${p.cut} ${p.cut === 1 ? 'building has' : 'buildings have'} no power at all.`
    : fine ? `Enough to keep the base running, even in a winter dust storm. On an average day it makes ${kw(s.power.year.made)} and the basics use ${kw(s.power.year.need)}.`
      : `${WHEN[w]}${p.night ? ', the batteries run out at night' : ''}: only ${Math.floor(p.share * 100)}% of what ${w === 'storm' ? 'keeps people alive' : 'the basics need'} on the weakest network.`,
  p.cut && s.power[w].made >= p.need ? 'There is enough elsewhere, so join the buildings with power cables.'
    : p.fields && p.fields < 400 ? `Join it to ${many(p.reactors, 'reactor')}, or ${many(p.fields, 'solar field')}.` : `Join it to ${many(p.reactors, 'reactor')}.`)

  const a = s.water, basic = a.people + a.crops
  add('Water', a.ok, a.made, basic, `Makes ${n0(a.made)} kg a day. People and crops use up ${n0(basic)}, after recycling.`,
    s.beds === 0 ? 'Add a habitat and join it to an ice well.' : a.made >= basic ? 'There is enough, but it doesn’t reach every building. Check the pipes and the power.' : `Add ${many(Math.max(1, a.wells), 'ice well')}, with power and pipes.`)

  const f = s.food
  const less = Math.min(f.could, s.crew) - f.fed > 0.05
  const grow = f.could ? ` Greenhouses feed ${f.fed.toFixed(1)} of ${s.crew}${less ? `, and would feed ${Math.min(f.could, s.crew).toFixed(1)} with full power and water` : ''}.` : ''
  add('Food', f.ok, Math.min(f.days, WINDOW * 2), WINDOW, f.days === Infinity ? 'Greenhouses grow everything the crew eats.' : `Lasts ${span(f.days)}. The next ships are ${WINDOW} days apart.${grow}`,
    `Bring ${n0(Math.max(1, ((s.crew - f.fed) * PACKED * WINDOW - f.packed) / 1000))} more tonnes of packed food, or add greenhouses.`)

  const u = s.fuel
  if (u.goal) add('Fuel to fly home', u.ok, u.perDay, u.goal / WINDOW,
    !u.plants ? 'There is no fuel plant, so nobody can fly home.' : u.perDay < 0.5 ? 'The fuel plant isn’t making any.' : `Makes ${n0(u.perDay)} kg a day, so filling ${u.goal / SHIP_FUEL === 1 ? 'a Starship' : `${u.goal / SHIP_FUEL} Starships`} takes ${span(u.days)}. It has ${WINDOW}.`,
    u.limit === 'store' ? 'Join the fuel plant to fuel tanks.' : `It needs about ${kw(u.kw)} and ${n0(u.water)} kg of water a day.${u.limit && u.plants ? ` ${{ power: 'Power', water: 'Water', plants: 'The number of fuel plants', store: '' }[u.limit]} is holding it back.` : ''}`)
  return out
}

/** What one object makes or uses, for its card. */
export function rating(p: Placed, change: Partial<Settings> = {}): string | null {
  const s = { ...START, ...change }
  switch (p.kind) {
    case 'solar': return `Makes about ${kw(solarPower(p.lat, 'year', s))} on average, ${kw(solarPower(p.lat, 'winter', s))} in midwinter and ${kw(solarPower(p.lat, 'storm', s))} in a winter dust storm.`
    case 'reactor': return null
    case 'habitat': return `Uses ${s.habitat} kW.`
    case 'greenhouse': return `Feeds about ${(BEDS_AREA / s.area).toFixed(1)} people. Its grow lights use ${kw(lampPower(p.lat, 'year', s))} on average.`
    case 'well': return `Uses 9 kW and gives ${WELL} kg of water a day.`
    case 'fuel': return `At full speed it uses ${kw((PLANT_FUEL * s.energy) / 24)} and ${n0(PLANT_FUEL * FUEL_WATER)} kg of water a day.`
    case 'storage': return `Holds ${s.packed} tonnes of packed food.`
    default: return null
  }
}
