import { create } from 'zustand'
import { wrapLon } from '../mars/geo'
import { CATALOG, KINDS, title, type Kind, type Placed } from './catalog'
import { FIRST_CARGO, firstCargo, hasStarship, load, loadingShip, MAX_CREW, MAX_PAYLOAD, MIN_PAYLOAD, moveCrew, newShip, standing, tonnes, WINDOWS, type Ship } from './growth'
import { example } from './example'
import { metresApart } from './checks'
import { canJoin, LINK_KINDS, LINKS, type Link, type LinkKind, type Spot } from './links'
import { corners, course, covers, nearest } from './route'
import { parseSettings, START, type SettingKey, type Settings } from './settings'

const KEY = 'mars-plan', OTHER = 'mars-plan-other', CURRENT = 'mars-current'
/** A name for one base that nobody can guess, also used in links. */
export const newBase = () => `b-${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, '0')).join('')}`
/** Ids are used to find things on the page, so an opened file may only have plain ones. */
const plain = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,80}$/.test(id)
const VERSION = 1
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Shown when someone starts with anything else. */
export const LAND_FIRST = 'Land a Starship first. It brings your cargo.'

/** Reads a saved plan, dropping anything that is not valid. */
export function parsePlan(text: string | null): Placed[] {
  if (!text) return []
  try {
    const d = JSON.parse(text)
    if (d?.version !== VERSION || !Array.isArray(d.items)) return []
    const seen = new Set<string>()
    return d.items.filter((p: Placed) => {
      const ok = p && plain(p.id) && !seen.has(p.id) && KINDS.includes(p.kind)
        && [p.n, p.lon, p.lat, p.heading].every(Number.isFinite) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 360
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
    const inTime = (w: unknown) => Number.isInteger(w) && (w as number) >= 0 && (w as number) < WINDOWS.length
    const seen = new Set(items.map((p) => p.id)), kind = new Map(items.map((p) => [p.id, p.kind]))
    return d.links.filter((l: Link) => {
      if (!l || !plain(l.id) || seen.has(l.id) || !LINK_KINDS.includes(l.kind) || !Number.isFinite(l.n) || !Array.isArray(l.pts)) return false
      const fits = (id: string | null) => (id === null ? l.kind === 'road' : kind.has(id) && canJoin(l.kind, kind.get(id)!))
      const ok = l.pts.every((s) => s && [s.lon, s.lat].every(Number.isFinite) && Math.abs(s.lat) <= 90)
        && fits(l.from) && fits(l.to) && (l.from !== l.to || l.pts.length > 1) && corners(l, items).length > 1
      if (ok) seen.add(l.id)
      return ok
    }).map(({ window, ...l }: Link) => (inTime(window) ? { ...l, window } : l))
  } catch { return [] }
}
/** Reads the numbers that were changed from their starting values. */
export function readSettings(text: string | null): Partial<Settings> {
  try { const d = JSON.parse(text ?? ''); return d?.version === VERSION ? parseSettings(d.settings) : {} } catch { return {} }
}
/** The people of a plan that has no ships yet: 12 of them, one window after the first cargo. */
const FIRST_CREW = 12
/** Reads the ships. New plans have none, because robots go first. Plans from before there were any bring their people in the second window. */
export function parseShips(text: string | null): Ship[] {
  if (!text) return []
  try {
    const d = JSON.parse(text ?? '')
    if (d?.version === VERSION) {
      if (Array.isArray(d.ships)) {
        const seen = new Set<string>()
        return d.ships.filter((s: Ship) => {
          const ok = s && plain(s.id) && !seen.has(s.id) && Number.isInteger(s.window) && s.window >= 0 && s.window < WINDOWS.length && Number.isInteger(s.crew) && s.crew >= 0 && s.crew <= MAX_CREW
          if (ok) seen.add(s.id)
          return ok
        }).map(({ payload, ...s }: Ship) => (Number.isFinite(payload) ? { ...s, payload: clamp(payload!, MIN_PAYLOAD, MAX_PAYLOAD) } : s))
      }
      const crew = d.settings?.crew
      if (Number.isInteger(crew) && crew > 0) return [newShip(1, Math.min(crew, MAX_CREW))]
    }
  } catch { /* A new plan. */ }
  return [newShip(1, FIRST_CREW)]
}
export const writePlan = (items: Placed[], links: Link[] = [], settings: Partial<Settings> = {}, ships?: Ship[], name = '') => JSON.stringify({ version: VERSION, name, items, links, settings, ships })

export interface Plan { name: string; items: Placed[]; links: Link[]; settings: Partial<Settings>; ships: Ship[] }
/** Everything that is saved and undone together. other is the plan this one is compared with. */
interface Doc extends Plan { other: Plan | null; /** Which base this is. Undone with the rest, so that saving never goes to the wrong one. */ base: string }
export const NAME_MAX = 60
const tidy = (name: unknown) => (typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '')

/** Reads a plan someone opened. Unlike a saved plan, a file that makes no sense is refused, not replaced by an empty plan. */
export function openPlan(text: string, fallback = ''): { plan: Plan; dropped: number } | { error: string } {
  if (text.length > 3e6) return { error: 'That file is too big to be a plan.' }
  let d
  try { d = JSON.parse(text) } catch { return { error: 'That isn’t a plan saved from this app.' } }
  if (Number.isInteger(d?.version) && d.version > VERSION) return { error: 'That plan was saved by a newer version of this app. Reload the page, then try again.' }
  if (d?.version !== VERSION || ![d.items, d.links, d.ships].every(Array.isArray)) return { error: 'That isn’t a plan saved from this app.' }
  const settings = readSettings(text), items = parsePlan(text), ships = parseShips(text), links = parseLinks(text, items)
  const dropped = d.items.length + d.links.length + d.ships.length - items.length - links.length - ships.length
  if (dropped && !items.length && !links.length) return { error: 'Nothing in that plan could be read.' }
  return { plan: { name: tidy(d.name) || tidy(fallback), ...load(items, ships, { ...START, ...settings }), links, settings }, dropped }
}
/** The plan on one line, for this browser. */
export const planLine = (p: Plan) => writePlan(p.items, p.links, p.settings, p.ships, p.name)
/** The text that goes into a file: each object, connection and ship on a line of its own, so that people can read it. */
export function planText(p: Plan) {
  const { items, links, settings, ships, ...top } = JSON.parse(planLine(p)) as Record<string, unknown>
  const list = (v: unknown) => (Array.isArray(v) && v.length ? `[\n${v.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]` : '[]')
  const parts = Object.entries(top).map(([k, v]) => [k, JSON.stringify(v)])
  parts.push(['items', list(items)], ['links', list(links)], ['settings', JSON.stringify(settings, null, 2).replace(/\n/g, '\n  ')], ['ships', list(ships)])
  return `{\n${parts.map(([k, v]) => `  ${JSON.stringify(k)}: ${v}`).join(',\n')}\n}\n`
}
export interface Drawing { draw: LinkKind; from: string | null; pts: Spot[] }

function read(): Doc {
  let t: string | null = null, o: string | null = null, base: string | null = null
  try { t = localStorage.getItem(KEY); o = localStorage.getItem(OTHER); base = localStorage.getItem(CURRENT) } catch { /* Not allowed to store anything. */ }
  const settings = readSettings(t), items = parsePlan(t), ships = parseShips(t)
  // Opening the app used to save an empty plan with 12 people on a ship in 2031. Nobody chose that.
  const untouched = !items.length && ships.length === 1 && ships[0].window === 1 && ships[0].crew === FIRST_CREW
  const d = load(items, untouched ? [] : ships, { ...START, ...settings })
  let name = ''
  try { name = tidy(JSON.parse(t ?? '')?.name) } catch { /* A new plan. */ }
  const other = o ? openPlan(o) : null
  return { ...d, links: parseLinks(t, d.items), settings, name, other: other && 'plan' in other ? other.plan : null, base: plain(base) ? base : newBase() }
}
let written: Plan | null | undefined
function keep(d: Doc) {
  try {
    localStorage.setItem(KEY, planLine(d))
    localStorage.setItem(CURRENT, d.base)
    if (d.other !== written) { localStorage.setItem(OTHER, d.other ? planLine(d.other) : ''); written = d.other }
    return true
  } catch { return false }
}
const docOf = ({ name, items, links, settings, ships, other, base }: Doc): Doc => ({ name, items, links, settings, ships, other, base })
const planOf = ({ name, items, links, settings, ships }: Plan): Plan => ({ name, items, links, settings, ships })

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
  ships: Ship[]
  name: string
  /** The plan this one is compared with. */
  other: Plan | null
  /** Which base is open. It is in the list of saved bases only once someone saves it. */
  base: string
  /** The launch window being looked at, or null for the whole plan. Not saved. */
  view: number | null
  past: Doc[]
  future: Doc[]
  /** An object, or a road, cable or pipe. */
  selected: string | null
  /** What the next tap on the ground does. */
  tool: { place: Kind; /** For a Starship: the ship it is, if that is not on the map yet. */ ship?: string } | { move: string } | Drawing | null
  /** The ship that new things go on. It may be gone after an undo, so read it with loadingShip. Not saved. */
  loading: string | null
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
  /** Moves an object, in one step to undo. */
  moveTo(id: string, at: { lon: number; lat: number }): void
  /** Chooses the ship that new things go on. */
  loadOn(ship: string): void
  /** Changes a ship. Moving the same slider again is one step to undo. */
  plan(ship: string, patch: { window?: number; crew?: number; payload?: number }): void
  remove(id: string): void
  /** Changes one number. Moving the same slider again is one step to undo. */
  adjust(key: SettingKey, value: number): void
  resetSettings(): void
  look(view: number | null): void
  /** Moves cargo to another ship, or to a new ship in a window. */
  carry(id: string, to: string | number): void
  /** Sets how many people a ship brings, or adds a crew ship to a window. */
  board(to: string | number, crew: number): void
  /** Moves the first crew to another window, or adds one there. */
  send(window: number): void
  /** Fills an empty plan with a base to learn from. */
  loadExample(): void
  rename(name: string): void
  /** Replaces the plan with a saved base, or with one from a file or a link, which is then a new base. */
  open(plan: Plan, base?: string): void
  /** Sets the plan to compare with. No plan means a copy of this one. */
  compare(plan?: Plan | null): void
  /** Works on the other plan, and compares with this one. */
  swap(): void
  undo(): void
  redo(): void
}

export const usePlan = create<PlanState>((set, get) => {
  const first = read()
  /** The number being changed now, if that was the last thing done. */
  let sliding: string | null = null
  /** A ship with nothing on it does not fly. */
  const flying = (ships: Ship[], items: Placed[]) => ships.filter((s) => s.crew || items.some((p) => p.ship === s.id))
  const change = (next: Partial<Doc>, extra: Partial<PlanState> = {}) => {
    const { past } = get(), before = docOf(get()), doc = { ...before, ...next }
    // The same list is kept if it can be, so that nothing is worked out again for it.
    const used = flying(doc.ships, doc.items)
    if (used.length < doc.ships.length) doc.ships = used
    sliding = null
    set({ ...doc, past: [...past.slice(-99), before], future: [], kept: keep(doc), note: '', ...extra })
  }
  /** Saves the line being drawn. */
  const save = (d: Drawing, to: string | null) => {
    const { links, items } = get()
    const n = Math.max(0, ...links.filter((o) => o.kind === d.draw).map((o) => o.n)) + 1
    const l: Link = { id: `${d.draw}-${Date.now().toString(36)}-${n}`, kind: d.draw, n, from: d.from, to, pts: d.pts, window: get().view ?? firstCargo(items, get().ships) ?? FIRST_CARGO }
    if (corners(l, items).length > 1) change({ links: [...links, l] }, { tool: null, selected: l.id })
  }
  const step = (from: 'past' | 'future') => {
    const s = get(), list = s[from], next = list.at(-1)
    if (!next) return
    sliding = null
    const to = from === 'past' ? 'future' : 'past'
    set({
      ...next, [from]: list.slice(0, -1), [to]: [...s[to], docOf(s)], kept: keep(next), tool: null, note: '',
      selected: [...next.items, ...next.links].some((p) => p.id === s.selected) ? s.selected : null,
    } as Partial<PlanState>)
  }
  return {
    ...first, view: null, past: [], future: [], selected: null, tool: null, loading: null, note: '', kept: keep(first),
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
        get().moveTo(tool.move, at)
        return
      }
      const kind = tool.place
      if (kind !== 'starship' && !hasStarship(items)) { set({ note: LAND_FIRST }); return }
      const to = snap(kind, at, items)
      const n = Math.max(0, ...items.filter((o) => o.kind === kind).map((o) => o.n)) + 1
      const id = `${kind}-${Date.now().toString(36)}-${n}`
      const { view, ships, settings, loading } = get(), s = { ...START, ...settings }
      const put = (ship: Ship, all: Ship[], extra: Partial<PlanState> = {}) => change(
        { ships: all, items: [...items, { id, kind, n, lon: wrapLon(to.lon), lat: to.lat, heading: kind === 'solar' ? 0 : heading, ship: ship.id }] },
        // Looking at an earlier year would hide what was just placed.
        { tool: null, selected: id, view: view === null ? null : Math.max(view, ship.window), ...extra })
      if (kind === 'starship') {
        const waiting = ships.find((o) => o.id === tool.ship && !standing(o.id, items))
        const ship = waiting ?? newShip(ships.find((o) => o.id === loading)?.window ?? view ?? FIRST_CARGO)
        put(ship, waiting ? ships : [...ships, ship], { loading: ship.id })
        return
      }
      const ship = loadingShip(loading, tonnes(kind, s), items, ships, s)
      if (ship) put(ship, ships)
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
    moveTo(id, at) {
      const { items } = get(), p = items.find((o) => o.id === id)
      if (!p) { set({ tool: null }); return }
      // A Starship standing on a pad moves with it.
      const riders = p.kind === 'pad' ? items.filter((o) => o.kind === 'starship' && metresApart(o, p) < 1) : []
      const to = snap(p.kind, at, items, id)
      change({ items: items.map((o) => (o === p || riders.includes(o) ? { ...o, lon: wrapLon(to.lon), lat: to.lat } : o)) }, { tool: null, selected: id })
    },
    loadOn: (loading) => set({ loading }),
    plan(id, patch) {
      const { ships, items, view } = get(), old = ships.find((s) => s.id === id)
      if (!old) return
      const next: Ship = { ...old }
      if (Number.isFinite(patch.window)) next.window = clamp(Math.round(patch.window!), 0, WINDOWS.length - 1)
      if (Number.isFinite(patch.crew)) next.crew = clamp(Math.round(patch.crew!), 0, MAX_CREW)
      if (Number.isFinite(patch.payload)) next.payload = clamp(patch.payload!, MIN_PAYLOAD, MAX_PAYLOAD)
      if (next.window === old.window && next.crew === old.crew && next.payload === old.payload) return
      const all = flying(ships.map((s) => (s === old ? next : s)), items), seen = { view: view === null ? null : Math.max(view, next.window) }, key = `${id} ${Object.keys(patch).sort()}`
      if (sliding === key) { set({ ships: all, ...seen, kept: keep({ ...docOf(get()), ships: all }) }); return }
      change({ ships: all }, seen)
      sliding = key
    },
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
      const { settings: { [key]: _, ...rest } } = get(), settings = parseSettings({ ...rest, ...(value === START[key] ? {} : { [key]: value }) })
      if (sliding === key) { set({ settings, kept: keep({ ...docOf(get()), settings }) }); return }
      change({ settings })
      sliding = key
    },
    resetSettings: () => change({ settings: {} }),
    look: (view) => set({ view, tool: null, note: '' }),
    carry(id, to) {
      const { items, ships } = get(), fresh = typeof to === 'number' ? newShip(to) : null, ship = fresh?.id ?? (to as string)
      // A Starship is its own ship, so it cannot travel on another.
      if (!items.some((p) => p.id === id && p.ship !== ship && p.kind !== 'starship') || (!fresh && !ships.some((s) => s.id === ship))) return
      change({ ships: fresh ? [...ships, fresh] : ships, items: items.map((p) => (p.id === id ? { ...p, ship } : p)) })
    },
    board(to, crew) {
      const { ships } = get(), n = Math.max(0, Math.min(MAX_CREW, Math.round(crew)))
      change({ ships: typeof to === 'number' ? [...ships, newShip(to, n)] : ships.map((s) => (s.id === to ? { ...s, crew: n } : s)) })
    },
    send(window) { const { items, ships, settings } = get(); change({ ships: moveCrew(items, ships, window, { ...START, ...settings }.first) }) },
    loadExample() { if (!get().items.length && !get().links.length) change({ ...example(), settings: { ...get().settings, ...example().settings } }, { view: null, selected: null, tool: null }) },
    rename(text) {
      const name = text.replace(/\s+/g, ' ').slice(0, NAME_MAX)
      if (sliding === 'name') { set({ name, kept: keep({ ...docOf(get()), name }) }); return }
      change({ name })
      sliding = 'name'
    },
    open: (plan, base = newBase()) => change({ ...planOf(plan), base }, { view: null, selected: null, tool: null }),
    compare: (plan) => change({ other: plan === undefined ? planOf(get()) : plan && planOf(plan) }),
    swap() { const { other } = get(); if (other) change({ ...other, other: planOf(get()), base: newBase() }, { view: null, selected: null, tool: null }) },
    undo() {
      const { tool } = get()
      // While drawing, undo takes back the last tap.
      if (tool && 'draw' in tool) { set({ note: '', tool: tool.pts.length ? { ...tool, pts: tool.pts.slice(0, -1) } : tool.from ? { ...tool, from: null } : null }); return }
      step('past')
    },
    redo: () => step('future'),
  }
})
