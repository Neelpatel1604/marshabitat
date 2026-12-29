// Sends only what changed. The whole game twice a second would be well over 100 MB an evening for each player.
import type { GameState, Part } from '../types'

const LISTS = ['players', 'items', 'links', 'ships', 'tasks', 'units', 'events', 'log'] as const
type ListKey = (typeof LISTS)[number]
type Thing = { id: string | number }
const isList = (k: string): k is ListKey => (LISTS as readonly string[]).includes(k)

/** Long decimals are half of the text. 7 places of a degree are 6 mm on Mars, and 4 are plenty for the rest. The seed stays on the server, as it tells what goes wrong next. */
export const wire = (v: unknown) => JSON.stringify(v, (k, x) => (k === 'seed' ? 0 : typeof x === 'number' && !Number.isInteger(x) ? (k === 'lon' || k === 'lat' ? Math.round(x * 1e7) / 1e7 : Math.round(x * 1e4) / 1e4) : x))

/** What turns the old state into the new one, or null when nobody would see a difference. */
export function diff(old: GameState, to: GameState): Part | null {
  const p: Part = {}
  for (const k of Object.keys(to) as (keyof GameState)[]) {
    if (isList(k)) {
      const a = old[k] as Thing[], b = to[k] as Thing[], had = new Map(a.map((x) => [x.id, wire(x)]))
      const set = b.filter((x) => had.get(x.id) !== wire(x)), same = a.length === b.length && a.every((x, i) => x.id === b[i].id)
      if (set.length || !same) (p.lists ??= {})[k] = { ...(!same && { ids: b.map((x) => x.id) }), ...(set.length && { set }) }
    } else if (wire(old[k]) !== wire(to[k])) (p.whole ??= {} as NonNullable<Part['whole']>) && Object.assign(p.whole!, { [k]: to[k] })
  }
  return p.whole || p.lists ? p : null
}

/** Everything that didn't change stays the same object, so that the page has less to redraw. */
export function patch(old: GameState, p: Part): GameState {
  const s = { ...old, ...p.whole }
  for (const [k, l] of Object.entries(p.lists ?? {})) {
    if (!isList(k)) continue
    const now = new Map((old[k] as Thing[]).map((x) => [x.id, x]))
    for (const x of l.set ?? []) now.set(x.id, x)
    ;(s as Record<string, unknown>)[k] = (l.ids ?? (old[k] as Thing[]).map((x) => x.id)).flatMap((id) => now.get(id) ?? [])
  }
  return s
}
