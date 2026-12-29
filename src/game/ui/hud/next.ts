// What the play screen says, worked out from the state. Nothing here needs a browser, the engine or the connection.
import { CATALOG, title, type Kind } from '../../../plan/catalog'
import { LINKS, linkTitle, reached, type LinkKind, type Spot } from '../../../plan/links'
import { START } from '../../../plan/settings'
import type { Command, Flow, GameEvent, GameItem, GameLink, GameState, Goal, Job, Resource, Task } from '../../types'
import { LATEST, RESERVE, type CrewState, type Need } from '../../rules/crew'
import { LAST_DAY, RESOURCES, WINDOW_DAYS } from '../../types'

export type Tone = 'ok' | 'warn' | 'bad'
export type Panel = 'cargo' | 'robots'
/** A button beside a line of advice. */
export type Act = { label: string } & ({ do: 'pick'; kind: Kind } | { do: 'draw'; line: LinkKind } | { do: 'open'; what: Panel } | { do: 'fly'; to: Spot; id?: string } | { do: 'send'; c: Command })
export interface Next { text: string; tone: Tone; act?: Act }

export const NAMES: Record<Resource | 'power', string> = { power: 'Power', energy: 'Battery', oxygen: 'Oxygen', water: 'Water', food: 'Food', fuel: 'Fuel', parts: 'Spare parts' }
export const JOB_NAMES: Record<Job, string> = { power: 'Power', supplies: 'Supplies', builder: 'Builder', robots: 'Robots' }

const lower = (s: string) => s[0].toLowerCase() + s.slice(1)
export const num = (v: number) => (Number.isFinite(v) ? Math.round(v) : 0).toLocaleString('en')
const short = (v: number) => (Math.abs(v) < 10 ? (Math.round(v * 10) / 10).toLocaleString('en') : num(v))
export function amount(r: Resource, v: number) {
  const big = Math.abs(v) >= (r === 'energy' ? 10000 : 1000)
  return big ? `${short(v / 1000)} ${r === 'energy' ? 'MWh' : 't'}` : `${num(v)} ${r === 'energy' ? 'kWh' : 'kg'}`
}
export const daysText = (d: number) => (d < 1 ? 'less than a day' : Math.floor(d) === 1 ? '1 day' : `${num(Math.floor(d))} days`)
export const percent = (v: number) => `${Math.round(Math.min(1, Math.max(0, v || 0)) * 100)}%`

/** Trend is the change in a day. Tiny changes count as steady. */
export function trendOf(r: Resource, flow: Flow): { way: 'up' | 'down' | 'flat'; text: string } {
  const by = flow.made[r] - flow.used[r], size = Math.max(flow.made[r], flow.used[r])
  if (!(Math.abs(by) > Math.max(0.05, size * 0.01))) return { way: 'flat', text: 'steady' }
  return { way: by > 0 ? 'up' : 'down', text: `${by > 0 ? '+' : '−'}${amountPerDay(r, Math.abs(by))} a day` }
}
const amountPerDay = (r: Resource, v: number) => (v < 10 ? `${short(v)} ${r === 'energy' ? 'kWh' : 'kg'}` : amount(r, v))
/** Days until empty, or null when it isn't running down. */
export function leftOf(r: Resource, s: GameState, flow: Flow): number | null {
  // The same margin as in rules/economy, as sums never come out exactly even.
  if (!(flow.used[r] - flow.made[r] > 1e-6)) return null
  const d = s.stores[r] <= 0 ? 0 : flow.left[r]
  return Number.isFinite(d) ? d : null
}
/** A battery is meant to run for hours, the other stores for weeks. */
export function toneOf(r: Resource, s: GameState, flow: Flow): Tone {
  const d = leftOf(r, s, flow)
  if (d === null) return 'ok'
  const [bad, warn] = r === 'energy' ? [0.5, 2] : [15, 45]
  return d < bad ? 'bad' : d < warn ? 'warn' : 'ok'
}
export const powerTone = (flow: Flow): Tone => (flow.power.need <= 0 || flow.power.share >= 0.999 ? 'ok' : flow.power.share < 0.7 ? 'bad' : 'warn')

/** The name of whatever an id belongs to. */
export function nameOf(s: GameState, id: string | null | undefined): string | null {
  if (!id) return null
  const p = s.items.find((o) => o.id === id)
  if (p) return title(p)
  const l = s.links.find((o) => o.id === id)
  if (l) return linkTitle(l)
  const ship = s.ships.find((o) => o.id === id)
  return ship ? (nameOf(s, ship.item) ?? 'Starship') : null
}
/** Where it is now, or null when it has no place on the map. */
export function spotOf(s: GameState, id: string | null | undefined): Spot | null {
  if (!id) return null
  const p = s.units.find((o) => o.id === id) ?? s.items.find((o) => o.id === id)
  if (p) return { lon: p.lon, lat: p.lat }
  const l = s.links.find((o) => o.id === id)
  if (l) return l.pts[Math.floor(l.pts.length / 2)] ?? spotOf(s, s.items.find((o) => o.id === l.from || o.id === l.to)?.id)
  const ship = s.ships.find((o) => o.id === id)
  return ship?.item ? spotOf(s, ship.item) : null
}

