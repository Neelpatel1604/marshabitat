import { useEffect, useRef, useState } from 'react'
import { compass, lookingAt, pictureUrl, type Picture, type Stop } from '../missions/missions'
import { Icon } from './Icons'

// Archive formats can't be shown by a browser, and mars.nasa.gov limits how often it may be asked: those stay links.
const shows = /^https:\/\/(?!mars\.nasa\.gov\/).*\.(jpe?g|png|webp)$/i

/** Loads a picture that comes with the app, or the one at NASA where the app may go online. */
export function usePhoto(file: string | null, p: Picture | undefined, online: boolean) {
  const [url, setUrl] = useState<string | null>(null), [failed, setFailed] = useState(false)
  useEffect(() => {
    let on = true
    setUrl(null); setFailed(false)
    if (!p) return
    if (file && p.at !== null) pictureUrl(file, p.at).then((u) => { if (on) setUrl(u) }, () => { if (on) setFailed(true) })
    else if (online && shows.test(p.url)) setUrl(p.url)
    else setFailed(true)
    return () => { on = false }
  }, [file, p, online])
  return { url, failed, fail: () => setFailed(true) }
}

export const caption = (p: Picture) => p.title ?? p.camera

export function Photo({ file, p, online, className }: { file: string | null; p: Picture; online: boolean; className?: string }) {
  const { url, failed, fail } = usePhoto(file, p, online)
  if (failed) return <span className={`photo none ${className ?? ''}`}>This one is only at NASA. Open it with the link below.</span>
  return url ? <img className={`photo ${className ?? ''}`} src={url} alt={caption(p)} onError={fail} draggable={false} /> : <span className={`photo ${className ?? ''}`} aria-busy="true" />
}

/** A picture over the whole window. Wide ones are dragged sideways to look around. */
export function PhotoViewer({ stop, at, online, onAt, onClose }: { stop: Stop; at: number; online: boolean; onAt: (i: number) => void; onClose: () => void }) {
  const p = stop.pictures[at], { url, failed, fail } = usePhoto(stop.file, p, online)
  const box = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; left: number } | null>(null)
  const [turn, setTurn] = useState(0.5)
  const wide = !!p.wide && p.w / p.h > 1.9
  const read = () => { const b = box.current; if (b) setTurn((b.scrollLeft + b.clientWidth / 2) / Math.max(1, b.scrollWidth)) }
  const many = stop.pictures.length > 1, go = (by: number) => onAt((at + by + stop.pictures.length) % stop.pictures.length)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.stopPropagation(); e.preventDefault()
        const by = e.key === 'ArrowLeft' ? -1 : 1
        if (wide) box.current?.scrollBy({ left: by * 240, behavior: 'smooth' }); else if (many) go(by)
      }
    }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  })
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={caption(p)}>
      <div className={wide ? 'pan' : 'whole'} ref={box} onScroll={read}
        onPointerDown={(e) => { if (wide && e.pointerType === 'mouse') { grab.current = { x: e.clientX, left: box.current!.scrollLeft }; e.currentTarget.setPointerCapture(e.pointerId) } }}
        onPointerMove={(e) => { if (grab.current) box.current!.scrollLeft = grab.current.left - (e.clientX - grab.current.x) }}
        onPointerUp={() => { grab.current = null }} onPointerCancel={() => { grab.current = null }}>
        {failed ? <p className="bad">This picture couldn’t load here. Use the link below to open it at NASA.</p>
          : url && <img key={url} src={url} alt={p.caption ?? caption(p)} draggable={false} onError={fail} onLoad={() => { const b = box.current; if (b && wide) { b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2; read() } }} />}
      </div>
      {wide && <p className="facing" aria-live="off">{p.az ? `Looking ${compass(lookingAt(p.az, turn))}` : 'Drag sideways to look around'}</p>}
      <button className="x" onClick={onClose} aria-label="Close picture" autoFocus><Icon name="close" /></button>
      <div className="under">
        <h2>{caption(p)}</h2>
        {p.caption && <p>{p.caption}</p>}
        <p className="soft">{[stop.name, p.sol !== null && `Mars day ${p.sol.toLocaleString('en')}`, p.date, p.title && p.camera, p.credit].filter(Boolean).join(' · ')}</p>
        <div className="row">
          {many && <><button onClick={() => go(-1)}>Previous picture</button><button onClick={() => go(1)}>Next picture</button></>}
          <a href={p.page ?? p.url} target="_blank" rel="noreferrer">Full size at NASA</a>
        </div>
      </div>
    </div>
  )
}
