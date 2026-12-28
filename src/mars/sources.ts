import type { Box, TileId } from './geo'
import { TILES, tileFile } from '../tiles'
import { tileKey } from './geo'
import { CELLS, SIDE } from './heights'
import { decodeLerc } from './lerc'
import { mesaHeights } from './mesa'
import { PackStore, type PackManifest } from './packs'

export interface ImageSource {
  minLevel: number
  maxLevel: number
  load(t: TileId): Promise<ImageBitmap | null>
  /** Whether a loaded photo covers its whole tile, as far as is known. */
  whole?(t: TileId): boolean
}

/** Planet heights for any tile, as rows of metres. */
export interface Relief { minLevel: number; maxLevel: number; get(t: TileId): Promise<Float32Array | null> }

/** An area away from the first base that has its own close photos and heights. */
export interface Zone { id: string; box: Box; /** Deepest tile level there. */ max: number; /** A place for a base, not a mission. */ place?: boolean }

/** Anything that can hand out tiles by their place. */
type Store = Pick<PackStore, 'get' | 'maxLevel'> & { minLevel: number }

export interface Sources {
  heights: Pick<PackStore, 'get' | 'maxLevel'>
  /** Planet heights fetched online, for places without heights of their own. */
  relief: Relief | null
  zones: Zone[]
  ctxBox: Box
  siteBox: Box
  colour: ImageSource
  /** Black and white photos, about 5 m per pixel where streamed. */
  gray: ImageSource
  grayMean: number
  detail: ImageSource
  detailMean: number
  /** Deepest tile level inside the detailed site, the region around it, and elsewhere. */
  levels: { site: number; region: number; planet: number }
  streaming: boolean
  /** Starts fetching our own files for a tile, before the tile itself is asked for. */
  warm?(t: TileId): void
}

const decode = (b: Blob) => createImageBitmap(b, { colorSpaceConversion: 'none' })

function remote(minLevel: number, maxLevel: number, url: (t: TileId) => string): ImageSource {
  return {
    minLevel, maxLevel,
    async load(t) {
      for (let tries = 0; tries < 3; tries++) {
        if (tries) await new Promise((r) => setTimeout(r, 500 * tries))
        try {
          const r = await fetch(url(t), { signal: AbortSignal.timeout(15000) })
          if (r.ok) return await decode(await r.blob())
          if (r.status < 500) return null
        } catch { /* try again, then fall back to the parent tile */ }
      }
      return null
    },
  }
}

const SIZE = 512
type Pixels = CanvasRenderingContext2DSettings & { willReadFrequently: true }
function paint(size: number, ...parts: [ImageBitmap, x: number, y: number, size: number][]) {
  const g = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true } as Pixels)!
  g.imageSmoothingQuality = 'high'
  for (const [b, x, y, w] of parts) g.drawImage(b, x, y, w, w)
  return g
}

/** Whether a small picture has places without a photo. */
const gappy = (small: Uint8ClampedArray) => small.some((v, i) => i % 4 === 0 && v < 8)

/** Whether two small pictures show the same ground. Black means no photo there. Plain ground without marks counts as the same if plain is set. */
export function same(a: Uint8ClampedArray, b: Uint8ClampedArray, least = 0.35, plain = true) {
  let n = 0, na = 0, nb = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0
  for (let i = 0; i < a.length; i += 4) {
    const p = a[i], q = b[i]
    if (p >= 8) na++
    if (q >= 8) nb++
    if (p < 8 || q < 8) continue
    n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q
  }
  const few = a.length / 160
  // One is empty and the other isn't, or there is too little to go by.
  if (na < few || nb < few) return na < few && nb < few
  if (n < few) return true
  const va = aa - (sa * sa) / n, vb = bb - (sb * sb) / n
  return va < n || vb < n / 4 ? plain : (ab - (sa * sb) / n) / Math.sqrt(va * vb) > least
}

