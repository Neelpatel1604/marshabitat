import { RADIUS } from '../mars/geo'
import { CATALOG, LANDING_GAP, title, type Kind, type Placed } from './catalog'

/** What the ground is like under an object. */
export interface Ground {
  /** Steepness that nine-tenths of the footprint stays under, in degrees. */
  slope: number
  /** Highest ground under the footprint, in metres. */
  top: number
}
/** null means there is no detailed ground there. undefined means it has not been measured yet. */
export type GroundOf = (p: Placed) => Ground | null | undefined

export interface Warning { type: 'slope' | 'distance' | 'overlap' | 'unknown'; text: string }

const RAD = Math.PI / 180
export function metresApart(a: { lon: number; lat: number }, b: { lon: number; lat: number }) {
  const s = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2
    + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(s)))
}

/** The pad a Starship is standing on, if any. */
export function padUnder(p: Placed, all: Placed[]): Placed | null {
  if (p.kind !== 'starship') return null
  return all.find((o) => o.kind === 'pad' && metresApart(p, o) < CATALOG.pad.radius * 0.4) ?? null
}

export const needsGap = (a: Kind, b: Kind) => CATALOG[a].landing || CATALOG[b].landing

const metres = (m: number) => (m >= 995 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`)

export function check(p: Placed, all: Placed[], ground: GroundOf): Warning[] {
  const info = CATALOG[p.kind], out: Warning[] = []
  const pad = padUnder(p, all)
  if (!pad) {
    const g = ground(p)
    if (g === null) out.push({ type: 'unknown', text: 'No detailed ground data here, so the slope is unknown.' })
    else if (g && g.slope > info.slope.limit) {
      out.push({ type: 'slope', text: `Too steep: about ${g.slope.toFixed(1)}°, and the limit is ${info.slope.limit}°. ${info.slope.why}` })
    }
  }
  for (const o of all) {
    if (o.id === p.id || o.id === pad?.id || padUnder(o, all)?.id === p.id) continue
    const d = metresApart(p, o)
    if (d < info.radius + CATALOG[o.kind].radius) {
      out.push({ type: 'overlap', text: `Overlaps ${title(o)}.` })
    } else if (needsGap(p.kind, o.kind) && d < LANDING_GAP && !padUnder(o, all)) {
      // A Starship on a pad is skipped, because the pad already gives this warning.
      out.push({ type: 'distance', text: `Too close to ${title(o)}: ${metres(d)} apart, and it should be 1 km. A landing can throw rocks that far.` })
    }
  }
  return out
}
