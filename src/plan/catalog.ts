import type { Vec3 } from '../mars/geo'

export type Kind = 'starship' | 'pad' | 'habitat'

export interface Placed { id: string; kind: Kind; n: number; lon: number; lat: number; heading: number }

export interface KindInfo {
  name: string
  note: string
  /** Footprint, as a circle on the ground, in metres. */
  radius: number
  height: number
  slope: { limit: number; over: number; why: string }
  /** Rockets land here, so other things must keep their distance. */
  landing: boolean
  /** Solid parts that cast a shadow: x east, y up, z south, then thickness. */
  shadow: { a: Vec3; b: Vec3; r: number }[]
}

export const CATALOG: Record<Kind, KindInfo> = {
  starship: {
    name: 'Starship', note: '52 m tall and 9 m wide. The legs are our own design.',
    radius: 8, height: 54, landing: true,
    slope: { limit: 5, over: 10, why: 'It could tip over when landing.' },
    shadow: [{ a: [0, 6, 0], b: [0, 46, 0], r: 4.5 }, { a: [0, 46, 0], b: [0, 52, 0], r: 2 }],
  },
  pad: {
    name: 'Landing pad', note: '60 m across, with a wall that catches debris. Our own design.',
    radius: 30, height: 3, landing: true,
    slope: { limit: 5, over: 10, why: 'It would need a lot of digging to level.' },
    shadow: [],
  },
  habitat: {
    name: 'Habitat', note: 'Two floors and two side modules, under soil for radiation cover. Our own design.',
    radius: 15, height: 12, landing: false,
    slope: { limit: 15, over: 20, why: 'It would be hard to level and to reach.' },
    shadow: [{ a: [-11, 2.7, 0], b: [11, 2.7, 0], r: 2.8 }, { a: [0, 2, 0], b: [0, 4.8, 0], r: 4 }],
  },
}
export const KINDS = Object.keys(CATALOG) as Kind[]
export const title = (p: Placed) => `${CATALOG[p.kind].name} ${p.n}`

/** NASA exploration zone paper, page 10: landers and other infrastructure. */
export const LANDING_GAP = 1000
/** Height of the pad's surface above its base. */
export const PAD_TOP = 0.65
