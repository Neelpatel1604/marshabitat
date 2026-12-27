import type { Vec3 } from '../mars/geo'

export type Kind = 'starship' | 'pad' | 'habitat' | 'greenhouse' | 'storage' | 'solar' | 'reactor'
  | 'well' | 'fuel' | 'tanks' | 'garage' | 'rover' | 'digger' | 'robot' | 'truck' | 'antenna'

export interface Placed { id: string; kind: Kind; n: number; lon: number; lat: number; heading: number; /** The Starship that brings it. */ ship?: string }

export interface KindInfo {
  name: string
  note: string
  /** Footprint, as a circle on the ground, in metres. */
  radius: number
  height: number
  /** Levelled ground it stands on, in metres side to side and front to back. Lines and roads stop at its edge. */
  foot?: { w: number; d: number; round?: boolean }
  /** Things that drive or walk have no slope limit here, because we found no source for one. */
  slope: { limit: number; over: number; why: string } | null
  /** Rockets land here. */
  landing?: boolean
  /** People spend a lot of time inside. */
  crewed?: boolean
  /** Gives off radiation. */
  nuclear?: boolean
  /** Drives or walks, so it follows the ground and may go close to other things. */
  mobile?: boolean
  /** Copies of the model, in metres east and south and degrees turned, that each follow the ground. */
  parts?: [number, number, number][]
  /** Solid parts that cast a shadow: x east, y up, z south, then thickness. */
  shadow: { a: Vec3; b: Vec3; r: number }[]
}

const landing = (why: string) => ({ limit: 5, over: 10, why })
/** NASA's limit for living areas. We use it for every fixed building. */
const building = { limit: 15, over: 20, why: 'It would be hard to level and to reach.' }
const bar = (a: Vec3, b: Vec3, r: number) => ({ a, b, r })

