import { GROUPS, title, type Kind, type Placed } from './catalog'
import type { Warning } from './checks'
import { cargo, payloadOf, standing, windowOf, WINDOWS, type Ship, type Stage } from './growth'
import { linkTitle, unconnected, type Link } from './links'
import { baseOk, type Check, type CheckName, type Safety } from './safety'
import { START, type Settings } from './settings'
import { supplyOf } from './summary'

/** Where a problem is put right: a panel, a group of things to build, or one object. */
export type Place = { open: 'safety' | 'supply' | 'growth'; /** The launch year to show there. */ window?: number } | { build: string } | { select: string } | { land: true }
export interface Fix { text: string; /** What the button says. */ button: string; to: Place; /** Something to add to a young base, not a mistake. */ add?: true }
export interface Step { window: number; year: number; text: string }
export interface Story {
  headline: string
  ready: boolean
  steps: Step[]
  /** Null until there are homes, because nobody can live there before that. */
  supplies: { text: string; ok: boolean } | null
  /** The one thing to do now, or null when nothing is wrong. */
  fix: Fix | null
  /** How many things are wrong, with that one. */
  wrong: number
}

const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '')
const some = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

/** Everyday words for cargo, the most important first. */
const WORDS: { word: string; kinds: Kind[] }[] = [
  { word: 'homes', kinds: ['habitat'] }, { word: 'fuel plant', kinds: ['fuel'] }, { word: 'greenhouse', kinds: ['greenhouse'] }, { word: 'robots', kinds: ['robot', 'digger'] },
  { word: 'power', kinds: ['reactor', 'solar'] }, { word: 'water', kinds: ['well'] }, { word: 'antenna', kinds: ['antenna'] }, { word: 'storage', kinds: ['storage'] }, { word: 'fuel tanks', kinds: ['tanks'] }, { word: 'rover', kinds: ['rover', 'truck', 'garage'] }, { word: 'landing pad', kinds: ['pad'] },
]
/** One line for each launch year that has ships. */
export function stepsOf(items: Placed[], ships: Ship[]): Step[] {
  const seen = new Set<string>()
  let living = 0
  return [...new Set(ships.map((s) => s.window))].sort((a, b) => a - b).map((window) => {
    const kinds = new Set(items.filter((p) => windowOf(p, ships) === window).map((p) => p.kind)), crew = ships.reduce((n, s) => n + (s.window === window ? s.crew : 0), 0)
    const words = WORDS.filter((w) => w.kinds.some((k) => kinds.has(k))), top = words.slice(0, crew ? 2 : 3)
    // New things first, and then "more" once for all the rest.
    const again = top.filter((w) => seen.has(w.word)).map((w) => w.word.replace(/^(greenhouse|fuel plant|landing pad|rover)$/, '$1s')), parts = [...top.filter((w) => !seen.has(w.word)).map((w) => w.word), ...again.map((w, i) => (i ? w : `more ${w}`))]
    words.forEach((w) => seen.add(w.word))
    if (crew) parts.unshift(living ? `${crew} more ${crew === 1 ? 'person' : 'people'}` : `first ${some(crew)}`)
    living += crew
    return { window, year: WINDOWS[window].year, text: and(parts) || 'nothing on board yet' }
  })
}

/** What a young base needs, in the order it makes sense to add it. */
const FIRST: { kinds: Kind[]; text: string; button: string }[] = [
  { kinds: ['reactor', 'solar'], text: 'Add power. Everything else needs it.', button: 'Add power' },
  { kinds: ['well'], text: 'Add an ice well, for water and air.', button: 'Add water' },
  { kinds: ['robot'], text: 'Add robots, to build the base before people come.', button: 'Add robots' },
  { kinds: ['habitat'], text: 'Add a habitat, so people have a home.', button: 'Add a home' },
  { kinds: ['storage', 'greenhouse'], text: 'Add storage or a greenhouse, for food.', button: 'Add food' },
  { kinds: ['fuel'], text: 'Add a fuel plant, so people can fly home.', button: 'Add fuel' },
]
const groupOf = (k: Kind) => GROUPS.find((g) => g.kinds.includes(k))!.name

const FAILS: Record<CheckName, { text: string; open: 'safety' | 'growth' }> = {
  'Landing works': { text: 'Cargo has to land in two different years before people go.', open: 'growth' },
  'The base ran empty': { text: 'The base has to work for a while before people go.', open: 'safety' },
  'The way home is ready': { text: 'There isn’t enough fuel for the flight home.', open: 'safety' },
  'Something can break': { text: 'One breakdown would leave people without something they need.', open: 'safety' },
  'A supply ship can be lost': { text: 'There isn’t enough spare food if a supply ship is lost.', open: 'safety' },
  Radiation: { text: 'Too much radiation on the trip.', open: 'safety' },
}
const failing = (l: Check[]): Fix[] => l.filter((c) => !c.ok).map((c) => ({ text: FAILS[c.name].text, button: 'Fix', to: { open: FAILS[c.name].open } }))
const SHORT: Record<string, { word: string; build?: string }> = { Room: { word: 'room', build: 'Living' }, Oxygen: { word: 'air' }, Power: { word: 'power', build: 'Power' }, Water: { word: 'water', build: 'Supplies' }, Food: { word: 'food', build: 'Living' }, 'Fuel to fly home': { word: 'fuel to fly home', build: 'Supplies' } }

