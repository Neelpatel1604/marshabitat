import { CATALOG, title, type Kind, type Placed } from './catalog'
import type { Warning } from './checks'

export type LinkKind = 'road' | 'cable' | 'water' | 'gas'
export interface Spot { lon: number; lat: number }

/** Something long that joins places. Ends are kept as object ids, so they follow when an object moves. */
export interface Link { id: string; kind: LinkKind; n: number; from: string | null; to: string | null; pts: Spot[]; /** The launch window it was drawn in, for roads that end on open ground. */ window?: number }

export interface LinkInfo {
  name: string
  note: string
  /** What it carries, in plain words. Roads carry nothing. */
  carries: string | null
  /** Objects that supply it, that need it, and that may also be joined. */
  makes: Kind[]
  uses: Kind[]
  joins: Kind[]
  /** How to fix a missing connection. */
  fix: string
  colour: number
  /** Metres to the side of the middle of a building's edge, so that lines don't start in the same place. */
  side: number
}

export const LINKS: Record<LinkKind, LinkInfo> = {
  road: {
    name: 'Road', note: '8 m wide, made of packed Mars soil, with marker posts that robots can follow.',
    carries: null, makes: [], uses: [], joins: [], fix: '', colour: 0xe8c9a4, side: 0,
  },
  cable: {
    name: 'Power cable', note: 'Two armoured cables on stands, clear of the cold ground. It dives under roads. Our own design.',
    carries: 'power', makes: ['solar', 'reactor'], uses: ['habitat', 'greenhouse', 'storage', 'well', 'fuel', 'tanks', 'garage', 'antenna'], joins: ['pad'],
    fix: 'Join it to a solar field or reactor with a power cable.', colour: 0xffc93c, side: -7.5,
  },
  water: {
    name: 'Water pipe', note: 'Thick insulation and a heating wire stop the water from freezing. It dives under roads. Our own design.',
    carries: 'water', makes: ['well'], uses: ['habitat', 'greenhouse', 'fuel'], joins: [],
    fix: 'Join it to an ice well with a water pipe.', colour: 0x59b8ff, side: 7.5,
  },
  gas: {
    name: 'Fuel pipe', note: 'One cold pipe for oxygen (blue) and one for methane (red). It dives under roads. Our own design.',
    carries: 'fuel', makes: ['fuel'], uses: ['tanks'], joins: ['pad'],
    fix: 'Join it to a fuel plant with a fuel pipe.', colour: 0xff7a59, side: 10.5,
  },
}
export const LINK_KINDS = Object.keys(LINKS) as LinkKind[]
export const linkTitle = (l: Link) => `${LINKS[l.kind].name} ${l.n}`

/** Whether this kind of line can end at this kind of object. Roads can reach anything that stays put. */
export function canJoin(line: LinkKind, k: Kind) {
  if (CATALOG[k].mobile || k === 'starship') return false
  const i = LINKS[line]
  return line === 'road' || [...i.makes, ...i.uses, ...i.joins].includes(k)
}

/** Every object that a supply reaches, passing through the objects in between. */
export function reached(kind: LinkKind, items: Placed[], links: Link[]): Set<string> {
  const next = new Map<string, string[]>()
  for (const l of links) if (l.kind === kind && l.from && l.to) {
    next.set(l.from, [...(next.get(l.from) ?? []), l.to])
    next.set(l.to, [...(next.get(l.to) ?? []), l.from])
  }
  const seen = new Set(items.filter((p) => LINKS[kind].makes.includes(p.kind)).map((p) => p.id)), todo = [...seen]
  while (todo.length) for (const id of next.get(todo.pop()!) ?? []) if (!seen.has(id)) { seen.add(id); todo.push(id) }
  return seen
}

/** What each object still has to be joined to. Whether there is enough of it is a separate check. */
export function unconnected(items: Placed[], links: Link[]): Map<string, Warning[]> {
  const out = new Map<string, Warning[]>()
  for (const kind of ['cable', 'water', 'gas'] as const) {
    const info = LINKS[kind], fed = reached(kind, items, links)
    for (const p of items) {
      const add = (text: string) => out.set(p.id, [...(out.get(p.id) ?? []), { type: 'link', text }])
      if (info.uses.includes(p.kind) && !fed.has(p.id)) add(`No ${info.carries} yet. ${info.fix}`)
      if (kind === 'cable' && info.makes.includes(p.kind) && !links.some((l) => l.kind === kind && (l.from === p.id || l.to === p.id))) {
        add('Its power goes nowhere yet. Join it to a building with a power cable.')
      }
    }
  }
  return out
}

/** The names of what a line joins, for its card. */
export function endNames(l: Link, items: Placed[]) {
  const name = (id: string | null) => { const p = items.find((o) => o.id === id); return p ? title(p) : null }
  return [name(l.from), name(l.to)].filter(Boolean) as string[]
}
