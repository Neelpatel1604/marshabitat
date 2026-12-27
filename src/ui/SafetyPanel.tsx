import { useState } from 'react'
import { firstCargo, WINDOWS } from '../plan/growth'
import { START, type SettingKey } from '../plan/settings'
import type { Safety } from '../plan/safety'
import { usePlan } from '../plan/store'
import { Slider } from './SupplyPanel'
import { Icon } from './Icons'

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

const SPACEX = 'https://www.spacex.com/humanspaceflight/mars'
const MUSK = 'https://www.teslarati.com/elon-musk-predicts-spacex-will-land-moon-mars/'

/** When this plan starts, beside what SpaceX says. */
function FirstCargo() {
  const { items, ships } = usePlan(), from = firstCargo(items, ships)
  if (from === null) return null
  return (
    <details className="town">
      <summary>When does it start?</summary>
      <p>The first cargo in this plan leaves in {WINDOWS[from].year}.</p>
      <p className="soft">SpaceX’s plan: cargo flights to Mars start <a href={SPACEX} target="_blank" rel="noreferrer">no earlier than 2028</a>. In December 2026 Elon Musk said Starship will probably land there <a href={MUSK} target="_blank" rel="noreferrer">within five or six years</a>, without people at first.</p>
    </details>
  )
}

/** Says whether the base is proven enough for people, and when it could be. */
export function SafetyPanel({ safe, view, onClose }: { safe: Safety; view: number | null; onClose: () => void }) {
  const { send, settings } = usePlan(), flight = settings.flight ?? START.flight, { crews, earliest, next } = safe
  const [picked, setPicked] = useState(view)
  const one = crews.find((c) => c.window === picked) ?? crews[0], shown = one ?? next, bad = shown.checks.filter((c) => !c.ok)
  const base = bad.filter((c) => c.name !== 'Radiation').length, year = WINDOWS[shown.window].year, first = crews[0]
  const list = [...bad, ...shown.checks.filter((c) => c.ok)]
  return (
    <section className="card supply" aria-label="Safety check">
      <div className="top"><h2>Safe to send people?</h2><button className="x" onClick={onClose} aria-label="Close safety check"><Icon name="close" /></button></div>
      <p className="panel-for">Six things that have to be right before people go.</p>
      {crews.length > 1 && <div className="chips years" role="group" aria-label="Crew">{crews.map((c) => <button key={c.window} className={c === one ? 'on' : ''} aria-pressed={c === one} onClick={() => setPicked(c.window)}>{WINDOWS[c.window].year}</button>)}</div>}
      <p role="status" className={bad.length ? 'bad' : 'fine'}>{bad.length ? `Not yet. ${bad.length} of 6 checks ${bad.length === 1 ? 'fails' : 'fail'}` : 'All 6 checks pass'} {one ? `for ${people(shown.crew)} on Mars after the ${year} ships land` : `for ${people(shown.crew)} leaving in ${year}`}.</p>
      <div className="when">
        <p><b>{earliest === null ? 'No launch year works yet.' : `The base is ready for people from ${WINDOWS[earliest].year}.`}</b>{' '}
          {earliest === null ? 'Fix the checks below first.' : `${base === 0 && bad.length ? 'Radiation still has to be solved. ' : ''}${!first ? 'Nobody is on a ship yet.' : first.window === earliest ? 'That is when the first crew leaves.' : first.window < earliest ? `The first crew leaves too early, in ${WINDOWS[first.window].year}.` : `The first crew leaves later, in ${WINDOWS[first.window].year}.`}`}</p>
        {earliest !== null && first?.window !== earliest && <div className="row"><button className="main" onClick={() => { send(earliest); setPicked(earliest) }}>{first ? `Move the first crew to ${WINDOWS[earliest].year}` : `Add a crew of ${next.crew} in ${WINDOWS[earliest].year}`}</button></div>}
      </div>
      <ul className="checks">
        {list.map((c) => (
          <li key={c.name} className={c.ok ? 'ok' : 'short'}>
            <h3>{c.name}<span>{c.ok ? 'Pass' : 'Fail'}</span></h3>
            <p>{c.text}</p>
            {c.fix && <p className="fix">{c.fix}</p>}
            {c.name === 'Radiation' && flight < START.flight && <p className="soft">This plan counts on fast flights of {flight} days each way. The usual figure is {START.flight} days, and Starship hasn’t flown to Mars yet.</p>}
            {c.name === 'Radiation' && <details open={!c.ok}><summary>Change the trip</summary>
              <ul className="numbers">{TRIP.map((k) => <Slider key={k} k={k} />)}</ul>
              <p className="soft">Faster flights need more fuel and carry less cargo, and often mean a longer wait on Mars before flying home. None of that is in these sums.</p></details>}
          </li>
        ))}
      </ul>
      <FirstCargo />
      <details className="town">
        <summary>What nobody can check yet</summary>
        <ul className="facts">{UNKNOWN.map((t) => <li key={t} className="soft">{t}</li>)}</ul>
      </details>
      <p className="soft">Passing all six doesn’t make the trip safe. It means this plan has no gap that we know how to look for. The rules are our own choice, apart from the radiation limit.</p>
    </section>
  )
}
