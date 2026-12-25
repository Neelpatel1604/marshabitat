import { create } from 'zustand'
import { wrapLon } from '../mars/geo'
import { CATALOG, KINDS, title, type Kind, type Placed } from './catalog'
import { metresApart } from './checks'
import { canJoin, LINK_KINDS, LINKS, type Link, type LinkKind, type Spot } from './links'
import { corners, course, covers, nearest } from './route'
import { parseSettings, START, type SettingKey, type Settings } from './settings'

const KEY = 'mars-plan'
const VERSION = 1

/** Reads a saved plan, dropping anything that is not valid. */
export function parsePlan(text: string | null): Placed[] {
  if (!text) return []
  try {
    const d = JSON.parse(text)
    if (d?.version !== VERSION || !Array.isArray(d.items)) return []
    const seen = new Set<string>()
    return d.items.filter((p: Placed) => {
      const ok = p && typeof p.id === 'string' && !seen.has(p.id) && KINDS.includes(p.kind)
        && [p.n, p.lon, p.lat, p.heading].every(Number.isFinite) && Math.abs(p.lat) <= 90
      if (ok) seen.add(p.id)
      return ok
    })
  } catch { return [] }
}
/** Reads the saved lines. Plans from before there were any simply have none. */
export function parseLinks(text: string | null, items: Placed[]): Link[] {
  if (!text) return []
  try {
    const d = JSON.parse(text)
    if (d?.version !== VERSION || !Array.isArray(d.links)) return []
    const seen = new Set(items.map((p) => p.id)), kind = new Map(items.map((p) => [p.id, p.kind]))
    return d.links.filter((l: Link) => {
      if (!l || typeof l.id !== 'string' || seen.has(l.id) || !LINK_KINDS.includes(l.kind) || !Number.isFinite(l.n) || !Array.isArray(l.pts)) return false
      const fits = (id: string | null) => (id === null ? l.kind === 'road' : kind.has(id) && canJoin(l.kind, kind.get(id)!))
      const ok = l.pts.every((s) => s && [s.lon, s.lat].every(Number.isFinite) && Math.abs(s.lat) <= 90)
        && fits(l.from) && fits(l.to) && (l.from !== l.to || l.pts.length > 1) && corners(l, items).length > 1
      if (ok) seen.add(l.id)
      return ok
    })
  } catch { return [] }
}
/** Reads the numbers that were changed from their starting values. */
export function readSettings(text: string | null): Partial<Settings> {
  try { const d = JSON.parse(text ?? ''); return d?.version === VERSION ? parseSettings(d.settings) : {} } catch { return {} }
}
export const writePlan = (items: Placed[], links: Link[] = [], settings: Partial<Settings> = {}) => JSON.stringify({ version: VERSION, items, links, settings })

/** Everything that is saved and undone together. */
interface Doc { items: Placed[]; links: Link[]; settings: Partial<Settings> }
export interface Drawing { draw: LinkKind; from: string | null; pts: Spot[] }

function read(): Doc {
  try { const t = localStorage.getItem(KEY), items = parsePlan(t); return { items, links: parseLinks(t, items), settings: readSettings(t) } } catch { return { items: [], links: [], settings: {} } }
}
function keep({ items, links, settings }: Doc) {
  try { localStorage.setItem(KEY, writePlan(items, links, settings)); return true } catch { return false }
}

/** A Starship tapped near the middle of a pad stands exactly on it. */
function snap(kind: Kind, at: { lon: number; lat: number }, items: Placed[], self?: string) {
  if (kind !== 'starship') return at
  const pad = items.find((o) => o.kind === 'pad' && o.id !== self && metresApart(at, o) < 24)
  return pad ? { lon: pad.lon, lat: pad.lat } : at
}

export interface PlanState {
  items: Placed[]
  links: Link[]
  /** Only the numbers that differ from their starting values. */
  settings: Partial<Settings>
  past: Doc[]
  future: Doc[]
  /** An object, or a road, cable or pipe. */
  selected: string | null
  /** What the next tap on the ground does. */
  tool: { place: Kind } | { move: string } | Drawing | null
  /** Why the last tap did nothing, if it needs saying. */
  note: string
  /** False when the browser refuses to store the plan. */
  kept: boolean
  pick(tool: PlanState['tool']): void
  select(id: string | null): void
  /** heading is used for new objects, except solar panels, which start facing the sun in the south. */
  tapGround(at: { lon: number; lat: number }, heading?: number): void
  /** While drawing, starts, ends or passes through an object. */
  tapObject(id: string): void
  /** Finishes a road on open ground. */
  finish(): void
  turn(id: string, by: number): void
  remove(id: string): void
  /** Changes one number. Moving the same slider again is one step to undo. */
  adjust(key: SettingKey, value: number): void
  resetSettings(): void
  undo(): void
  redo(): void
}

