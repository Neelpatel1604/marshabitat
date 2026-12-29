// The parts of the play screen. They get everything as props, so that they can be tested without a room.
import { useState, type CSSProperties, type ReactNode } from 'react'
import { CATALOG, title, type Kind } from '../../../plan/catalog'
import { endNames, linkTitle, unconnected, type Spot } from '../../../plan/links'
import { Icon } from '../../../ui/Icons'
import { SPEEDS, type Command, type Flow, type GameState, type Goal } from '../../types'
import { activeEvents, amount, CHIPS, chosen, daysText, eventEnds, faultAt, inOrder, itemState, JOB_NAMES, leftOf, momentText, NAMES, num, percent, powerTone, spotOf, taskName, taskPart, toneOf, trendOf, untouched, waiting, type Act, type Moment, type Next, type Panel } from './next'

interface Has { s: GameState; send: (c: Command) => void }
const Bar = ({ part, label }: { part: number; label: string }) => <progress max={1} value={Math.min(1, Math.max(0, part || 0))} aria-label={label} />
const WAY = { up: '▲', down: '▼', flat: '' }

export function Clock({ s, send, moment }: Has & { moment: Moment }) {
  return (
    <section className="hud-box hud-clock" aria-label="Time">
      <b>Day {num(Math.floor(s.day))}</b>
      <div className="hud-speed" role="group" aria-label="Speed">
        {SPEEDS.map((v) => <button key={v} aria-pressed={s.speed === v} onClick={() => send({ type: 'speed', speed: v })} aria-label={v ? `Speed ${v}` : 'Pause'}>
          {v ? `${v}×` : <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12m7-12v12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>}
        </button>)}
      </div>
      <small>{momentText(s, moment)}</small>
    </section>
  )
}

export function NextLine({ next, onAct }: { next: Next; onAct: (a: Act) => void }) {
  const { act } = next
  return (
    <section className={`hud-box hud-next ${next.tone}`} aria-label="What to do next">
      <p role="status"><b>Next</b> {next.text}</p>
      {act && <button onClick={() => onAct(act)}>{act.label}</button>}
    </section>
  )
}

export function Chips({ s, flow }: { s: GameState; flow: Flow }) {
  const { power } = flow, battery = leftOf('energy', s, flow)
  return (
    <ul className="hud-chips" aria-label="Stores" tabIndex={0}>
      <li className={`hud-box ${powerTone(flow)}`}>
        <small>{NAMES.power}</small><b>{num(power.made)} of {num(power.need)} kW</b>
        <small>{power.need <= 0 ? 'none needed yet' : power.share >= 0.999 ? 'enough' : `${percent(power.share)} of need met`}{s.stores.energy > 0 && `, battery ${amount('energy', s.stores.energy)}`}{battery !== null && battery > 0 && battery < 2 && ', running down'}</small>
      </li>
      {CHIPS.map((r) => {
        const trend = trendOf(r, flow), left = leftOf(r, s, flow)
        return (
          <li key={r} className={`hud-box ${toneOf(r, s, flow)}`}>
            <small>{NAMES[r]}</small><b>{amount(r, s.stores[r])}</b>
            <small>{WAY[trend.way] && <i aria-hidden="true">{WAY[trend.way]} </i>}{left === null || left > 999 ? trend.text : left <= 0 ? 'empty' : `${daysText(left)} left`}{left !== null && left > 0 && left <= 999 && <span className="hud-read">, {trend.text}</span>}</small>
          </li>
        )
      })}
    </ul>
  )
}

export function Alerts({ s, onFly, why, onWhy, lost }: { s: GameState; onFly: (to: Spot, id?: string) => void; /** Why the last thing a player asked for wasn't done. */ why: string | null; onWhy: () => void; lost: boolean }) {
  const list = activeEvents(s).sort((a, b) => b.from - a.from)
  if (!list.length && !why && !lost) return null
  return (
    <ul className="hud-alerts" aria-label="Alerts">
      {lost && <li className="hud-box warn" role="status"><p>Connection lost. Trying again…</p></li>}
      {why && <li className="hud-box warn" role="alert"><p>{why}</p><button className="x" onClick={onWhy} aria-label="Close"><Icon name="close" /></button></li>}
      {list.slice(0, 3).map((e) => {
        const to = spotOf(s, e.target), ends = eventEnds(s, e)
        return <li key={e.id} className="hud-box bad" role="status"><p>{e.text}{ends && <small> {ends}</small>}</p>{to && <button onClick={() => onFly(to, e.target)}>Go there</button>}</li>
      })}
      {list.length > 3 && <li className="hud-box hud-more"><p>And {list.length - 3} more</p></li>}
    </ul>
  )
}

const Part = ({ id, name, extra, children }: { id: string; name: string; extra?: string; children: ReactNode }) => (
  <section className={`hud-box hud-part hud-${id}`} aria-label={name}><h2>{name}{extra && <small>{extra}</small>}</h2>{children}</section>
)

