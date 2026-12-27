import { RADIUS } from '../mars/geo'
import { CATALOG, title, type Kind, type Placed } from './catalog'

/** What the ground is like under an object. */
export interface Ground {
  /** Steepness that nine-tenths of the footprint stays under, in degrees. */
  slope: number
  /** Highest ground under the footprint, in metres. */
  top: number
  /** Metres between the heights, when there is no detailed ground and the slope is only a guess. */
  rough?: number
}
/** null means there are no heights there. undefined means it has not been measured yet. */
export type GroundOf = (p: Placed) => Ground | null | undefined

/** unknown is information about missing data, and never a problem. */
export interface Warning { type: 'slope' | 'distance' | 'overlap' | 'unknown' | 'link'; text: string }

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

/** How far apart two kinds must be, and why. null when there is no rule. */
export function gap(a: Kind, b: Kind): { metres: number; why: string } | null {
  const p = CATALOG[a], q = CATALOG[b]
  // NASA exploration zone paper, page 10. Rovers and robots have to reach the ships to unload them.
  if ((p.landing || q.landing) && !p.mobile && !q.mobile) return { metres: 1000, why: 'A landing can throw rocks that far.' }
  // NASA 40 kW reactor paper: crew at 1 km. The exploration zone paper gives 1 to 5 km.
  if ((p.nuclear && q.crewed) || (q.nuclear && p.crewed)) return { metres: 1000, why: 'People need that distance from its radiation.' }
  return null
}
/** Rovers and robots may park inside a garage or on a pad. */
const mayShare = (a: Kind, b: Kind) => (CATALOG[a].mobile && ['garage', 'pad'].includes(b)) || (CATALOG[b].mobile && ['garage', 'pad'].includes(a))

export function check(p: Placed, all: Placed[], ground: GroundOf): Warning[] {
  const info = CATALOG[p.kind], out: Warning[] = []
  const pad = padUnder(p, all)
  if (!pad && info.slope) {
    const g = ground(p)
    if (g === null) out.push({ type: 'unknown', text: 'We don’t have slope data here.' })
    else if (g?.rough) out.push({ type: 'unknown', text: g.slope > info.slope.limit ? `Looks steep: roughly ${Math.round(g.slope)}°. A rough guess, heights here are ${g.rough} m apart.` : `No detailed slope data here. A rough guess is ${Math.round(g.slope)}°.` })
    else if (g && g.slope > info.slope.limit) {
      out.push({ type: 'slope', text: `Too steep: about ${g.slope.toFixed(1)}°, and the limit is ${info.slope.limit}°. ${info.slope.why}` })
    }
  }
  for (const o of all) {
    if (o.id === p.id || o.id === pad?.id || padUnder(o, all)?.id === p.id) continue
    const d = metresApart(p, o)
    const rule = gap(p.kind, o.kind)
    if (d < info.radius + CATALOG[o.kind].radius) {
      if (!mayShare(p.kind, o.kind)) out.push({ type: 'overlap', text: `Overlaps ${title(o)}.` })
    } else if (rule && d < rule.metres && !padUnder(o, all)) {
      // A Starship on a pad is skipped, because the pad already gives this warning.
      out.push({ type: 'distance', text: `Too close to ${title(o)}: ${Math.floor(d)} m apart, and it should be ${rule.metres / 1000} km. ${rule.why}` })
    }
  }
  return out
}
