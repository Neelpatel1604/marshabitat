import { create } from 'zustand'

/** The same key as the older first-visit hint, so that people who closed that are left alone. */
const KEY = 'mars-hint'
const seen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
const remember = () => { try { localStorage.setItem(KEY, '1') } catch { /* private window */ } }

export const STEPS = ['welcome', 'move', 'explore', 'base', 'check', 'build'] as const
export type Step = (typeof STEPS)[number]

interface State {
  /** Which step shows, or null while there is no tour. */
  step: number | null
  /** How many changes the plan had before the tour loaded the example, or null if it loaded none. */
  before: number | null
  to: (step: number) => void
  loaded: (before: number) => void
  start: () => void
  end: () => void
}

export const useTour = create<State>((set) => ({
  step: seen() ? null : 0, before: null,
  to: (step) => set({ step }),
  // From here a reload must not start again: the example would then look like the visitor's own plan.
  loaded: (before) => { set({ before }); remember() },
  start: () => set({ step: 0, before: null }),
  end: () => { set({ step: null }); remember() },
}))
