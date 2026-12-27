import { create } from 'zustand'
import type { Ground } from './checks'
import type { Kind } from './catalog'

/** What follows the cursor: a new object that is being placed, or one that is being dragged. Kept out of the plan, so that Undo sees one step. */
export interface Hand {
  kind: Kind
  /** The object being dragged, or null for a new one. */
  id: string | null
  lon: number
  lat: number
  heading: number
  /** The ground under it. undefined while it is measured, null where there are no heights at all. */
  ground?: Ground | null
}
interface State { hand: Hand | null; set: (hand: Hand | null) => void }
export const useHand = create<State>((set) => ({ hand: null, set: (hand) => set({ hand }) }))
