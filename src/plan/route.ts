import { RADIUS, wrapLon } from '../mars/geo'
import { CATALOG, title, type Placed } from './catalog'
import type { Warning } from './checks'
import type { Link, LinkKind, Spot } from './links'
import { LINKS } from './links'

const RAD = Math.PI / 180, PER = RAD * RADIUS
/** Width used in a 1990 study of Moon roads for NASA. */
export const ROAD_WIDTH = 8
/** JPL gives this as the limit for today's Mars rovers on loose soil. */
export const ROAD_SLOPE = 15

/** Metres east and north from a to b. Fine for the few kilometres of a base. */
export function offset(a: Spot, b: Spot): [number, number] {
  return [wrapLon(b.lon - a.lon) * PER * Math.cos(a.lat * RAD), (b.lat - a.lat) * PER]
}
export const shift = (a: Spot, e: number, n: number): Spot => ({ lon: wrapLon(a.lon + e / (PER * Math.cos(a.lat * RAD))), lat: a.lat + n / PER })

/** Where a spot lies seen from an object: metres to its right and towards its front. */
export function inside(p: Placed, s: Spot): [number, number] {
  const [e, n] = offset(p, s), a = p.heading * RAD
  return [e * Math.cos(a) - n * Math.sin(a), e * Math.sin(a) + n * Math.cos(a)]
}
/** Whether a spot is on an object's footprint, with some room around it. */
export function covers(p: Placed, s: Spot, room = 0) {
  const f = CATALOG[p.kind].foot, [x, y] = inside(p, s)
  if (!f) return false
  return f.round ? Math.hypot(x, y) < f.w / 2 + room : Math.abs(x) < f.w / 2 + room && Math.abs(y) < f.d / 2 + room
}

/** Where a line leaves an object: just outside the edge that faces the next spot. */
export function port(p: Placed, to: Spot, kind: LinkKind): Spot {
  const f = CATALOG[p.kind].foot!, room = 2.2, a = p.heading * RAD
  let [x, y] = inside(p, to)
  if (!x && !y) y = 1
  const side = LINKS[kind].side
  if (f.round) {
    const r = Math.hypot(x, y), t = side / (f.w / 2), q = f.w / 2 + room
    ;[x, y] = [((x * Math.cos(t) + y * Math.sin(t)) / r) * q, ((y * Math.cos(t) - x * Math.sin(t)) / r) * q]
  } else {
    const w = f.w / 2 + room, d = f.d / 2 + room
    if (Math.abs(x) / w > Math.abs(y) / d) { const s = Math.sign(x); y = clamp((y * w) / Math.abs(x) - s * side, d); x = s * w }
    else { const s = Math.sign(y); x = clamp((x * d) / Math.abs(y) + s * side, w); y = s * d }
  }
  return shift(p, x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a))
}
const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v))

/** The corners of a line, from one end to the other. Empty when there is not enough to draw. */
export function corners(l: Pick<Link, 'kind' | 'from' | 'to' | 'pts'>, items: Placed[]): Spot[] {
  const a = items.find((p) => p.id === l.from), b = items.find((p) => p.id === l.to)
  const out = [...l.pts]
  if (a) { const to = l.pts[0] ?? b; if (to) out.unshift(port(a, to, l.kind)) }
  if (b) { const to = l.pts.at(-1) ?? a; if (to) out.push(port(b, to, l.kind)) }
  return out
}

/** Roads turn in curves, so trucks can follow them. Cables and pipes go straight from corner to corner. */
export function course(l: Pick<Link, 'kind' | 'from' | 'to' | 'pts'>, items: Placed[]): Spot[] {
  const c = corners(l, items)
  if (l.kind !== 'road' || c.length < 3) return c
  const out = [c[0]]
  for (let i = 1; i < c.length - 1; i++) {
    const p = offset(c[i], c[i - 1]), q = offset(c[i], c[i + 1]), lp = Math.hypot(...p), lq = Math.hypot(...q)
    const cut = Math.min(22, lp * 0.48, lq * 0.48)
    if (cut < 0.5) { out.push(c[i]); continue }
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, u = (1 - t) ** 2 * cut / lp, v = t * t * cut / lq
      out.push(shift(c[i], p[0] * u + q[0] * v, p[1] * u + q[1] * v))
    }
  }
  return [...out, c.at(-1)!]
}

export const legs = (c: Spot[]) => c.slice(1).map((b, i) => Math.hypot(...offset(c[i], b)))
export const lengthOf = (c: Spot[]) => legs(c).reduce((a, b) => a + b, 0)

/** Evenly spaced spots along a line, with the direction of travel at each. */
export function walk(c: Spot[], step: number): { at: Spot; dir: [number, number]; s: number }[] {
  const ls = legs(c), total = ls.reduce((a, b) => a + b, 0), n = Math.max(1, Math.round(total / step))
  const out = []
  let i = 0, before = 0
  for (let k = 0; k <= n && c.length > 1; k++) {
    const s = (total * k) / n
    while (i < ls.length - 1 && s > before + ls[i]) before += ls[i++]
    const [e, m] = offset(c[i], c[i + 1]), l = ls[i] || 1, t = (s - before) / l
    out.push({ at: shift(c[i], e * t, m * t), dir: [e / l, m / l] as [number, number], s })
  }
  return out
}