export const CATALOG: Record<Kind, KindInfo> = {
  starship: {
    name: 'Starship', note: '52 m tall and 9 m wide. The legs, cargo door and lift are our own design. SpaceX hasn’t shown how it will unload on Mars.',
    radius: 8, height: 54, foot: { w: 11, d: 11, round: true }, landing: true, slope: landing('It could tip over when landing.'),
    shadow: [bar([0, 6, 0], [0, 46, 0], 4.5), bar([0, 46, 0], [0, 52, 0], 2)],
  },
  pad: {
    name: 'Landing pad', note: '60 m across, with a wall that catches debris. Our own design.',
    radius: 30, height: 3, foot: { w: 60, d: 60, round: true }, landing: true, slope: landing('It would need a lot of digging to level.'), shadow: [],
  },
  habitat: {
    name: 'Habitat', note: 'Made for 4 people, so a crew of 12 needs three. Soil on the side modules helps block radiation. Our own design.',
    radius: 18, height: 12, foot: { w: 31, d: 19 }, crewed: true, slope: building,
    shadow: [bar([-11, 2.7, 0], [11, 2.7, 0], 2.8), bar([0, 2, 0], [0, 4.8, 0], 4)],
  },
  greenhouse: {
    name: 'Greenhouse', note: 'Three tunnels with about 285 m² of growing beds. Our own design.',
    radius: 22, height: 4.2, foot: { w: 31, d: 34 }, crewed: true, slope: building,
    shadow: [bar([-9.4, .8, 13], [-9.4, .8, -5], 3.2), bar([0, .8, 13], [0, .8, -5], 3.2), bar([9.4, .8, 13], [9.4, .8, -5], 3.2)],
  },
  storage: {
    name: 'Storage', note: 'Cargo boxes and covered shelves for food, parts and tools. Our own design.',
    radius: 16, height: 6, foot: { w: 27, d: 20 }, slope: building,
    shadow: [bar([-8, 2.6, 6], [-8, 2.6, 1], 2.4), bar([5.4, 4.5, 6], [5.4, 4.5, -1], .8)],
  },
  solar: {
    name: 'Solar field', note: '12 tables with about 1,000 m² of panels, tilted south towards the sun.',
    radius: 29, height: 4, foot: { w: 46, d: 42 }, slope: building,
    parts: [-16.5, -5.5, 5.5, 16.5].flatMap((s) => [-15, 0, 15].map((e): [number, number, number] => [e, s, 0])),
    shadow: [-16.5, -5.5, 5.5, 16.5].map((s) => bar([-21, 2.2, s], [21, 2.2, s], 1.3)),
  },
  reactor: {
    name: 'Reactor', note: 'Makes 40 kW day and night. Based on a NASA design for the Moon, 17.6 m tall with its radiator open.',
    radius: 7, height: 17.6, foot: { w: 12.6, d: 12.6, round: true }, nuclear: true, slope: building,
    shadow: [bar([-1.2, 1.9, 0], [-1.2, 16.6, 0], 1.2), bar([1.2, 1.9, 0], [1.2, 16.6, 0], 1.2)],
  },
  well: {
    name: 'Ice well', note: 'Drills to buried ice, melts it and pumps the water up. NASA has studied this method. The layout is our own.',
    radius: 13, height: 11.5, foot: { w: 20, d: 17 }, slope: building,
    shadow: [bar([-4.4, 1, 0], [-4.4, 10.5, 0], .8), bar([2.5, 2, 4.2], [7.5, 2, 4.2], 1.5)],
  },
  fuel: {
    name: 'Fuel plant', note: 'Turns Mars air and water into methane and oxygen for the trip home. Our own design.',
    radius: 20, height: 11, foot: { w: 34, d: 24 }, slope: building,
    shadow: [bar([-12.6, 2, 6.8], [-5.8, 2, 6.8], 1.7), bar([1.5, 2, 5.6], [1.5, 8, 5.6], 2.2), bar([-14, 1.6, -4.6], [-2.4, 1.6, -4.6], 1.3)],
  },
  tanks: {
    name: 'Fuel tanks', note: 'Two oxygen tanks (blue) and two methane tanks (red). We found no safe distance we could trust, so there is no warning for that.',
    radius: 16, height: 13, foot: { w: 25, d: 21 }, slope: building,
    shadow: [[-6, 4.4], [6, 4.4], [-6, -4.4], [6, -4.4]].map(([x, z]) => bar([x, 2, z], [x, 9.8, z], 2.7)),
  },
  garage: {
    name: 'Garage', note: 'Shelter with tools, two bays, rover chargers and robot charging stands. Our own design.',
    radius: 17, height: 6.5, foot: { w: 24, d: 26 }, slope: building,
    shadow: [bar([0, .8, 7], [0, .8, -1], 5.8)],
  },
  rover: {
    name: 'Crew rover', note: '6 m long, 5.2 m wide and 3.8 m tall, the size planned for Toyota’s moon rover. Our own design.',
    radius: 4, height: 3.9, mobile: true, slope: null, shadow: [bar([0, 2.1, 1.6], [0, 2.1, -1.6], 1.6)],
  },
  truck: {
    name: 'Cargo truck', note: '6 m long and 3.6 m wide. It drives itself, and carries one cargo box from a Starship to the base. Our own design.',
    radius: 4, height: 3.1, mobile: true, slope: null, shadow: [bar([0, .9, 2.4], [0, .9, -2.4], 1)],
  },
  antenna: {
    name: 'Antenna', note: 'A 5 m dish to talk to Earth, and a mast for radio round the base. Our own design.',
    radius: 5, height: 9.3, foot: { w: 7, d: 7 }, slope: building,
    shadow: [bar([0, .8, 0], [0, 4.2, 0], .5), bar([-1.2, 4.6, -.6], [1.2, 4.6, -.6], 1.3)],
  },
  digger: {
    name: 'Digger', note: 'Digging robot with two drums that balance each other, like NASA’s RASSOR but larger. Our own design.',
    radius: 3, height: 2.3, mobile: true, slope: null, shadow: [bar([0, .8, 1.6], [0, .8, -1.6], .6)],
  },
  robot: {
    name: 'Robot team', note: 'Four humanoid robots, 1.73 m tall. We built them to look like photos of Tesla’s Optimus. Not an official model.',
    radius: 2.5, height: 1.75, mobile: true, slope: null,
    parts: [[-1.3, -.4, 10], [1.2, -.7, -15], [-.3, 1.1, 170], [.5, -1.5, 5]],
    shadow: [[-1.3, -.4], [1.2, -.7], [-.3, 1.1], [.5, -1.5]].map(([x, z]) => bar([x, .3, z], [x, 1.5, z], .2)),
  },
}
export const KINDS = Object.keys(CATALOG) as Kind[]
export const GROUPS: { name: string; kinds: Kind[] }[] = [
  { name: 'Landing', kinds: ['starship', 'pad'] },
  { name: 'Living', kinds: ['habitat', 'greenhouse', 'storage', 'antenna'] },
  { name: 'Power', kinds: ['solar', 'reactor'] },
  { name: 'Supplies', kinds: ['well', 'fuel', 'tanks'] },
  { name: 'Robots', kinds: ['robot', 'digger', 'truck', 'rover', 'garage'] },
]
export const title = (p: Placed) => `${CATALOG[p.kind].name} ${p.n}`

/** Height of the pad's surface above its base. */
export const PAD_TOP = 0.65
