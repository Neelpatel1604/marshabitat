import type { TileId } from './geo'
import type { Relief } from './sources'
import { tileDeg } from './geo'
import { CELLS, SIDE } from './heights'

/**
 * MESA, by MIT: heights of Mars every 18 m, which a trained model estimated from orbit photos and fitted to laser
 * heights. It is one very large file with coarser copies inside, and only the pieces a view needs are read.
 */
const URL = 'https://planetarydems.s3.us-west-2.amazonaws.com/mars/mesa/v1/dem/mesa_mars_dem_18m_v1.tif'
const PIECE = 512
/** Width and height in points, then where the list of piece positions and the list of piece sizes begin. */
const COPIES = [[1185494, 592747, 616, 21456040], [592747, 296373, 32185652, 37549508], [296373, 148186, 40231752, 41575032], [148186, 74093, 42246988, 42583388], [74093, 37046, 42751904, 42836584]] as const

const read = async (from: number, length: number) => {
  const r = await fetch(`${URL}?r=${from}-${length}`, { headers: { Range: `bytes=${from}-${from + length - 1}` }, signal: AbortSignal.timeout(20000) })
  if (r.status !== 206) throw new Error(`MESA ${r.status}`)
  return r.arrayBuffer()
}

/** Each row is kept as differences between bytes, with the high bytes of all its numbers first. */
export function unpack(raw: Uint8Array, side = PIECE) {
  const out = new Uint8Array(side * side * 4), row = side * 4
  for (let y = 0; y < side; y++) {
    const a = y * row
    for (let i = a + 1; i < a + row; i++) raw[i] = (raw[i] + raw[i - 1]) & 255
    for (let x = 0; x < side; x++) for (let b = 0; b < 4; b++) out[a + x * 4 + 3 - b] = raw[a + b * side + x]
  }
  return new Float32Array(out.buffer)
}

/** top is the finest level to read: 13 is about every 20 m, and 12 loads about a quarter as much. */
export function mesaHeights(under: Relief, top = 13): Relief {
  const lists = new Map<string, Promise<[DataView, DataView]>>(), pieces = new Map<string, Promise<Float32Array | null>>(), GROUP = 128
  const piece = (k: number, col: number, row: number) => {
    const [w, , places, sizes] = COPIES[k], n = row * Math.ceil(w / PIECE) + col, key = `${k}/${n}`, group = Math.floor(n / GROUP)
    let p = pieces.get(key)
    if (!p) {
      const g = `${k}/${group}`
      let l = lists.get(g)
      if (!l) {
        l = Promise.all([read(places + group * GROUP * 8, GROUP * 8), read(sizes + group * GROUP * 4, GROUP * 4)]).then(([a, b]) => [new DataView(a), new DataView(b)])
        lists.set(g, l); l.catch(() => lists.delete(g))
      }
      p = l.then(async ([a, b]) => {
        const i = n % GROUP, size = b.getUint32(i * 4, true)
        if (!size) return null
        const bytes = await read(Number(a.getBigUint64(i * 8, true)), size)
        return unpack(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()))
      }).catch(() => { pieces.delete(key); return null })
    }
    pieces.delete(key); pieces.set(key, p)
    if (pieces.size > 48) pieces.delete(pieces.keys().next().value!)
    return p
  }
  const own = async (t: TileId) => {
    const k = Math.max(0, 13 - t.z), [w, h] = COPIES[k], cell = tileDeg(t.z) / CELLS
    const at = (i: number, start: number, all: number, span: number) => ((start + (i - 1) * cell) / span) * all - 0.5
    const xs = Array.from({ length: SIDE }, (_, i) => at(i, t.x * tileDeg(t.z), w, 360)), ys = Array.from({ length: SIDE }, (_, i) => Math.min(h - 1.001, Math.max(0, at(i, t.y * tileDeg(t.z), h, 180))))
    const got = new Map<string, Float32Array | null>(), wrap = (x: number) => ((x % w) + w) % w
    const need = new Set(ys.flatMap((y) => [0, 1].flatMap((j) => xs.flatMap((x) => [0, 1].map((i) => `${Math.floor(wrap(Math.floor(x) + i) / PIECE)},${Math.floor((Math.floor(y) + j) / PIECE)}`)))))
    await Promise.all([...need].map(async (n) => { const [c, r] = n.split(',').map(Number); got.set(n, await piece(k, c, r)) }))
    const point = (x: number, y: number) => { const q = wrap(x), s = got.get(`${Math.floor(q / PIECE)},${Math.floor(y / PIECE)}`); return s ? s[(y % PIECE) * PIECE + (q % PIECE)] : NaN }
    const out = new Float32Array(SIDE * SIDE)
    for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) {
      const x = Math.floor(xs[c]), y = Math.floor(ys[r]), u = xs[c] - x, v = ys[r] - y
      const m = (point(x, y) * (1 - u) + point(x + 1, y) * u) * (1 - v) + (point(x, y + 1) * (1 - u) + point(x + 1, y + 1) * u) * v
      if (!(m > -9000 && m < 22000)) return null
      out[r * SIDE + c] = m
    }
    return out
  }
  return { minLevel: under.minLevel, maxLevel: top, get: async (t) => (t.z >= 9 && t.z <= top ? await own(t) : null) ?? (t.z <= under.maxLevel ? under.get(t) : null) }
}
