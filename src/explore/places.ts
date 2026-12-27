/** Everything on Mars that Explore can find: base sites, NASA's landing zones, named places, ice finds and rover stops. */
import type { Mission } from '../missions/missions'
import { DUNDAS, GLACIERS, ICY, NAMES, record, SOUNESS, STUDY, TREK, WORKSHOP, type Ref } from './cite'
import { SITES } from '../places'

export type Kind = 'mission' | 'site' | 'zone' | 'name' | 'ice' | 'glacier' | 'land' | 'target' | 'spot'
export type Group = 'mountain' | 'crater' | 'valley' | 'plain' | 'other'

export interface Item {
  id: string; kind: Kind; name: string; lon: number; lat: number
  /** One short line under the name. */
  line: string
  /** Width in km, for named places. */
  size?: number
  group?: Group
  /** Where the name comes from. */
  origin?: string
  /** Where the name, the position and the text come from. */
  refs?: readonly Ref[]
  note?: string
  mission?: Mission
}

export interface Pack {
  names: [name: string, code: string, lon: number, lat: number, km: number, origin: string, id: number][]
  zones: { id: string; name: string; lon: number; lat: number; page: string; swapped: boolean }[]
  ice: [lon: number, lat: number, id: number][]
  glaciers: [lon: number, lat: number, km: number, id: number][]
  stops: [mission: string, stop: string, name: string][]
  covers: Record<string, [stop: string, title: string, credit: string, page: string]>
  lands: Trek[]; targets: Trek[]
}
interface Trek { id: string; name: string; line: string; note: string; lon: number; lat: number; page: string }

export interface Places {
  zones: Item[]; names: Item[]; ice: Item[]; glaciers: Item[]
  /** The land around Jezero, and where two landers were aimed. */
  lands: Item[]; targets: Item[]
  stops: Pack['stops']; covers: Pack['covers']
}

/** Plain words for the kinds of place that the International Astronomical Union names. */
const KIND: Record<string, [string, Group]> = {
  AA: ['Crater', 'crater'], MO: ['Mountain', 'mountain'], TH: ['Small domed mountain', 'mountain'], PE: ['Shallow, uneven crater', 'mountain'], CO: ['Small hills', 'mountain'],
  VA: ['Valley', 'valley'], CM: ['Deep canyon', 'valley'], FO: ['Long narrow trough', 'valley'], LB: ['Maze of valleys', 'valley'], CB: ['Hollow', 'valley'], CA: ['Chain of craters', 'valley'], FL: ['Flow feature', 'valley'],
  PL: ['Low plain', 'plain'], PM: ['High plain', 'plain'], VS: ['Large plain', 'plain'], TA: ['Large area of land', 'plain'], PA: ['Small plain', 'plain'], SU: ['Furrows and ridges', 'plain'], UN: ['Dunes', 'plain'],
  DO: ['Ridge', 'other'], MN: ['Flat-topped hills', 'other'], CH: ['Broken ground', 'other'], RU: ['Cliff', 'other'], SC: ['Curved cliff', 'other'], LA: ['Landslide', 'other'], LN: ['Tongue-shaped plateau', 'other'], AL: ['Light or dark area', 'other'], SE: ['Winding ridge', 'other'],
}
export const GROUPS: [Group | 'all', string][] = [['all', 'All'], ['mountain', 'Mountains'], ['crater', 'Craters'], ['valley', 'Valleys and canyons'], ['plain', 'Plains'], ['other', 'Others']]

/** The best known places. Six are major features in NASA's Mars Trek, and two are where rovers drive now. */
export const FAMOUS = ['Olympus Mons', 'Valles Marineris', 'Alba Mons', 'Kasei Valles', 'Ares Vallis', 'Shalbatana Vallis', 'Gale', 'Jezero'].map((n) => `name-${n}`)

export const km = (v: number) => (v >= 10 ? Math.round(v).toLocaleString('en') : v.toFixed(1))

/** "39.85° N, 192.06° E", east up to 360 like the rest of the app. */
export const short = (lon: number, lat: number, d = 2) => `${Math.abs(lat).toFixed(d)}° ${lat < 0 ? 'S' : 'N'}, ${((lon + 360) % 360).toFixed(d)}° E`

export const sites: Item[] = SITES.map((s) => ({ ...s, kind: 'site', refs: [STUDY] }))

export const missionItem = (m: Mission): Item => ({ id: m.id, kind: 'mission', name: m.name, lon: m.lon, lat: m.lat, line: m.kind, mission: m })

