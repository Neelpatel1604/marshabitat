import * as THREE from 'three'
import file from './ice.webp?url&no-inline'

const W = 7200, H = 2400

/** Depths of the three ice maps. */
export const DEPTHS = ['0 to 1 m', '1 to 5 m', 'Over 5 m'] as const

export interface IceMap {
  texture: THREE.Texture
  /** Signs of ice at a place for each depth, from -1 (against) to +1 (for). null means no data. */
  at(lon: number, lat: number): (number | null)[]
}

/** The square a place falls in. There are 20 squares per degree, from 180° W and 60° N. */
export function square(lon: number, lat: number) {
  const c = Math.floor(((((lon + 180) % 360) + 360) % 360) * 20), r = Math.floor((60 - lat) * 20)
  return r < 0 || r >= H ? null : { c: Math.min(W - 1, c), r }
}
/** 0 is no data, and 1 to 201 is -1 to +1. */
export const reading = (v: number) => (v === 0 ? null : (v - 101) / 100)

/** Plain words for a reading. */
export function words(v: number | null) {
  if (v === null) return 'No data'
  if (v >= 0.6) return 'Strong signs of ice'
  if (v >= 0.3) return 'Signs of ice'
  if (v >= 0.1) return 'Weak signs of ice'
  return v > -0.1 ? 'No clear signs either way' : 'Signs against ice'
}

let map: Promise<IceMap> | null = null
/** Loads the ice maps the first time they are needed. */
export function loadIce() {
  map ??= (async () => {
    const r = await fetch(file)
    if (!r.ok) throw new Error(`Ice map: ${r.status}`)
    const image = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const texture = new THREE.Texture(image)
    texture.flipY = false
    texture.colorSpace = THREE.NoColorSpace
    // Squares stay sharp, so the map never looks more exact than it is.
    texture.minFilter = texture.magFilter = THREE.NearestFilter
    texture.generateMipmaps = false
    texture.needsUpdate = true
    const one = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
    return {
      texture,
      at(lon: number, lat: number) {
        const s = square(lon, lat)
        if (!s) return [null, null, null]
        one.drawImage(image, s.c, s.r, 1, 1, 0, 0, 1, 1)
        return [...one.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(reading)
      },
    }
  })()
  map.catch(() => { map = null })
  return map
}
