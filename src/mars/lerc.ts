/** Reads the first version of Esri's LERC height tiles, for a picture without gaps. Gives rows of metres from the north west. */
export function decodeLerc(buf: ArrayBuffer) {
  const v = new DataView(buf)
  if (new TextDecoder().decode(new Uint8Array(buf, 0, 9)) !== 'CntZImage') throw new Error('Not a height tile')
  const height = v.getInt32(18, true), width = v.getInt32(22, true), scale = 2 * v.getFloat64(26, true)
  // After the header comes a mask of missing points, then the heights in small blocks.
  if (v.getFloat32(46, true) !== 1 || v.getInt32(42, true)) throw new Error('Height tile has gaps')
  let p = 50
  // A few of the service's files end too early.
  if (p + 16 + v.getInt32(p + 8, true) > buf.byteLength) throw new Error('Height tile is cut short')
  const down = v.getInt32(p, true), across = v.getInt32(p + 4, true), top = v.getFloat32(p + 12, true)
  p += 16
  const bh = Math.floor(height / down), bw = Math.floor(width / across), data = new Float32Array(width * height)
  /** A number stored in 4, 2 or 1 bytes. */
  const read = (kind: number, whole: boolean) => {
    const n = kind === 0 ? (whole ? v.getUint32(p, true) : v.getFloat32(p, true)) : kind === 1 ? (whole ? v.getUint16(p, true) : v.getInt16(p, true)) : whole ? v.getUint8(p) : v.getInt8(p)
    p += 4 >> kind
    return n
  }
  for (let y = 0; y < height; y += bh) for (let x = 0; x < width; x += bw) {
    const h = Math.min(bh, height - y), w = Math.min(bw, width - x), head = v.getUint8(p++), way = head & 63
    let low = 0, bits = 0, start = p
    if (way === 1 || way === 3) low = read(head >> 6, false)
    if (way === 1) {
      const b = v.getUint8(p++)
      bits = b & 63
      const count = read(b >> 6, true)
      start = p
      p += Math.ceil((bits * count) / 8)
    }
    // Values are packed from the top of each 4-byte word, and the last word leaves out its empty bytes.
    const size = p - start, word = (i: number) => {
      const left = size - i * 4
      if (left >= 4) return v.getUint32(start + i * 4, true)
      let n = 0
      for (let k = 0; k < left; k++) n += v.getUint8(start + i * 4 + k) * 2 ** (8 * (k + 4 - left))
      return n
    }
    let at = 0, have = 0, now = 0
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      let n = 0
      if (way === 0) n = read(0, false)
      else if (way === 3) n = low
      else if (way === 1) {
        let q = 0, need = bits
        while (need > 0) {
          if (!have) { now = word(at++); have = 32 }
          const take = Math.min(need, have)
          q = q * 2 ** take + (Math.floor(now / 2 ** (have - take)) % 2 ** take)
          have -= take; need -= take
        }
        n = Math.min(low + q * scale, top)
      }
      data[(y + r) * width + x + c] = n
    }
  }
  return { width, height, data }
}
