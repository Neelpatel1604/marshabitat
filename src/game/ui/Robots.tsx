// Every robot team, digger, truck and rover, and the work that waits for them.
import { useState } from 'react'
import { create } from 'zustand'
import { CATALOG } from '../../plan/catalog'
import type { Spot } from '../../plan/links'
import { Icon } from '../../ui/Icons'
import { send, useGame } from '../net/room'
import { canDo } from '../rules/work'
import type { GameState, Task, Unit } from '../types'
import { pictureOf, Trouble, useOpened } from './Cargo'
import { inOrder, nameOf, percent, spotOf, taskName, taskPart } from './hud/next'
import './orders.css'

/** The unit that goes where the map is tapped next. */
export const useSending = create<{ unit: string | null }>(() => ({ unit: null }))

const kindOf = (s: GameState, id: string) => s.units.find((u) => u.id === id)?.kind
/** The same rule as the server: a truck only helps where robots build. */
const fits = (s: GameState, u: Unit, t: Task) => canDo(u, t) && (u.kind !== 'truck' || t.kind === 'unload' || t.units.some((id) => kindOf(s, id) === 'robot'))

const off = (s: GameState, u: Unit) => !!s.items.find((p) => p.id === u.id)?.off

/** What a unit is doing, in a few words. */
export function doing(s: GameState, u: Unit): string {
  const t = s.tasks.find((o) => o.id === u.task), work = t && taskName(s, t)
  if (u.state === 'broken') return s.tasks.some((o) => o.kind === 'repair' && o.target === u.id) ? 'Broken. Being repaired.' : 'Broken. It needs a repair.'
  if (off(s, u)) return 'Switched off'
  if (u.state === 'charging') return `Charging${work ? `, then: ${work}` : ''}`
  if (u.goal) return u.state === 'moving' ? 'Going where you sent it' : 'Waiting where you sent it'
  if (u.state === 'moving') return work ? `On the way: ${work}` : 'On the way back'
  return work ?? 'Free'
}

export function Robots({ onClose, onFly }: { onClose: () => void; onFly: (to: Spot) => void }) {
  const s = useGame((g) => g.state), box = useOpened(), [giving, setGiving] = useState<string | null>(null)
  if (!s) return null
  const tasks = inOrder(s), broken = s.units.filter((u) => u.state === 'broken').length, free = s.units.filter((u) => u.kind !== 'rover' && u.state === 'idle' && !u.task && !u.goal && !off(s, u)).length
  return (
    <section className="card orders" aria-label="Robots" ref={box} tabIndex={-1}>
      <div className="orders-top">
        <div className="top"><h2>Robots</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <Trouble />
      </div>
      <p className="soft">Robots find work and charge by themselves. To send one somewhere, press Send somewhere, then tap the map.{broken > 0 && <b className="bad"> {broken} broken.</b>}{free > 0 && ` ${free} free.`}</p>
      {s.units.length ? <ul className="units">{s.units.map((u) => (
        <One key={u.id} s={s} u={u} tasks={tasks} giving={giving === u.id} onGive={(on) => setGiving(on ? u.id : null)} onFly={onFly}
          onSend={() => { useSending.setState({ unit: u.id }); onClose() }} />
      ))}</ul> : <p>No robots here yet. Order some with the next ships.</p>}

      <div className="order-group">
        <h3>Work, most urgent first</h3>
        {tasks.length ? <ol className="jobs">{tasks.map((t, i) => {
          const on = t.units.map((id) => nameOf(s, id)).filter(Boolean).join(', '), at = spotOf(s, t.target), name = taskName(s, t)
          return (
            <li key={t.id}>
              <div className="order-what"><b>{name}</b><p>{percent(taskPart(t))} done. {on || (t.kind === 'dig' ? 'Waits for a digger' : 'Waits for robots')}</p></div>
              <div className="meter" aria-hidden="true"><i style={{ width: percent(taskPart(t)) }} /></div>
              <div className="row">
                {i > 0 && <button onClick={() => send({ type: 'first', task: t.id })} aria-label={`Do first: ${name}`}>Do first</button>}
                {at && <button onClick={() => onFly(at)} aria-label={`Go there: ${name}`}>Go there</button>}
              </div>
            </li>
          )
        })}</ol> : <p className="soft">Nothing to do. Place or join something on the map.</p>}
      </div>
    </section>
  )
}

function One({ s, u, tasks, giving, onGive, onSend, onFly }: { s: GameState; u: Unit; tasks: Task[]; giving: boolean; onGive: (on: boolean) => void; onSend: () => void; onFly: (to: Spot) => void }) {
  const name = nameOf(s, u.id) ?? CATALOG[u.kind].name, broken = u.state === 'broken', list = giving ? tasks.filter((t) => t.id !== u.task && fits(s, u, t)) : []
  const fixing = s.tasks.some((t) => t.kind === 'repair' && t.target === u.id)
  return (
    <li>
      <div className="unit">
        <img src={pictureOf(u.kind)} alt="" width={64} height={47} loading="lazy" />
        <div className="order-what"><b>{name}</b><p className={broken ? 'bad' : undefined}>{doing(s, u)}</p></div>
        <div className={`charge${u.charge < 0.2 ? ' low' : ''}`}><small>{percent(u.charge)}<span className="order-read"> charged</span></small><div className="meter" aria-hidden="true"><i style={{ width: percent(u.charge) }} /></div></div>
      </div>
      <div className="row" role="group" aria-label={name}>
        {broken ? !fixing && <button className="main" onClick={() => send({ type: 'repair', id: u.id })}>Repair</button> : off(s, u) ? <button className="main" onClick={() => send({ type: 'switch', id: u.id, off: false })}>Switch on</button> : <>
          {u.kind !== 'rover' && <button aria-expanded={giving} onClick={() => onGive(!giving)}>Give a task</button>}
          <button onClick={onSend}>Send somewhere</button>
          {(u.task || u.goal) && <button onClick={() => { send({ type: 'assign', unit: u.id, task: null }); onGive(false) }}>Free it</button>}
        </>}
        <button onClick={() => onFly({ lon: u.lon, lat: u.lat })}>Go there</button>
      </div>
      {giving && !broken && (list.length
        ? <ul className="give" aria-label={`Tasks for ${name}`}>{list.map((t) => <li key={t.id}><button onClick={() => { send({ type: 'assign', unit: u.id, task: t.id }); onGive(false) }}>{taskName(s, t)}<small>{percent(taskPart(t))} done</small></button></li>)}</ul>
        : <p className="soft">{u.kind === 'truck' ? 'A truck helps robots that are building. None are right now.' : u.kind === 'digger' ? 'There is nothing else to dig.' : 'There is no other work for it.'}</p>)}
    </li>
  )
}