export const usePlan = create<PlanState>((set, get) => {
  const first = read()
  /** The number being changed now, if that was the last thing done. */
  let sliding: SettingKey | null = null
  const change = (next: Partial<Doc>, extra: Partial<PlanState> = {}) => {
    const { items, links, settings, past } = get(), doc = { items, links, settings, ...next }
    sliding = null
    set({ ...doc, past: [...past.slice(-99), { items, links, settings }], future: [], kept: keep(doc), note: '', ...extra })
  }
  /** Saves the line being drawn. */
  const save = (d: Drawing, to: string | null) => {
    const { links, items } = get()
    const n = Math.max(0, ...links.filter((o) => o.kind === d.draw).map((o) => o.n)) + 1
    const l: Link = { id: `${d.draw}-${Date.now().toString(36)}-${n}`, kind: d.draw, n, from: d.from, to, pts: d.pts }
    if (corners(l, items).length > 1) change({ links: [...links, l] }, { tool: null, selected: l.id })
  }
  const step = (from: 'past' | 'future') => {
    const s = get(), list = s[from], next = list.at(-1)
    if (!next) return
    sliding = null
    const to = from === 'past' ? 'future' : 'past'
    set({
      ...next, [from]: list.slice(0, -1), [to]: [...s[to], { items: s.items, links: s.links, settings: s.settings }], kept: keep(next), tool: null, note: '',
      selected: [...next.items, ...next.links].some((p) => p.id === s.selected) ? s.selected : null,
    } as Partial<PlanState>)
  }
  return {
    ...first, past: [], future: [], selected: null, tool: null, note: '', kept: keep(first),
    pick: (tool) => set(tool && !('move' in tool) ? { tool, selected: null, note: '' } : { tool, note: '' }),
    select: (selected) => set({ selected, tool: null, note: '' }),
    tapGround(at, heading = 0) {
      const { tool, items } = get()
      if (!tool) { set({ selected: null }); return }
      if ('draw' in tool) {
        const under = items.find((o) => !CATALOG[o.kind].mobile && o.kind !== 'starship' && covers(o, at, 2))
        if (under) { get().tapObject(under.id); return }
        if (tool.draw !== 'road' && !tool.from) { set({ note: `Start on a building. ${LINKS[tool.draw].name}s go from building to building.` }); return }
        // A road tapped next to another road joins it.
        let spot: Spot = { lon: wrapLon(at.lon), lat: at.lat }
        if (tool.draw === 'road') for (const l of get().links) {
          const q = l.kind === 'road' && nearest(course(l, items), spot)
          if (q && q.d < 10) { spot = q.at; break }
        }
        set({ tool: { ...tool, pts: [...tool.pts, spot] }, note: '' })
        return
      }
      if ('move' in tool) {
        const p = items.find((o) => o.id === tool.move)
        if (!p) { set({ tool: null }); return }
        // A Starship standing on a pad moves with it.
        const riders = p.kind === 'pad' ? items.filter((o) => o.kind === 'starship' && metresApart(o, p) < 1).map((o) => o.id) : []
        const to = snap(p.kind, at, items, p.id)
        change({ items: items.map((o) => (o === p || riders.includes(o.id) ? { ...o, lon: wrapLon(to.lon), lat: to.lat } : o)) }, { tool: null, selected: p.id })
        return
      }
      const kind = tool.place, to = snap(kind, at, items)
      const n = Math.max(0, ...items.filter((o) => o.kind === kind).map((o) => o.n)) + 1
      const id = `${kind}-${Date.now().toString(36)}-${n}`
      change({ items: [...items, { id, kind, n, lon: wrapLon(to.lon), lat: to.lat, heading: kind === 'solar' ? 0 : heading }] }, { tool: null, selected: id })
    },
    tapObject(id) {
      const { tool, items, links } = get()
      if (!tool || !('draw' in tool)) return
      let p = items.find((o) => o.id === id)
      // A Starship on a pad is joined through the pad.
      if (p?.kind === 'starship') { const s = p; p = items.find((o) => o.kind === 'pad' && covers(o, s)) ?? p }
      if (!p) return
      const info = LINKS[tool.draw]
      if (!canJoin(tool.draw, p.kind)) { set({ note: `${title(p)} can’t be joined to a ${info.name.toLowerCase()}.` }); return }
      if (!tool.from && !tool.pts.length) { set({ tool: { ...tool, from: p.id }, note: '' }); return }
      if (tool.from === p.id && tool.pts.length < 2) { set({ note: `It already starts at ${title(p)}. Tap where it should go.` }); return }
      const same = links.some((l) => l.kind === tool.draw && ((l.from === p.id && l.to === tool.from) || (l.to === p.id && l.from === tool.from)))
      if (same && tool.draw !== 'road') { set({ note: 'Those two are already joined.' }); return }
      save(tool, p.id)
    },
    finish() { const { tool } = get(); if (tool && 'draw' in tool && tool.draw === 'road') save(tool, null) },
    turn: (id, by) => change({ items: get().items.map((p) => (p.id === id ? { ...p, heading: (((p.heading + by) % 360) + 360) % 360 } : p)) }),
    remove(id) {
      const { items, links } = get(), next = items.filter((p) => p.id !== id)
      const kept = links.flatMap((l) => {
        if (l.id === id || (l.kind !== 'road' && (l.from === id || l.to === id))) return []
        if (l.from !== id && l.to !== id) return [l]
        // A road stays where it was when a building at its end goes.
        const c = corners(l, items), a = l.from === id, b = l.to === id
        return [{ ...l, from: a ? null : l.from, to: b ? null : l.to, pts: [...(a ? [c[0]] : []), ...l.pts, ...(b ? [c.at(-1)!] : [])] }]
      })
      change({ items: next, links: kept }, { selected: null, tool: null })
    },
    adjust(key, value) {
      const { items, links, settings: { [key]: _, ...rest } } = get(), settings = parseSettings({ ...rest, ...(value === START[key] ? {} : { [key]: value }) })
      if (sliding === key) { set({ settings, kept: keep({ items, links, settings }) }); return }
      change({ settings })
      sliding = key
    },
    resetSettings: () => change({ settings: {} }),
    undo() {
      const { tool } = get()
      // While drawing, undo takes back the last tap.
      if (tool && 'draw' in tool) { set({ note: '', tool: tool.pts.length ? { ...tool, pts: tool.pts.slice(0, -1) } : tool.from ? { ...tool, from: null } : null }); return }
      step('past')
    },
    redo: () => step('future'),
  }
})
