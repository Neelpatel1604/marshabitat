// The order for the next Starships. Everybody edits the same one, so it is shown as the server has it, plus your own newest taps.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { CATALOG, GROUPS, type Kind } from '../../plan/catalog'
import type { Link } from '../../plan/links'
import { START } from '../../plan/settings'
import { BEDS, BEDS_AREA, REACTOR, solarPower, WELL } from '../../plan/supply'
import { Icon } from '../../ui/Icons'
import { flowOf } from '../engine'
import { send, useGame } from '../net/room'
import { goalsOf } from '../rules/crew'
import { massOf, roomOf } from '../rules/shipping'
import { CREW, WINDOW_DAYS, type Command, type GameItem, type GameShip, type GameState, type Manifest, type Resource } from '../types'
import { CLOSES, daysText, LAST_CALL, NAMES, num } from './hud/next'
import './orders.css'

const PICTURES = import.meta.glob<string>('../../plan/pictures/*.webp', { query: '?url&no-inline', import: 'default', eager: true })
export const pictureOf = (k: Kind) => PICTURES[`../../plan/pictures/${k}.webp`]

// ---- Editing together

/** One number of the order, such as "kinds.robot" or "stores.food". */
export type Key = `kinds.${Kind}` | `stores.${Resource}`
type Flat = Map<Key, number>
const flat = (m: Manifest): Flat => new Map([...Object.entries(m.kinds).map(([k, n]) => [`kinds.${k}`, n]), ...Object.entries(m.stores).map(([k, n]) => [`stores.${k}`, n])].filter(([, n]) => n) as [Key, number][])
function unflat(f: Flat, crew: number): Manifest {
  const m: Manifest = { kinds: {}, stores: {}, crew }
  for (const [key, n] of f) if (n > 0) { const [part, k] = key.split('.'); (m[part as 'kinds' | 'stores'] as Record<string, number>)[k] = n }
  return m
}

/** Milliseconds. SOON is quicker than a friend can see a change and undo it. */
const PAUSE = 250, LOST = 4000, GUARD = 3000, SOON = 700, TRIES = 20
interface Wires { get(): { state: GameState | null; live: boolean }; send(c: Command): void; now(): number; /** 0 to 1. */ random(): number }

/** An order command replaces the whole order, so two people who tap at the same moment could undo each other.
 *  Each browser therefore looks after its own numbers: it sends only its own changes on top of the newest order,
 *  and when somebody's older copy puts one of them back, it sets that number again. */
