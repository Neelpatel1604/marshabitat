import { useEffect, useRef, useState } from 'react'
import { position, step, type Mission, type Stop } from '../missions/missions'
import { useMissions } from '../missions/store'
import { useExplore } from '../explore/store'
import { groundAt, linksTo } from '../explore/cite'
import type { Sources } from '../mars/sources'
import { From } from './From'
import { Icon } from './Icons'
import { Photo, PhotoViewer } from './Photo'
import { COVERS } from './pictures'

const num = (v: number, d = 0) => v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d })
const day = (d: string) => new Date(d).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const years = (m: Mission) => `${m.landed.slice(0, 4)}${m.ended ? (m.ended.slice(0, 4) === m.landed.slice(0, 4) ? '' : ` to ${m.ended.slice(0, 4)}`) : ' to today'}`

interface Props { src: Sources; online: boolean; onStop: (i: number) => void; onClose: () => void }

/** Moves the keyboard to a heading that has just appeared, without scrolling. */
export const focus = (e: HTMLElement | null) => e?.focus({ preventScroll: true })

/** One mission, or one of its stops with the pictures taken there. */
export function MissionsPanel({ src, online, onStop, onClose }: Props) {
  const { mission, trip, stop, failed, choose } = useMissions(), cover = useExplore((s) => mission && s.places?.covers[mission.id])
  if (stop !== null && trip) return <StopCard src={src} online={online} onStop={onStop} onClose={onClose} />
  if (mission) {
    const named = trip?.stops.map((s, i) => [s, i] as const).filter(([s]) => s.name) ?? []
    return (
      <section className="card missions path" aria-label={mission.name}>
        <div className="top"><button className="back" onClick={() => choose(null)} aria-label="Back"><Icon name="back" /></button><h2 tabIndex={-1} ref={focus}>{mission.name}</h2><button className="x" onClick={onClose} aria-label="Close Explore"><Icon name="close" /></button></div>
        {cover && <figure className="cover"><img src={COVERS[mission.id]} alt={cover[1]} width={480} height={360} /><figcaption>{cover[1]}. {cover[2].replace(/\.$/, '')}. <a href={cover[3]} target="_blank" rel="noreferrer">Picture at NASA</a></figcaption></figure>}
        <p>{mission.summary}</p>
        <p className="soft">{mission.other ? `${day(mission.landed)}. ` : `Landed ${day(mission.landed)} at ${position(mission.lon, mission.lat)}. `}{mission.km ? `${mission.kind === 'helicopter' ? 'Flew' : 'Drove'} ${num(mission.km, 1)} km. ` : ''}{mission.status.replace(/\.?$/, '.').replace(/^./, (c) => c.toUpperCase())}</p>
        <From refs={linksTo(mission.refs)} />
        {mission.lesson && <p className="lesson"><b>For your base:</b> {mission.lesson}</p>}
        {mission.lesson && <From refs={linksTo(mission.lessonRefs)} />}
        <Ground src={src} at={mission} />
        {failed ? <p className="bad">The stops couldn’t load. Go back and try again.</p> : !trip ? <p className="soft" role="status">Loading the stops…</p> : (
          <>
            <div className="row"><button className="main" onClick={() => onStop(named[0]?.[1] ?? 0)}>{trip.stops.length > 1 ? 'Follow the journey' : 'Look at this place'}</button></div>
            {trip.stops.length > 1 && <><h3>{num(named.length)} places{mission.stops > named.length ? `, and ${num(mission.stops - named.length)} more stops as dots on the map` : ''}</h3>
            <ol className="places-list">
              {named.map(([s, i]) => <li key={s.id}><button onClick={() => onStop(i)}><span>{s.name}</span><small>{s.sol !== null ? `Day ${num(s.sol)}` : ''}</small></button></li>)}
            </ol></>}
          </>
        )}
      </section>
    )
  }
  return null
}

/** Where the photo and heights under a place come from. */
function Ground({ src, at }: { src: Sources; at: { lon: number; lat: number } }) {
  const g = groundAt(at, src.zones, src.ctxBox)
  return <><From what="Ground photo" refs={g.photo} /><From what="Ground heights" refs={g.heights} /></>
}