const DOING: Record<Task['kind'], string> = { unload: 'Unload', build: 'Build', link: 'Build', dig: 'Dig for', repair: 'Repair', clean: 'Clean' }
export const taskName = (s: GameState, t: Task) => `${t.kind === 'dig' && s.links.some((l) => l.id === t.target) ? 'Build' : DOING[t.kind]} ${nameOf(s, t.target) ?? 'something'}`
export const taskPart = (t: Task) => (t.hours > 0 ? Math.min(1, Math.max(0, t.done / t.hours)) : 0)
export const inOrder = (s: GameState) => [...s.tasks].sort((a, b) => a.order - b.order)
const planned = (s: GameState, kind: Task['kind'], id: string) => s.tasks.some((t) => t.kind === kind && t.target === id)

/** Going on now. JSON turns an endless event's end into null. */
export const activeEvents = (s: GameState) => s.events.filter((e) => e.from <= s.day && ((e.until as number | null) === null || e.until > s.day))
export const eventEnds = (s: GameState, e: GameEvent) => ((e.until as number | null) === null || e.until - s.day > 900 ? null : `${daysText(e.until - s.day)} left`)

export interface Moment { text: string; day: number }
/** Ships leave Earth this long before they land. Cargo can be ordered until then, and people can come on one later ship. The same sums as in rules/shipping. */
export const CLOSES = WINDOW_DAYS - START.flight, LAST_CALL = LATEST - START.flight
const flying = (s: GameState) => s.crew.there > 0 || s.ships.some((x) => x.manifest.crew > 0)
/** The next day that matters. */
export function nextMoment(s: GameState): Moment {
  const all: Moment[] = [{ text: 'The order closes', day: CLOSES }, { text: 'The game ends', day: LAST_DAY }]
  for (const x of s.ships) if (!x.landed) all.push({ text: x.manifest.crew > 0 ? 'People land' : 'The next ship lands', day: x.lands })
  if (!flying(s)) all.push({ text: 'Last chance to send people', day: LAST_CALL }, { text: 'Last day for people to land', day: LATEST })
  return all.filter((m) => m.day > s.day).sort((a, b) => a.day - b.day)[0] ?? all[1]
}
export const momentText = (s: GameState, m: Moment) => (m.day <= s.day ? `${m.text} now` : `${m.text} in ${daysText(m.day - s.day)}`)

/** A line that is missing: to something that needs it, or from a source that nothing uses yet. */
export function missingLine(s: GameState): { line: LinkKind; item: GameItem; source: boolean } | null {
  for (const line of ['cable', 'water', 'gas'] as const) {
    const { makes, uses } = LINKS[line], users = s.items.filter((p) => uses.includes(p.kind)), sources = s.items.filter((p) => makes.includes(p.kind))
    if (!sources.length || !users.length) continue
    const fed = reached(line, s.items, s.links), item = users.find((p) => !fed.has(p.id))
    if (item) return { line, item, source: false }
    const loose = sources.find((p) => !s.links.some((l) => l.kind === line && (l.from === p.id || l.to === p.id)))
    if (loose) return { line, item: loose, source: true }
  }
  return null
}

/** The base can't live without these, so they are placed first, in this order. */
const FIRST: Kind[] = ['reactor', 'well', 'habitat']
const THEN: Kind[] = ['solar', 'robot', 'digger', 'truck', 'fuel', 'tanks', 'storage', 'greenhouse', 'garage', 'antenna', 'pad', 'rover', 'starship']
export const waiting = (s: GameState) => [...FIRST, ...THEN].filter((k) => (s.stock[k] ?? 0) > 0)
const pick = (s: GameState, k: Kind): Next => {
  const n = s.stock[k] ?? 0, name = lower(CATALOG[k].name)
  return { text: n > 1 ? `Place a ${name}. ${num(n)} are unpacked.` : `Place the ${name}. It is unpacked.`, tone: 'ok', act: { label: 'Place it', do: 'pick', kind: k } }
}
const emptyOrder = (s: GameState) => !s.order.crew && ![...Object.values(s.order.kinds), ...Object.values(s.order.stores)].some((n) => (n ?? 0) > 0)
const NEED: Record<Need, string> = {
  heat: 'Get a habitat working, with power.',
  oxygen: 'Check that the habitats have power and water.', water: 'Check that the ice wells have power.', food: 'Order more food, or build a greenhouse.',
}

