import { describe, expect, it } from 'vitest'
import { decodeLerc } from './lerc'

describe('height tiles from the planet service', () => {
  it('unpacks a block of 5-bit steps and a flat block', () => {
    const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 31]
    const b = new DataView(new ArrayBuffer(100))
    new TextEncoder().encode('CntZImage ').forEach((c, i) => b.setUint8(i, c))
    b.setInt32(18, 4, true); b.setInt32(22, 8, true); b.setFloat64(26, 0.5, true)
    b.setFloat32(46, 1, true)
    b.setInt32(50, 1, true); b.setInt32(54, 2, true); b.setFloat32(62, 100, true)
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
    expect([t.width, t.height]).toEqual([8, 4])
    expect([...t.data.slice(0, 8)]).toEqual([-20, -19, -18, -17, 7, 7, 7, 7])
    expect(t.data[27]).toBe(11)
  })
})
