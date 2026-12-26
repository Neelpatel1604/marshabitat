import { create } from 'zustand'
import { loadPlaces, type Item, type Places } from './places'

/** Kinds of marker that can be shown on the map. */
export type Layer = 'missions' | 'sites' | 'names' | 'zones' | 'ice' | 'glaciers'
export type Page = { at: 'home' | 'missions' | 'sites' | 'zones' | 'names' | 'ice' | 'sharp' | 'lands' } | { at: 'item'; item: Item } | { at: 'group'; items: Item[] }

interface State {
  open: boolean
  /** On a phone, whether the sheet is folded down to show more map. */
  small: boolean
  tab: 'find' | 'layers'
  /** Pages opened one after another; the last one shows. */
  pages: Page[]
  query: string
  layers: Record<Layer, boolean>
  places: Places | null
  failed: boolean
  /** Whether the first-visit hint was read. */
  hinted: boolean
  show: (tab?: State['tab']) => void
  hide: () => void
  load: () => void
  /** Opens a page on top. A map marker starts afresh, so that Back goes to the start. */
  go: (p: Page, fresh?: boolean) => void
  back: () => void
  set: (s: Partial<Pick<State, 'small' | 'tab' | 'query'>>) => void
  toggle: (l: Layer) => void
  gotHint: () => void
}

const HOME: Page = { at: 'home' }, KEY = 'mars-hint'
const seen = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

export const useExplore = create<State>((set, get) => ({
  open: false, small: false, tab: 'find', pages: [HOME], query: '', places: null, failed: false, hinted: seen(),
  layers: { missions: true, sites: true, names: true, zones: false, ice: false, glaciers: false },
  load() {
    if (get().places) return
    set({ failed: false })
    loadPlaces().then((places) => set({ places }), () => set({ failed: true }))
  },
  show(tab = 'find') { set({ open: true, tab, small: false }); get().gotHint(); get().load() },
  hide: () => set({ open: false, pages: [HOME], query: '', small: false }),
  go: (p, fresh) => { set((s) => ({ open: true, small: false, tab: 'find', pages: [...(fresh ? [HOME] : s.pages), p], query: fresh ? '' : s.query })); get().gotHint(); get().load() },
  back: () => set((s) => ({ pages: s.pages.length > 1 ? s.pages.slice(0, -1) : s.pages })),
  set: (s) => set(s),
  toggle: (l) => set((s) => ({ layers: { ...s.layers, [l]: !s.layers[l] } })),
  gotHint() { if (get().hinted) return; set({ hinted: true }); try { localStorage.setItem(KEY, '1') } catch { /* private window */ } },
}))
