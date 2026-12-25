import { create } from 'zustand'
import { wrapLon } from '../mars/geo'
import { KINDS, type Kind, type Placed } from './catalog'
import { metresApart } from './checks'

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
export const writePlan = (items: Placed[]) => JSON.stringify({ version: VERSION, items })

function read() {
  try { return parsePlan(localStorage.getItem(KEY)) } catch { return [] }
}
function keep(items: Placed[]) {
  try { localStorage.setItem(KEY, writePlan(items)); return true } catch { return false }
}

/** A Starship tapped near the middle of a pad stands exactly on it. */
function snap(kind: Kind, at: { lon: number; lat: number }, items: Placed[], self?: string) {
  if (kind !== 'starship') return at
  const pad = items.find((o) => o.kind === 'pad' && o.id !== self && metresApart(at, o) < 24)
  return pad ? { lon: pad.lon, lat: pad.lat } : at
}

export interface PlanState {
  items: Placed[]
  past: Placed[][]
  future: Placed[][]
  selected: string | null
  /** What the next tap on the ground does. */
  tool: { place: Kind } | { move: string } | null
  /** False when the browser refuses to store the plan. */
  kept: boolean
  pick(tool: PlanState['tool']): void
  select(id: string | null): void
  /** heading is used for new objects, except solar panels, which start facing the sun in the south. */
  tapGround(at: { lon: number; lat: number }, heading?: number): void
  turn(id: string, by: number): void
  remove(id: string): void
  undo(): void
  redo(): void
}

export const usePlan = create<PlanState>((set, get) => {
  const items = read()
  const change = (next: Placed[], extra: Partial<PlanState> = {}) => {
    const { items, past } = get()
    set({ items: next, past: [...past.slice(-99), items], future: [], kept: keep(next), ...extra })
  }
  const step = (from: 'past' | 'future') => {
    const s = get(), list = s[from], next = list.at(-1)
    if (!next) return
    const to = from === 'past' ? 'future' : 'past'
    set({
      items: next, [from]: list.slice(0, -1), [to]: [...s[to], s.items], kept: keep(next), tool: null,
      selected: next.some((p) => p.id === s.selected) ? s.selected : null,
    } as Partial<PlanState>)
  }
  return {
    items, past: [], future: [], selected: null, tool: null, kept: keep(items),
    pick: (tool) => set(tool && 'place' in tool ? { tool, selected: null } : { tool }),
    select: (selected) => set({ selected, tool: null }),
    tapGround(at, heading = 0) {
      const { tool, items } = get()
      if (!tool) { set({ selected: null }); return }
      if ('move' in tool) {
        const p = items.find((o) => o.id === tool.move)
        if (!p) { set({ tool: null }); return }
        // A Starship standing on a pad moves with it.
        const riders = p.kind === 'pad' ? items.filter((o) => o.kind === 'starship' && metresApart(o, p) < 1).map((o) => o.id) : []
        const to = snap(p.kind, at, items, p.id)
        change(items.map((o) => (o === p || riders.includes(o.id) ? { ...o, lon: wrapLon(to.lon), lat: to.lat } : o)), { tool: null, selected: p.id })
        return
      }
      const kind = tool.place, to = snap(kind, at, items)
      const n = Math.max(0, ...items.filter((o) => o.kind === kind).map((o) => o.n)) + 1
      const id = `${kind}-${Date.now().toString(36)}-${n}`
      change([...items, { id, kind, n, lon: wrapLon(to.lon), lat: to.lat, heading: kind === 'solar' ? 0 : heading }], { tool: null, selected: id })
    },
    turn: (id, by) => change(get().items.map((p) => (p.id === id ? { ...p, heading: (((p.heading + by) % 360) + 360) % 360 } : p))),
    remove: (id) => change(get().items.filter((p) => p.id !== id), { selected: null, tool: null }),
    undo: () => step('past'),
    redo: () => step('future'),
  }
})
