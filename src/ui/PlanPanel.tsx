import { useState } from 'react'
import { CATALOG, title, type Placed } from '../plan/catalog'
import { gap, type Warning } from '../plan/checks'
import { usePlan } from '../plan/store'

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Card in the corner of the map: placing help, the selected object, or the whole plan. */
export function PlanPanel({ warnings, high, goTo }: { warnings: Map<string, Warning[]>; high: boolean; goTo: (p: Placed) => void }) {
  const { items, tool, selected, kept, pick, select, turn, remove } = usePlan()
  const [open, setOpen] = useState(false)
  const one = items.find((p) => p.id === selected)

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
  if (one) {
    const list = warnings.get(one.id) ?? []
    return (
      <section className="card" aria-label="Selected object">
        <div className="top"><h2>{title(one)}</h2><button className="x" onClick={() => select(null)} aria-label="Close">×</button></div>
        <p className="soft">{CATALOG[one.kind].note}</p>
        {list.length ? <ul className="warn">{list.map((w) => <li key={w.text}>{w.text}</li>)}</ul> : <p className="fine">No problems found here.</p>}
        <div className="row">
          <button onClick={() => goTo(one)}>Look closer</button>
          <button onClick={() => pick({ move: one.id })}>Move</button>
          <button onClick={() => turn(one.id, -15)} aria-label="Turn left">↺</button>
          <button onClick={() => turn(one.id, 15)} aria-label="Turn right">↻</button>
          <button onClick={() => remove(one.id)}>Delete</button>
        </div>
      </section>
    )
  }
  if (!items.length) return null
  const bad = items.filter((p) => warnings.get(p.id)?.length).length
  return (
    <section className={open ? 'card' : 'card small'} aria-label="Your plan">
      <button className="sum" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>Your plan: {count(items.length, 'object')}</b>
        <span className={bad ? 'bad' : ''}>{bad ? `${bad} with warnings` : 'no warnings'}</span>
      </button>
      {!kept && <p className="bad">This browser won’t store your plan, so it will be lost when you close the page.</p>}
      {open && <ul className="list">{items.map((p) => (
        <li key={p.id}><button onClick={() => { select(p.id); goTo(p) }}>{title(p)}{!!warnings.get(p.id)?.length && <span className="bad">{count(warnings.get(p.id)!.length, 'warning')}</span>}</button></li>
      ))}</ul>}
    </section>
  )
}
