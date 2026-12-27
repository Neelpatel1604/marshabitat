import { useEffect, useMemo, useRef, useState } from 'react'
import type { Warning } from '../plan/checks'
import type { Stage } from '../plan/growth'
import type { Safety } from '../plan/safety'
import { usePlan } from '../plan/store'
import { story, type Place } from '../plan/story'
import './story.css'

const EACH = 2000

/** What the plan is, how it grows, and the one thing to do now. */
export function Story({ stages, safe, warnings, fold, onFix, onPlay }: { stages: Stage[]; safe: Safety; warnings: Map<string, Warning[]>; fold: React.ReactNode; onFix: (to: Place) => void; /** Brings the base into sight before it plays. */ onPlay: () => void }) {
  const { items, links, ships, settings, view, look } = usePlan(), [playing, setPlaying] = useState(false), bar = useRef<HTMLButtonElement>(null)
  const { headline, ready, steps, supplies, fix, wrong } = useMemo(() => story(items, links, ships, settings, stages, safe, warnings), [items, links, ships, settings, stages, safe, warnings])
  const many = steps.length > 1

  useEffect(() => {
    if (!playing) return
    const at = steps.findIndex((s) => s.window === view)
    const t = setTimeout(() => { if (at < 0 || at === steps.length - 1) { look(null); setPlaying(false) } else look(steps[at + 1].window) }, EACH)
    return () => clearTimeout(t)
  }, [playing, view, steps, look])
  useEffect(() => {
    if (!playing) return
    const stop = (e: Event) => { if (!bar.current?.contains(e.target as Node)) setPlaying(false) }
    const on = ['pointerdown', 'wheel', 'keydown'] as const
    on.forEach((n) => addEventListener(n, stop, { capture: true, passive: true }))
    return () => on.forEach((n) => removeEventListener(n, stop, { capture: true }))
  }, [playing])
  const play = () => {
    if (playing) return setPlaying(false)
    onPlay()
    // Goes on from the year in sight, or starts again after the last one.
    if (view === null || view === steps.at(-1)!.window) look(steps[0].window)
    setPlaying(true)
  }

  return (
    <div className={playing ? 'story playing' : 'story'}>
      <div className="plan-top"><h2 className={ready ? 'fine' : ''}>{headline}</h2>{fold}</div>
      {supplies && <p className={supplies.ok ? 'fine' : 'bad'}>{supplies.ok && '✓ '}{supplies.text}</p>}
      {fix && <div className={fix.add ? 'story-fix add' : 'story-fix'}><p><b>{fix.add ? 'Next' : wrong > 1 ? `Fix first, 1 of ${wrong}` : 'Fix next'}</b>{fix.text}</p><button onClick={() => onFix(fix.to)}>{fix.button}</button></div>}
      {many && <>
        <div className="story-bar"><h3>How it grows</h3><div>
          {view !== null && !playing && <button onClick={() => look(null)}>Show all</button>}
          <button ref={bar} onClick={play}>{playing ? 'Pause' : '▶ Play'}</button>
        </div></div>
        <p className="soft">Ships can only leave about every 26 months, so the base arrives in steps. Tap a year to see it.</p>
        <ol className="story-years">{steps.map((s) => (
          <li key={s.window}><button className={view === s.window ? 'on' : view !== null && s.window > view ? 'later' : ''} aria-pressed={view === s.window} onClick={() => look(view === s.window ? null : s.window)}><b>{s.year}</b><span>{s.text}</span></button></li>
        ))}</ol>
      </>}
    </div>
  )
}
