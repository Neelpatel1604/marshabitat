import { useState } from 'react'
import { fleet, standing, town, WINDOWS, type Ship, type Stage } from '../plan/growth'
import { START } from '../plan/settings'
import type { Safety } from '../plan/safety'
import { usePlan } from '../plan/store'
import { Icon } from './Icons'
import { ShipControls, shipTitle } from './ShipCard'

const whole = (v: number) => Math.round(v).toLocaleString('en')
const short = (v: number) => v.toLocaleString('en', { maximumFractionDigits: v < 10 ? 1 : 0 })
const many = (n: number, one: string, more = `${one}s`) => `${whole(n)} ${n === 1 ? one : more}`
const TOWNS = [50, 100, 1000, 10000]

/** The launch years that have ships, so that nobody steps through centuries of empty ones. */
const used = (ships: Ship[], view: number | null) => [...new Set([...ships.map((s) => s.window), ...(view === null ? [] : [view])])].sort((a, b) => a - b)

/** Steps through the launch years that have ships. */
export function YearStepper({ shown, total }: { shown: number; total: number }) {
  const { view, ships, look } = usePlan(), list = used(ships, view), at = view === null ? -1 : list.indexOf(view)
  return (
    <div className="stepper" role="group" aria-label="Year shown on the map">
      <button onClick={() => look(at > 0 ? list[at - 1] : null)} disabled={view === null} aria-label="Earlier">‹</button>
      <span aria-live="polite"><b>{view === null ? 'Whole plan' : `${WINDOWS[view].year} ships`}</b>{view !== null && <small>{shown} of {total} objects are there</small>}</span>
      <button onClick={() => look(list[at + 1])} disabled={at === list.length - 1} aria-label="Later">›</button>
    </div>
  )
}

function Town({ lat }: { lat: number }) {
  const [n, setN] = useState(1000), { settings } = usePlan(), t = town(n, lat, { ...START, ...settings })
  return (
    <section className="town">
      <h3>Towards a city</h3>
      <div className="chips" role="group" aria-label="Number of people">{TOWNS.map((v) => <button key={v} className={v === n ? 'on' : ''} aria-pressed={v === n} onClick={() => setN(v)}>{whole(v)}</button>)}</div>
      <table>
        <thead><tr><th scope="col">For {whole(n)} people</th><th scope="col">Grow all food</th><th scope="col">Ship all food</th></tr></thead>
        <tbody>
          <tr><th scope="row">Habitats</th><td>{whole(t.habitats)}</td><td>{whole(t.habitats)}</td></tr>
          <tr><th scope="row">Greenhouses</th><td>{whole(t.greenhouses)}</td><td>0</td></tr>
          <tr><th scope="row">Reactors</th><td>{whole(t.reactors)}</td><td>{whole(t.shipped.reactors)}</td></tr>
          <tr><th scope="row">Cargo ships, once</th><td>{whole(t.ships)}</td><td>{whole(t.shipped.ships)}</td></tr>
          <tr><th scope="row">Food ships, every window</th><td>0</td><td>{whole(t.shipped.each)}</td></tr>
        </tbody>
      </table>
      <p className="soft">Growing it all also takes about {many(t.robots, 'robot')} to tend the crops. Most of the power goes to grow lights in midwinter. This leaves out spare parts, fuel to fly home, and anything built from Mars materials.</p>
    </section>
  )
}

function Work({ s }: { s: Stage }) {
  if (!s.days && !s.late.length) return <p className="soft">There is nothing to build in this window.</p>
  const robots = s.late.filter((l) => l.why === 'robots'), diggers = s.late.filter((l) => l.why === 'diggers')
  const names = (l: Stage['late']) => `${l.slice(0, 5).map((x) => x.name).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}`
  if (!s.late.length) return <p className="fine">All building work is done about {many(Math.max(1, Math.ceil(s.days)), 'day')} after landing.</p>
  return (
    <ul className="warn">
      {!!robots.length && <li>{s.hours ? 'Too little time to unload and set up' : 'Nobody is there to unload and set up'}: {names(robots)}. Add robot teams.</li>}
      {!!diggers.length && <li>{s.dig ? 'Too little time to move the soil for' : 'There is no digger to move the soil for'}: {names(diggers)}. Add diggers.</li>}
    </ul>
  )
}