/** The nearest spot on a line, and how far away it is in metres. */
export function nearest(c: Spot[], s: Spot): { at: Spot; d: number; s: number } | null {
  let best: { at: Spot; d: number; s: number } | null = null, before = 0
  for (let i = 0; i + 1 < c.length; i++) {
    const [e, n] = offset(c[i], c[i + 1]), [x, y] = offset(c[i], s), l2 = e * e + n * n
    const t = l2 ? Math.min(1, Math.max(0, (x * e + y * n) / l2)) : 0, d = Math.hypot(x - e * t, y - n * t)
    if (!best || d < best.d) best = { at: shift(c[i], e * t, n * t), d, s: before + Math.sqrt(l2) * t }
    before += Math.sqrt(l2)
  }
  return best
}

/** Stretches of a line that lie under roads, as distances along it. */
export function crossings(line: Spot[], roads: Spot[][]): [number, number][] {
  const out: [number, number][] = []
  const total = lengthOf(line)
  for (const r of roads) {
    let before = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const [e, n] = offset(line[i], line[i + 1]), l = Math.hypot(e, n)
      for (let k = 0; k + 1 < r.length; k++) {
        const [ax, ay] = offset(line[i], r[k]), [bx, by] = offset(line[i], r[k + 1]), rx = bx - ax, ry = by - ay
        const det = e * ry - n * rx, lr = Math.hypot(rx, ry)
        if (Math.abs(det) < 1e-9 * l * lr || !l || !lr) continue
        const t = (ax * ry - ay * rx) / det, u = (ax * n - ay * e) / det
        if (t < 0 || t > 1 || u < 0 || u > 1) continue
        // A slanted crossing is longer.
        const half = (ROAD_WIDTH / 2 + 2) / Math.max(0.25, Math.abs(det) / (l * lr)), s = before + l * t
        out.push([Math.max(0, s - half), Math.min(total, s + half)])
      }
      before += l
    }
  }
  out.sort((a, b) => a[0] - b[0])
  // Join stretches with too little between them to come back up.
  return out.reduce<[number, number][]>((all, q) => {
    const last = all.at(-1)
    if (last && q[0] - last[1] < 5) last[1] = Math.max(last[1], q[1]); else all.push([...q])
    return all
  }, [])
}

/** Steepness along a road. climb is up or down the road, tilt is from side to side, both in degrees. */
export interface Profile { climb: number; tilt: number; /** Distances along the road that are too steep. */ steep: [number, number][]; /** Metres between the heights, when the slope is only a guess. */ rough?: number }

/** Reads heights every 5 m, and measures over 10 m along the road and its full width across. */
export function profile(c: Spot[], height: (s: Spot) => number | null): Profile | null {
  const w = walk(c, 5), steep: [number, number][] = []
  let climb = 0, tilt = 0
  for (const { at, dir: [e, n], s } of w) {
    const q = [height(shift(at, e * 5, n * 5)), height(shift(at, -e * 5, -n * 5)), height(shift(at, n * 4, -e * 4)), height(shift(at, -n * 4, e * 4))]
    if (q.some((h) => h === null)) return null
    const up = Math.atan(Math.abs(q[0]! - q[1]!) / 10) / RAD, over = Math.atan(Math.abs(q[2]! - q[3]!) / 8) / RAD
    climb = Math.max(climb, up); tilt = Math.max(tilt, over)
    if (Math.max(up, over) > ROAD_SLOPE) {
      const last = steep.at(-1)
      if (last && s - last[1] < 6) last[1] = s + 2.5; else steep.push([s - 2.5, s + 2.5])
    }
  }
  return { climb, tilt, steep }
}

/** Problems with one road, cable or pipe. */
export function checkLink(l: Link, items: Placed[], steep: Profile | null | undefined): Warning[] {
  const out: Warning[] = [], c = course(l, items)
  if (l.kind === 'road') {
    if (steep === null) out.push({ type: 'unknown', text: 'We don’t have slope data for all of it.' })
    else if (steep?.rough) {
      const most = Math.round(Math.max(steep.climb, steep.tilt))
      out.push({ type: 'unknown', text: most > ROAD_SLOPE ? `Looks steep: roughly ${most}°. A rough guess, heights here are ${steep.rough} m apart.` : `No detailed slope data here. A rough guess is ${most}° at most.` })
    }
    else if (steep) {
      const why = `The limit is ${ROAD_SLOPE}°, which is for today’s Mars rovers on loose soil.`
      if (steep.climb > ROAD_SLOPE) out.push({ type: 'slope', text: `Too steep: it climbs up to ${steep.climb.toFixed(1)}°. ${why}` })
      if (steep.tilt > ROAD_SLOPE) out.push({ type: 'slope', text: `It leans sideways up to ${steep.tilt.toFixed(1)}°. ${why}` })
    }
  }
  const spots = walk(c, 2), room = l.kind === 'road' ? ROAD_WIDTH / 2 : 0
  for (const p of items) {
    const info = CATALOG[p.kind]
    if (!info.foot || info.mobile || (p.kind === 'starship' && items.some((o) => o.kind === 'pad' && covers(o, p)))) continue
    const end = l.from === p.id || l.to === p.id
    if (spots.some((q) => covers(p, q.at, end ? 0 : room))) out.push({ type: 'overlap', text: `Goes through ${title(p)}. Bend it around.` })
  }
  return out
}
