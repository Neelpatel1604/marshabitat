import { useEffect, useState } from 'react'
import { Icon, type IconName } from '../../ui/Icons'
import type { Kind } from '../../plan/catalog'
import { flowOf } from '../engine'
import { useGame } from '../net/room'
import { goalsOf } from '../rules/crew'
import { WINDOW_DAYS, type GameState, type Goal } from '../types'
import './guide.css'

export type StepId = 'stock' | 'reactor' | 'well' | 'cable' | 'build' | 'habitat' | 'cargo' | 'people'
export interface GuideStep { id: StepId; icon: IconName; title: string; text: string; done: boolean; /** Can't be done yet, so later steps go first. */ wait: boolean; /** The state can't show that somebody looked, so there is a button for it. */ look?: boolean }

const some = (o: Partial<Record<string, number>>) => Object.values(o).some((n) => (n ?? 0) > 0)

/** The first steps of a game. ticked holds the steps that were done before: they stay done when something is removed later. */
export function guideSteps(s: GameState, ticked: readonly string[] = [], goals: Goal[] = []): GuideStep[] {
  const placed = (k: Kind) => s.items.some((p) => p.kind === k), none = (k: Kind) => !placed(k) && !s.stock[k]
  const power = new Set(s.items.filter((p) => p.kind === 'reactor').map((p) => p.id))
  const met = goals.filter((g) => g.ok).length, green = goals.length > 0 && met === goals.length
  const later = 'None is unpacked yet. Add one to the cargo order.'
  const steps: GuideStep[] = [
    { id: 'stock', icon: 'layers', title: 'Look at your stock', text: 'These things came with the ship and wait to be placed.', look: true, wait: false, done: placed('reactor') || placed('well') || placed('habitat') },
    { id: 'reactor', icon: 'power', title: 'Place the reactor', text: none('reactor') ? later : 'Pick it from the stock, then tap flat ground away from where people will live.', wait: none('reactor'), done: placed('reactor') },
    // Before the cable, as a cable from the reactor needs something to end at.
    { id: 'well', icon: 'supplies', title: 'Place the ice well', text: none('well') ? later : 'It melts buried ice into water. Put it near the reactor, so the cable is short.', wait: none('well'), done: placed('well') },
    { id: 'cable', icon: 'connect', title: 'Join them with a cable', text: 'Choose the power cable, tap the reactor, then tap the ice well.', wait: !power.size, done: s.links.some((l) => l.kind === 'cable' && !!l.from && !!l.to && (power.has(l.from) || power.has(l.to))) },
    { id: 'build', icon: 'robots', title: 'Watch the robots build', text: 'They work on their own. Speed up time if you don’t want to wait.', wait: !placed('reactor') && !placed('well'), done: s.items.some((p) => (p.kind === 'reactor' || p.kind === 'well') && p.built >= 1) },
    { id: 'habitat', icon: 'living', title: 'Place the habitat', text: none('habitat') ? later : 'Four people will live here. It needs a power cable and a water pipe.', wait: none('habitat'), done: placed('habitat') },
    { id: 'cargo', icon: 'landing', title: 'Open the cargo order', text: 'Choose what the next ships bring. Everybody edits the same order.', look: true, wait: false, done: some(s.order.kinds) || some(s.order.stores) || s.day >= WINDOW_DAYS },
    { id: 'people', icon: 'base', title: 'Send people', text: green ? 'All goals are green. Add the crew to the cargo order.' : `${s.order.crew ? 'The crew is on the list. ' : ''}People may fly when every goal is green.${goals.length ? ` ${met} of ${goals.length} are.` : ''}`, wait: false, done: (s.order.crew > 0 && green) || s.crew.there > 0 || s.ships.some((x) => x.manifest.crew > 0) },
  ]
  return steps.map((x) => ({ ...x, done: x.done || ticked.includes(x.id) }))
}
/** The step to show: the first that can be done now. Null when all are done. */
export const currentStep = (steps: GuideStep[]) => steps.find((x) => !x.done && !x.wait) ?? steps.find((x) => !x.done) ?? null

const KEY = 'mars-guide'
interface Saved { hidden: boolean; /** The game that the ticks belong to. */ game: string; ticked: string[] }
/** Kept here too, as the card goes away while a panel is open, and a private window stores nothing. */
let kept: Saved | null = null
function read(): Saved {
  if (kept) return kept
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { hidden: v.hidden === true, game: String(v.game ?? ''), ticked: Array.isArray(v.ticked) ? v.ticked : [] }
  } catch { return { hidden: false, game: '', ticked: [] } }
}

/** A small card that leads a new player through the first minutes. */
export function Guide() {
  const s = useGame((g) => g.state)
  return s?.phase === 'playing' ? <Card key={`${s.code}-${s.seed}`} s={s} /> : null
}

function Card({ s }: { s: GameState }) {
  const game = `${s.code}-${s.seed}`
  const [saved, setSaved] = useState<Saved>(() => { const v = read(); return v.game === game ? v : { ...v, game, ticked: [] } })
  const [praise, setPraise] = useState<string | null>(null)
  const keep = (v: Partial<Saved>) => setSaved((old) => ({ ...old, ...v }))
  let steps = guideSteps(s, saved.ticked)
  // The goals take some work to sum up, so only when they are talked about.
  if (!saved.hidden && currentStep(steps)?.id === 'people') steps = guideSteps(s, saved.ticked, goalsOf(s, flowOf(s)))
  const now = currentStep(steps), done = steps.filter((x) => x.done), list = done.map((x) => x.id).join()

  useEffect(() => {
    const ids = list ? list.split(',') : []
    setSaved((old) => (ids.every((x) => old.ticked.includes(x)) ? old : { ...old, ticked: ids }))
  }, [list])
  useEffect(() => { kept = saved; try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* private window */ } }, [saved])
  // Says for a moment what was just ticked off.
  const [before, setBefore] = useState(list)
  if (before !== list) {
    const old = before.split(',')
    setBefore(list)
    setPraise(done.filter((x) => !old.includes(x.id)).at(-1)?.title ?? null)
  }
  useEffect(() => { if (!praise) return; const t = setTimeout(() => setPraise(null), 3000); return () => clearTimeout(t) }, [praise, list])

  if (saved.hidden) return <button className="guide-open" onClick={() => keep({ hidden: false })}>Guide{now ? ` ${done.length}/${steps.length}` : ''}</button>
  return (
    <section className="guide" aria-label="Guide">
      <i><Icon name={now?.icon ?? 'planet'} /></i>
      <div className="guide-text" role="status">
        <small>{praise ? `✓ ${praise}` : now ? `First steps, ${done.length} of ${steps.length} done` : 'First steps done'}</small>
        <h2>{now?.title ?? 'You know the basics'}</h2>
        <p>{now?.text ?? 'Keep the stores full, and fix what breaks.'}</p>
      </div>
      <div className="guide-acts">
        <button className="x" onClick={() => keep({ hidden: true })} aria-label="Hide the guide"><Icon name="close" /></button>
        {now?.look && <button className="ok" onClick={() => keep({ ticked: [...saved.ticked, now.id] })}>Got it</button>}
      </div>
      <div className="guide-dots" aria-hidden="true">{steps.map((x) => <span key={x.id} className={x.done ? 'on' : x === now ? 'now' : ''} />)}</div>
    </section>
  )
}