/** What lands in one window, who can live there, and how far the building gets. */
function Window({ s, safe, onSafety, onLand }: { s: Stage; safe: Safety; onSafety: () => void; onLand: (ship?: string) => void }) {
  const { items, ships, loadOn } = usePlan()
  const here = fleet(ships, s.window), bad = safe.crews.find((c) => c.window === s.window)?.checks.filter((c) => !c.ok) ?? []
  return <>
    <p>Leaves Earth around {WINDOWS[s.window].leaves}{WINDOWS[s.window].guess ? ', an estimated date' : ''}. Landing is 6 to 13 months later.</p>
    {!!s.missing?.length || bad.length ? s.missing && (s.missing.length
      ? <div className="bad-box" role="status"><b>Not safe for {many(s.landing, 'person', 'people')} to land.</b> These are not ready before they arrive:
        <ul>{s.missing.map((l) => <li key={l.name}><b>{l.name}.</b> {l.text} {l.fix}</li>)}</ul>
        <p>Everything except food has to come on an earlier ship.</p></div>
      : <div className="bad-box" role="status"><b>{bad.length === 1 ? '1 safety check fails' : `${bad.length} safety checks fail`} for these people.</b> {bad.map((c) => c.name).join(', ')}.</div>)
      : s.missing && <p className="fine" role="status">All six safety checks pass for {many(s.landing, 'new person', 'new people')}.</p>}
    {s.missing && <div className="row"><button onClick={onSafety}>Open the safety check</button></div>}
    <Work s={s} />
    {s.refill > 0.05 && <p>Also bring {short(s.refill)} tonnes of food, to replace what was eaten. {s.extra ? `That needs ${many(s.extra, 'more ship')}.` : 'There is room for it.'}</p>}
    <ul className="ships">
      {here.map((o) => (
        <li key={o.id}>
          <h3>{shipTitle(o, ships, items)}</h3>
          {!standing(o.id, items) && <div className="unplaced"><span>Not on the map yet</span><button onClick={() => onLand(o.id)}>Place it</button></div>}
          <ShipControls s={o} />
        </li>
      ))}
    </ul>
    {!here.length && <p className="soft">No ships leave in this year any more.</p>}
    <div className="row"><button onClick={() => { if (here[0]) loadOn(here[0].id); onLand() }}>Add another ship</button></div>
  </>
}

/** The plan, one launch window at a time. */
export function GrowthPanel({ stages, lat, safe, onSafety, onLand, onClose }: { stages: Stage[]; lat: number; safe: Safety; onSafety: () => void; /** Puts a new Starship on the map, or one that has no place there yet. */ onLand: (ship?: string) => void; onClose: () => void }) {
  const { view, look, ships } = usePlan(), s = view === null ? null : stages[view]
  return (
    <section className="card supply growth" aria-label="Growth over time">
      <div className="top"><h2>Growth over time</h2><button className="x" onClick={onClose} aria-label="Close growth"><Icon name="close" /></button></div>
      <div className="chips years" role="group" aria-label="Launch window">
        <button className={view === null ? 'on' : ''} aria-pressed={view === null} onClick={() => look(null)}>Whole plan</button>
        {used(ships, view).map((i) => <button key={i} className={view === i ? 'on' : ''} aria-pressed={view === i} onClick={() => look(i)}>{WINDOWS[i].year}</button>)}
      </div>
      {s ? <Window s={s} safe={safe} onSafety={onSafety} onLand={onLand} /> : <>
        <p className="soft">Ships can leave for Mars about every 26 months, and as many as you like can go at once. Choose a year to see what its ships bring. To change a year, open its ship.</p>
        <ul className="windows">
          {stages.filter((x) => x.ships).map((x, i, all) => {
            const gap = stages.slice(x.window + 1, all[i + 1]?.window ?? stages.length), food = Math.max(0, ...gap.map((g) => g.refill))
            const bad = safe.crews.find((c) => c.window === x.window)?.checks.filter((c) => !c.ok).length ?? 0
            return <li key={x.window}><button onClick={() => look(x.window)}>
              <b>{WINDOWS[x.window].year}</b>
              <span>{many(x.ships + x.extra, 'ship')}, {short(x.cargo + x.refill)} t{x.landing ? `, ${many(x.landing, 'person', 'people')}` : ''}</span>
              {x.missing?.length ? <span className="bad">not safe to land</span> : x.heavy ? <span className="bad">ship too heavy</span> : x.late.length ? <span className="bad">{x.late.length} not finished</span> : bad ? <span className="bad">{many(bad, 'check')} {bad === 1 ? 'fails' : 'fail'}</span> : <span className="fine">ready</span>}
            </button>{food > 0.05 && <p className="soft">{gap.length === 1 ? 'The next launch date has' : `The next ${gap.length} launch dates have`} no ship, but the people there need up to {short(food)} tonnes of food from Earth each time.</p>}</li>
          })}
        </ul>
        <Town lat={lat} />
      </>}
    </section>
  )
}
