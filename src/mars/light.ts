import { day, SOL } from '../plan/sun'
import { localFrame, wrapLon, type Vec3 } from './geo'

/** A time and weather to show, instead of the usual afternoon light. hour runs from 0 to 24, with the sun highest at 12. */
export interface Light { hour: number; season: Season; storm: boolean }
export type Season = 'summer' | 'middle' | 'winter'
export const SEASONS: Record<Season, string> = { summer: 'Summer', middle: 'Spring or autumn', winter: 'Winter' }
/** Sine of the sun's height in the usual look, 34° up. */
const USUAL = Math.sin((34 * Math.PI) / 180)
const STORM = 5, RAD = Math.PI / 180
/** Degrees round the orbit. 90 is midsummer in the north and midwinter in the south. */
const angle = (s: Season, lat: number) => (s === 'middle' ? 0 : (s === 'summer') === (lat >= 0) ? 90 : 270)
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export interface Sky {
  sun: Vec3
  /** Sine of the sun's height at the base. */
  high: number
  /** Dust in the air, where 1 is the usual look. */
  dust: number
  /** Direct sunlight and light from the sky, compared with the usual look. */
  beam: number
  glow: number
  /** 1 at night, when lamps matter. */
  night: number
}
/** Where the sun is, for the whole planet, when it is this time at a place. */
export function skyAt({ hour, season, storm }: Light, lon: number, lat: number, haze: number): Sky {
  const down = Math.asin(Math.sin(24.936 * RAD) * Math.sin(angle(season, lat) * RAD)) / RAD
  const sun = localFrame(wrapLon(lon - (hour - 12) * 15), down).up, up = localFrame(lon, lat).up
  const high = sun[0] * up[0] + sun[1] * up[1] + sun[2] * up[2], dust = storm ? STORM : haze, clear = Math.exp((1 - dust) * 0.5)
  // A camera lets in less light at noon, so that bright ground keeps its colour.
  const beam = clear * Math.min(1, USUAL / Math.max(high, 0.1)) ** 0.8
  return { sun, high, dust, beam, glow: 1 + Math.max(0, 1 - clear) * 0.5, night: 1 - smooth(-0.12, 0.18, high) }
}
/** The same fade the ground uses as the sun nears the horizon. */
export const horizon = (high: number) => smooth(-0.01, 0.1, high) * (0.4 + 0.6 * smooth(0, 0.4, high))
export const daylight = (high: number) => smooth(-0.12, 0.35, high)

/** Hours of sunrise and sunset, and how much of a normal day's sunlight reaches the ground. */
export function dayAt({ season, storm }: Light, lat: number, haze: number) {
  const now = day(lat, angle(season, lat), storm ? STORM : haze), half = (12 * (SOL - now.dark)) / SOL
  return { rise: 12 - half, set: 12 + half, share: storm ? now.flat / day(lat, angle(season, lat), haze).flat : 1 }
}
/** A time as people write it. A Mars day has 24 hours that are each about 1½ minutes longer than ours. */
export const clock = (hour: number) => { const m = Math.round(hour * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
