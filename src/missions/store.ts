import { create } from 'zustand'
import { loadMissions, loadTrip, type Mission, type Trip } from './missions'

interface State {
  /** Whether one mission's path is on the map. */
  open: boolean
  all: Mission[]
  mission: Mission | null
  trip: Trip | null
  /** Chosen stop, as its place in the trip. */
  stop: number | null
  /** Step through every drive stop, not only the named places. */
  every: boolean
  failed: boolean
  /** Loads the list of missions. */
  load: () => void
  hide: () => void
  choose: (m: Mission | null) => Promise<Trip | null>
  goStop: (i: number | null) => void
  setEvery: (on: boolean) => void
}

export const useMissions = create<State>((set, get) => ({
  open: false, all: [], mission: null, trip: null, stop: null, every: false, failed: false,
  load() {
    if (get().all.length) return
    set({ failed: false })
    loadMissions().then((all) => set({ all }), () => set({ failed: true }))
  },
  hide: () => set({ open: false, mission: null, trip: null, stop: null }),
  async choose(mission) {
    set({ open: !!mission, mission, trip: null, stop: null, every: false, failed: false })
    if (!mission) return null
    try {
      const trip = await loadTrip(mission.id)
      if (get().mission !== mission) return null
      set({ trip })
      return trip
    } catch { if (get().mission === mission) set({ failed: true }); return null }
  },
  goStop: (stop) => set({ stop }),
  setEvery: (every) => set({ every }),
}))