/** A fault going on at this target, such as a leaking pipe, that robots can repair. */
export const faultAt = (s: GameState, id: string) => activeEvents(s).find((e) => (e.kind === 'leak' || e.kind === 'breakdown') && e.target === id)
/** The most useful repair that nobody has asked for yet. */
function repairStep(s: GameState): Next | null {
  const ask = (id: string, text: string): Next => ({ text: `${text} Send robots to repair it.`, tone: 'bad', act: { label: 'Repair', do: 'send', c: { type: 'repair', id } } })
  const hurt = s.items.filter((p) => p.built >= 1 && p.health < 0.5 && !planned(s, 'repair', p.id)).sort((a, b) => a.health - b.health)[0]
  if (hurt) return ask(hurt.id, `${title(hurt)} is ${hurt.health <= 0 ? 'broken' : 'damaged'}.`)
  const e = activeEvents(s).find((o) => o.target && faultAt(s, o.target) && !planned(s, 'repair', o.target) && nameOf(s, o.target))
  return e ? ask(e.target!, `${nameOf(s, e.target)} ${e.kind === 'leak' ? 'is leaking' : 'has a fault'}.`) : null
}
const isSource = (p: GameItem) => p.kind === 'reactor' || p.kind === 'solar'
/** Why power is short, and what helps. Building more comes last, as often the power is there but doesn't arrive yet. */
function powerStep(s: GameState, ask: Act | undefined): Next {
  const wait = (text: string, target: string): Next => {
    const task = s.tasks.find((t) => t.target === target), first = inOrder(s)[0]
    return { text, tone: 'warn', act: task && task !== first ? { label: 'Do it first', do: 'send', c: { type: 'first', task: task.id } } : undefined }
  }
  const off = s.items.find((p) => isSource(p) && p.built >= 1 && p.off)
  if (off) return { text: `Power is short, and ${lower(title(off))} is switched off.`, tone: 'warn', act: { label: 'Switch it on', do: 'send', c: { type: 'switch', id: off.id, off: false } } }
  const broken = s.items.find((p) => isSource(p) && p.health < 0.5 && planned(s, 'repair', p.id))
  if (broken) return wait(`Power is short until ${lower(title(broken))} is repaired.`, broken.id)
  const cable = s.links.find((l) => l.kind === 'cable' && l.built < 1)
  if (cable) return wait(`Power is short until ${lower(linkTitle(cable))} is finished.`, cable.id)
  const source = s.items.find((p) => isSource(p) && p.built < 1)
  if (source) return wait(`Power is short until ${lower(title(source))} is built.`, source.id)
  const more = (['reactor', 'solar'] as const).find((k) => s.stock[k])
  if (more) return { ...pick(s, more), text: `Power is short. Place another ${lower(CATALOG[more].name)}.`, tone: 'warn' }
  return { text: `Power is short. Switch something off${ask ? ', or order more power' : ''}.`, tone: 'warn', act: ask }
}
function gapStep(s: GameState): Next | null {
  const gap = missingLine(s)
  return gap && { text: `${title(gap.item)} ${gap.source ? 'isn’t joined to anything yet' : `has no ${LINKS[gap.line].carries}`}. Join it with a ${lower(LINKS[gap.line].name)}.`, tone: 'warn', act: { label: 'Draw it', do: 'draw', line: gap.line } }
}
/** What people are short of, when they are in danger. */
function dangerOf(s: GameState, flow: Flow): { need: Need; text: string } | null {
  // Something has already run out, and people live on their emergency reserve.
  const low = Object.entries((s.crew as CrewState).low ?? {}).filter(([, a]) => a.calm === 0).sort(([, a], [, b]) => b.used - a.used)[0] as [Need, { used: number }] | undefined
  if (low) {
    const [need, { used }] = low, rest = RESERVE - used
    return { need, text: `${need === 'heat' ? 'There is no warm habitat for everyone' : `${NAMES[need]} has run out`}. ${rest > 0 ? `The emergency reserve lasts ${daysText(rest)}.` : 'The emergency reserve is gone.'}` }
  }
  if (s.crew.there > 0) for (const need of ['oxygen', 'water', 'food'] as const) if (toneOf(need, s, flow) === 'bad') {
    const d = leftOf(need, s, flow)!
    return { need, text: `${NAMES[need]} ${d <= 0 ? 'has run out' : `runs out in ${daysText(d)}`}.` }
  }
  return null
}