/**
 * Level 6 tiles near the base, the other places for a base and two rovers whose photo was compared beforehand, on
 * 26 December 2026, as first and last column, first and last row. Those in WRONG hold a photo of another place.
 */
const COMPARED = [[0, 1, 14, 19], [2, 9, 14, 21], [10, 11, 14, 19], [88, 89, 22, 27], [90, 93, 22, 29], [94, 95, 22, 27], [110, 115, 30, 37], [118, 119, 16, 21], [120, 123, 16, 23], [124, 125, 16, 21]]
const WRONG = new Set(['6/2/21', '6/4/16', '6/5/16', '6/6/15', '6/6/16', '6/6/17', '6/6/19', '6/7/16', '6/7/17', '6/8/17'])
const compared = ({ z, x, y }: TileId) => z === 6 && COMPARED.some(([a, b, c, d]) => x >= a && x <= b && y >= c && y <= d)

interface Seen { pic: ImageBitmap; small: Uint8ClampedArray; old: boolean }

/**
 * Esri has two copies of the Caltech CTX mosaic. The newer one is crisper, but at levels 5 to 11 some of its tiles
 * hold a photo of another place, and so do a few of the older one. A tile is used when a second source agrees with it:
 * the tile above it, the other copy, or the four finer tiles of either copy. The older copy also fills gaps in the newer one.
 */
function ctxPhotos(newer: (t: TileId) => string, older: (t: TileId) => string): ImageSource {
  const first = remote(5, 12, newer), second = remote(5, 12, older), LAST = 12
  const see = (pic: ImageBitmap | null, old: boolean): Seen | null => pic && { pic, old, small: paint(48, [pic, 0, 0, 48]).getImageData(0, 0, 48, 48).data }
  const kids = (t: TileId) => [0, 1, 2, 3].map((i) => ({ z: t.z + 1, x: t.x * 2 + (i & 1), y: t.y * 2 + (i >> 1) }))
  /** Four finer tiles as one. */
  const join = async (t: TileId, old: boolean, from: (t: TileId) => Promise<ImageBitmap | null>) => {
    const parts = await Promise.all(kids(t).map(from))
    const all = parts.every((p) => p !== null) && paint(SIZE, ...parts.map((p, i): [ImageBitmap, number, number, number] => [p!, (i & 1) * 256, (i >> 1) * 256, 256]))
    parts.forEach((p) => p?.close())
    return all ? see(await createImageBitmap(all.canvas), old) : null
  }
  /** Small copies of tiles known to be right, and whether they have no gaps. */
  const right = new Map<string, { data: Uint8ClampedArray; whole: boolean }>()
  const keep = (t: TileId, pic: ImageBitmap) => {
    const data = paint(96, [pic, 0, 0, 96]).getImageData(0, 0, 96, 96).data
    right.set(tileKey(t), { data, whole: !gappy(data) })
    if (right.size > 1500) right.delete(right.keys().next().value!)
  }
  /** What the tile above shows of this one. */
  const above = (t: TileId) => {
    const p = right.get(tileKey({ z: t.z - 1, x: t.x >> 1, y: t.y >> 1 }))
    if (!p) return null
    const out = new Uint8ClampedArray(48 * 48 * 4)
    for (let r = 0; r < 48; r++) { const from = ((r + (t.y & 1) * 48) * 96 + (t.x & 1) * 48) * 4; out.set(p.data.subarray(from, from + 192), r * 192) }
    return out
  }
  const pick = async (t: TileId, a: Seen | null, b: Seen | null): Promise<{ top: Seen | null; sure: boolean }> => {
    const yes = (top: Seen) => ({ top, sure: true })
    if (a && b && same(a.small, b.small)) return yes(a)
    const c = await join(t, false, (k) => first.load(k))
    // The finest level has been right everywhere it was checked.
    if (t.z === LAST - 1 && c) return yes(c)
    if (a && c && same(a.small, c.small)) return yes(a)
    if (b && c && same(b.small, c.small)) return yes(c)
    const d = await join(t, true, (k) => second.load(k))
    for (const q of [a, c]) if (q && d && same(q.small, d.small)) return yes(q)
    if (t.z === LAST - 2) { const e = await join(t, false, load); if (e) return yes(e) }
    return { top: b ?? d ?? c ?? a, sure: false }
  }
  const load = async (t: TileId): Promise<ImageBitmap | null> => {
    if (t.z >= LAST) return first.load(t)
    // A tile compared beforehand, or one that shows the same ground as the tile above, needs no second copy.
    const told = compared(t), known = above(t)
    const joined = told && WRONG.has(tileKey(t)) ? await join(t, false, (k) => first.load(k)) : null
    if (joined) { keep(t, joined.pic); return joined.pic }
    const p = told || known ? await first.load(t) : null, quick = see(p, false)
    if (quick && !gappy(quick.small) && (told ? !WRONG.has(tileKey(t)) : same(quick.small, known!, 0.7, false))) { keep(t, quick.pic); return quick.pic }
    const [n, q] = await Promise.all([p ?? first.load(t), second.load(t)]), b = see(q, true), { top, sure } = await pick(t, quick ?? see(n, false), b)
    if (!top) return null
    const fill = !top.old && gappy(top.small) && b && same(top.small, b.small)
    let out = top.pic
    if (top.old || fill) {
      // The older copy is paler: the same ground varies about half as much around the same grey.
      const under = paint(SIZE, [(fill ? b : top).pic, 0, 0, SIZE]), d = under.getImageData(0, 0, SIZE, SIZE), over = fill && paint(SIZE, [top.pic, 0, 0, SIZE]).getImageData(0, 0, SIZE, SIZE).data
      for (let i = 0; i < d.data.length; i += 4) d.data[i] = over && over[i] >= 8 ? over[i] : d.data[i] < 8 ? 0 : 137 + (d.data[i] - 131) * 1.8
      under.putImageData(d, 0, 0)
      out = await createImageBitmap(under.canvas, { colorSpaceConversion: 'none' })
    }
    if (sure) keep(t, out)
    return out
  }
  return { minLevel: 6, maxLevel: LAST, load, whole: (t) => right.get(tileKey(t))?.whole ?? false }
}

