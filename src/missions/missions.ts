/** Past rovers and landers: where they stood, and the pictures they took there. Built by pipeline/build_missions.py. */
import { parsePack } from '../mars/packs'
import { TILES, tileFile } from '../tiles'

export interface Mission {
  id: string; name: string; kind: 'rover' | 'lander' | 'helicopter'
  landed: string; ended: string | null; status: string
  lon: number; lat: number; km: number | null
  summary: string; /** What it teaches someone planning a base. */ lesson: string | null
  /** Where the text about it comes from, and what it teaches. */
  refs: string[]; lessonRefs: string[]
  /** One of the craft that is only a single point, often a rough one. */
  other: boolean
  /** Number of named and of all stops, and of pictures. */
  named: number; stops: number; pictures: number
}

export interface Picture {
  /** Place in the stop's picture file, or null when it is only online. */
  at: number | null
  title: string | null; caption: string | null; camera: string; sol: number | null; date: string | null; credit: string
  /** Full size picture, and the page about it. */
  url: string; page: string | null
  w: number; h: number; wide?: boolean; /** Compass direction of the left and right edges. */ az?: [number, number]
  /** Said when the picture may not be from this exact spot. */
  note?: string
}

export interface Stop {
  id: string; name: string | null; lon: number; lat: number; elev: number | null
  sol: number | null; solEnd: number | null; date: string | null; km: number | null; text: string | null
  /** How the position is known. */
  from: string
  /** Where its facts come from, as places in the trip's list. */
  refs: number[]
  pictures: Picture[]
  /** File that holds this stop's pictures. */
  file: string | null
}

export interface Trip { path: [lon: number, lat: number][]; stops: Stop[]; refs: string[] }

const trips = import.meta.glob<{ default: Trip }>('./data/trip-*.json')
const list = import.meta.glob<{ default: Mission[] }>('./data/missions.json')

export const loadMissions = async () => (await list['./data/missions.json']!()).default

const kept = new Map<string, Promise<Trip>>()
export function loadTrip(id: string) {
  let p = kept.get(id)
  if (!p) {
    const load = trips[`./data/trip-${id}.json`]
    p = load ? load().then((m) => m.default) : Promise.reject(new Error(`No trip for ${id}`))
    p.catch(() => kept.delete(id))
    kept.set(id, p)
  }
  return p
}

type Files = ReturnType<typeof parsePack>
const packs = new Map<string, Promise<Files>>(), urls = new Map<string, string>()

/** The phone version puts several stops in one file; this says which file each stop is in. */
let groups: Promise<Record<string, string>> | null = null
function groupOf(file: string): Promise<string> | string {
  if (import.meta.env.VITE_BUNDLED !== '1') return file
  if (!groups) {
    groups = fetch(tileFile(`${TILES}/missions.json`)).then((r) => { if (!r.ok) throw new Error(`missions.json: ${r.status}`); return r.json() })
    groups.catch(() => { groups = null })
  }
  return groups.then((g) => g[file] ?? file)
}

/** Address of a picture that comes with the app. Pictures of one stop share a file, so the first one brings the rest. */
export async function pictureUrl(file: string, at: string | number) {
  const key = `${file}#${at}`, known = urls.get(key)
  if (known) return known
  const pack = await groupOf(file)
  let p = packs.get(pack)
  if (!p) {
    p = fetch(tileFile(`${TILES}/missions/${pack}.bin`)).then((r) => { if (!r.ok) throw new Error(`${pack}: ${r.status}`); return r.arrayBuffer() }).then(parsePack)
    p.catch(() => packs.delete(pack))
    packs.set(pack, p)
    if (packs.size > 10) packs.delete(packs.keys().next().value!)
  }
  const { index, buf, start } = await p
  const e = index[pack === file ? at : key]
  if (!e) throw new Error(`No picture ${key}`)
  const url = URL.createObjectURL(new Blob([buf.slice(start + e[0], start + e[0] + e[1])], { type: 'image/jpeg' }))
  urls.set(key, url)
  if (urls.size > 120) { const [k, u] = urls.entries().next().value!; urls.delete(k); URL.revokeObjectURL(u) }
  return url
}

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** Name of a compass direction in degrees. */
export const compass = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]

/** Direction at a point across a wide picture, 0 at its left edge and 1 at its right. */
export function lookingAt([a, b]: [number, number], t: number) {
  const span = b > a ? b - a : b - a + 360
  return (((a + span * t) % 360) + 360) % 360
}

/** The next or previous stop, counting only named ones if asked. Null at either end. */
export function step(stops: Stop[], at: number, by: 1 | -1, namedOnly: boolean): number | null {
  for (let i = at + by; i >= 0 && i < stops.length; i += by) if (!namedOnly || stops[i].name) return i
  return null
}

/** Metres between two places, near enough over a mission's own ground. */
export const apart = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) =>
  Math.hypot((((a.lon - b.lon + 540) % 360) - 180) * Math.cos((b.lat * Math.PI) / 180), a.lat - b.lat) * 59274

/** "12.3456° N, 137.4416° E", east up to 360 like the rest of the app. */
export const position = (lon: number, lat: number) => `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? 'S' : 'N'}, ${((lon + 360) % 360).toFixed(5)}° E`
