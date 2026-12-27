import { useState } from 'react'
import { CATALOG, title, type Placed } from '../plan/catalog'
import { gap, type Warning } from '../plan/checks'
import { endNames, LINKS, linkTitle, type Link } from '../plan/links'
import { course, lengthOf, type Profile } from '../plan/route'
import { START } from '../plan/settings'
import { tonnes } from '../plan/growth'
import { ShipPicker, YearStepper } from './GrowthPanel'
import type { Now } from './MarsView'
import { Icon } from './Icons'
import { usePlan, type Drawing } from '../plan/store'
import type { Safety } from '../plan/safety'
import { WINDOWS } from '../plan/growth'
import { rating } from '../plan/supply'

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`)
/** Things that are wrong, apart from things that are only not joined up yet. */
const wrong = (w: Warning[] | undefined) => w?.filter((x) => x.type !== 'link').length ?? 0
const loose = (w: Warning[] | undefined) => w?.filter((x) => x.type === 'link').length ?? 0

function Problems({ list, fine }: { list: Warning[]; fine: string }) {
  const bad = list.filter((w) => w.type !== 'link'), todo = list.filter((w) => w.type === 'link')
  return <>
    {bad.length ? <ul className="warn">{bad.map((w) => <li key={w.text}>{w.text}</li>)}</ul> : !todo.length && <p className="fine">{fine}</p>}
    {!!todo.length && <ul className="todo" aria-label="Still to connect">{todo.map((w) => <li key={w.text}>{w.text}</li>)}</ul>}
  </>
}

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

interface Props { warnings: Map<string, Warning[]>; high: boolean; goTo: (p: Placed) => void; goToLink: (l: Link) => void; steep: (l: Link) => Profile | null | undefined; short: number; safe: Safety; onSafety: () => void; onSupplies: () => void; now: Now; onGrowth: () => void; onExample: () => void; onPlans: () => void }

/** Card in the corner of the map: placing help, the selected object, or the whole plan. */
export function PlanPanel({ warnings, high, goTo, goToLink, steep, short, safe, onSafety, onSupplies, now, onGrowth, onExample, onPlans }: Props) {
  const { items: every, links: lines, view, settings, tool, selected, kept, pick, select, turn, remove, loadExample } = usePlan()
  const [open, setOpen] = useState(false)
  const items = every.filter((p) => !now.later.has(p.id)), links = now.links
  const one = every.find((p) => p.id === selected), line = lines.find((l) => l.id === selected)

  if (tool && 'draw' in tool) return <DrawingCard tool={tool} high={high} />
  if (tool) {
    const moving = 'move' in tool ? items.find((p) => p.id === tool.move) : null
    const kind = moving?.kind ?? ('place' in tool ? tool.place : null)
    const name = moving ? title(moving) : 'place' in tool ? CATALOG[tool.place].name : ''
    return (
      <section className="card" aria-label="Placing">
        <p role="status">{high ? 'Zoom in closer to place things.' : <>Tap the ground {moving ? 'where it should go' : 'to place it'}: <b>{name}</b></>}</p>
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
  if (one) {
    return (
      <section className="card" aria-label="Selected object">
        <div className="top"><h2>{title(one)}</h2><button className="x" onClick={() => select(null)} aria-label="Close"><Icon name="close" /></button></div>
        <p className="soft">{CATALOG[one.kind].note}</p>
        {rating(one, settings) && <p>{rating(one, settings)}</p>}
        {now.later.has(one.id) ? <p className="todo-text">Comes with the {now.later.get(one.id)} ships.</p> : now.building.has(one.id) && <p className="todo-text">Still being built when the next ships arrive.</p>}
        {one.kind !== 'pad' && one.kind !== 'starship' && <p>Mass: {tonnes(one.kind, { ...START, ...settings }).toLocaleString('en', { maximumFractionDigits: 1 })} tonnes.</p>}
        <ShipPicker p={one} label={one.kind === 'pad' ? 'Built after' : 'Comes on'} />
        <Problems list={warnings.get(one.id) ?? []} fine="No problems found here." />
        <div className="row acts">
          <button onClick={() => goTo(one)}>Look closer</button>
          <button onClick={() => pick({ move: one.id })}>Move</button>
          <button onClick={() => turn(one.id, -15)} aria-label="Turn left">↺</button>
          <button onClick={() => turn(one.id, 15)} aria-label="Turn right">↻</button>
          <button onClick={() => remove(one.id)}>Delete</button>
        </div>
      </section>
    )
  }
  if (!every.length && !lines.length) return (
    <section className="card small start" aria-label="Start a plan">
      <h2>Plan a base</h2>
      <p>Pick a building below, or start from an example that robots build before anyone arrives.</p>
      <div className="row"><button className="main" onClick={() => { loadExample(); onExample() }}>Load an example base</button><button onClick={onPlans}>Open a saved plan</button></div>
    </section>
  )
  const crew = safe.crews[0], fails = crew?.checks.filter((c) => !c.ok).length ?? 0
  const all = [...items.map((p) => p.id), ...links.map((l) => l.id)]
  const bad = all.filter((id) => wrong(warnings.get(id))).length, todo = all.filter((id) => loose(warnings.get(id))).length
  const state = (id: string) => { const w = warnings.get(id); return wrong(w) ? <span className="bad">{count(wrong(w), 'warning')}</span> : loose(w) ? <span className="todo-text">to connect</span> : null }
  return (
    <section className={open ? 'card' : 'card small'} aria-label="Your plan">
      <button className="sum" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>{view === null ? 'Your plan' : 'On Mars'}: {count(items.length, 'object')}{!!links.length && `, ${count(links.length, 'connection')}`}</b>
        <span className={bad ? 'bad' : ''}>{bad ? `${bad} with warnings` : 'no warnings'}</span>
        {!!todo && <span className="todo-text">{todo} still to connect</span>}
      </button>
      <YearStepper shown={items.length} total={every.length} />
      <div className="pair">
      <button className="sum supplies" onClick={onGrowth}><b>Growth over time</b></button>
      <button className="sum supplies" onClick={onSupplies}><b>Supply check</b><span className={short === 0 ? 'fine' : 'bad'}>{short ? `${short} short` : 'enough'}</span></button>
      </div>
      <button className="sum supplies safe" onClick={onSafety}><b>Safe to send people?</b><span className={crew && !fails ? 'fine' : 'bad'}>{crew ? fails ? `${WINDOWS[crew.window].year}: ${count(fails, 'check')} ${fails === 1 ? 'fails' : 'fail'}` : `${WINDOWS[crew.window].year}: all checks pass` : safe.earliest !== null ? `base ready for ${WINDOWS[safe.earliest].year}` : 'not yet'}</span></button>
      <button className="sum supplies save" onClick={onPlans}><b>Save, open or compare</b></button>
      {!kept && <p className="bad">This browser won’t store your plan, so it will be lost when you close the page.</p>}
      {open && <ul className="list">
        {items.map((p) => <li key={p.id}><button onClick={() => { select(p.id); goTo(p) }}>{title(p)}{state(p.id)}</button></li>)}
        {links.map((l) => <li key={l.id}><button onClick={() => { select(l.id); goToLink(l) }}>{linkTitle(l)}{state(l.id)}</button></li>)}
      </ul>}
    </section>
  )
}