export function makeDesk(w: Wires) {
  let code = '', seen: Flat = new Map(), crew = 0, timer: ReturnType<typeof setTimeout> | undefined, version = 0
  /** Taps that haven't been sent. */
  const added: Flat = new Map()
  /** Numbers of yours that got lost on the way and have to be set again. */
  const again: Flat = new Map()
  let flight: { want: Flat; at: number; /** Before your change. */ from: Flat; /** What a friend made of the same number meanwhile. */ theirs: Flat } | null = null
  const guard = new Map<Key, { /** What it was before, newest last. */ past: number[]; to: number; /** When it arrived. */ at: number }>(), tries = new Map<Key, number>()
  const heard = new Set<() => void>()
  const tell = () => { version++; for (const f of heard) f() }
  const base = (k: Key) => again.get(k) ?? flight?.want.get(k) ?? seen.get(k) ?? 0
  const value = (k: Key) => Math.max(0, base(k) + (added.get(k) ?? 0))
  const keys = () => new Set([...seen.keys(), ...added.keys(), ...again.keys(), ...(flight?.want.keys() ?? [])])
  const total = () => unflat(new Map([...keys()].map((k) => [k, value(k)])), crew)
  const clear = () => { clearTimeout(timer); timer = undefined; flight = null; added.clear(); again.clear(); guard.clear(); tries.clear() }
  const wait = (ms = PAUSE) => { timer ??= setTimeout(() => { timer = undefined; push() }, ms) }
  /** Everybody waits a different time, so that the same two don't meet again. */
  const soon = () => wait(PAUSE * (1 + (again.size ? 2 * w.random() : 0)))
  const retry = (k: Key, to: number) => {
    const n = (tries.get(k) ?? 0) + 1
    tries.set(k, n)
    if (n <= TRIES) again.set(k, to); else { again.delete(k); tries.delete(k) }
  }

  function push() {
    if (!added.size && !again.size && !flight) return
    const { state, live } = w.get()
    if (!state || state.phase !== 'playing' || state.day >= CLOSES) { clear(); tell(); return }
    if (!live) { wait(1000); return }
    if (flight) {
      if (w.now() - flight.at < LOST) { wait(); return }
      const { want } = flight
      flight = null
      for (const [k, to] of want) retry(k, to)
    }
    const want: Flat = new Map()
    for (const k of new Set([...added.keys(), ...again.keys()])) if (value(k) !== (seen.get(k) ?? 0)) want.set(k, value(k))
    added.clear(); again.clear()
    if (!want.size) { tell(); return }
    for (const [k, to] of want) { const g = guard.get(k); guard.set(k, { past: [...(g ? [...g.past, g.to] : []), seen.get(k) ?? 0].slice(-12), to, at: Infinity }) }
    // Set before sending, as playing alone answers at once.
    flight = { want, at: w.now(), from: seen, theirs: new Map() }
    wait()
    w.send({ type: 'order', manifest: unflat(new Map([...seen, ...want]), crew) })
    tell()
  }

  return {
    /** The newest state from the server. */
    hear(s: GameState | null) {
      if (!s || s.phase !== 'playing' || s.code !== code || s.day >= CLOSES) { clear(); code = s?.code ?? ''; seen = s ? flat(s.order) : new Map(); crew = s?.order.crew ?? 0; tell(); return }
      const old = seen, now = flat(s.order), changed = [...new Set([...old.keys(), ...now.keys()])].filter((k) => (old.get(k) ?? 0) !== (now.get(k) ?? 0))
      if (!changed.length && s.order.crew === crew) return
      seen = now; crew = s.order.crew
      const t = w.now(), back = changed.filter((k) => { const g = guard.get(k); return g && t >= g.at && t - g.at < GUARD && (old.get(k) ?? 0) === g.to && g.past.includes(now.get(k) ?? 0) })
      // An older copy puts your number back at once, or while it changes something else. A friend who takes it off on purpose changes just that, and later.
      for (const k of back) if (back.length < changed.length || t - guard.get(k)!.at < SOON) retry(k, guard.get(k)!.to)
      for (const [k, to] of again) if ((now.get(k) ?? 0) === to) again.delete(k)
      if (flight) for (const k of changed) {
        const to = flight.want.get(k), n = now.get(k) ?? 0
        if (to !== undefined && n !== to && !guard.get(k)!.past.includes(n)) flight.theirs.set(k, n)
      }
      if (flight && [...flight.want].every(([k, to]) => (now.get(k) ?? 0) === to)) {
        for (const [k, to] of flight.want) {
          guard.get(k)!.at = t
          // Yours has just replaced theirs, so put both together.
          const n = flight.theirs.get(k)
          if (n !== undefined) again.set(k, Math.max(0, n + to - (flight.from.get(k) ?? 0)))
        }
        flight = null
      }
      for (const [k, g] of guard) if (t - g.at > GUARD && !again.has(k)) { guard.delete(k); tries.delete(k) }
      if (again.size || added.size) soon()
      tell()
    },
    /** The server said no: go back to what it has. */
    refused(why = '') {
      if (!flight) return
      // Too many wishes at once: the numbers are fine, so send them again a little later.
      if (/fast/.test(why)) { const { want } = flight; flight = null; for (const [k, to] of want) retry(k, to); clearTimeout(timer); timer = undefined; wait(1000) } else clear()
      tell()
    },
    add(change: Iterable<[Key, number]>) {
      for (const [k, by] of change) { const n = Math.max(-base(k), (added.get(k) ?? 0) + by); if (n) added.set(k, n); else added.delete(k); tries.delete(k) }
      if (added.size) wait()
      tell()
    },
    value, total,
    subscribe(f: () => void) { heard.add(f); return () => { heard.delete(f) } },
    version: () => version,
  }
}

/** Lives on after the screen closes, so that the last taps still arrive. */
const desk = makeDesk({ get: () => { const g = useGame.getState(); return { state: g.state, live: g.status === 'live' } }, send, now: () => performance.now(), random: Math.random })
desk.hear(useGame.getState().state)
useGame.subscribe((g, old) => {
  if (g.state !== old.state) desk.hear(g.state)
  if (g.error && g.error !== old.error) desk.refused(g.error)
})

