import type { Box, TileId } from './geo'
import { PackStore, type PackManifest } from './packs'

export interface ImageSource {
  minLevel: number
  maxLevel: number
  load(t: TileId): Promise<ImageBitmap | null>
}

/** An area away from the first base that has its own close photos and heights. */
export interface Zone { id: string; box: Box; /** Deepest tile level there. */ max: number }

/** Anything that can hand out tiles by their place. */
type Store = Pick<PackStore, 'get' | 'maxLevel'> & { minLevel: number }

export interface Sources {
  heights: Pick<PackStore, 'get' | 'maxLevel'>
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

/**
 * Esri's CTX tiles contain wrong pictures scattered through levels 6 to 9, while
 * sampled tiles at level 10 and finer were all correct. So level 9 is assembled here from level 10.
 */
function ctxPhotos(url: (t: TileId) => string): ImageSource {
  const fine = remote(10, 12, url)
  return {
    minLevel: 9, maxLevel: 12,
    async load(t) {
      if (t.z > 9) return fine.load(t)
      const parts = await Promise.all([0, 1, 2, 3].map((i) =>
        fine.load({ z: 10, x: t.x * 2 + (i & 1), y: t.y * 2 + (i >> 1) })))
      if (parts.some((p) => !p)) return null
      const c = new OffscreenCanvas(512, 512), g = c.getContext('2d')!
      g.imageSmoothingQuality = 'high'
      parts.forEach((p, i) => { g.drawImage(p!, (i & 1) * 256, (i >> 1) * 256, 256, 256); p!.close() })
      return createImageBitmap(c)
    },
  }
}

/**
 * Our own photos around the base, which line up with the detailed ground, over the online ones.
 * Red holds the photo and green how much to use it, so that it fades out at its edge.
 */
function layered(store: Pick<PackStore, 'get'>, online: ImageSource): ImageSource {
  return {
    minLevel: online.minLevel, maxLevel: online.maxLevel,
    async load(t) {
      const p = await store.get(t)
      if (!p) return online.load(t)
      const own = decode(new Blob([p.bytes], { type: 'image/jpeg' }))
      if (p.extra[0]) return own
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

type HeightManifest = PackManifest & { ctxBox: Box; siteBox: Box }
type ImageManifest = PackManifest & { mean: number }
type SitesManifest = { zones: Zone[]; height: PackManifest; gray: PackManifest; detail: PackManifest }

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Couldn't load ${url} (${r.status})`)
  return r.json()
}

const TREK = 'https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm'
const CTX = 'https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer/tile'

/** Bundled builds carry their own smaller map and never contact another server. */
export async function openSources(bundled = import.meta.env.VITE_BUNDLED === '1', base = './tiles'): Promise<Sources> {
  const [h, d, g] = await Promise.all([json<HeightManifest>(`${base}/height.json`), json<ImageManifest>(`${base}/detail.json`), json<ImageManifest>(`${base}/gray.json`)])
  // The map still works without the mission sites, only with softer ground there.
  const m = await json<SitesManifest>(`${base}/sites.json`).catch(() => null)
  const site = (kind: 'height' | 'gray' | 'detail', limit: number) => (m ? new PackStore(`${base}/sites/${kind}`, m[kind], limit) : null)
  const main = new PackStore(`${base}/height`, h, 48)
  const heights = both(main, site('height', 16))
  const detail = packed(both(new PackStore(`${base}/detail`, d, 12), site('detail', 14)))
  const near = both(new PackStore(`${base}/gray`, g, 16), site('gray', 10))
  const common = { heights, detail, zones: m?.zones ?? [], ctxBox: h.ctxBox, siteBox: h.siteBox, 
    // The regional photos are brighter than average here, so the site photo is matched to them.
    detailMean: d.mean * 0.8 }
  if (!bundled) {
    return {
      ...common, streaming: true, grayMean: g.mean,
      colour: remote(0, 7, (t) => `${TREK}/${t.z}/${t.y}/${t.x}.jpg`),
      gray: layered(near, ctxPhotos((t) => `${CTX}/${t.z}/${t.y}/${t.x}`)),
      levels: { site: 17, region: 13, planet: 12 },
    }
  }
  const c = await json<ImageManifest>(`${base}/colour.json`)
  const colour = packed(new PackStore(`${base}/colour`, c, 40))
  return {
    ...common, streaming: false, colour, grayMean: g.mean,
    gray: packed(near),
    levels: { site: main.maxLevel, region: 13, planet: 7 },
  }
}