/** Heights of the whole planet about every 163 m, joined from Mars Express and Mars Global Surveyor. */
function planetHeights(url: (t: TileId) => string): Relief {
  // Each of the service's tiles has 512 cells a side, so level 7 there holds our levels 7 to 10.
  const SPAN = 512, kept = new Map<string, Promise<Float32Array | null>>()
  const sheet = (z: number, x: number, y: number) => {
    const n = 2 ** (z + 1), id = { z, x: ((x % n) + n) % n, y }, key = tileKey(id)
    let p = kept.get(key)
    if (!p) {
      p = fetch(url(id), { signal: AbortSignal.timeout(20000), priority: 'high' }).then(async (r) => {
        if (!r.ok) throw new Error(`Heights ${r.status}`)
        const b = await r.arrayBuffer()
        // A few of these files are damaged on the server. The level above is used there.
        try { const t = decodeLerc(b); return t.width === SPAN + 1 && t.height === SPAN + 1 ? t.data : null } catch { return null }
      }).catch(() => { kept.delete(key); return null })
    }
    kept.delete(key); kept.set(key, p)
    if (kept.size > 48) kept.delete(kept.keys().next().value!)
    return p
  }
  return {
    minLevel: 7, maxLevel: 10,
    async get(t) {
      // Level 7 is drawn from the service's level 4, and so on: 8 of our tiles fit across one of theirs.
      const z = t.z - 3, sx = t.x >> 3, sy = t.y >> 3, c0 = (t.x & 7) * CELLS - 1, r0 = (t.y & 7) * CELLS - 1, last = SPAN - SIDE + 1
      const at = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => ({ i, j }))).filter(({ i, j }) =>
        (i === 0 || (i < 0 ? c0 < 0 : c0 > last)) && (j === 0 || (j < 0 ? r0 < 0 : r0 > last)) && sy + j >= 0 && sy + j < 2 ** z)
      const got = new Map(await Promise.all(at.map(async ({ i, j }) => [`${i},${j}`, await sheet(z, sx + i, sy + j)] as const)))
      const own = got.get('0,0')
      if (!own) return null
      const out = new Float32Array(SIDE * SIDE)
      for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) {
        // Neighbours share their edge points. Without a neighbour, the edge itself is used.
        const x = c0 + c, y = r0 + r, i = x < 0 ? -1 : x > SPAN ? 1 : 0, j = y < 0 ? -1 : y > SPAN ? 1 : 0
        const s = got.get(`${i},${j}`)
        out[r * SIDE + c] = s ? s[(y - j * SPAN) * (SPAN + 1) + x - i * SPAN] : own[Math.min(SPAN, Math.max(0, y)) * (SPAN + 1) + Math.min(SPAN, Math.max(0, x))]
      }
      return out
    },
  }
}

