import { useMemo, useRef, useState, type ReactNode } from 'react'
import { saveFile } from '../plan/files'
import { NAME_MAX, openPlan, planText, usePlan, type Plan } from '../plan/store'
import { changed, counts, summary } from '../plan/summary'
import { Icon } from './Icons'

const full = (p: Plan) => p.items.length + p.links.length > 0

/** Two plans side by side. The one being worked on comes first. */
function Compare({ mine, other }: { mine: Plan; other: Plan }) {
  const rows = useMemo(() => { const b = summary(other); return summary(mine).map((r, i) => ({ name: r.name, a: r.value, b: b[i].value })) }, [mine, other])
  const things = counts(mine, other), sliders = changed(mine, other)
  const table = (list: { name: string; a: ReactNode; b: ReactNode }[]) => list.map((r) => <tr key={r.name} className={r.a === r.b ? '' : 'differs'}><th scope="row">{r.name}</th><td>{r.a}</td><td>{r.b}</td></tr>)
  return (
    <table className="versus">
      <thead><tr><td /><th scope="col">This plan</th><th scope="col">Other plan</th></tr></thead>
      <tbody>{table([{ name: 'Name', a: mine.name || 'No name', b: other.name || 'No name' }, ...rows])}</tbody>
      {!!things.length && <tbody><tr><th colSpan={3} scope="rowgroup">What gets built</th></tr>{table(things)}</tbody>}
      <tbody><tr><th colSpan={3} scope="rowgroup">Numbers set differently</th></tr>
        {sliders.length ? table(sliders) : <tr><td colSpan={3} className="none">None. Both plans use the same numbers.</td></tr>}</tbody>
    </table>
  )
}

/** Saves the plan to a file, opens one, and compares two. */
export function PlansPanel({ onOpened, onClose }: { onOpened: (p: Plan) => void; onClose: () => void }) {
  const { name, items, links, settings, ships, other, kept, rename, open, compare, swap } = usePlan()
  const mine = useMemo((): Plan => ({ name, items, links, settings, ships }), [name, items, links, settings, ships])
  const [note, setNote] = useState<{ bad?: boolean; text: string } | null>(null), [pasted, setPasted] = useState(''), [text, setText] = useState(false)
  const file = useRef<HTMLInputElement>(null), goal = useRef<'open' | 'compare'>('open')

  const take = (source: string, fallback = '') => {
    const r = openPlan(source, fallback)
    if ('error' in r) { setNote({ bad: true, text: `${r.error} Your plan hasn’t changed.` }); return false }
    const lost = r.dropped ? ` ${r.dropped} ${r.dropped === 1 ? 'part' : 'parts'} of it couldn’t be read and ${r.dropped === 1 ? 'was' : 'were'} left out.` : ''
    if (goal.current === 'compare') { compare(r.plan); setNote({ bad: !!lost, text: `Comparing with ${r.plan.name || 'the other plan'}.${lost}` }) }
    else { const had = full(mine); open(r.plan); onOpened(r.plan); setNote({ bad: !!lost, text: `Opened ${r.plan.name || 'the plan'}.${had ? ' Undo brings back the one before.' : ''}${lost}` }) }
    return true
  }
  const choose = (what: 'open' | 'compare') => { goal.current = what; file.current!.click() }
  const save = async () => {
    setNote(null)
    const r = await saveFile(mine)
    if (r === 'cant') { setText(true); setNote({ bad: true, text: 'This page can’t save files here. Copy the plan as text below instead.' }) }
    else setNote({ text: r === 'saved' ? 'The file is on its way to your downloads.' : 'Not saved.' })
  }
  const copy = () => navigator.clipboard.writeText(planText(mine)).then(() => setNote({ text: 'Copied. Paste it into a note or a message to keep it.' }), () => setNote({ bad: true, text: 'This browser wouldn’t let the page copy.' }))

  return (
    <section className="card supply plans" aria-label="Plans">
      <div className="top"><h2>Plans</h2><button className="x" onClick={onClose} aria-label="Close plans"><Icon name="close" /></button></div>
      <label className="name" htmlFor="plan-name">Name of this plan<input id="plan-name" value={name} maxLength={NAME_MAX} placeholder="No name yet" autoComplete="off" onChange={(e) => rename(e.target.value)} /></label>
      <div className="row"><button className="main" onClick={save} disabled={!full(mine)}>Save to a file</button><button onClick={() => choose('open')}>Open a file</button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) take(f.size > 3e6 ? ' '.repeat(3e6 + 1) : await f.text(), f.name.replace(/\.json$/i, '').replace(/^mars-plan-?/, ''))
      }} />
      <p role="status" className={note?.bad ? 'bad' : 'fine'}>{note?.text}</p>
      <p className="soft">{kept ? 'This browser remembers your plan by itself. A file lets you move it to another device or send it to someone.' : 'This browser won’t remember your plan, so save it to a file before you leave.'}</p>
      <details open={text} onToggle={(e) => setText(e.currentTarget.open)}><summary>Use text instead of a file</summary>
        <div className="row"><button onClick={copy} disabled={!full(mine)}>Copy this plan as text</button></div>
        <label className="name" htmlFor="plan-text">Or paste a plan here<textarea id="plan-text" rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} /></label>
        <div className="row"><button disabled={!pasted.trim()} onClick={() => { goal.current = 'open'; if (take(pasted)) setPasted('') }}>Open it</button><button disabled={!pasted.trim()} onClick={() => { goal.current = 'compare'; if (take(pasted)) setPasted('') }}>Compare with it</button></div>
      </details>
      <section className="town">
        <h3>Compare two plans</h3>
        {other ? <>
          <Compare mine={mine} other={other} />
          <p className="soft">Highlighted rows are different. Slopes and unconnected things aren’t compared.</p>
          <div className="row"><button onClick={() => { const o = other; swap(); onOpened(o); setNote({ text: `Now working on ${o.name || 'the other plan'}.` }) }}>Work on the other plan</button><button onClick={() => compare(null)}>Stop comparing</button></div>
        </> : <>
          <p className="soft">Keep a copy of this plan, change something, then come back here to see what it did. Or compare with a plan from a file.</p>
          <div className="row"><button onClick={() => compare()} disabled={!full(mine)}>Keep a copy to compare</button><button onClick={() => choose('compare')}>Compare with a file</button></div>
        </>}
      </section>
    </section>
  )
}