export function unpack(p: Pack): Places {
  const trek = (list: Trek[], kind: Kind) => list.map((t): Item => ({ ...t, kind, refs: [[t.page, TREK[1]]] }))
  // The crater itself is on the list of names already, so its name there gets the fuller page and its measured middle.
  const lands = trek(p.lands, 'land'), jezero = p.names.find((n) => n[0] === 'Jezero')
  if (jezero) Object.assign(lands[0], { refs: [...lands[0].refs!, record(NAMES, jezero[6])], lon: jezero[2], lat: jezero[3], size: jezero[4], origin: jezero[5], group: 'crater', id: 'name-Jezero', kind: 'name' })
  return {
    lands, targets: trek(p.targets, 'target'),
    stops: p.stops, covers: p.covers,
    names: p.names.map(([name, code, lon, lat, size, origin, id]): Item => {
      if (name === 'Jezero') return lands[0]
      const [what, group] = KIND[code] ?? ['Named place', 'other' as Group]
      return { id: `name-${name}`, kind: 'name', name: code === 'AA' ? `${name} Crater` : name, lon, lat, size, group, origin, refs: [record(NAMES, id)], line: `${what}, ${km(size)} km across` }
    }),
    zones: p.zones.map((z) => ({
      id: z.id, kind: 'zone', name: z.name, lon: z.lon, lat: z.lat, line: 'Suggested to NASA in 2015', refs: [[z.page, z.page.endsWith('.pdf') ? 'the proposal' : 'NASA’s record of this place'], WORKSHOP],
      note: `One of the areas suggested at NASA’s 2015 workshop on where people could land and explore. Each one is a circle 200 km across.${z.swapped ? ' In NASA’s list this name looks swapped with another one, so trust the position more than the name.' : ''}`,
    })),
    ice: p.ice.map(([lon, lat, id], i) => ({
      id: `ice-${i}`, kind: 'ice', name: `Icy crater at ${short(lon, lat)}`, lon, lat, line: 'A new crater that uncovered ice', refs: [DUNDAS, record(ICY, id)],
      note: 'An icy impact site: a new crater where ice was seen from orbit. Listed by Dundas and others, 2014.',
    })),
    glaciers: p.glaciers.map(([lon, lat, long, id], i) => ({
      id: `glacier-${i}`, kind: 'glacier', name: `Glacier-like shape at ${short(lon, lat)}`, lon, lat, line: `${long} km long`, refs: [SOUNESS, record(GLACIERS, id)],
      note: `Ground that looks like a glacier from orbit. It comes from a 2012 list of ${p.glaciers.length.toLocaleString('en')} of them.`,
    })),
  }
}

let places: Promise<Places> | null = null
/** Loads the lists the first time they are needed. */
export function loadPlaces() {
  places ??= import('./places.json').then((m) => unpack(m.default as unknown as Pack))
  places.catch(() => { places = null })
  return places
}

/** Reads a position typed as "39.85, -167.94", "39.85 N 192.06 E" or "4.6°S, 137.4°E". Latitude comes first unless letters say otherwise. */
export function readPosition(text: string): { lon: number; lat: number } | null {
  const m = /^\s*([-+−]?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?(?:\s*[,;]\s*|\s+)([-+−]?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?\s*$/i.exec(text)
  if (!m) return null
  const read = (v: string, side: string) => Number(v.replace('−', '-')) * (/[SW]/.test(side) ? -1 : 1)
  const a = (m[2] ?? '').toUpperCase(), b = (m[4] ?? '').toUpperCase(), ew = /[EW]/, ns = /[NS]/
  if ((ew.test(a) && ew.test(b)) || (ns.test(a) && ns.test(b))) return null
  const turned = ew.test(a) || ns.test(b)
  const [lat, lon] = turned ? [read(m[3], b), read(m[1], a)] : [read(m[1], a), read(m[3], b)]
  if (Math.abs(lat) > 90 || lon < -180 || lon > 360) return null
  return { lat, lon: lon > 180 ? lon - 360 : lon }
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export interface Found { item: Item; /** A named place on a rover's path. */ stop?: { id: string; name: string }; score: number }

/** Finds places by name. Better matches come first, then the kinds people plan with, then larger places. */
export function search(text: string, missions: Mission[], p: Places | null, most = 40): Found[] {
  const q = plain(text).trim()
  if (q.length < 2) return []
  const words = q.split(/\s+/), starts = words.map((w) => new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  const rate = (name: string, extra: string) => {
    const n = plain(name)
    if (n === q || n === `${q} crater`) return 100
    if (n.startsWith(q)) return 80
    if (starts.every((r) => r.test(n))) return 60
    const all = `${n} ${plain(extra)}`
    return starts.every((r) => r.test(all)) ? 30 : 0
  }
  const out: Found[] = []
  const add = (item: Item, bonus: number, extra = '', stop?: Found['stop']) => { const s = rate(stop?.name ?? item.name, extra); if (s) out.push({ item, stop, score: s + bonus }) }
  for (const m of missions) add(missionItem(m), 15, m.kind)
  for (const s of sites) add(s, 14, s.line)
  if (p) {
    for (const z of p.zones) add(z, 0)
    for (const n of p.names) add(n, FAMOUS.includes(n.id) ? 8 : Math.min(5, (n.size ?? 0) / 400), n.line)
    for (const l of [...p.lands.slice(1), ...p.targets]) add(l, 2, l.line)
    const by = new Map(missions.map((m) => [m.id, missionItem(m)]))
    for (const [m, id, name] of p.stops) { const item = by.get(m); if (item) add(item, 1, '', { id, name }) }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, most)
}
