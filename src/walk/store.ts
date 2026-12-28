import { create } from 'zustand'
import type { Spot } from '../plan/links'
import type { Found, Route } from './find'

interface State {
  /** Standing on the ground. */
  on: boolean
  fast: boolean
  /** Showing made-up sand and rocks as well. Off at first, as everything else comes from Mars data. */
  made: boolean
  /** Following the route that shows. */
  going: boolean
  /** Choosing a route: which end the next tap sets. */
  picking: 'from' | 'to' | null
  from: Spot | null
  to: Spot | null
  route: Route | null
  /** Why there is no route, or that it is being worked out. */
  state: 'busy' | Exclude<Found, Route> | null
  set: (s: Partial<Omit<State, 'set' | 'start' | 'clear' | 'tap'>>) => void
  /** Starts choosing a route, from here when somebody stands on the ground. */
  start: (from: Spot | null) => void
  /** A tap on the ground while choosing. */
  tap: (s: Spot) => void
  clear: () => void
}

const NONE = { going: false, picking: null, from: null, to: null, route: null, state: null }
export const useWalk = create<State>((set, get) => ({
  on: false, fast: false, made: false, ...NONE,
  set: (s) => set(s),
  start: (from) => set({ ...NONE, from, picking: from ? 'to' : 'from' }),
  tap: ({ lon, lat }) => { const s = get(); if (s.picking === 'from') set({ from: { lon, lat }, picking: 'to' }); else if (s.picking === 'to') set({ to: { lon, lat }, picking: null, route: null, state: 'busy' }) },
  clear: () => set(NONE),
}))
/** Whether the route has the corner: while its ends are chosen, and while it shows. */
export const routing = (s: State) => !!(s.picking || s.to)