export function Goals({ s, goals }: { s: GameState; goals: Goal[] }) {
  const met = goals.filter((g) => g.ok).length
  return (
    <Part id="goals" name={s.crew.there > 0 ? 'To win' : 'Before people land'} extra={goals.length ? `${met} of ${goals.length}` : undefined}>
      {s.crew.there > 0 && <p className="soft">{s.crew.there} {s.crew.there === 1 ? 'person' : 'people'} here, health {percent(s.crew.health)}</p>}
      <ul className="hud-checks">
        {goals.map((g) => (
          <li key={g.id} className={g.ok ? 'ok' : ''}>
            <i aria-hidden="true">{g.ok ? '✓' : ''}</i>
            <div><span className="hud-read">{g.ok ? 'Done: ' : 'Not yet: '}</span>{g.text}{!g.ok && <>{g.fix && <small>{g.fix}</small>}<Bar part={g.part} label={`${g.text}, progress`} /></>}</div>
          </li>
        ))}
      </ul>
    </Part>
  )
}

const FEW = 4
export function Work({ s, send, onOpen, onFly }: Has & { onOpen: (p: Panel) => void; onFly: (to: Spot, id?: string) => void }) {
  const [all, setAll] = useState(false), list = inOrder(s), show = all ? list : list.slice(0, FEW)
  return (
    <Part id="work" name="Work" extra={list.length ? `${list.length} to do` : undefined}>
      {!list.length && <p className="soft">Nothing to do. Place something, and robots will build it.</p>}
      <ol className="hud-tasks">
        {show.map((t, i) => {
          const name = taskName(s, t), to = spotOf(s, t.target), n = t.units.length
          return (
            <li key={t.id}>
              {to ? <button className="hud-name" onClick={() => onFly(to, t.target)} aria-label={`${name}. Go there`}>{name}</button> : <span className="hud-name">{name}</span>}
              {i > 0 && <button onClick={() => send({ type: 'first', task: t.id })} aria-label={`Do this first: ${name}`}>Do this first</button>}
              <small>{percent(taskPart(t))} done, {n ? `${n} at work` : 'waiting for robots'}</small>
              <Bar part={taskPart(t)} label={`${name}, progress`} />
            </li>
          )
        })}
      </ol>
      <div className="row">
        {list.length > FEW && <button onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Show less' : `Show ${list.length - FEW} more`}</button>}
        <button onClick={() => onOpen('robots')}><Icon name="robots" />Robots</button>
      </div>
    </Part>
  )
}

const ICON: Partial<Record<Kind, Parameters<typeof Icon>[0]['name']>> = {
  starship: 'landing', pad: 'landing', habitat: 'living', greenhouse: 'sun', storage: 'layers', solar: 'sun', reactor: 'power', well: 'ice', fuel: 'supplies', tanks: 'supplies', garage: 'base', rover: 'rover', digger: 'rover', truck: 'rover', robot: 'robots', antenna: 'planet',
}
export function Stock({ s, onPick, onOpen }: { s: GameState; onPick: (k: Kind) => void; onOpen: (p: Panel) => void }) {
  const kinds = waiting(s)
  return (
    <Part id="stock" name="Place">
      <div className="row">
        {!kinds.length && <p className="soft">Nothing is unpacked. Order more for the next ships.</p>}
        {kinds.map((k) => <button key={k} onClick={() => onPick(k)} aria-label={`Place: ${CATALOG[k].name}, ${s.stock[k]} unpacked`}><Icon name={ICON[k] ?? 'plus'} />{CATALOG[k].name}<b>{num(s.stock[k]!)}</b></button>)}
        {/* A pad is made from Mars soil, so there is always one to place. */}
        {!s.stock.pad && <button onClick={() => onPick('pad')} aria-label="Place: Landing pad, made from soil"><Icon name="landing" />{CATALOG.pad.name}</button>}
        <button className="hud-order" onClick={() => onOpen('cargo')}><Icon name="landing" />Order cargo</button>
      </div>
    </Part>
  )
}

export function Team({ s, you, colours, send }: Has & { you: string | null; /** One for each seat. */ colours: readonly string[] }) {
  const [text, setText] = useState(''), players = [...s.players].sort((a, b) => a.seat - b.seat)
  const tint = (seat: number) => ({ '--seat': colours[seat % colours.length] }) as CSSProperties
  return (
    <Part id="team" name="Team">
      <ul className="hud-players">
        {players.map((p) => <li key={p.id} style={tint(p.seat)} className={p.online ? '' : 'off'}><i aria-hidden="true" /><span>{p.name}{p.id === you && ' (you)'}</span><small>{[p.job && JOB_NAMES[p.job], !p.online && 'away'].filter(Boolean).join(', ')}</small></li>)}
      </ul>
      {/* Newest first in the page, and turned round by the styles, so that it stays at the newest line. */}
      <ol className="hud-log" aria-label="Log" tabIndex={0}>
        {[...s.log].reverse().slice(0, 40).map((l) => {
          const by = players.find((p) => p.id === l.by)
          return <li key={l.id} className={l.tone}><small>{num(Math.floor(l.day))}</small><span>{by && <b style={tint(by.seat)}>{by.name}: </b>}{l.text}</span></li>
        })}
      </ol>
      {/* Keys stay here, so that typing never moves the map. */}
      <form onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }} onSubmit={(e) => { e.preventDefault(); if (text.trim()) { send({ type: 'chat', text: text.trim() }); setText('') } }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Say something" aria-label="Message to the team" autoComplete="off" enterKeyHint="send" />
        <button disabled={!text.trim()}>Send</button>
      </form>
    </Part>
  )
}