function StopCard({ src, online, onStop, onClose }: Props) {
  const { mission, trip, stop, every, setEvery, goStop } = useMissions()
  const [at, setAt] = useState(0), [full, setFull] = useState(false), [copied, setCopied] = useState('')
  const opener = useRef<HTMLButtonElement>(null), title = useRef<HTMLHeadingElement>(null), [last, setLast] = useState(stop)
  // The card stays when the stop changes, so that the keyboard stays on Next.
  if (last !== stop) { setLast(stop); setAt(0); setFull(false); setCopied('') }
  useEffect(() => { const e = document.activeElement; if (e === document.body || (e instanceof HTMLButtonElement && e.disabled)) focus(title.current) }, [stop])
  const stops = trip!.stops, i = stop!, s: Stop = stops[i], p = s.pictures[at]
  const only = !every, before = step(stops, i, -1, only), after = step(stops, i, 1, only)
  const named = stops.filter((x) => x.name), place = s.name ? named.indexOf(s) + 1 : 0
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(''), 1800); return () => clearTimeout(t) }, [copied])
  const facts = [
    s.sol !== null && `Mars day ${num(s.sol)}${s.solEnd !== null && s.solEnd > s.sol ? ` to ${num(s.solEnd)}` : ''}${s.date ? `, ${day(s.date)}` : ''}`,
    s.km !== null && s.km > 0.005 && `${s.km < 1 ? `${num(s.km * 1000)} m` : `${num(s.km, 1)} km`} driven by then`,
    s.elev !== null && `${num(Math.abs(s.elev))} m ${s.elev < 0 ? 'below' : 'above'} Mars datum`,
  ].filter(Boolean)
  return (
    <section className="card missions stop" aria-label={s.name ?? 'Stop'}>
      <div className="top"><button className="back" onClick={() => goStop(null)} aria-label={`Back to ${mission!.name}`}><Icon name="back" /></button>
        <h2 tabIndex={-1} ref={title}>{s.name ?? `Stop on Mars day ${num(s.sol ?? 0)}`}<small>{mission!.name}, {place && only ? `place ${place} of ${named.length}` : `stop ${num(i + 1)} of ${num(stops.length)}`}</small></h2>
        <button className="x" onClick={onClose} aria-label="Close Explore"><Icon name="close" /></button></div>
      {p ? (
        <>
          <button className="shot" ref={opener} onClick={() => setFull(true)} aria-label={`Open picture: ${p.title ?? p.camera}`}>
            <Photo key={p.url} file={s.file} p={p} online={online} />
            <span>{p.wide ? 'Look around' : 'Open'}</span>
          </button>
          {s.pictures.length > 1 && <div className="thumbs" role="group" aria-label="Pictures from here">{s.pictures.map((q, k) => <button key={q.url} className={k === at ? 'on' : ''} aria-pressed={k === at} aria-label={`Picture ${k + 1}: ${q.title ?? q.camera}`} onClick={() => setAt(k)}><Photo file={s.file} p={q} online={online} /></button>)}</div>}
          <p className="cap">{p.title ?? p.camera}<small>{[p.sol !== null && `Day ${num(p.sol)}`, p.title && p.camera, p.credit].filter(Boolean).join(', ')}{p.note && `. ${p.note}`}</small></p>
          <From what="Picture" refs={[[p.page ?? p.url, 'see the original']]} />
        </>
      ) : <p className="soft">No picture from this stop was found.</p>}
      <div className="where"><span><b>{position(s.lon, s.lat)}</b>{facts.map((f) => <small key={f as string}>{f}</small>)}</span>
        <button onClick={() => navigator.clipboard.writeText(`${s.lat.toFixed(6)}, ${s.lon.toFixed(6)}`).then(() => setCopied('Copied'), () => setCopied('Couldn’t copy'))}>{copied || 'Copy'}</button></div>
      {s.text && s.text.split('\n').map((t) => <p key={t}>{t}</p>)}
      <p className="soft">{s.from}</p>
      <From refs={linksTo(s.refs.map((r) => trip!.refs[r]))} />
      <Ground src={src} at={s} />
      <div className="steps">
        <button disabled={before === null} onClick={() => onStop(before!)}>Previous</button>
        <button className="main" disabled={after === null} onClick={() => onStop(after!)}>Next</button>
      </div>
      {named.length < stops.length && <label className="every"><input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} />Go through every stop, not only the named places</label>}
      {full && p && <PhotoViewer stop={s} at={at} online={online} onAt={setAt} onClose={() => { setFull(false); opener.current?.focus() }} />}
    </section>
  )
}