// ---- What is still missing

const HELPS: Record<string, Key> = { beds: 'kinds.habitat', power: 'kinds.reactor', storm: 'kinds.reactor', spare: 'kinds.reactor', air: 'kinds.well', well: 'kinds.well', radio: 'kinds.antenna', oxygen: 'stores.oxygen', water: 'stores.water', food: 'stores.food', parts: 'stores.parts' }
const STEP: Partial<Record<Resource, number>> = { food: 500, parts: 100, water: 100, oxygen: 50 }

/** What to add so that every goal can be met, once all that you have or ordered is built and joined up. full: not all of it fits. */
export function lacking(s: GameState, order: Manifest): { add: Flat; full: boolean } {
  const add: Flat = new Map(), room = roomOf(s), kinds: Partial<Record<Kind, number>> = { ...s.stock }, stores = { ...s.stores }
  for (const m of [order, ...s.ships.filter((o) => !o.landed).map((o) => o.manifest)]) {
    for (const [k, n] of Object.entries(m.kinds)) kinds[k as Kind] = (kinds[k as Kind] ?? 0) + n
    for (const [k, n] of Object.entries(m.stores)) stores[k as Resource] += n
  }
  // A made-up base where everything stands, works and is joined.
  const items: GameItem[] = s.items.map((p) => ({ ...p, built: 1, health: 1, off: false, dust: 0 }))
  const put = (kind: Kind) => items.push({ id: `new-${items.length}`, kind, n: 1, ...s.site, heading: 0, built: 1, health: 1 })
  for (const [k, n] of Object.entries(kinds)) for (let i = 0; i < n; i++) put(k as Kind)
  let mass = massOf(order), full = false
  const stuck = new Set<Key>()
  for (let i = 0; i < 80; i++) {
    const links = (['cable', 'water'] as const).flatMap((kind) => items.slice(1).map((p, n): Link & { built: number } => ({ id: `${kind}-${n}`, kind, n, from: items[0].id, to: p.id, pts: [], built: 1 })))
    const base: GameState = { ...s, items, links, stores, ships: [], events: [], order: { kinds: {}, stores: {}, crew: 0 } }
    const key = goalsOf(base, flowOf(base)).filter((g) => !g.ok).map((g) => HELPS[g.id]).find((k) => k && !stuck.has(k))
    if (!key) break
    const [part, name] = key.split('.'), n = part === 'kinds' ? 1 : STEP[name as Resource]!
    const more = part === 'kinds' ? massOf({ kinds: { [name]: 1 }, stores: {}, crew: 0 }) : n
    if (mass + more > room) { full = true; stuck.add(key); continue }
    mass += more
    add.set(key, (add.get(key) ?? 0) + n)
    if (part === 'kinds') { put(name as Kind); if (add.get(key)! >= 12) stuck.add(key) } else stores[name as Resource] += n
  }
  return { add, full }
}

// ---- The screen

const t1 = (kg: number) => (kg / 1000).toLocaleString('en', { maximumFractionDigits: 1 })
/** Tonnes for big things and kilograms for small ones. */
const weight = (kg: number) => (kg >= 1000 ? `${t1(kg)} t` : `${num(kg)} kg`)
const kindMass = (k: Kind) => massOf({ kinds: { [k]: 1 }, stores: {}, crew: 0 })
const thing = (k: Key, n: number) => { const [part, name] = k.split('.'); return part === 'kinds' ? `${n} × ${CATALOG[name as Kind].name.toLowerCase()}` : `${weight(n)} of ${NAMES[name as Resource].toLowerCase()}` }

