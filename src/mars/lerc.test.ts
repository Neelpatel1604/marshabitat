import { describe, expect, it } from 'vitest'
import { alike, SIDE } from './heights'
import { decodeLerc } from './lerc'
import { same } from './sources'

describe('height tiles from the planet service', () => {
  it('unpacks a block of 5-bit steps and a flat block', () => {
    const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 31]
    const b = new DataView(new ArrayBuffer(100))
    new TextEncoder().encode('CntZImage ').forEach((c, i) => b.setUint8(i, c))
    b.setInt32(18, 4, true); b.setInt32(22, 8, true); b.setFloat64(26, 0.5, true)
    b.setFloat32(46, 1, true)
    b.setInt32(50, 1, true); b.setInt32(54, 2, true); b.setInt32(58, 17, true); b.setFloat32(62, 100, true)
    // First block: 16 values of 5 bits after a 2-byte offset of -20, so 80 bits in 10 bytes.
    let p = 66
    b.setUint8(p++, 1 | (1 << 6)); b.setInt16(p, -20, true); p += 2
    b.setUint8(p++, 5 | (2 << 6)); b.setUint8(p++, 16)
    const bits = steps.map((n) => n.toString(2).padStart(5, '0')).join('').padEnd(96, '0')
    const bytes = [0, 1, 2].flatMap((w) => { const s = bits.slice(w * 32, w * 32 + 32); return [3, 2, 1, 0].map((k) => parseInt(s.slice(k * 8, k * 8 + 8), 2)) })
    // The last word keeps only the 2 bytes that hold data, which are its high ones.
    for (const q of [...bytes.slice(0, 8), ...bytes.slice(10)]) b.setUint8(p++, q)
    // Second block: one height for all.
    b.setUint8(p++, 3 | (2 << 6)); b.setInt8(p++, 7)
    const t = decodeLerc(b.buffer)
    expect(() => decodeLerc(b.buffer.slice(0, 80))).toThrow('cut short')
    expect([t.width, t.height]).toEqual([8, 4])
    expect([...t.data.slice(0, 8)]).toEqual([-20, -19, -18, -17, 7, 7, 7, 7])
    expect(t.data[27]).toBe(11)
  })
})

describe('checks on tiles from outside', () => {
  const hill = Float32Array.from({ length: SIDE * SIDE }, (_, i) => 800 * Math.sin((i % SIDE) / 12) * Math.cos(Math.floor(i / SIDE) / 15))
  it('accepts finer heights of the same ground, and nothing else', () => {
    expect(alike(hill.map((h, i) => h + 40 * Math.sin(i)), hill)).toBe(true)
    expect(alike(hill.map((h) => h + 900), hill)).toBe(false)
    expect(alike(new Float32Array(SIDE * SIDE), hill)).toBe(false)
  })
  const photo = (f: (x: number, y: number) => number) => Uint8ClampedArray.from({ length: 48 * 48 * 4 }, (_, i) => f((i >> 2) % 48, Math.floor(i / 192)))
  it('tells a photo of another place from a paler copy', () => {
    const a = photo((x, y) => 130 + 50 * Math.sin(x / 3) * Math.cos(y / 4))
    expect(same(a, photo((x, y) => 130 + 20 * Math.sin(x / 3) * Math.cos(y / 4)))).toBe(true)
    expect(same(a, photo((x, y) => 130 + 50 * Math.sin(y / 2) * Math.cos(x / 9)))).toBe(false)
    expect(same(a, photo(() => 0))).toBe(false)
  })
})
