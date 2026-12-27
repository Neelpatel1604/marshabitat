import { useState } from 'react'
import { CATALOG, title, type Placed } from '../plan/catalog'
import { gap, type Warning } from '../plan/checks'
import { endNames, LINKS, linkTitle, type Link } from '../plan/links'
import { course, lengthOf, type Profile } from '../plan/route'
import { START } from '../plan/settings'
import { cargo, loadingShip, payloadOf, tonnes, type Stage } from '../plan/growth'
import { useHand } from '../plan/hand'
import { Story } from './Story'
import type { Place } from '../plan/story'
import { HandSlope, LoadMeter, ShipControls, ShipPicker } from './ShipCard'
import type { Now } from './MarsView'
import { Icon } from './Icons'
import { usePlan, type Drawing } from '../plan/store'
import type { Safety } from '../plan/safety'
import { WINDOWS } from '../plan/growth'
import { rating } from '../plan/supply'

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`)
/** Things that are wrong, apart from things that are only not joined up yet. */
const isWrong = (x: Warning) => x.type !== 'link' && x.type !== 'unknown'
const wrong = (w: Warning[] | undefined) => w?.filter(isWrong).length ?? 0
const loose = (w: Warning[] | undefined) => w?.filter((x) => x.type === 'link').length ?? 0

function Problems({ list, fine }: { list: Warning[]; fine: string }) {
  const bad = list.filter(isWrong), todo = list.filter((w) => w.type === 'link'), info = list.filter((w) => w.type === 'unknown')
  return <>
    {bad.length ? <ul className="warn">{bad.map((w) => <li key={w.text}>{w.text}</li>)}</ul> : !todo.length && !info.length && <p className="fine">{fine}</p>}
    {info.map((w) => <p key={w.text} className="soft">{w.text}</p>)}
    {!!todo.length && <ul className="todo" aria-label="Still to connect">{todo.map((w) => <li key={w.text}>{w.text}</li>)}</ul>}
  </>
}

/** Brings the details into sight when they open below the end of the card. */
const toDetails = (e: HTMLElement | null) => { const card = e?.closest('.card'); if (e && card) card.scrollTop += e.getBoundingClientRect().top - card.getBoundingClientRect().top - 8 }

/** Help while drawing a road, cable or pipe. */
function DrawingCard({ tool, high }: { tool: Drawing; high: boolean }) {
  const { items, note, pick, undo, finish } = usePlan()
  const info = LINKS[tool.draw], road = tool.draw === 'road', from = items.find((p) => p.id === tool.from)
  const started = !!from || tool.pts.length > 0, long = lengthOf(course({ kind: tool.draw, from: tool.from, to: null, pts: tool.pts }, items))
  const enough = road && tool.pts.length + (from ? 1 : 0) > 1
  return (
    <section className="card" aria-label="Drawing">
      <div className="top"><h2>{info.name}</h2>{long > 0 && <b>{metres(long)}</b>}</div>
      <p role="status">{high ? 'Zoom in closer to draw.'
        : !started ? road ? 'Tap the ground or a building where the road starts.' : 'Tap the building where it starts.'
          : <>{from && <>From <b>{title(from)}</b>. </>}Tap the ground to add a bend{road ? ', and a building or Done to finish.' : ', or a building to finish.'}</>}</p>
      {note && <p className="bad" role="alert">{note}</p>}
      <div className="row">
        {enough && <button className="main" onClick={finish}>Done</button>}
        {started && <button onClick={undo}>Undo last tap</button>}
        <button onClick={() => pick(null)}>Cancel</button>
      </div>
    </section>
  )
}

interface Props { stages: Stage[]; /** Opens a group of things to build. */ onBuild: (group: string) => void; /** Shows step by step how the base gets built. */ onPlay: () => void; warnings: Map<string, Warning[]>; high: boolean; goTo: (p: Placed) => void; goToLink: (l: Link) => void; steep: (l: Link) => Profile | null | undefined; short: number; safe: Safety; onSafety: () => void; onSupplies: () => void; now: Now; onGrowth: () => void; onExample: () => void; onPlans: () => void; /** Puts a new Starship on the map. */ onLand: () => void; /** Whether the card is folded away, to free the map. */ folded: boolean; onFold: (folded: boolean) => void }

/** Card in the corner of the map: placing help, the selected object, or the whole plan. */
export function PlanPanel({ stages, onBuild, onPlay, warnings, high, goTo, goToLink, steep, short, safe, onSafety, onSupplies, now, onGrowth, onExample, onPlans, onLand, folded, onFold }: Props) {
  const { items: every, links: lines, ships, view, settings, tool, selected, kept, note, loading, pick, select, turn, remove, loadExample, loadOn, look } = usePlan()
  const held = useHand((s) => (s.hand?.id ? s.hand.id : null))
  const [open, setOpen] = useState(false)
  const items = every.filter((p) => !now.later.has(p.id)), links = now.links
  const one = every.find((p) => p.id === selected), line = lines.find((l) => l.id === selected)

  const carried = !tool && held ? every.find((p) => p.id === held) : null
  if (carried) return (
    <section className="card" aria-label="Moving"><p role="status">Moving <b>{title(carried)}</b>. Let go to put it down.</p><HandSlope kind={carried.kind} /></section>
  )
  if (tool && 'draw' in tool) return <DrawingCard tool={tool} high={high} />
  if (tool) {
    const moving = 'move' in tool ? items.find((p) => p.id === tool.move) : null
    const kind = moving?.kind ?? ('place' in tool ? tool.place : null)
    const name = moving ? title(moving) : 'place' in tool ? CATALOG[tool.place].name : ''
    return (
      <section className="card" aria-label="Placing">
        <p role="status">{high ? kind === 'starship' && !moving ? 'Tap a place on Mars to fly there. Then tap again to land.' : 'Zoom in closer to place things.' : kind === 'starship' && !moving ? 'Tap the ground where it should land.' : <>Tap the ground {moving ? 'where it should go' : 'to place it'}: <b>{name}</b></>}</p>
        {note && <p className="bad" role="alert">{note}</p>}
        {!high && kind && <HandSlope kind={kind} />}
        {!high && kind && items.some((p) => p.id !== moving?.id && gap(kind, p.kind)) && <p className="soft">Blue circles are 1 km around things that need space from it.</p>}
        <div className="row"><button onClick={() => pick(null)}>Cancel</button></div>
      </section>
    )
  }
  if (line) {
    const info = LINKS[line.kind], ends = endNames(line, every), s = steep(line)
    return (
      <section className="card" aria-label="Selected line">
        <div className="top"><h2>{linkTitle(line)}</h2><button className="x" onClick={() => select(null)} aria-label="Close"><Icon name="close" /></button></div>
        <p><b>{metres(lengthOf(course(line, every)))}</b>{ends.length === 2 ? `, ${ends.join(' to ')}` : ends.length ? `, from ${ends[0]}` : ''}
          {s && <><br />Climbs up to {s.climb.toFixed(1)}°, leans up to {s.tilt.toFixed(1)}°</>}</p>
        <p className="soft">{info.note}</p>
        <Problems list={warnings.get(line.id) ?? []} fine="No problems found here." />
        <div className="row acts"><button onClick={() => goToLink(line)}>See all of it</button><button onClick={() => remove(line.id)}>Delete</button></div>
      </section>
    )
  }
  const ship = one && ships.find((s) => s.id === one.ship), next = loadingShip(loading, 0, every, ships, { ...START, ...settings })?.id
  if (one) {
    return (
      <section className="card" aria-label="Selected object">
        <div className="top"><h2>{title(one)}</h2><button className="x" onClick={() => select(null)} aria-label="Close"><Icon name="close" /></button></div>
        {one.kind !== 'starship' && <p className="soft">{CATALOG[one.kind].note}</p>}
        {rating(one, settings) && <p>{rating(one, settings)}</p>}
        {now.later.has(one.id) ? <p className="todo-text">Comes with the {now.later.get(one.id)} ships.</p> : now.building.has(one.id) && <p className="todo-text">Still being built when the next ships arrive.</p>}
        {one.kind !== 'pad' && one.kind !== 'starship' && <p>Mass: {tonnes(one.kind, { ...START, ...settings }).toLocaleString('en', { maximumFractionDigits: 1 })} tonnes.</p>}
        {one.kind !== 'starship' ? <>
          <ShipPicker p={one} label={one.kind === 'pad' ? 'Built after' : 'Comes on'} />
          {ship && one.kind !== 'pad' && <LoadMeter s={ship} />}
        </> : ship && <ShipControls s={ship} />}
        <Problems list={warnings.get(one.id) ?? []} fine="No problems found here." />
        <div className="row acts">
          {one.kind === 'starship' && ship && next !== ship.id && <button onClick={() => loadOn(ship.id)}>Load this ship next</button>}
          {(one.kind === 'starship' || (ship && one.kind !== 'pad' && cargo(ship.id, every, { ...START, ...settings }) > payloadOf(ship, { ...START, ...settings }) + 1e-6)) && <button onClick={onLand}>Add another ship</button>}
          <button onClick={() => goTo(one)}>Look closer</button>
          <button onClick={() => pick({ move: one.id })}>Move</button>
          <button onClick={() => turn(one.id, -15)} aria-label="Turn left">↺</button>
          <button onClick={() => turn(one.id, 15)} aria-label="Turn right">↻</button>
          <button onClick={() => remove(one.id)}>Delete</button>
        </div>
      </section>
    )
  }
  const empty = !every.length && !lines.length
  if (folded) return (
    <button className="pill" onClick={() => onFold(false)} aria-expanded={false}><Icon name="up" />{empty ? 'Plan a base' : 'Your plan'}{!empty && <small>{view === null ? count(items.length, 'object') : `in ${WINDOWS[view].year}`}</small>}</button>
  )
  const fold = <button className="x" onClick={() => onFold(true)} aria-label="Hide this card"><Icon name="down" /></button>
  if (empty) return (
    <section className="card small start" aria-label="Start a plan">
      <div className="top"><h2>Plan a base</h2>{fold}</div>
      <p>Land a Starship first. It brings your cargo. Or start from an example.</p>
      <div className="row"><button className="main" onClick={onLand}>Land a Starship</button><button onClick={() => { loadExample(); onExample() }}>Load an example base</button><button onClick={onPlans}>My bases</button></div>
    </section>
  )
  const crew = safe.crews[0], fails = crew?.checks.filter((c) => !c.ok).length ?? 0
  const all = [...items.map((p) => p.id), ...links.map((l) => l.id)]
  const bad = all.filter((id) => wrong(warnings.get(id))).length, todo = all.filter((id) => loose(warnings.get(id))).length
  const state = (id: string) => { const w = warnings.get(id); return wrong(w) ? <span className="bad">{count(wrong(w), 'problem')}</span> : loose(w) ? <span className="todo-text">to connect</span> : null }
  const fix = (to: Place) => {
    if ('land' in to) onLand()
    else if ('build' in to) onBuild(to.build)
    else if ('open' in to) { if (to.window !== undefined) look(to.window); ({ safety: onSafety, supply: onSupplies, growth: onGrowth })[to.open]() }
    else {
      const p = every.find((o) => o.id === to.select), l = lines.find((o) => o.id === to.select)
      // Something that comes later can't be seen in an earlier year.
      look(null); select(to.select)
      if (p) goTo(p); else if (l) goToLink(l)
    }
  }
  return (
    <section className={open ? 'card told' : 'card small told'} aria-label="Your plan">
      <Story stages={stages} safe={safe} warnings={warnings} fold={fold} onFix={fix} onPlay={onPlay} />
      {!kept && <p className="bad">This browser won’t store your plan, so it will be lost when you close the page.</p>}
      {open && <>
        <i className="story-end" ref={toDetails} />
        <button className="sum supplies story-row" onClick={onGrowth}><b>Ships and cargo</b><span className="soft">year by year</span></button>
        <button className="sum supplies story-row" onClick={onSupplies}><b>Supply check</b><span className={short === 0 ? 'fine' : 'bad'}>{short ? `${short} short` : 'enough'}</span></button>
        <button className="sum supplies safe story-row" onClick={onSafety}><b>Safe to send people?</b><span className={crew && !fails ? 'fine' : 'bad'}>{crew ? fails ? `${WINDOWS[crew.window].year}: ${count(fails, 'check')} ${fails === 1 ? 'fails' : 'fail'}` : `${WINDOWS[crew.window].year}: all checks pass` : safe.earliest !== null ? `base ready for ${WINDOWS[safe.earliest].year}` : 'not yet'}</span></button>
        <p><b>{view === null ? 'On the map' : `There in ${WINDOWS[view].year}`}: {count(items.length, 'object')}{!!links.length && `, ${count(links.length, 'connection')}`}</b><br />
          <span className={bad ? 'bad' : ''}>Placement: {bad ? `${bad} with problems` : 'no problems'}</span>{!!todo && <span className="todo-text">, {todo} still to connect</span>}</p>
        <ul className="list">
          {items.map((p) => <li key={p.id}><button onClick={() => { select(p.id); goTo(p) }}>{title(p)}{state(p.id)}</button></li>)}
          {links.map((l) => <li key={l.id}><button onClick={() => { select(l.id); goToLink(l) }}>{linkTitle(l)}{state(l.id)}</button></li>)}
        </ul>
      </>}
      <div className="story-more"><button onClick={onPlans}>My bases</button><button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fewer details' : 'More details'}</button></div>
    </section>
  )
}