const GIVES: Record<Exclude<Kind, 'starship' | 'pad' | 'solar'>, string> = {
  habitat: `A home for ${BEDS} people. It also makes their oxygen.`,
  greenhouse: `Grows food for about ${Math.round(BEDS_AREA / START.area)} people. Needs a lot of power and water.`,
  storage: 'Room for much more food and spare parts. It comes empty.',
  antenna: 'Talks to Earth. One is enough.',
  reactor: `${REACTOR} kW day and night, also in a dust storm.`,
  well: `About ${WELL} kg of water a day from buried ice.`,
  fuel: 'Makes fuel for the flight home. Needs a lot of power and water.',
  tanks: 'Hold fuel, and some spare water and oxygen.',
  robot: 'Four robots that unpack, build, join and repair.',
  digger: 'Levels the ground and makes roads.',
  truck: 'Helps robots build faster by carrying cargo.',
  rover: 'Drives where you send it. It can’t do any work.',
  garage: 'Charges robots faster than a Starship does.',
}
const gives = (k: Kind, s: GameState) => (k === 'solar' ? `About ${num(solarPower(s.site.lat, 'year'))} kW on average here. Much less in a dust storm.` : GIVES[k as keyof typeof GIVES])
const STORES: { r: Resource; gives: string }[] = [
  { r: 'food', gives: `Packed meals. ${CREW} people eat about 10 kg a day.` },
  { r: 'parts', gives: 'Used up by every repair.' },
  { r: 'water', gives: 'A start until your ice wells work.' },
  { r: 'oxygen', gives: 'A start until your habitats make it.' },
]
const PARTS = GROUPS.map((g) => ({ ...g, kinds: g.kinds.filter((k) => k !== 'starship' && k !== 'pad') })).filter((g) => g.kinds.length)

function Step({ name, value, text, by, full, onAdd }: { name: string; value: number; text: string; by: number; full: boolean; onAdd: (by: number) => void }) {
  const less = Math.min(by, value)
  // Kept reachable at the limits, so that the keyboard doesn't lose its place.
  return (
    <div className="order-step" role="group" aria-label={name}>
      <button aria-label={`Less: ${name}`} aria-disabled={!value} onClick={() => value && onAdd(-less)}><Icon name="minus" /></button>
      <output>{text}</output>
      <button aria-label={`More: ${name}`} aria-disabled={full} onClick={() => !full && onAdd(by)}><Icon name="plus" /></button>
    </div>
  )
}

export function Cargo({ onClose }: { onClose: () => void }) {
  const s = useGame((g) => g.state)
  return s ? <Order s={s} onClose={onClose} /> : null
}

/** Moves the keyboard into a screen that has just opened, and clears an old message. */
export function useOpened() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.focus({ preventScroll: true }); useGame.getState().clearError() }, [])
  return ref
}
/** Why the last wish was refused, or that the line is down. */
export function Trouble() {
  const why = useGame((g) => g.error), lost = useGame((g) => g.status === 'lost')
  return <div role="alert">{(why || lost) && <p className="order-no">{lost ? 'Connection lost. Trying again…' : why}</p>}</div>
}

function Order({ s, onClose }: { s: GameState; onClose: () => void }) {
  useSyncExternalStore(desk.subscribe, desk.version, desk.version)
  const box = useOpened(), order = desk.total(), open = s.day < CLOSES
  const mass = massOf(order), room = roomOf(s), left = Math.max(0, room - mass)
  const add = (k: Key, by: number) => desk.add([[k, by]])
  return (
    <section className="card orders" aria-label="Order cargo" ref={box} tabIndex={-1}>
      <div className="orders-top">
        <div className="top"><h2>Order cargo</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        {open && <>
          <div className="order-sum"><b>{t1(mass)} of {t1(room)} tonnes</b><span className={CLOSES - s.day < 60 ? 'bad' : 'soft'}>Closes in {daysText(CLOSES - s.day)}</span></div>
          <div className={`meter${mass > room ? ' over' : ''}`} role="meter" aria-label="Cargo space used" aria-valuemin={0} aria-valuemax={Math.round(room / 1000)} aria-valuenow={Math.round(mass / 1000)} aria-valuetext={`${t1(mass)} of ${t1(room)} tonnes`}><i style={{ width: `${Math.min(100, (mass / room) * 100)}%` }} /></div>
        </>}
        <Trouble />
      </div>

      {open ? <>
        <p className="soft">Two Starships leave Earth on day {CLOSES} and land on day {WINDOW_DAYS}. Everyone edits this order together.</p>
        <Missing s={s} order={order} />
        <People s={s} />
        {PARTS.map((g) => (
          <div key={g.name} className="order-group">
            <h3>{g.name}</h3>
            <ul>{g.kinds.map((k) => { const n = desk.value(`kinds.${k}`), kg = kindMass(k), { name } = CATALOG[k]; return (
              <li key={k} className={n ? 'some' : undefined}>
                <img src={pictureOf(k)} alt="" width={64} height={47} loading="lazy" />
                <div className="order-what"><b>{name}</b> <small>{weight(kg)}</small><p>{gives(k, s)}</p></div>
                <Step name={name} value={n} text={num(n)} by={1} full={kg > left} onAdd={(by) => add(`kinds.${k}`, by)} />
              </li>) })}</ul>
          </div>
        ))}
        <div className="order-group">
          <h3>Stores</h3>
          <ul>{STORES.map(({ r, gives }) => { const n = desk.value(`stores.${r}`); return (
            <li key={r} className={n ? 'some' : undefined}>
              <div className="order-what"><b>{NAMES[r]}</b> <small>{weight(s.stores[r])} at the base</small><p>{gives}</p></div>
              <Step name={NAMES[r]} value={n} text={weight(n)} by={STEP[r]!} full={STEP[r]! > left} onAdd={(by) => add(`stores.${r}`, by)} />
            </li>) })}</ul>
        </div>
      </> : <>
        <p>The order closed on day {CLOSES}. The ships need {START.flight} days to get here.</p>
        <People s={s} />
        <Coming ships={s.ships.filter((o) => !o.landed)} />
      </>}
    </section>
  )
}

