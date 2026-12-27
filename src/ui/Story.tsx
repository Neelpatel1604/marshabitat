import { useMemo } from 'react'
import type { Warning } from '../plan/checks'
import type { Stage } from '../plan/growth'
import type { Safety } from '../plan/safety'
import { usePlan } from '../plan/store'
import { story, type Place } from '../plan/story'
import './story.css'

/** What the plan is, how it grows, and the one thing to do now. */
export function Story({ stages, safe, warnings, fold, onFix, onPlay }: { stages: Stage[]; safe: Safety; warnings: Map<string, Warning[]>; fold: React.ReactNode; onFix: (to: Place) => void; onPlay: () => void }) {
  const { items, links, ships, settings, view, look } = usePlan()
  const { headline, ready, steps, supplies, fix, wrong } = useMemo(() => story(items, links, ships, settings, stages, safe, warnings), [items, links, ships, settings, stages, safe, warnings])
  const many = steps.length > 1

  return (
    <div className="story">
      <div className="plan-top"><h2 className={ready ? 'fine' : ''}>{headline}</h2>{fold}</div>
      {supplies && <p className={supplies.ok ? 'fine' : 'bad'}>{supplies.ok && '✓ '}{supplies.text}</p>}
      {fix && <div className={fix.add ? 'story-fix add' : 'story-fix'}><p><b>{fix.add ? 'Next' : wrong > 1 ? `Fix first, 1 of ${wrong}` : 'Fix next'}</b>{fix.text}</p><button onClick={() => onFix(fix.to)}>{fix.button}</button></div>}
      {many && <>
        <div className="story-bar"><h3>How it grows</h3><div>
          {view !== null && <button onClick={() => look(null)}>Show all</button>}
          <button onClick={onPlay} aria-label="Play, beta">▶ Play<small className="beta">Beta</small></button>
        </div></div>
        <p className="soft">Ships can only leave about every 26 months, so the base arrives in steps. Tap a year to see it.</p>
        <ol className="story-years">{steps.map((s) => (
          <li key={s.window}><button className={view === s.window ? 'on' : view !== null && s.window > view ? 'later' : ''} aria-pressed={view === s.window} onClick={() => look(view === s.window ? null : s.window)}><b>{s.year}</b><span>{s.text}</span></button></li>
        ))}</ol>
      </>}
    </div>
  )
}