/** The card for what was tapped on the map. Give it the id as key, so that a half-done "Take away" is forgotten. */
export function Picked({ s, flow, id, send, onClose, onFly, onMove, onRemove }: Has & { flow: Flow; id: string; onClose: () => void; onFly: (to: Spot) => void; onMove: (id: string) => void; onRemove: (id: string) => void }) {
  const [sure, setSure] = useState(false), it = chosen(s, id), to = spotOf(s, id)
  if (!it) return null
  const thing = 'item' in it ? it.item : it.link, name = 'item' in it ? title(it.item) : linkTitle(it.link)
  const away = <button className={sure ? 'hud-sure' : ''} onClick={() => (sure ? onRemove(id) : setSure(true))}>{sure ? 'Yes, take it away' : 'Take away'}</button>
  const repair = s.tasks.some((t) => t.kind === 'repair' && t.target === id), fault = !!faultAt(s, id)
  const mend = <button disabled={repair} onClick={() => send({ type: 'repair', id })}>{repair ? 'Repair is planned' : 'Repair'}</button>
  const task = s.tasks.find((t) => t.target === id && t.kind !== 'repair' && t.kind !== 'clean')
  const head = <div className="hud-head"><h2>{name}</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
  if ('link' in it) return (
    <section className="hud-box hud-part hud-picked" aria-label={name}>
      {head}
      <p className={fault ? 'bad' : ''}>{thing.built < 1 ? `Being built, ${percent(thing.built)} done` : fault ? 'Damaged' : 'Finished'}</p>
      {it.link.from && it.link.to && <p className="soft">Joins {endNames(it.link, s.items).join(' and ')}</p>}
      <div className="row">{task && <button onClick={() => send({ type: 'first', task: task.id })}>Build this first</button>}{(fault || repair) && mend}{away}</div>
    </section>
  )
  const p = it.item, how = itemState(p, flow), clean = s.tasks.some((t) => t.kind === 'clean' && t.target === id)
  const unit = s.units.find((u) => u.id === id), needs = p.built >= 1 && !p.off ? unconnected(s.items, s.links).get(id) ?? [] : []
  const { mobile } = CATALOG[p.kind], fresh = p.kind !== 'starship' && untouched(s, p)
  const DOES = { idle: 'Waiting for work', moving: 'On its way', working: 'At work', charging: 'Charging', broken: 'Broken' }
  const job = unit?.task ? s.tasks.find((t) => t.id === unit.task) : undefined
  return (
    <section className="hud-box hud-part hud-picked" aria-label={name}>
      {head}
      <p className={how.tone}>{unit && p.built >= 1 && p.health > 0 && !p.off ? `${DOES[unit.state]}${job ? `: ${taskName(s, job)}` : ''}` : how.text}</p>
      {needs.map((w) => <p key={w.text} className="warn">{w.text}</p>)}
      <dl className="hud-facts">
        <div><dt>Health</dt><dd>{percent(p.health)}<Bar part={p.health} label="Health" /></dd></div>
        {p.kind === 'solar' && <div><dt>Dust</dt><dd>{percent(p.dust ?? 0)}<Bar part={p.dust ?? 0} label="Dust" /></dd></div>}
        {unit && <div><dt>Charge</dt><dd>{percent(unit.charge)}<Bar part={unit.charge} label="Charge" /></dd></div>}
      </dl>
      <div className="row">
        {task && p.built < 1 && <button onClick={() => send({ type: 'first', task: task.id })}>Build this first</button>}
        {p.built >= 1 && (p.health < 1 || fault) && mend}
        {p.kind === 'solar' && p.built >= 1 && <button disabled={clean || !((p.dust ?? 0) >= 0.02)} onClick={() => send({ type: 'clean', id })}>{clean ? 'Cleaning is planned' : 'Clean'}</button>}
        {p.built >= 1 && p.kind !== 'starship' && p.kind !== 'pad' && <button onClick={() => send({ type: 'switch', id, off: !p.off })}>{p.off ? 'Switch on' : 'Switch off'}</button>}
        {to && <button onClick={() => onFly(to)}>Look closer</button>}
        {!mobile && fresh && <button onClick={() => onMove(id)}>Move</button>}
        {(mobile ? p.health >= 1 : fresh) && away}
      </div>
    </section>
  )
}