function Missing({ s, order }: { s: GameState; order: Manifest }) {
  // The sums are slow, so they only run again when something that matters has changed.
  const key = JSON.stringify([s.items.map((p) => p.kind), s.stock, order, Object.values(s.stores).map((v) => Math.round(v / 50)), s.ships.map((o) => o.landed)])
  const { add, full } = useMemo(() => lacking(s, order), [key])
  const list = [...add].map(([k, n]) => thing(k, n)).join(', ')
  return (
    <div className="order-tip">
      <p>{list ? <>To meet the safety goals you still need <b>{list}</b>.{full && ' More is needed, but there is no room for it.'}</> : full ? 'More is needed for the safety goals, but there is no room for it. Take something off first.' : 'You have or ordered all that the safety goals need. The rest is building and joining it.'}</p>
      {list && <button onClick={() => desk.add(add)}>Add what’s missing</button>}
    </div>
  )
}

function People({ s }: { s: GameState }) {
  const ship = s.ships.find((o) => !o.landed && o.manifest.crew > 0), can = !s.crew.there && !ship && s.day < LAST_CALL
  const open = useMemo(() => (s.crew.there ? [] : goalsOf(s, flowOf(s)).filter((g) => !g.ok)), [s])
  const on = s.order.crew > 0, late = s.day >= CLOSES, leaves = late ? LAST_CALL : CLOSES
  return (
    <div className="order-people">
      <div className="order-send">
        <div><h3 id="order-people">Send {CREW} people</h3>
          <p className="soft">{s.crew.there ? 'The people are here.' : ship ? `They are on their way, and land on day ${num(ship.lands)}.${open.length ? ' Keep working on the goals below.' : ''}` : !can ? 'The last ship for people has left.'
            : `${late ? 'A small ship leaves' : 'They leave'} on day ${leaves}, ${late ? 'and lands' : 'but only'} if every safety goal is met${late ? ` on day ${leaves + START.flight}` : ' by then'}.`}</p></div>
        {can && <button role="switch" aria-checked={on} aria-labelledby="order-people" onClick={() => send({ type: 'crew', crew: on ? 0 : CREW })}><i aria-hidden="true" /><span>{on ? 'Yes' : 'No'}</span></button>}
      </div>
      {(can || ship) && (open.length ? (
        <details>
          <summary>{can ? 'They can’t go yet' : 'Not safe yet'}: {open.length} {open.length === 1 ? 'goal' : 'goals'} to meet</summary>
          <ul>{open.map((g) => <li key={g.id}><b>{g.text}</b>{g.fix && <span>{g.fix}</span>}</li>)}</ul>
        </details>
      ) : <p className="fine">Every safety goal is met.</p>)}
    </div>
  )
}

function Coming({ ships }: { ships: GameShip[] }) {
  return (
    <div className="order-group">
      <h3>On the way</h3>
      {ships.length ? <ul>{ships.map((o) => (
        <li key={o.id}><div className="order-what"><b>Lands on day {num(o.lands)}</b><p>{[...(o.manifest.crew ? [`${o.manifest.crew} people`] : []), ...[...flat(o.manifest)].map(([k, n]) => thing(k, n))].join(', ')}</p></div></li>
      ))}</ul> : <p className="soft">No ships are on their way.</p>}
    </div>
  )
}
