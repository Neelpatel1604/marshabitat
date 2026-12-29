// Lets the planner's map show a game. The map reads usePlan, so the game's items go there, and taps become commands.
// The player's own plan is put back afterwards, and nothing here ever saves over it.
import { wrapLon } from '../mars/geo'
import { CATALOG, title, type Kind, type Placed } from '../plan/catalog'
import { metresApart } from '../plan/checks'
import { useHand } from '../plan/hand'
import { canJoin, LINKS, type LinkKind, type Spot } from '../plan/links'
import { covers } from '../plan/route'
import { usePlan, type Drawing, type PlanState } from '../plan/store'
import { send, useGame } from './net/room'
import type { GameState } from './types'

/** The slope under something, in degrees, or undefined when nobody knows. */
export type Slope = (kind: Kind, at: Spot) => Promise<number | undefined>

const plain = ({ id, kind, n, lon, lat, heading, ship }: Placed): Placed => ({ id, kind, n, lon, lat, heading, ship })
/** Changes only when something is placed, moved or gone, so that the map isn't gone through twice a second. */
const shape = (s: GameState) => s.items.map((p) => (CATALOG[p.kind].mobile ? p.id : `${p.id} ${p.lon} ${p.lat} ${p.heading}`)).join('|') + s.links.map((l) => l.id).join('|')

/** Starts showing the game on the map. Gives back the way to stop. */
export function bridge(slope: Slope) {
  const own = usePlan.getState(), set = usePlan.setState, get = usePlan.getState, none = () => {}
  const say = (note: string) => set({ note })
  const end = (d: Drawing, to: string | null) => {
    if (d.pts.length + Number(!!d.from) + Number(!!to) < 2) return
    send({ type: 'link', kind: d.draw, from: d.from, to, pts: d.pts })
    set({ tool: null, note: '' })
  }
  const over: Partial<PlanState> = {
    items: [], links: [], ships: [], settings: {}, name: '', other: null, view: null, past: [], future: [], selected: null, tool: null, loading: null, note: '',
    tapGround(at, heading = 0) {
      const { tool, items } = get(), spot = { lon: wrapLon(at.lon), lat: at.lat }
      if (!tool) { set({ selected: null }); return }
      if ('draw' in tool) {
        const under = items.find((o) => !CATALOG[o.kind].mobile && o.kind !== 'starship' && covers(o, spot, 2))
        if (under) { get().tapObject(under.id); return }
        if (tool.draw !== 'road' && !tool.from) { say(`Start on a building. ${LINKS[tool.draw].name}s go from building to building.`); return }
        set({ tool: { ...tool, pts: [...tool.pts, spot] }, note: '' })
        return
      }
      if ('move' in tool) { get().moveTo(tool.move, spot); return }
      const kind = tool.place, turned = kind === 'solar' ? 0 : heading
      set({ tool: null })
      slope(kind, spot).catch(() => undefined).then((deg) => send({ type: 'place', kind, ...spot, heading: turned, ...(deg !== undefined && { slope: deg }) }))
    },
    tapObject(id) {
      const { tool, items, links } = get()
      if (!tool || !('draw' in tool)) return
      let p = items.find((o) => o.id === id)
      if (p?.kind === 'starship') { const s = p; p = items.find((o) => o.kind === 'pad' && covers(o, s)) ?? p }
      if (!p) return
      if (!canJoin(tool.draw, p.kind)) { say(`${title(p)} can’t be joined to a ${LINKS[tool.draw].name.toLowerCase()}.`); return }
      if (!tool.from && !tool.pts.length) { set({ tool: { ...tool, from: p.id }, note: '' }); return }
      if (tool.from === p.id && tool.pts.length < 2) { say(`It already starts at ${title(p)}. Tap where it should go.`); return }
      if (tool.draw !== 'road' && links.some((l) => l.kind === tool.draw && ((l.from === p.id && l.to === tool.from) || (l.to === p.id && l.from === tool.from)))) { say('Those two are already joined.'); return }
      end(tool, p.id)
    },
    finish() { const { tool } = get(); if (tool && 'draw' in tool && tool.draw === 'road') end(tool, null) },
    turn(id, by) { const p = get().items.find((o) => o.id === id); if (p) send({ type: 'move', id, lon: p.lon, lat: p.lat, heading: (((p.heading + by) % 360) + 360) % 360 }) },
    moveTo(id, at) {
      const p = get().items.find((o) => o.id === id)
      set({ tool: null })
      if (p && metresApart(p, at) > 0.05) send({ type: 'move', id, lon: wrapLon(at.lon), lat: at.lat, heading: p.heading })
    },
    remove(id) { send(get().links.some((l) => l.id === id) ? { type: 'unlink', id } : { type: 'remove', id }); set({ selected: null, tool: null }) },
    undo() { const { tool } = get(); if (tool && 'draw' in tool) set({ note: '', tool: tool.pts.length ? { ...tool, pts: tool.pts.slice(0, -1) } : tool.from ? { ...tool, from: null } : null }) },
    // The rest of the planner has no place in a game.
    redo: none, loadOn: none, plan: none, adjust: none, resetSettings: none, look: none, carry: none, board: none, send: none, loadExample: none, rename: none, open: none, compare: none, swap: none,
  }
  set(over)
  let last = ''
  const show = (s: GameState | null) => {
    const now = s ? shape(s) : ''
    if (now === last) return
    last = now
    const { selected } = get(), items = s?.items.map(plain) ?? [], links = s?.links ?? []
    set({ items, links, selected: [...items, ...links].some((p) => p.id === selected) ? selected : null })
  }
  show(useGame.getState().state)
  const off = useGame.subscribe((g) => show(g.state))
  return () => { off(); useHand.getState().set(null); set(own, true) }
}
/** Starts drawing or placing. */
export const pickKind = (k: Kind) => usePlan.getState().pick({ place: k })
export const drawKind = (k: LinkKind) => usePlan.getState().pick({ draw: k, from: null, pts: [] })
