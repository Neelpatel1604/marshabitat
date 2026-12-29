// Lies over the map while the game runs. Only its own panels take taps, so the map stays usable.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Kind } from '../../plan/catalog'
import type { Spot } from '../../plan/links'
import { usePlan } from '../../plan/store'
import { drawKind } from '../bridge'
import { flowOf } from '../engine'
import { send, useGame } from '../net/room'
import { goalsOf, winGoals } from '../rules/crew'
import type { GameState } from '../types'
import { SEATS } from '../view/GameView'
import { chosen, nextMoment, nextStep, type Act, type Panel } from './hud/next'
import { Alerts, Chips, Clock, Goals, NextLine, Picked, Stock, Team, Work } from './hud/Panels'
import './hud.css'

interface Props { onPick: (kind: Kind) => void; onFly: (to: Spot) => void; onOpen: (panel: Panel) => void }
const TABS = [['goals', 'Goals'], ['work', 'Work'], ['stock', 'Place'], ['team', 'Team']] as const
type Tab = (typeof TABS)[number][0]

export function Hud(props: Props) {
  const s = useGame((g) => g.state)
  return s ? <Screen {...props} s={s} /> : null
}

function Screen({ s, onPick, onFly, onOpen }: Props & { s: GameState }) {
  const you = useGame((g) => g.you), why = useGame((g) => g.error), lost = useGame((g) => g.status === 'lost')
  const selected = usePlan((p) => p.selected), select = usePlan((p) => p.select), busy = usePlan((p) => !!p.tool)
  // Small screens only: which part is open. Wide ones show them all.
  const [tab, setTab] = useState<Tab | null>(null), top = useRef<HTMLDivElement>(null)
  const flow = useMemo(() => flowOf(s), [s])
  const goals = useMemo(() => (s.crew.there > 0 ? winGoals : goalsOf)(s, flow), [s, flow])
  const next = nextStep(s, flow, goals), picked = !busy && chosen(s, selected) ? selected : null // While moving something, the ground has to be free.

  // A tap on something on the map shows its card in place of the open part.
  useEffect(() => { if (selected) setTab(null) }, [selected])
  // Tells the guide where the top ends, as that changes with the alerts.
  useEffect(() => {
    const el = top.current, stage = el?.closest<HTMLElement>('.hud')?.parentElement
    if (!el || !stage) return
    const o = new ResizeObserver(() => stage.style.setProperty('--guide-top', `${el.offsetTop + el.offsetHeight + 8}px`))
    o.observe(el)
    return () => { o.disconnect(); stage.style.removeProperty('--guide-top') }
  }, [])
  // A refused wish is only news for a moment.
  useEffect(() => { if (!why) return; const t = setTimeout(() => useGame.getState().clearError(), 7000); return () => clearTimeout(t) }, [why])

  // Messages that came in while the team's part was closed.
  const last = s.log.findLast((l) => l.by && l.by !== you)?.id ?? 0, [seen, setSeen] = useState(last)
  if (tab === 'team' && seen !== last) setSeen(last)
  const open = (t: Tab) => { select(null); setTab(tab === t ? null : t) }

  const fly = (to: Spot, id?: string) => { setTab(null); onFly(to); if (id && chosen(s, id)) select(id) }
  const pick = (kind: Kind) => { setTab(null); onPick(kind) }
  const act = (a: Act) => {
    if (a.do === 'pick') pick(a.kind)
    else if (a.do === 'draw') { setTab(null); drawKind(a.line) }
    else if (a.do === 'open') onOpen(a.what)
    else if (a.do === 'fly') fly(a.to, a.id)
    else send(a.c)
  }
  const count: Partial<Record<Tab, number>> = { goals: goals.filter((g) => !g.ok).length, work: s.tasks.length, stock: Object.values(s.stock).reduce((a, n) => a + (n ?? 0), 0) }

  return (
    <div className="hud" data-tab={tab ?? undefined} data-picked={picked ? '' : undefined}>
      <div className="hud-top" ref={top}>
        <Clock s={s} send={send} moment={nextMoment(s)} />
        <NextLine next={next} onAct={act} />
        <Chips s={s} flow={flow} />
        <Alerts s={s} onFly={fly} why={why} onWhy={() => useGame.getState().clearError()} lost={lost} />
      </div>
      <div className="hud-parts">
        <div className="hud-side"><Goals s={s} goals={goals} /><Work s={s} send={send} onOpen={onOpen} onFly={fly} /></div>
        <div className="hud-side hud-right">
          {picked && <Picked key={picked} s={s} flow={flow} id={picked} send={send} onClose={() => select(null)} onFly={onFly} onMove={(id) => usePlan.getState().pick({ move: id })} onRemove={(id) => usePlan.getState().remove(id)} />}
          <Team s={s} you={you} colours={SEATS} send={send} />
        </div>
        <Stock s={s} onPick={pick} onOpen={onOpen} />
      </div>
      <nav className="hud-tabs" aria-label="Parts of the game">
        {TABS.map(([id, name]) => <button key={id} aria-expanded={tab === id} onClick={() => open(id)}>{name}{id === 'team' ? tab !== 'team' && last > seen && <b aria-label="New messages">•</b> : !!count[id] && <b>{count[id]}</b>}</button>)}
      </nav>
    </div>
  )
}
