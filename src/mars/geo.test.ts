import { describe, expect, it } from 'vitest'
import { ancestor, localFrame, lonLatToTile, RADIUS, tileBox, toXYZ, uvInAncestor, wrapLon } from './geo'
import { packName, parsePack } from './packs'
import { resample, SIDE } from './heights'

describe('tile maths', () => {
  it('finds EM-16 whichever way its longitude is written', () => {
    expect(lonLatToTile(192.03, 39.89, 7)).toEqual({ z: 7, x: 8, y: 35 })
    expect(lonLatToTile(-167.97, 39.89, 7)).toEqual({ z: 7, x: 8, y: 35 })
    expect(lonLatToTile(-167.97, 39.89, 12)).toEqual({ z: 12, x: 273, y: 1140 })
  })
  it('gives a tile box that contains the point', () => {
    const b = tileBox(lonLatToTile(-133.8, 18.6, 9))
    expect(b.west).toBeLessThanOrEqual(-133.8)
    expect(b.east).toBeGreaterThan(-133.8)
    expect(b.south).toBeLessThanOrEqual(18.6)
    expect(b.north).toBeGreaterThan(18.6)
  })
  it('handles the date line and poles', () => {
    expect(wrapLon(180)).toBe(-180)
    expect(wrapLon(-190)).toBe(170)
    expect(lonLatToTile(0, -90, 3).y).toBe(7)
    expect(lonLatToTile(0, 90, 3).y).toBe(0)
  })
  it('locates a tile inside its ancestor', () => {
    const t = { z: 5, x: 13, y: 6 }
    expect(ancestor(t, 3)).toEqual({ z: 3, x: 3, y: 1 })
    expect(uvInAncestor(t, 3)).toEqual({ scale: 0.25, dx: 0.25, dy: 0.5 })
  })
  it('builds a right-handed frame that matches positions', () => {
    const { east, north, up } = localFrame(40, 25)
    const [x, y, z] = toXYZ(40, 25)
    expect(up[0]).toBeCloseTo(x / RADIUS); expect(up[1]).toBeCloseTo(y / RADIUS); expect(up[2]).toBeCloseTo(z / RADIUS)
    const c = [east[1] * north[2] - east[2] * north[1], east[2] * north[0] - east[0] * north[2], east[0] * north[1] - east[1] * north[0]]
    c.forEach((v, i) => expect(v).toBeCloseTo(up[i]))
  })
})

describe('packs', () => {
  const bands: [number, number, number][] = [[0, 4, 0], [5, 6, 3]]
  it('names packs like the pipeline does', () => {
    expect(packName(bands, { z: 4, x: 31, y: 9 })).toBe('0-1-0')
    expect(packName(bands, { z: 6, x: 17, y: 9 })).toBe('5-2-1')
    expect(packName(bands, { z: 9, x: 0, y: 0 })).toBeNull()
  })
  it('reads the header and data', () => {
    const head = new TextEncoder().encode('{"0/0/0":[0,3]} ')
    const buf = new Uint8Array(4 + head.length + 3)
    new DataView(buf.buffer).setUint32(0, head.length, true)
    buf.set(head, 4); buf.set([7, 8, 9], 4 + head.length)
    const p = parsePack(buf.buffer)
    expect(p.index['0/0/0']).toEqual([0, 3])
    expect([...new Uint8Array(p.buf, p.start, 3)]).toEqual([7, 8, 9])
  })
})

describe('height upsampling', () => {
  it('keeps a plain slope exact in the middle of a tile', () => {
    const src = new Float32Array(SIDE * SIDE)
    for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) src[r * SIDE + c] = 3 * (c - 1) - 2 * (r - 1)
    const out = resample(src, { scale: 0.25, dx: 0.25, dy: 0.5 })
    expect(out[1 * SIDE + 1]).toBeCloseTo(3 * 16 - 2 * 32)
    expect(out[33 * SIDE + 33]).toBeCloseTo(3 * 24 - 2 * 40)
  })
})