/** The one thing to do now. The first that fits wins, so the most urgent come first. */
export function nextStep(s: GameState, flow: Flow, goals: Goal[]): Next {
  const soon = CLOSES > s.day ? CLOSES - s.day : null, order: Act = { label: 'Open the order', do: 'open', what: 'cargo' }, ask = soon === null ? undefined : order
  const danger = dangerOf(s, flow), repair = repairStep(s), short = powerTone(flow) !== 'ok'
  if (danger) {
    // The cause, when it is known, says more than general advice. Food rarely depends on power or pipes.
    const fix = repair ?? (danger.need === 'food' ? null : gapStep(s) ?? (short ? powerStep(s, ask) : null))
    return { text: `${danger.text} ${fix?.text ?? NEED[danger.need]}`, tone: 'bad', act: fix ? fix.act : danger.need === 'food' ? ask : undefined }
  }
  if (repair) return repair
  if (soon !== null && soon < 90 && emptyOrder(s)) return { text: `The order closes in ${daysText(soon)}, and it is empty.`, tone: 'warn', act: order }
  if (soon === null && !flying(s) && !s.order.crew && s.day < LAST_CALL) return { text: `The last ship for people leaves in ${daysText(LAST_CALL - s.day)}. Ask for them now.`, tone: 'warn', act: order }
  const dusty = s.items.find((p) => p.kind === 'solar' && p.built >= 1 && (p.dust ?? 0) > 0.4 && !planned(s, 'clean', p.id))
  if (dusty) return { text: `Dust covers ${lower(title(dusty))}. Send robots to clean it.`, tone: 'warn', act: { label: 'Clean', do: 'send', c: { type: 'clean', id: dusty.id } } }

  // Early on, power is short only because nothing is joined yet, so that advice comes first.
  const gap = gapStep(s), stock = waiting(s), first = stock.find((k) => FIRST.includes(k))
  if (gap) return gap
  if (first && !s.items.some((p) => p.kind === first)) return pick(s, first)
  if (short) return powerStep(s, ask)
  if (stock.length) return pick(s, stock[0])
  if (s.tasks.length && s.units.length && s.units.every((u) => u.state === 'broken')) return { text: 'All robots are broken, so no work gets done.', tone: 'bad', act: { label: 'See the robots', do: 'open', what: 'robots' } }
  if (s.speed === 0) return { text: 'Time is stopped. Start it to let the robots work.', tone: 'ok', act: { label: 'Start', do: 'send', c: { type: 'speed', speed: 1 } } }
  if (soon !== null && emptyOrder(s)) return { text: 'Choose what the next ships bring.', tone: 'ok', act: order }
  const goal = goals.find((g) => !g.ok)
  if (!goal && goals.length && !flying(s) && !s.order.crew && s.day < LAST_CALL) return { text: 'The base is ready. Ask for people on the next ship.', tone: 'ok', act: order }
  const job = inOrder(s)[0]
  if (job) return { text: `Robots are at work: ${lower(taskName(s, job))}.`, tone: 'ok', act: s.speed < 4 ? { label: 'Speed up', do: 'send', c: { type: 'speed', speed: s.speed === 1 ? 2 : 4 } } : undefined }
  if (goal) return { text: goal.fix || goal.text, tone: 'ok' }
  return { text: 'All is well. Keep the stores full, and fix what breaks.', tone: 'ok' }
}

/** Fixed things can be moved or packed away only before work on them or on a line to them has begun, as in rules/work. */
export const untouched = (s: GameState, p: GameItem) => !(p.built > 0) && !s.links.some((l) => (l.from === p.id || l.to === p.id) && l.built > 0) && !s.tasks.some((t) => t.target === p.id && t.done > 0)
/** One line on how an item is doing. */
export function itemState(p: GameItem, flow: Flow): { text: string; tone: Tone } {
  if (p.built < 1) return { text: `Being built, ${percent(p.built)} done`, tone: 'ok' }
  if (p.health <= 0) return { text: 'Broken', tone: 'bad' }
  if (p.off) return { text: 'Switched off', tone: 'warn' }
  const w = flow.works[p.id]
  if (w === undefined) return { text: 'Ready', tone: 'ok' }
  return w <= 0.005 ? { text: 'Not working', tone: 'bad' } : w >= 0.995 ? { text: 'Working well', tone: 'ok' } : { text: `Working at ${percent(w)}`, tone: w < 0.5 ? 'bad' : 'warn' }
}
/** Found by id, as the map knows no more than that. */
export function chosen(s: GameState, id: string | null): { item: GameItem } | { link: GameLink } | null {
  const item = s.items.find((p) => p.id === id), link = s.links.find((l) => l.id === id)
  return item ? { item } : link ? { link } : null
}
/** The battery is shown with the power. */
export const CHIPS = RESOURCES.filter((r) => r !== 'energy')
