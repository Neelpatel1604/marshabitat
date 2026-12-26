import { CATALOG, KINDS } from './catalog'
import { check } from './checks'
import { firstCargo, people, stages, WINDOWS, type Ship, type Stage } from './growth'
import type { Link } from './links'
import type { Placed } from './catalog'
import { dose, safety } from './safety'
import { SETTING_KEYS, SETTINGS, START, type Settings } from './settings'
import type { Plan } from './store'
import { report, supplies } from './supply'

type Parts = { items: Placed[]; links: Link[]; ships: Ship[]; settings: Partial<Settings> }

/** Who the supply check is for: people on Mars by then, or the next crew while nobody is there yet. */
export function crewOf(ships: Ship[], settings: Partial<Settings>, view: number | null) {
  const living = people(ships, view ?? Infinity), next = Math.min(...ships.filter((s) => s.crew && s.window > (view ?? Infinity)).map((s) => s.window))
  return { waiting: !living, crew: living || (Number.isFinite(next) ? people(ships, next) : settings.first ?? START.first) }
}
/** Supplies in the year being looked at, or for the whole plan, and how many fall short. */
export function supplyOf({ items, links, ships, settings }: Parts, steps: Stage[], view: number | null) {
  const { waiting, crew } = crewOf(ships, settings, view), ok = view === null ? null : steps[view].ready
  const supply = supplies(ok ? items.filter((p) => ok.has(p.id)) : items, ok ? links.filter((l) => ok.has(l.id)) : links, { ...settings, crew })
  return { supply, crew, waiting, short: report(supply).filter((l) => l.state === 'short' && !(waiting && l.name === 'Fuel to fly home')) }
}

export interface Row { name: string; value: string }
const n0 = (v: number) => Math.round(v).toLocaleString('en')

/** The main results of a plan, in the same order for every plan. */
export function summary(plan: Plan): Row[] {
  const s = { ...START, ...plan.settings }, steps = stages(plan.items, plan.links, plan.ships, s), empty = !plan.items.length && !plan.links.length
  const safe = safety(plan.items, plan.links, plan.ships, s, steps), first = safe.crews[0], start = firstCargo(plan.items, plan.ships)
  const { short, crew } = supplyOf(plan, steps, null), checks = (first ?? safe.next).checks, bad = checks.filter((c) => !c.ok)
  const close = plan.items.filter((p) => check(p, plan.items, () => undefined).some((w) => w.type === 'distance' || w.type === 'overlap')).length
  const year = (w: number | null) => (w === null ? 'Never' : String(WINDOWS[w].year))
  return [
    { name: 'First cargo leaves', value: start === null ? 'Not planned' : year(start) },
    { name: 'Base ready for people', value: empty ? 'Never' : safe.earliest === null ? `Not by ${WINDOWS.at(-1)!.year}` : year(safe.earliest) },
    { name: 'First crew leaves', value: first ? `${year(first.window)}, ${first.crew} ${first.crew === 1 ? 'person' : 'people'}` : 'Not planned' },
    { name: 'Safety checks passed', value: `${checks.length - bad.length} of ${checks.length}` },
    { name: 'Checks that fail', value: bad.map((c) => c.name).join(', ') || 'None' },
    { name: 'Radiation for one trip', value: `${n0(dose(s).total)} mSv` },
    { name: `Short of supplies`, value: empty ? 'Everything' : `${short.map((l) => l.name).join(', ') || 'Nothing'} (for ${crew})` },
    { name: 'People by the end', value: n0(people(plan.ships, Infinity)) },
    { name: 'Cargo and crew ships', value: n0(plan.ships.length) },
    { name: 'Cargo sent', value: `${n0(steps.reduce((a, t) => a + t.cargo, 0))} tonnes` },
    { name: 'Too close together', value: close ? `${close} ${close === 1 ? 'object' : 'objects'}` : 'None' },
  ]
}
/** How many of each thing, where either plan has any. */
export function counts(a: Plan, b: Plan): { name: string; a: number; b: number }[] {
  const n = (p: Plan, k: string) => p.items.filter((o) => o.kind === k).length
  return KINDS.map((k) => ({ name: CATALOG[k].name, a: n(a, k), b: n(b, k) })).filter((r) => r.a || r.b)
}
/** Sliders set differently. These change the results without the base being any different. */
export function changed(a: Plan, b: Plan): { name: string; a: string; b: string }[] {
  const of = (p: Plan, k: (typeof SETTING_KEYS)[number]) => `${(p.settings[k] ?? START[k]).toLocaleString('en')}${SETTINGS[k].unit === '%' ? '%' : SETTINGS[k].unit && ` ${SETTINGS[k].unit}`}`
  return SETTING_KEYS.filter((k) => (a.settings[k] ?? START[k]) !== (b.settings[k] ?? START[k])).map((k) => ({ name: SETTINGS[k].name, a: of(a, k), b: of(b, k) }))
}
