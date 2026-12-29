import type { Spot } from '../../plan/links'
import { RESOURCES, type GameState, type Resource } from '../types'

/** An empty room. rules/shipping fills the first ships when the game starts. */
export function newGame(code: string, seed: number, site: Spot): GameState {
  return {
    version: 1, code, seed, phase: 'lobby', ending: null, day: 0, speed: 0, site, host: '', players: [], items: [], links: [], ships: [], stock: {},
    stores: Object.fromEntries(RESOURCES.map((r) => [r, 0])) as Record<Resource, number>,
    tasks: [], units: [], events: [], crew: { there: 0, lost: 0, health: 1, dose: 0 }, order: { kinds: {}, stores: {}, crew: 0 }, log: [], made: 0,
  }
}
