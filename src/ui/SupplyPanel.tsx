import { useState } from 'react'
import { FACTS, SETTING_KEYS, SETTINGS, START } from '../plan/settings'
import { usePlan } from '../plan/store'
import { report, WEATHERS, type Supply } from '../plan/supply'

const SEASON = { year: 'Average day', winter: 'Midwinter', storm: 'Dust storm' }
const whole = (v: number) => Math.round(v).toLocaleString('en')
const Source = ({ link, guess }: { link?: string; guess?: boolean }) =>
  link ? <a href={link} target="_blank" rel="noreferrer">Source</a> : guess ? <em>Our guess</em> : null

/** Sliders for the uncertain numbers, and where every number comes from. */
function Numbers({ onBack }: { onBack: () => void }) {
  const { settings, adjust, resetSettings } = usePlan(), changed = Object.keys(settings).length > 0
  return (
    <section className="card supply" aria-label="Numbers and sources">
      <div className="top"><h2>Numbers and sources</h2><button className="x" onClick={onBack} aria-label="Close numbers">×</button></div>
      <p className="soft">Move a slider to try a different value. Your changes are saved with the plan.</p>
      <div className="row"><button onClick={onBack}>Back to the check</button><button onClick={resetSettings} disabled={!changed}>Reset all</button></div>
      <ul className="numbers">
        {SETTING_KEYS.map((k) => {
          const s = SETTINGS[k], v = settings[k] ?? START[k]
          return (
            <li key={k}>
              <label htmlFor={`set-${k}`}>{s.name} <b>{v.toLocaleString('en')}{s.unit === '%' ? '%' : s.unit && ` ${s.unit}`}</b></label>
              <input id={`set-${k}`} type="range" min={s.min} max={s.max} step={s.step} value={v} onChange={(e) => adjust(k, Number(e.target.value))} />
              <p className="soft">{v !== START[k] && <>Started at {START[k].toLocaleString('en')}. </>}{s.why} <Source link={s.link} guess={s.guess && !s.link} /></p>
            </li>
          )
        })}
      </ul>
      <h3>Fixed numbers</h3>
      <ul className="facts">{FACTS.map((f) => <li key={f.text} className="soft">{f.text} <Source {...f} /></li>)}</ul>
    </section>
  )
}

/** Says whether the base has enough of everything, and what would fix it. */
export function SupplyPanel({ supply, year, waiting, onClose }: { supply: Supply; year: number | null; waiting: boolean; onClose: () => void }) {
  const [numbers, setNumbers] = useState(false)
  if (numbers) return <Numbers onBack={() => setNumbers(false)} />
  const all = report(supply).filter((l) => !waiting || l.name !== 'Fuel to fly home'), lines = [...all.filter((l) => l.state === 'short'), ...all.filter((l) => l.state === 'ok')], short = lines.filter((l) => l.state === 'short').length
  if (!supply.crew) return (
    <section className="card supply" aria-label="Supply check">
      <div className="top"><h2>Supply check</h2><button className="x" onClick={onClose} aria-label="Close supply check">×</button></div>
      <p>Nobody lives here{year ? ` after the ${year} ships land` : ''}, and nobody is on the way. Add a ship with people under Growth over time.</p>
    </section>
  )
  const { tending, robots } = supply.food, crew = Math.max(0, tending - robots) / Math.max(1, supply.crew)
  const top = Math.max(1, ...WEATHERS.flatMap((w) => [supply.power[w].made, supply.power[w].need]))
  return (
    <section className="card supply" aria-label="Supply check">
      <div className="top"><h2>{waiting ? 'Ready for the next' : 'Supplies for'} {supply.crew} {supply.crew === 1 ? 'person' : 'people'}</h2><button className="x" onClick={onClose} aria-label="Close supply check">×</button></div>
      {year && <p className="soft">Counts what is finished before the ships after {year} land.</p>}
      <p role="status" className={short ? 'bad' : 'fine'}>{short ? `${short} of ${lines.length} fall short.` : 'This base has enough of everything we check.'}</p>
      <ul className="checks">
        {lines.map((l) => (
          <li key={l.name} className={l.state}>
            <h3>{l.name}<span>{l.state === 'ok' ? 'Enough' : 'Short'}</span></h3>
            <div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, l.need ? (l.have / l.need) * 100 : 100)}%` }} /></div>
            <p>{l.text}</p>
            {l.fix && <p className="fix">{l.fix}</p>}
            {l.name === 'Power' && top > 1 && (
              <table>
                <thead><tr><th scope="col">kW</th><th scope="col">Made</th><th scope="col">Basics</th><th scope="col">Grow lights</th></tr></thead>
                <tbody>{WEATHERS.map((w) => { const p = supply.power[w]; return <tr key={w}><th scope="row">{SEASON[w]}</th><td>{whole(p.made)}</td><td className={p.share < 1 ? 'bad' : ''}>{whole(p.need)}</td><td>{w === 'storm' ? 'off' : whole(p.lamps)}</td></tr> })}</tbody>
              </table>
            )}
            {l.name === 'Food' && tending > 0 && <p className="soft">Tending the crops takes {whole(tending)} hours a day. {robots >= tending ? 'Your robots can do all of it.' : `${robots ? `Robots do ${whole(robots)}, which` : 'With no robots, that'} leaves ${crew.toFixed(1)} hours for each person.`}</p>}
          </li>
        ))}
      </ul>
      <p className="soft">These are averages for planning, not an engineering design. A long storm would also kill crops, because the grow lights are off.</p>
      <div className="row"><button className="main" onClick={() => setNumbers(true)}>Change the numbers</button></div>
    </section>
  )
}
