import type { Uv } from './geo'

export const CELLS = 64
/** Samples per side: 65 across the tile plus one border sample at each edge. */
export const SIDE = CELLS + 3

export function decodeHeights(bytes: ArrayBuffer, min: number, scale: number) {
  const q = new Uint16Array(bytes)
  const out = new Float32Array(q.length)
  for (let i = 0; i < q.length; i++) out[i] = min + q[i] * scale
  return out
}

const weights = (f: number) => {
  const g = 1 - f
  return [(g * g * g) / 6, (3 * f * f * f - 6 * f * f + 4) / 6, (3 * g * g * g - 6 * g * g + 4) / 6, (f * f * f) / 6]
}

/** Smoothly enlarges part of an ancestor's heights to fill a whole tile. */
export function resample(src: Float32Array, uv: Uv) {
  const at = (origin: number) =>
    Array.from({ length: SIDE }, (_, i) => {
      const p = Math.min(CELLS - 1e-6, Math.max(0, (origin + ((i - 1) / CELLS) * uv.scale) * CELLS)) + 1
      const k = Math.floor(p)
      return { k, w: weights(p - k) }
    })
  const cols = at(uv.dx), rows = at(uv.dy)
  const out = new Float32Array(SIDE * SIDE)
  for (let r = 0; r < SIDE; r++) {
    for (let c = 0; c < SIDE; c++) {
      let v = 0
      for (let j = 0; j < 4; j++) {
        const base = (rows[r].k - 1 + j) * SIDE + cols[c].k - 1
        const w = cols[c].w
        v += rows[r].w[j] * (src[base] * w[0] + src[base + 1] * w[1] + src[base + 2] * w[2] + src[base + 3] * w[3])
      }
      out[r * SIDE + c] = v
    }
  }
  return out
}

/** Whether fine heights follow the same ground as coarser ones, allowing for detail that only the fine ones have. */
export function alike(fine: Float32Array, coarse: Float32Array) {
  let sum = 0, square = 0, gap = 0
  for (let i = 0; i < coarse.length; i++) { sum += coarse[i]; square += coarse[i] ** 2; gap += (fine[i] - coarse[i]) ** 2 }
  const n = coarse.length, spread = Math.sqrt(Math.max(0, square / n - (sum / n) ** 2))
  return Math.sqrt(gap / n) < 90 + 0.5 * spread
}
