import { create } from 'zustand'

/** Whether the game or the planner is on the screen. A link to a room opens the game. */
export const useMode = create<{ game: boolean; open: () => void; close: () => void }>((set) => ({
  game: typeof location !== 'undefined' && /^#play=/.test(location.hash),
  open: () => set({ game: true }),
  close: () => { if (/^#play=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); set({ game: false }) },
}))