/**
 * Our own photos around the base, which line up with the detailed ground, over the online ones.
 * Red holds the photo and green how much to use it, so that it fades out at its edge.
 */
function layered(store: Pick<PackStore, 'get'>, online: ImageSource): ImageSource {
  const full = new Set<string>()
  return {
    whole: (t) => full.has(tileKey(t)) || !!online.whole?.(t),
    minLevel: online.minLevel, maxLevel: online.maxLevel,
    async load(t) {
      const p = await store.get(t)
      if (!p) return online.load(t)
      const own = decode(new Blob([p.bytes], { type: 'image/jpeg' }))
      if (p.extra[0]) { full.add(tileKey(t)); return own }
      const [top, under] = await Promise.all([own, online.load(t)])
      if (!under) { top.close(); return null }
      const read = (b: ImageBitmap) => {
        const g = new OffscreenCanvas(512, 512).getContext('2d', { willReadFrequently: true })!
        g.drawImage(b, 0, 0, 512, 512); b.close()
        return { g, d: g.getImageData(0, 0, 512, 512) }
      }
      const a = read(top).d.data, { g, d } = read(under)
      for (let i = 0; i < a.length; i += 4) d.data[i] += (a[i] - d.data[i]) * a[i + 1] / 255
      g.putImageData(d, 0, 0)
      return createImageBitmap(g.canvas, { colorSpaceConversion: 'none' })
    },
  }
}

/** Looks in the base's own tiles first, then in those of the mission sites. */
function both(...stores: (PackStore | null)[]): Store {
  const s = stores.filter((x) => x !== null)
  return {
    minLevel: Math.min(...s.map((x) => x.minLevel)), maxLevel: Math.max(...s.map((x) => x.maxLevel)),
    async get(t) { for (const x of s) { const p = await x.get(t); if (p) return p } return null },
  }
}

function packed(store: Store): ImageSource {
  return {
    minLevel: store.minLevel,
    maxLevel: store.maxLevel,
    async load(t) {
      const p = await store.get(t)
      return p ? decode(new Blob([p.bytes], { type: 'image/jpeg' })) : null
    },
  }
}

/** Our own copy where there is one, else the online map. */
function firstOf(own: ImageSource, online: ImageSource): ImageSource {
  return { minLevel: online.minLevel, maxLevel: online.maxLevel, load: async (t) => (await own.load(t)) ?? online.load(t) }
}

type HeightManifest = PackManifest & { ctxBox: Box; siteBox: Box }
type ImageManifest = PackManifest & { mean: number; box?: Box }
type SitesManifest = { zones: Zone[]; height: PackManifest; gray?: PackManifest; detail: PackManifest }

async function json<T>(url: string): Promise<T> {
  const r = await fetch(tileFile(url))
  if (!r.ok) throw new Error(`Couldn't load ${url} (${r.status})`)
  return r.json()
}

const TREK = 'https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm'
const ESRI = 'https://astro.arcgis.com/arcgis/rest/services/OnMars'

