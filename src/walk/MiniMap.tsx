import { useEffect, useRef, useState } from 'react'
import { lonLatToTile, tileBox, tileKey, type TileId } from '../mars/geo'
import type { ImageSource, Sources } from '../mars/sources'
import { CATALOG, type Placed } from '../plan/catalog'
import type { Link, Spot } from '../plan/links'
import { course, offset, shift } from '../plan/route'
import type { Route } from './find'

const SIZE = 168
/** Metres from the middle to the edge. */
const REACH = 220

/** The photos keep their light in red alone. Black means no photo there. */
async function tint(b: ImageBitmap) {
  const g = new OffscreenCanvas(256, 256).getContext('2d')!
  g.drawImage(b, 0, 0, 256, 256); b.close()
  const d = g.getImageData(0, 0, 256, 256), p = d.data
  for (let i = 0; i < p.length; i += 4) { const v = p[i]; p[i] = Math.min(255, v * 1.35); p[i + 1] = v * 0.86; p[i + 2] = v * 0.62; p[i + 3] = v < 12 ? 0 : 255 }
  g.putImageData(d, 0, 0)
  return createImageBitmap(g.canvas)
}

/** Photo tiles for the small map, kept while it is open. */
function usePhotos(src: Sources, at: Spot) {
  const kept = useRef(new Map<string, ImageBitmap | null>()), [, more] = useState(0)
  const list = (['gray', 'detail'] as const).flatMap((kind) => {
    const s: ImageSource = src[kind], z = Math.min(s.maxLevel, kind === 'gray' ? 12 : 15), ids = new Map<string, TileId>()
    for (const e of [-REACH, 0, REACH]) for (const n of [-REACH, 0, REACH]) { const p = shift(at, e, n), t = lonLatToTile(p.lon, p.lat, z); ids.set(tileKey(t), t) }
    return [...ids].map(([k, t]) => ({ key: `${kind} ${k}`, t, s }))
  })
  const all = list.map((q) => q.key).join()
  useEffect(() => {
    let gone = false
    for (const { key, t, s } of list) if (!kept.current.has(key)) {
      kept.current.set(key, null)
      s.load(t).then((b) => b && tint(b)).then((b) => { if (gone || !b) { b?.close(); kept.current.delete(key); return } kept.current.set(key, b); more((n) => n + 1) }, () => kept.current.delete(key))
    }
    return () => { gone = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all])
  useEffect(() => { const m = kept.current; return () => { m.forEach((b) => b?.close()); m.clear() } }, [])
  return list.flatMap(({ key, t }) => { const b = kept.current.get(key); return b ? [{ t, b }] : [] })
}

interface Props { src: Sources; at: Spot; heading: number; items: Placed[]; links: Link[]; route: Route | null; picking: boolean; onTap: (s: Spot) => void }

/** A small map with north up, around whoever is walking. */
export function MiniMap({ src, at, heading, items, links, route, picking, onTap }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), photos = usePhotos(src, at)
  useEffect(() => {
    const c = canvas.current!, k = Math.min(3, devicePixelRatio || 1), g = c.getContext('2d')!, m = SIZE / 2 / REACH
    c.width = c.height = SIZE * k
    g.setTransform(k, 0, 0, k, 0, 0)
    const spot = (s: Spot): [number, number] => { const [e, n] = offset(at, s); return [SIZE / 2 + e * m, SIZE / 2 - n * m] }
    g.fillStyle = '#6b4433'; g.fillRect(0, 0, SIZE, SIZE)
    // The sharp photos come last, and let the wider ones through where they end.
    for (const { t, b } of photos) {
      const box = tileBox(t), [x, y] = spot({ lon: box.west, lat: box.north }), [q, r] = spot({ lon: box.east, lat: box.south })
      g.drawImage(b, x, y, q - x, r - y)
    }
    const line = (pts: Spot[], colour: string, w: number) => { g.beginPath(); for (const s of pts) g.lineTo(...spot(s)); g.strokeStyle = colour; g.lineWidth = w; g.lineJoin = 'round'; g.stroke() }
    for (const l of links) if (l.kind === 'road') line(course(l, items), '#e8c9a8', 2.5)
    for (const p of items) {
      const f = CATALOG[p.kind].foot, [x, y] = spot(p)
      g.save(); g.translate(x, y); g.rotate((p.heading * Math.PI) / 180)
      g.fillStyle = p.kind === 'pad' ? '#c9b49f' : '#fff'; g.strokeStyle = '#1a100c'; g.lineWidth = 1
      const w = Math.max(4, (f?.w ?? 3) * m), d = Math.max(4, (f?.d ?? 3) * m)
      g.beginPath(); if (!f || f.round) g.arc(0, 0, w / 2, 0, 7); else g.rect(-w / 2, -d / 2, w, d)
      g.fill(); g.stroke(); g.restore()
    }
    if (route) { line(route.path, '#1a100c', 5); line(route.path, '#9fd0e8', 2.5); const [x, y] = spot(route.path.at(-1)!); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#9fd0e8'; g.fill(); g.strokeStyle = '#1a100c'; g.lineWidth = 2; g.stroke() }
    g.save(); g.translate(SIZE / 2, SIZE / 2); g.rotate((heading * Math.PI) / 180)
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath()
    g.fillStyle = '#f6bd5a'; g.fill(); g.strokeStyle = '#1a100c'; g.lineWidth = 2; g.stroke(); g.restore()
  })
  return (
    <div className="mini">
      <canvas
        ref={canvas} role="img" aria-label="Small map around you, north up" style={{ width: SIZE, height: SIZE }}
        onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(), k = REACH / (b.width / 2); onTap(shift(at, (e.clientX - b.left - b.width / 2) * k, (b.height / 2 - e.clientY + b.top) * k)) }}
      />
      <small aria-hidden="true">N</small>
      <span>{picking ? 'Tap to set the end' : 'Tap to jump there'}</span>
    </div>
  )
}