/** The whole plan in a few plain sentences: when it is ready, what comes when, and the one thing to do now. */
export function story(items: Placed[], links: Link[], ships: Ship[], settings: Partial<Settings>, stages: Stage[], safe: Safety, warnings: Map<string, Warning[]>): Story {
  const s = { ...START, ...settings }, steps = stepsOf(items, ships), first = safe.crews[0]
  const placing: Fix[] = [], heavy: Fix[] = []
  const wrong = (id: string, name: string) => {
    const w = warnings.get(id)?.find((x) => x.type !== 'link' && x.type !== 'unknown'), t = w?.text.split(':')[0].replace(/\.$/, '')
    if (t) placing.push({ text: `${name}: ${t[0].toLowerCase()}${t.slice(1)}.`, button: 'Fix', to: { select: id } })
  }
  items.forEach((p) => wrong(p.id, title(p))); links.forEach((l) => wrong(l.id, linkTitle(l)))
  for (const o of ships) {
    const over = cargo(o.id, items, s) - payloadOf(o, s), at = standing(o.id, items)
    if (over > 0.05) heavy.push({ text: `${at ? title(at) : `A ${WINDOWS[o.window].year} ship`} is ${over < 1 ? 'a little' : `${Math.round(over).toLocaleString('en')} ${Math.round(over) === 1 ? 'tonne' : 'tonnes'}`} too heavy.`, button: 'Fix', to: at ? { select: at.id } : { open: 'growth', window: o.window } })
  }
  const has = (kinds: Kind[]) => items.some((p) => kinds.includes(p.kind))
  const add: Fix[] = !has(['starship']) ? [{ text: 'Land a Starship. It brings your cargo.', button: 'Land a Starship', to: { land: true }, add: true }]
    : FIRST.filter((f) => !has(f.kinds)).map((f) => ({ text: f.text, button: f.button, to: { build: groupOf(f.kinds[0]) }, add: true }))
  const loose = [...unconnected(items, links)].filter(([, w]) => w.length), one = items.find((p) => p.id === loose[0]?.[0])
  const join: Fix[] = loose.length ? [{ text: loose.length === 1 && one ? `${title(one)} still has to be connected.` : `${loose.length} things still have to be connected.`, button: 'Connect', to: { select: loose[0][0] } }] : []
  const { short } = supplyOf({ items, links, ships, settings }, stages, null)
  const lacks: Fix[] = short.map((l) => { const b = SHORT[l.name]?.build; return { text: `Not enough ${SHORT[l.name]?.word ?? l.name.toLowerCase()}. ${l.fix ?? ''}`.trim(), button: 'Fix', to: b && /^(Add|Bring)/.test(l.fix ?? '') ? { build: b } : { open: 'supply' } } })
  const late = stages.find((x) => x.late.length), slow: Fix[] = late ? [{ text: `${late.late.length === 1 ? 'One thing' : `${late.late.length} things`} from ${WINDOWS[late.window].year} can’t be built in time.`, button: 'Fix', to: { open: 'growth', window: late.window } }] : []

  // A crew that leaves too early is told to wait, and not to fix what time would.
  const early = first && !baseOk(first.checks) && safe.earliest !== null && safe.earliest > first.window
  const crews: Fix[] = early ? [{ text: `The first people go in ${WINDOWS[first.window].year}, but the base is ready in ${WINDOWS[safe.earliest!].year}.`, button: 'Fix', to: { open: 'safety' } }]
    : first ? failing((safe.crews.find((c) => c.checks.some((k) => !k.ok)) ?? first).checks) : failing(safe.next.checks)
  const crew: Fix[] = first || add.length ? [] : [{ text: 'Nobody is on a ship yet. Add the first people.', button: 'Add people', to: { open: 'safety' }, add: true }]
  const bad = [...placing, ...heavy, ...(add.length ? [] : [...join, ...lacks, ...slow, ...crews])], all = [...placing, ...heavy, ...add, ...bad.slice(placing.length + heavy.length), ...crew]

  const when = add.length ? null : first ? (baseOk(first.checks) ? first.window : null) : safe.earliest
  const checks = first?.checks ?? safe.next.checks, blocks = placing.length + heavy.length + checks.filter((c) => !c.ok).length
  const headline = when === null ? 'Not ready for people yet' : blocks ? `Could be ready for people in ${WINDOWS[when].year}` : `Ready for people in ${WINDOWS[when].year}`
  const words = short.map((l) => SHORT[l.name]?.word ?? l.name.toLowerCase())
  return {
    headline, ready: when !== null && !blocks, steps, fix: all[0] ?? null, wrong: bad.length,
    supplies: !has(['habitat']) ? null : words.length ? { ok: false, text: `Not enough ${and(words)}` } : { ok: true, text: 'Enough food, water, air and power' },
  }
}
