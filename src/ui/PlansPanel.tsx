import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { browserLink, dateOf, full, onlineLink, stateOf, useBases, type Base } from '../plan/bases'
import { saveFile } from '../plan/files'
import { NAME_MAX, openPlan, planText, usePlan, type Plan } from '../plan/store'
import { changed, counts, summary } from '../plan/summary'
import { Icon } from './Icons'
import './bases.css'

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

/** Opens the base in the page's address, at the start and whenever the address changes. The link is then taken out of the address, so that a reload doesn't open it again. */
export function useBaseLinks(ready: boolean, onLink: (p: Plan | null) => void) {
  const then = useRef(onLink)
  useEffect(() => { then.current = onLink })
  useEffect(() => {
    if (!ready) return
    const read = () => {
      const { hash } = location
      if (!/^#(my|base)=/.test(hash)) return
      history.replaceState(history.state, '', location.pathname + location.search)
      useBases.getState().follow(hash).then((p) => then.current(p))
    }
    read()
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [ready])
}

/** Asks once, in the page. */
function Sure({ base, busy, onYes, onNo }: { base?: Base; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="sure" role="group" aria-label="Delete this base?">
      <p><b>Delete {base ? base.name : 'this base'}?</b>{base?.online ? ' Its online link stops working for everyone, and that part can’t be undone.' : ''}</p>
      <div className="row"><button className="main" disabled={busy} onClick={onYes}>Yes, delete</button><button autoFocus onClick={onNo}>Keep it</button></div>
    </div>
  )
}

/** The bases someone has saved, and saving, opening, comparing and deleting them. */
export function PlansPanel({ onOpened, onClose }: { onOpened: (p: Plan) => void; onClose: () => void }) {
  const { name, items, links, settings, ships, other, kept, base, rename, compare } = usePlan()
  const mine = useMemo((): Plan => ({ name, items, links, settings, ships }), [name, items, links, settings, ships])
  const bases = useBases(), { list, note, busy, say } = bases
  const [pasted, setPasted] = useState(''), [text, setText] = useState(false), [files, setFiles] = useState(false)
  const [saving, setSaving] = useState(false), [asking, setAsking] = useState<string | null>(null), [naming, setNaming] = useState<{ id: string; name: string } | null>(null)
  /** Which of the two links to show. */
  const [where, setWhere] = useState<'browser' | 'online' | null>(null)
  const file = useRef<HTMLInputElement>(null), goal = useRef<'open' | 'compare'>('open')
  const saved = list.find((b) => b.id === base), state = useMemo(() => stateOf(list, base, mine), [list, base, mine]), some = full(mine)
  const online = !!saved?.online && where !== 'browser', link = saved && (online ? onlineLink(saved) : browserLink(saved))
  // A message from an earlier visit is old news.
  useEffect(() => () => say(null), [say])
  useEffect(() => { setSaving(false); setWhere(null); setAsking(null) }, [base])

  const show = (p: Plan | null) => { if (p) onOpened(p); return !!p }
  const take = (source: string, fallback = '') => {
    if (goal.current === 'open') return show(bases.openText(source, fallback))
    const r = openPlan(source, fallback)
    if ('error' in r) { say({ bad: true, text: `${r.error} Your base hasn’t changed.` }); return false }
    compare(r.plan)
    say({ bad: !!r.dropped, text: `Comparing with ${r.plan.name || 'the other plan'}.${r.dropped ? ` ${r.dropped} ${r.dropped === 1 ? 'part' : 'parts'} of it couldn’t be read and ${r.dropped === 1 ? 'was' : 'were'} left out.` : ''}` })
    return true
  }
  const choose = (what: 'open' | 'compare') => { goal.current = what; file.current!.click() }
  const toFile = async () => {
    const r = await saveFile(mine)
    if (r === 'cant') { setText(true); say({ bad: true, text: 'This page can’t save files here. Copy the base as text below instead.' }) }
    else say({ text: r === 'saved' ? 'The file is on its way to your downloads.' : 'Not saved.' })
  }
  const copy = (what: string, done: string) => {
    const no = () => say({ bad: true, text: 'This browser wouldn’t let the page copy. Select the text and copy it yourself.' })
    if (navigator.clipboard) navigator.clipboard.writeText(what).then(() => say({ text: done }), no); else no()
  }
  const remove = (id: string) => bases.remove(id).then(() => setAsking(null))

  return (
    <section className="card supply plans bases" aria-label="My bases">
      <div className="top"><h2>My bases</h2><button className="x" onClick={onClose} aria-label="Close my bases"><Icon name="close" /></button></div>
      <label className="name" htmlFor="plan-name">Name of this base<input id="plan-name" value={name} maxLength={NAME_MAX} placeholder="No name yet" autoComplete="off" onChange={(e) => rename(e.target.value)} /></label>
      <p className={`state ${some ? state : ''}`}>{!some && state === 'new' ? 'Nothing built yet.' : state === 'new' ? 'Not saved yet.' : state === 'changed' ? 'You have unsaved changes.' : saved!.online ? 'Saved in this browser, and online.' : 'Saved in this browser.'}</p>
      {!kept && <p className="bad">This browser won’t remember your base, so save it to a file before you leave.</p>}
      {asking === 'this' ? <Sure base={saved} busy={busy} onYes={() => remove(base)} onNo={() => setAsking(null)} />
        : <div className="row"><button className="main" aria-expanded={saving} onClick={() => setSaving(!saving)} disabled={!some}>Save</button><button onClick={() => { bases.fresh() }} disabled={!some && !saved}>New base</button><button onClick={() => setAsking('this')} disabled={busy || (!some && !saved)}>Delete this base</button></div>}
      {saving && some && <div className="choices">
        <button disabled={busy} onClick={() => { if (bases.save()) { setWhere('browser'); setSaving(false) } }}><b>Save in this browser</b><small>Only you, on this device.</small></button>
        <button disabled={busy} onClick={async () => { if (await bases.saveOnline()) { setWhere('online'); setSaving(false) } }}><b>{busy ? 'Saving online…' : 'Save online'}</b><small>{saved?.online ? 'Updates the copy behind your link.' : 'Get a link that opens on any device.'}</small></button>
        <details><summary>What we store online</summary><p className="soft">The base’s name, its objects, ships and numbers, and the dates it was saved. No name, email or address of yours. Anyone with the link can see the base. You can delete it from this browser, as long as its data isn’t cleared.</p></details>
      </div>}
      {link && !saving && <div className="share">
        <label className="name" htmlFor="base-link">{online ? 'Online link' : 'Link for this browser'}<input id="base-link" readOnly value={link} onFocus={(e) => e.target.select()} /></label>
        <button onClick={() => copy(link, 'Link copied.')}>Copy link</button>
        <p className="soft">{online ? 'Opens on any device. Whoever opens it gets their own copy. Only this browser can change or delete yours. Keep the link somewhere safe: if this browser’s data is cleared, it’s the only way back to your base.' : 'Only opens in this browser, on this device. To share it, save online.'}</p>
      </div>}

      {!!list.length && <section className="saved">
        <h3>Saved bases</h3>
        <ul>{list.map((b) => <li key={b.id}>
          {naming?.id === b.id ? <form onSubmit={(e) => { e.preventDefault(); bases.rename(b.id, naming.name); setNaming(null) }}>
            <label className="name" htmlFor="base-name">New name<input id="base-name" autoFocus value={naming.name} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setNaming({ id: b.id, name: e.target.value })} /></label>
            <div className="row"><button className="main" disabled={!naming.name.trim()}>Save name</button><button type="button" onClick={() => setNaming(null)}>Cancel</button></div>
          </form> : <>
            <p className="who"><b>{b.name}</b><small>{b.id === base ? 'Open now. ' : ''}Saved {dateOf(b.saved)}{b.online ? ', also online' : ''}</small></p>
            {asking === b.id ? <Sure base={b} busy={busy} onYes={() => remove(b.id)} onNo={() => setAsking(null)} />
              : <div className="row">{(b.id !== base || state === 'changed') && <button aria-label={b.id === base ? `Open the saved ${b.name}` : `Open ${b.name}`} onClick={() => show(bases.open(b.id))}>{b.id === base ? 'Open saved' : 'Open'}</button>}<button aria-label={`Rename ${b.name}`} onClick={() => setNaming({ id: b.id, name: b.name })}>Rename</button><button aria-label={`Copy ${b.name}`} onClick={() => bases.copy(b.id)}>Copy</button><button aria-label={`Delete ${b.name}`} disabled={busy} onClick={() => setAsking(b.id)}>Delete</button></div>}
          </>}
        </li>)}</ul>
      </section>}

      <details open={files || !!other} onToggle={(e) => setFiles(e.currentTarget.open)}><summary>Files and comparing</summary>
        <div className="row"><button onClick={toFile} disabled={!some}>Save to a file</button><button onClick={() => choose('open')}>Open a file</button></div>
        <details open={text} onToggle={(e) => { e.stopPropagation(); setText(e.currentTarget.open) }}><summary>Use text instead of a file</summary>
          <div className="row"><button onClick={() => copy(planText(mine), 'Copied. Paste it into a note or a message to keep it.')} disabled={!some}>Copy this base as text</button></div>
          <label className="name" htmlFor="plan-text">Or paste a base here<textarea id="plan-text" rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} /></label>
          <div className="row"><button disabled={!pasted.trim()} onClick={() => { goal.current = 'open'; if (take(pasted)) setPasted('') }}>Open it</button><button disabled={!pasted.trim()} onClick={() => { goal.current = 'compare'; if (take(pasted)) setPasted('') }}>Compare with it</button></div>
        </details>
        <h3>Compare two plans</h3>
        {other ? <>
          <Compare mine={mine} other={other} />
          <p className="soft">Highlighted rows are different. Slopes and unconnected things aren’t compared.</p>
          <div className="row"><button onClick={() => show(bases.swap())}>Work on the other plan</button><button onClick={() => compare(null)}>Stop comparing</button></div>
        </> : <>
          <p className="soft">Keep a copy of this base, change something, then come back here to see what it did. Or compare with a base from a file.</p>
          <div className="row"><button onClick={() => compare()} disabled={!some}>Keep a copy to compare</button><button onClick={() => choose('compare')}>Compare with a file</button></div>
        </>}
      </details>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) take(f.size > 3e6 ? ' '.repeat(3e6 + 1) : await f.text(), f.name.replace(/\.json$/i, '').replace(/^mars-plan-?/, ''))
      }} />
      {/* Stays in sight, however far the list is scrolled. */}
      <div className="said" hidden={!note}><p role="status" className={note?.bad ? 'bad' : ''}>{note?.text}</p>{note?.undo && <button onClick={() => { const { undo } = note; undo!(); const p = usePlan.getState(); if (p.items.length) onOpened(p) }}>Undo delete</button>}</div>
    </section>
  )
}
