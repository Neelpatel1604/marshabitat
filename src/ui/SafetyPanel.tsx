import { useState } from 'react'
import { firstCargo, TIMELINES, WINDOWS } from '../plan/growth'
import type { SettingKey } from '../plan/settings'
import type { Safety } from '../plan/safety'
import { usePlan } from '../plan/store'
import { Slider } from './SupplyPanel'

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
const TRIP: SettingKey[] = ['flight', 'stay', 'cover', 'shelter', 'limit']
const UNKNOWN = [
  'What years in 38% gravity do to people. The longest anyone has spent in low gravity is about three days, on the Moon.',
  'How to treat serious illness or injury when Earth is months away.',
  'How a small crew copes with years of isolation, with messages taking up to 20 minutes each way.',
  'Large solar storms. The radiation sum leaves them out, so the crew needs a shelter and a warning.',
  'How much of the stored fuel boils away before the flight home.',
  'Whether Starship can land here, make fuel and fly home. It hasn’t been done.',
]

/** Moves the whole plan to a hopeful, realistic or cautious start. */
function Timelines() {
  const { items, links, ships, shift } = usePlan(), from = firstCargo(items, ships), [note, setNote] = useState('')
  if (from === null) return null
  const now = TIMELINES.find((t) => t.window === from)
  return (
    <section className="town">
      <h3>How soon does it start?</h3>
      <div className="chips" role="group" aria-label="Timeline">{TIMELINES.map((t) => (
        <button key={t.name} className={t === now ? 'on' : ''} aria-pressed={t === now} onClick={() => setNote(t === now || shift(t.window - from) ? '' : `The ${t.name.toLowerCase()} timeline doesn’t fit. Some ships would leave after ${WINDOWS.at(-1)!.year}, the last date we have. Move them earlier first.`)}>{t.name}</button>
      ))}</div>
      {note && <p className="bad" role="alert">{note}</p>}
      <p className="soft">The first cargo leaves in {WINDOWS[from].year}. {now?.why} Choosing one moves {links.length ? 'every ship and road' : 'every ship'} together. These timelines are our own estimates.</p>
    </section>
  )
}

/** Says whether the base is proven enough for people, and when it could be. */
export function SafetyPanel({ safe, view, onClose }: { safe: Safety; view: number | null; onClose: () => void }) {
  const { send } = usePlan(), { crews, earliest, next } = safe
  const [picked, setPicked] = useState(view)
  const one = crews.find((c) => c.window === picked) ?? crews[0], shown = one ?? next, bad = shown.checks.filter((c) => !c.ok)
  const base = bad.filter((c) => c.name !== 'Radiation').length, year = WINDOWS[shown.window].year, first = crews[0]
  const list = [...bad, ...shown.checks.filter((c) => c.ok)]
  return (
    <section className="card supply" aria-label="Safety check">
      <div className="top"><h2>Safe to send people?</h2><button className="x" onClick={onClose} aria-label="Close safety check">×</button></div>
      {crews.length > 1 && <div className="chips years" role="group" aria-label="Crew">{crews.map((c) => <button key={c.window} className={c === one ? 'on' : ''} aria-pressed={c === one} onClick={() => setPicked(c.window)}>{WINDOWS[c.window].year}</button>)}</div>}
      <p role="status" className={bad.length ? 'bad' : 'fine'}>{bad.length ? `Not yet. ${bad.length} of 6 checks ${bad.length === 1 ? 'fails' : 'fail'}` : 'All 6 checks pass'} {one ? `for ${people(shown.crew)} on Mars after the ${year} ships land` : `for ${people(shown.crew)} leaving in ${year}`}.</p>
      <div className="when">
        <p><b>{earliest === null ? `No launch year up to ${WINDOWS.at(-1)!.year} works yet.` : `The base is ready for people from ${WINDOWS[earliest].year}.`}</b>{' '}
          {earliest === null ? 'Fix the checks below first.' : `${base === 0 && bad.length ? 'Radiation still has to be solved. ' : ''}${!first ? 'Nobody is on a ship yet.' : first.window === earliest ? 'That is when the first crew leaves.' : first.window < earliest ? `The first crew leaves too early, in ${WINDOWS[first.window].year}.` : `The first crew leaves later, in ${WINDOWS[first.window].year}.`}`}</p>
        {earliest !== null && first?.window !== earliest && <div className="row"><button className="main" onClick={() => { send(earliest); setPicked(earliest) }}>{first ? `Move the first crew to ${WINDOWS[earliest].year}` : `Add a crew of ${next.crew} in ${WINDOWS[earliest].year}`}</button></div>}
      </div>
      <ul className="checks">
        {list.map((c) => (
          <li key={c.name} className={c.ok ? 'ok' : 'short'}>
            <h3>{c.name}<span>{c.ok ? 'Pass' : 'Fail'}</span></h3>
            <p>{c.text}</p>
            {c.fix && <p className="fix">{c.fix}</p>}
            {c.name === 'Radiation' && <details><summary>Change the trip</summary>
              <ul className="numbers">{TRIP.map((k) => <Slider key={k} k={k} />)}</ul>
              <p className="soft">Faster flights need more fuel and carry less cargo, and often mean a longer wait on Mars before flying home. None of that is in these sums.</p></details>}
          </li>
        ))}
      </ul>
      <Timelines />
      <section className="town">
        <h3>What nobody can check yet</h3>
        <ul className="facts">{UNKNOWN.map((t) => <li key={t} className="soft">{t}</li>)}</ul>
      </section>
      <p className="soft">Passing all six doesn’t make the trip safe. It means this plan has no gap that we know how to look for. The rules are our own choice, apart from the radiation limit.</p>
    </section>
  )
}