/** Bundled builds carry their own smaller map and never contact another server. */
export async function openSources(bundled = import.meta.env.VITE_BUNDLED === '1', base = TILES): Promise<Sources> {
  const [h, d, g, m, p, c, first] = await Promise.all([
    json<HeightManifest>(`${base}/height.json`), json<ImageManifest>(`${base}/detail.json`), json<ImageManifest>(`${base}/gray.json`),
    // The map still works without the mission sites, only with softer ground there.
    json<SitesManifest>(`${base}/sites.json`).catch(() => null),
    // The other places for a base, which only the full version has.
    bundled ? null : json<SitesManifest>(`${base}/close.json`).catch(() => null),
    json<ImageManifest>(`${base}/colour.json`).catch(() => null),
    // Smaller copies of the first files needed, see pipeline/build_start.py.
    bundled ? null : json<{ height: PackManifest; detail: PackManifest }>(`${base}/start.json`).catch(() => null),
  ])
  const store = (from: SitesManifest | null, folder: string, kind: 'height' | 'gray' | 'detail', limit: number) => (from?.[kind] ? new PackStore(`${base}/${folder}/${kind}`, from[kind], limit) : null)
  const site = (kind: 'height' | 'gray' | 'detail', limit: number) => store(m, 'sites', kind, limit)
  const main = new PackStore(`${base}/height`, h, 48)
  const heights = both(first?.height ? new PackStore(`${base}/start/height`, first.height, 80) : null, main, site('height', 16), store(p, 'close', 'height', 16))
  const close = both(first?.detail ? new PackStore(`${base}/start/detail`, first.detail, 40) : null, new PackStore(`${base}/detail`, d, 12), site('detail', 14), store(p, 'close', 'detail', 14)), detail = packed(close)
  const near = both(new PackStore(`${base}/gray`, g, 16), site('gray', 10))
  const warm = (t: TileId) => { for (const s of [heights, near, close]) void s.get(t) }
  const common = { heights, detail, warm, zones: [...(m?.zones ?? []), ...(p?.zones ?? []), ...(d.box ? [{ id: 'base', box: d.box, max: Math.min(15, detail.maxLevel), place: true }] : [])], ctxBox: h.ctxBox, siteBox: h.siteBox, 
    // The regional photos are brighter than average here, so the site photo is matched to them.
    detailMean: d.mean * 0.8 }
  if (!bundled) {
    const planet = c && new PackStore(`${base}/colour`, c, 40)
    // The whole planet comes first on every visit, so don't wait for the map to be set up.
    for (const x of [0, 1]) { void planet?.get({ z: 0, x, y: 0 }); void heights.get({ z: 0, x, y: 0 }) }
    // A phone's screen and connection are smaller.
    const fine = (globalThis.innerWidth ?? 1000) < 800 ? 12 : 13
    const online = remote(0, 7, (t) => `${TREK}/${t.z}/${t.y}/${t.x}.jpg`)
    return {
      ...common, streaming: true, grayMean: g.mean,
      colour: planet ? firstOf(packed(planet), online) : online,
      gray: layered(near, ctxPhotos((t) => `${ESRI}/CTX1/MapServer/tile/${t.z}/${t.y}/${t.x}`, (t) => `${ESRI}/CTX/MapServer/tile/${t.z}/${t.y}/${t.x}`)),
      relief: mesaHeights(planetHeights((t) => `${ESRI}/MDEM200M/ImageServer/tile/${t.z}/${t.y}/${t.x}`), fine),
      levels: { site: 17, region: 13, planet: fine },
    }
  }
  if (!c) throw new Error('Couldn\'t load the planet map')
  const colour = packed(new PackStore(`${base}/colour`, c, 40))
  return {
    ...common, streaming: false, relief: null, colour, grayMean: g.mean,
    gray: packed(near),
    levels: { site: main.maxLevel, region: 13, planet: 7 },
  }
}
