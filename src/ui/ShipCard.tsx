import { useEffect, useState } from 'react'
import { CATALOG, title, type Kind, type Placed } from '../plan/catalog'
import { cargo, MAX_CREW, MAX_PAYLOAD, MIN_PAYLOAD, payloadOf, shipName, standing, tonnes, windowNear, WINDOWS, type Ship } from '../plan/growth'
import { useHand } from '../plan/hand'
import { START } from '../plan/settings'
import { usePlan } from '../plan/store'

const short = (v: number) => v.toLocaleString('en', { maximumFractionDigits: v < 10 ? 1 : 0 })
/** The name of the Starship on the map, or of one that has no place there yet. */
export const shipTitle = (s: Ship, ships: Ship[], items: Placed[]) => {
  const p = standing(s.id, items)
  return p ? `${title(p)}, ${WINDOWS[s.window].year}` : shipName(s, ships)
}

/** Any year can be typed. It moves to the nearest date when ships can leave Earth. */
function YearPicker({ s }: { s: Ship }) {
  const { plan } = usePlan(), w = WINDOWS[s.window], [text, setText] = useState(String(w.year))
  useEffect(() => setText(String(w.year)), [w.year])
  const go = (window: number) => plan(s.id, { window })
  const done = () => { const y = Number(text); if (text.trim() && Number.isFinite(y)) { const n = windowNear(Math.round(y)); if (n !== s.window) go(n); setText(String(WINDOWS[n].year)) } else setText(String(w.year)) }
  return (
    <div className="ship-line">
      <span>Leaves Earth<small>{w.guess ? `about ${w.leaves}, estimated date` : w.leaves}</small></span>
      <button onClick={() => go(s.window - 1)} disabled={!s.window} aria-label="Earlier launch date">‹</button>
      <input type="number" inputMode="numeric" value={text} min={WINDOWS[0].year} max={WINDOWS.at(-1)!.year} aria-label="Launch year" onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done() }} />
      <button onClick={() => go(s.window + 1)} disabled={s.window === WINDOWS.length - 1} aria-label="Later launch date">›</button>
    </div>
  )
}

/** How full a ship is. */
export function LoadMeter({ s }: { s: Ship }) {
  const { items, settings } = usePlan(), all = { ...START, ...settings }, most = payloadOf(s, all), t = cargo(s.id, items, all), over = t > most + 1e-6
  return <>
    <p className={`loaded${over ? ' bad' : ''}`} role="status"><b>{short(t)} of {short(most)} tonnes</b> {over ? 'It carries too much. Raise the limit or add another ship.' : ''}</p>
    <div className={over ? 'meter over' : 'meter'} aria-hidden="true"><i style={{ width: `${Math.min(100, (t / most) * 100)}%` }} /></div>
  </>
}

/** Year, cargo and crew of one Starship. */
export function ShipControls({ s }: { s: Ship }) {
  const { items, settings, plan } = usePlan(), all = { ...START, ...settings }, most = payloadOf(s, all)
  const load = items.filter((p) => p.ship === s.id && p.kind !== 'starship')
  return (
    <div className="ship-controls">
      <YearPicker s={s} />
      <LoadMeter s={s} />
      <label className="can">It can carry<input type="range" min={MIN_PAYLOAD} max={MAX_PAYLOAD} step={5} value={most} aria-valuetext={`${most} tonnes`} onChange={(e) => plan(s.id, { payload: Number(e.target.value) })} /></label>
      <div className="ship-line">
        <span>{s.crew ? `${s.crew} ${s.crew === 1 ? 'person' : 'people'} on board` : 'No people on board'}</span>
        <button onClick={() => plan(s.id, { crew: s.crew - 1 })} disabled={!s.crew} aria-label="Fewer people">−</button>
        <button onClick={() => plan(s.id, { crew: s.crew + 1 })} disabled={s.crew >= MAX_CREW} aria-label="More people">+</button>
      </div>
      {load.length ? <details><summary>On this ship: {load.length} {load.length === 1 ? 'thing' : 'things'}</summary>
        {load.map((p) => <div key={p.id} className="load"><span>{title(p)}<small>{tonnes(p.kind, all) ? `${short(tonnes(p.kind, all))} t` : 'made there'}</small></span><ShipPicker p={p} /></div>)}
      </details> : <p className="soft">Nothing is on this ship yet.</p>}
    </div>
  )
}

/** Chooses the Starship that brings something. */
export function ShipPicker({ p, label }: { p: Placed; label?: string }) {
  const { ships, items, carry } = usePlan(), list = [...ships].sort((a, b) => a.window - b.window)
  return (
    <label className="ship-pick">{label && <span>{label}</span>}
      <select aria-label={`Ship for ${title(p)}`} value={p.ship ?? ''} onChange={(e) => carry(p.id, e.target.value)}>
        {list.map((s) => <option key={s.id} value={s.id}>{shipTitle(s, ships, items)}</option>)}
      </select>
    </label>
  )
}

/** The ground under the cursor, while something is being placed or dragged. */
export function HandSlope({ kind }: { kind: Kind }) {
  const hand = useHand((s) => s.hand), limit = CATALOG[kind].slope?.limit
  if (!hand || !limit) return null
  const g = hand.ground
  if (g === undefined) return <p className="soft">Measuring the ground…</p>
  if (g === null) return <p className="soft">We don’t have slope data here.</p>
  if (g.rough) return <p className="soft">Slope roughly {Math.round(g.slope)}°. Only a guess: heights here are {short(g.rough)} m apart.</p>
  return g.slope > limit ? <p className="bad">Slope {g.slope.toFixed(1)}°. Too steep: the limit is {limit}°.</p> : <p className="fine">Slope {g.slope.toFixed(1)}°. Flat enough.</p>
}
