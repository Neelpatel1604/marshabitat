/*
 * A* search over a grid of ground cells.
 *
 * Adapted from Marswalk by Team NASASpaceHacks (Kumar Sashank Ghanta, Ivan Chen, George Postica, Mirim Yu and
 * Michelle Wang), NASA Space Apps Challenge 2026: Shared/src/engine/search.ts, costModel.ts and sitepack.ts in
 * https://github.com/NASASpaceHacks/NASASpaceHacks2026
 * Licensed under the Apache License, Version 2.0. The licence is in LICENSE-marswalk.txt beside this file.
 *
 * Changed here: the cost is distance over the ground instead of walking time, which finds the same path because their
 * walking speed is constant. Rules, suit heat and pluggable planners are left out.
 */

/** Steepest ground a suited person should walk on, in degrees. */
export const WALK_SLOPE = 20
const STEEPEST = Math.tan((WALK_SLOPE * Math.PI) / 180)

export interface Grid { w: number; h: number; /** Metres across one cell. */ cell: number; /** Metres. NaN where there are no heights. */ elev: Float32Array; /** 1 where nobody can walk. */ blocked: Uint8Array }

/** Slope in degrees of every cell, from the eight cells around it (Horn, 1981). */
export function slopes({ w, h, cell, elev }: Pick<Grid, 'w' | 'h' | 'cell' | 'elev'>) {
  const out = new Float32Array(w * h)
  const at = (r: number, c: number) => elev[Math.min(h - 1, Math.max(0, r)) * w + Math.min(w - 1, Math.max(0, c))]
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const nw = at(r - 1, c - 1), n = at(r - 1, c), ne = at(r - 1, c + 1), west = at(r, c - 1), east = at(r, c + 1), sw = at(r + 1, c - 1), s = at(r + 1, c), se = at(r + 1, c + 1)
    const x = (ne + 2 * east + se - (nw + 2 * west + sw)) / (8 * cell), y = (sw + 2 * s + se - (nw + 2 * n + ne)) / (8 * cell)
    out[r * w + c] = (Math.atan(Math.hypot(x, y)) * 180) / Math.PI
  }
  return out
}

const DR = [-1, -1, 0, 1, 1, 1, 0, -1], DC = [0, 1, 1, 1, 0, -1, -1, -1]

/** The shortest way over the ground between two cells, as cell numbers, or null when there is none. */
export function shortest(g: Grid, start: number, goal: number): number[] | null {
  const { w, h, cell, elev, blocked } = g, n = w * h
  if (blocked[start] || blocked[goal]) return null
  const gr = Math.floor(goal / w), gc = goal % w
  /** Never more than what is left, so the first way found is the shortest. */
  const left = (u: number) => {
    const dr = Math.abs(Math.floor(u / w) - gr), dc = Math.abs((u % w) - gc)
    return cell * (Math.max(dr, dc) + (Math.SQRT2 - 1) * Math.min(dr, dc))
  }
  const cost = new Float64Array(n).fill(Infinity), parent = new Int32Array(n).fill(-1), closed = new Uint8Array(n), pos = new Int32Array(n).fill(-1)
  const heap: number[] = [], rank = new Float64Array(n)
  const swap = (i: number, j: number) => { const a = heap[i], b = heap[j]; heap[i] = b; heap[j] = a; pos[b] = i; pos[a] = j }
  const up = (i: number) => { while (i > 0) { const p = (i - 1) >> 1; if (rank[heap[p]] <= rank[heap[i]]) break; swap(i, p); i = p } }
  const down = (i: number) => {
    for (;;) {
      const l = 2 * i + 1, r = l + 1
      let m = i
      if (l < heap.length && rank[heap[l]] < rank[heap[m]]) m = l
      if (r < heap.length && rank[heap[r]] < rank[heap[m]]) m = r
      if (m === i) return
      swap(i, m); i = m
    }
  }
  const push = (v: number, f: number) => { rank[v] = f; if (pos[v] < 0) { pos[v] = heap.length; heap.push(v) } up(pos[v]) }
  const pop = () => { const top = heap[0], last = heap.pop()!; pos[top] = -1; if (heap.length) { heap[0] = last; pos[last] = 0; down(0) } return top }

  cost[start] = 0
  push(start, left(start))
  while (heap.length) {
    const u = pop()
    closed[u] = 1
    if (u === goal) {
      const way = [u]
      for (let c = u; c !== start;) way.push((c = parent[c]))
      return way.reverse()
    }
    const r = Math.floor(u / w), c = u % w
    for (let k = 0; k < 8; k++) {
      const rr = r + DR[k], cc = c + DC[k]
      if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue
      const v = rr * w + cc
      if (closed[v] || blocked[v]) continue
      // No squeezing past the corner of a blocked cell.
      if (DR[k] && DC[k] && (blocked[r * w + cc] || blocked[rr * w + c])) continue
      const d = DR[k] && DC[k] ? cell * Math.SQRT2 : cell, dz = elev[v] - elev[u]
      // A cell's slope is evened out over its neighbours, so the step itself is checked too.
      if (!(Math.abs(dz) <= d * STEEPEST)) continue
      const next = cost[u] + Math.hypot(d, dz)
      if (next < cost[v]) { cost[v] = next; parent[v] = u; push(v, next + left(v)) }
    }
  }
  return null
}

/** Whether a straight line between two cells stays on open ground that is never too steep to step over. */
export function clear(g: Grid, a: number, b: number) {
  const { w, cell, elev, blocked } = g, r0 = Math.floor(a / w), c0 = a % w, dr = Math.floor(b / w) - r0, dc = (b % w) - c0
  const n = Math.max(1, Math.ceil(Math.hypot(dr, dc) * 2)), step = (Math.hypot(dr, dc) * cell) / n
  const high = (r: number, c: number) => {
    const y = Math.floor(r), x = Math.floor(c), v = r - y, u = c - x, i = y * w + x, e = u ? 1 : 0, s = v ? w : 0
    return (elev[i] * (1 - u) + elev[i + e] * u) * (1 - v) + (elev[i + s] * (1 - u) + elev[i + s + e] * u) * v
  }
  let before = high(r0, c0)
  for (let k = 1; k <= n; k++) {
    const r = r0 + (dr * k) / n, c = c0 + (dc * k) / n
    for (const y of [Math.floor(r + 0.25), Math.ceil(r - 0.25)]) for (const x of [Math.floor(c + 0.25), Math.ceil(c - 0.25)]) if (blocked[y * w + x]) return false
    const z = high(r, c)
    if (!(Math.abs(z - before) <= step * STEEPEST)) return false
    before = z
  }
  return true
}

/** Leaves out corners that are not needed, because the search itself can only turn by 45 degrees. */
export function straighten(g: Grid, way: number[]) {
  const out = [way[0]]
  for (let i = 0; i < way.length - 1;) {
    let best = i + 1
    for (let j = i + 2, miss = 0; j < way.length && miss < 14; j++) if (clear(g, way[i], way[j])) { best = j; miss = 0 } else miss++
    out.push(way[best]); i = best
  }
  return out
}
