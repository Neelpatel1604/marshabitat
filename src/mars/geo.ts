/** Geographic quadtree and sphere maths. Angles are degrees, lengths are metres. */
export const RADIUS = 3396190
const RAD = Math.PI / 180

export type Vec3 = [number, number, number]
export interface TileId { z: number; x: number; y: number }

/** Longitude wrapped to -180..180. */
export const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180

/** Tile width and height in degrees at a level. */
export const tileDeg = (z: number) => 180 / 2 ** z

/** Approximate north-south size of a tile on the ground. */
export const tileMetres = (z: number) => tileDeg(z) * RAD * RADIUS

export function lonLatToTile(lon: number, lat: number, z: number): TileId {
  const w = tileDeg(z)
  const x = Math.floor((wrapLon(lon) + 180) / w)
  const y = Math.min(2 ** z - 1, Math.max(0, Math.floor((90 - lat) / w)))
  return { z, x, y }
}

export function tileBox({ z, x, y }: TileId) {
  const w = tileDeg(z)
  return { west: -180 + x * w, east: -180 + (x + 1) * w, north: 90 - y * w, south: 90 - (y + 1) * w }
}

export const tileKey = (t: TileId) => `${t.z}/${t.x}/${t.y}`

/** Position in a planet-centred frame with +Y through the north pole. */
export function toXYZ(lon: number, lat: number, height = 0): Vec3 {
  const r = RADIUS + height
  const c = Math.cos(lat * RAD)
  return [r * c * Math.cos(lon * RAD), r * Math.sin(lat * RAD), -r * c * Math.sin(lon * RAD)]
}

/** Longitude, latitude and height of a point in the planet-centred frame. */
export function fromXYZ([x, y, z]: Vec3) {
  const r = Math.hypot(x, y, z)
  return { lon: Math.atan2(-z, x) / RAD, lat: Math.asin(y / r) / RAD, height: r - RADIUS }
}

/** Unit east, north and up directions at a place. */
export function localFrame(lon: number, lat: number): { east: Vec3; north: Vec3; up: Vec3 } {
  const sl = Math.sin(lon * RAD), cl = Math.cos(lon * RAD)
  const sp = Math.sin(lat * RAD), cp = Math.cos(lat * RAD)
  return { east: [-sl, 0, -cl], north: [-sp * cl, cp, sp * sl], up: [cp * cl, sp, -cp * sl] }
}

export interface Uv { scale: number; dx: number; dy: number }

/** Where tile t sits inside its ancestor at level az, in 0..1 from the top left. */
export function uvInAncestor(t: TileId, az: number): Uv {
  const n = 2 ** (t.z - az)
  return { scale: 1 / n, dx: (t.x % n) / n, dy: (t.y % n) / n }
}

export const ancestor = (t: TileId, az: number): TileId => {
  const n = 2 ** (t.z - az)
  return { z: az, x: Math.floor(t.x / n), y: Math.floor(t.y / n) }
}

export type Box = [west: number, south: number, east: number, north: number]
export function overlaps(t: TileId, b: Box) {
  const a = tileBox(t)
  return a.west < b[2] && a.east > b[0] && a.south < b[3] && a.north > b[1]
}
