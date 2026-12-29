import { wrapLon } from '../../mars/geo'
import { CATALOG, KINDS, title, type Kind } from '../../plan/catalog'
import { check, metresApart } from '../../plan/checks'
import { soil, tonnes } from '../../plan/growth'
import { canJoin, LINK_KINDS, LINKS, linkTitle, type Link, type Spot } from '../../plan/links'
import { checkLink, corners, course, covers, lengthOf, offset, shift, walk } from '../../plan/route'
import { START } from '../../plan/settings'
import { MOVERS } from '../specs/movers'
import type { GameItem, GameLink, GameState, Rule, Task, TaskKind, Tick, Unit } from '../types'
import { clamp, nextId } from './kit'

/** Nothing may be placed further than this from the middle of the base, in metres. */
export const REACH = 5000
const MOST = 300, MOST_PTS = 60
/** Hours of work a day from one unit: four robots at the plan's rate. */
export const TEAM = 4 * START.robot
/** Digging is counted so that one digger does as many hours a day as a robot team, and moves START.dig tonnes in them. */
export const digHours = (t: number) => (t / START.dig) * TEAM
/** Tonnes to lift. A storage comes empty, as its food is counted in the stores. */
const heavy = (k: Kind) => tonnes(k, { packed: 0 })
export const buildHours = (k: Kind) => (CATALOG[k].mobile ? 0 : heavy(k) * START.setup)
/** From plan/growth, where these are not exported: hours for a metre of cable or pipe, and tonnes of soil for a metre of road. */
const LINE_HOURS = 0.1, ROAD_SOIL = 1.2
/** Every further unit of one kind on the same task adds this much of what the one before it did. Our guess. */
const SHARE = 0.8
/** What a truck adds, in robot teams. It carries cargo to where robots are building. Our guess. */
const TRUCK = 0.5
/** Metres a second, from the checked facts. */
const SPEED = Object.fromEntries(MOVERS.map((m) => [m.kind, m.speed ?? 1])) as Record<Unit['kind'], number>
/** Days of work in a full charge, and full charges a day. Our guesses, kept gentle because the hours above already count daily charging. */
const LASTS = 5, GARAGE = 4, SHIP = 2, SLOW = 0.5, LOW = 0.15
const DAY = 86400

const DOES: Record<TaskKind, Unit['kind'][]> = { unload: ['robot', 'truck'], build: ['robot', 'truck'], link: ['robot'], repair: ['robot'], clean: ['robot'], dig: ['digger'] }
/** Which units can do which work. A truck only helps where robots are already building. */
export const canDo = (u: Pick<Unit, 'kind'>, t: Pick<Task, 'kind'>) => DOES[t.kind].includes(u.kind)

const isUnit = (k: Kind): k is Unit['kind'] => !!CATALOG[k].mobile
const turn = (h: number) => Math.round(((h % 360) + 360) % 360) % 360
const bearing = (a: Spot, b: Spot) => { const [e, n] = offset(a, b); return turn((Math.atan2(e, n) * 180) / Math.PI) }
const tidy = (s: Spot): Spot => ({ lon: +s.lon.toFixed(7), lat: +s.lat.toFixed(7) })
const spotOk = (p: unknown): p is Spot => { const s = p as Spot | null; return !!s && Number.isFinite(s.lon) && Number.isFinite(s.lat) && Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 360 }
const FAR = 'That is too far from the base. Stay within 5 km.'
const itemOf = (s: GameState, id: string | null) => s.items.find((p) => p.id === id)
const broken = (p: GameItem) => p.health <= 0

/** Units hold which task they are on. The lists on the tasks are made from that. */
function crews(s: GameState) {
  const by = new Map(s.tasks.map((t) => [t.id, t]))
  for (const t of s.tasks) t.units = []
  for (const u of s.units) if (u.task) { const t = by.get(u.task); if (t) t.units.push(u.id); else u.task = null }
}
function drop(s: GameState, gone: (t: Task) => boolean) {
  const kept = s.tasks.filter((t) => !gone(t))
  if (kept.length < s.tasks.length) { s.tasks = kept; crews(s) }
}
/** Sends a few units to a task now, as others can take weeks. Those on the least urgent work go first. A team only repairs itself when there is no other. */
function pull(s: GameState, t: Task, count: number) {
  const order = new Map(s.tasks.map((o) => [o.id, o.order])), rank = (u: Unit) => order.get(u.task ?? '') ?? 1e9
  const fit = s.units.filter((u) => u.kind !== 'truck' && canDo(u, t)), on = fit.filter((u) => u.task === t.id).length
  const able = fit.filter((u) => u.task !== t.id && !u.goal && u.state !== 'broken' && rank(u) > t.order).sort((a, b) => Number(a.id === t.target) - Number(b.id === t.target) || rank(b) - rank(a) || b.charge - a.charge)
  for (const u of able.slice(0, Math.max(0, count - on))) u.task = t.id
  crews(s)
}

/** Adds work, or gives back the same work if it is already there. Repairs go before everything else. */
export function addTask(s: GameState, kind: TaskKind, target: string, hours: number): Task {
  const old = s.tasks.find((t) => t.kind === kind && t.target === target)
  if (old) return old
  const urgent = kind === 'repair', orders = s.tasks.map((t) => t.order)
  const order = !orders.length ? 0 : urgent ? Math.min(...orders) - 1 : Math.max(...orders) + 1
  const t: Task = { id: nextId(s, 'task'), kind, target, hours: Number.isFinite(hours) ? Math.max(0, +hours.toFixed(3)) : 0, done: 0, order, units: [] }
  s.tasks.push(t)
  if (urgent) pull(s, t, 1)
  return t
}

const crosses = (l: Link, items: GameItem[]) => checkLink(l, items, undefined).find((w) => w.type === 'overlap')?.text
/** Why something can't stand here, or null when it can. */
function fits(s: GameState, p: GameItem): string | null {
  if (metresApart(p, s.site) > REACH) return FAR
  const all = [...s.items.filter((o) => o.id !== p.id), p]
  const bad = check(p, all, () => undefined).find((w) => w.type === 'overlap' || w.type === 'distance')
  if (bad) return bad.text
  if (CATALOG[p.kind].mobile) return null
  for (const l of s.links) if (crosses(l, all) && !crosses(l, s.items)) return `${linkTitle(l)} would run through a building. Choose another place.`
  return null
}
const linkHours = (l: Link, items: GameItem[]) => { const m = lengthOf(course(l, items)); return l.kind === 'road' ? digHours(m * ROAD_SOIL) : m * LINE_HOURS }
/** Work has begun on this, so it stays where it is. */
const begun = (s: GameState, p: { id: string; built: number }) => p.built > 0 || s.tasks.some((t) => t.target === p.id && t.done > 0)
const damage = (p: GameItem) => 1 - clamp(p.health)
/** Kilograms of spare parts for a repair: half a percent of its mass when it is completely broken. Our guess. */
export const partsFor = (p: GameItem) => Math.round(clamp(heavy(p.kind) * 5 * damage(p), 2, 100))
const LEAK_PARTS = 5
const troubled = (s: GameState, id: string) => s.events.some((e) => e.target === id && e.until > s.day)
const numbered = (list: { kind: string; n: number }[], kind: string) => Math.max(0, ...list.filter((o) => o.kind === kind).map((o) => o.n)) + 1
const GONE = 'That is no longer there.', PICK = 'Choose a place on the map.'

const commands: Rule['commands'] = {
  place(s, c, { player, log }) {
    if (!KINDS.includes(c.kind)) return 'There is no such thing to place.'
    if (c.kind === 'starship') return 'Starships land by themselves.'
    if (!spotOk(c) || !Number.isFinite(c.heading)) return PICK
    if (s.items.length >= MOST) return 'The base is full.'
    // A pad is made from Mars soil, so it needs nothing from a ship.
    const have = s.stock[c.kind] ?? 0, { slope, mobile, name } = CATALOG[c.kind]
    if (have < 1 && c.kind !== 'pad') return `You have no ${name.toLowerCase()} to place. Order one for the next ships.`
    if (slope && Number.isFinite(c.slope) && c.slope! > slope.limit) return `Too steep: about ${c.slope!.toFixed(1)}°. ${slope.why}`
    const p: GameItem = {
      id: nextId(s, c.kind), kind: c.kind, n: numbered(s.items, c.kind),
      ...tidy({ lon: wrapLon(c.lon), lat: c.lat }), heading: turn(c.heading), built: mobile ? 1 : 0, health: 1, ...(c.kind === 'solar' && { dust: 0 }),
    }
    const why = fits(s, p)
    if (why) return why
    if (have > 1) s.stock[c.kind] = have - 1; else delete s.stock[c.kind]
    s.items.push(p)
    if (mobile) s.units.push(unitOf(p))
    else {
      const dig = digHours(soil(c.kind)), build = buildHours(c.kind)
      if (dig) addTask(s, 'dig', p.id, dig)
      if (build) addTask(s, 'build', p.id, build)
    }
    log('info', `${title(p)} placed.`, player.id)
  },
  move(s, c) {
    const p = itemOf(s, c.id)
    if (!p) return GONE
    if (p.kind === 'starship') return 'A Starship can’t be moved.'
    if (!spotOk(c) || !Number.isFinite(c.heading)) return PICK
    const lines = s.links.filter((l) => l.from === p.id || l.to === p.id)
    if (!CATALOG[p.kind].mobile && begun(s, p)) return 'Work on it has started, so it can’t be moved.'
    if (lines.some((l) => begun(s, l))) return 'A line to it has been started, so it can’t be moved.'
    const q = { ...p, ...tidy({ lon: wrapLon(c.lon), lat: c.lat }), heading: turn(c.heading) }, why = fits(s, q)
    if (why) return why
    Object.assign(p, q)
    for (const l of lines) { const t = s.tasks.find((o) => o.target === l.id); if (t) t.hours = +linkHours(l, s.items).toFixed(3) }
  },
  remove(s, c, { player, log }) {
    const p = itemOf(s, c.id)
    if (!p) return GONE
    if (p.kind === 'starship') return 'A Starship can’t be packed away.'
    const lines = s.links.filter((l) => l.from === p.id || l.to === p.id)
    if (CATALOG[p.kind].mobile) { if (p.health < 1) return 'Repair it first.' }
    else if (begun(s, p)) return 'Work on it has started, so it can’t be packed away.'
    if (lines.some((l) => begun(s, l))) return 'A line to it has been started, so it can’t be packed away.'
    const gone = new Set([p.id, ...lines.map((l) => l.id)])
    s.items = s.items.filter((o) => o !== p); s.links = s.links.filter((l) => !gone.has(l.id)); s.units = s.units.filter((u) => u.id !== p.id)
    s.tasks = s.tasks.filter((t) => !gone.has(t.target))
    crews(s)
    if (p.kind !== 'pad') s.stock[p.kind] = (s.stock[p.kind] ?? 0) + 1
    log('info', `${title(p)} packed away.`, player.id)
  },
  link(s, c, { player, log }) {
    if (!LINK_KINDS.includes(c.kind)) return 'There is no such line.'
    if (!Array.isArray(c.pts) || c.pts.length > MOST_PTS || !c.pts.every(spotOk)) return 'That line can’t be drawn.'
    if (c.pts.some((q) => metresApart(q, s.site) > REACH)) return FAR
    if (s.links.length >= MOST) return 'There are too many lines.'
    const name = LINKS[c.kind].name.toLowerCase()
    for (const id of [c.from, c.to]) {
      if (id === null) { if (c.kind !== 'road') return `A ${name} has to join two things.`; continue }
      const p = itemOf(s, id)
      if (!p) return GONE
      if (!canJoin(c.kind, p.kind)) return `${title(p)} can’t be joined to a ${name}.`
    }
    if (c.from === c.to && c.pts.length < 2) return 'Choose where it should go.'
    if (c.kind !== 'road' && s.links.some((l) => l.kind === c.kind && ((l.from === c.from && l.to === c.to) || (l.from === c.to && l.to === c.from)))) return 'Those two are already joined.'
    const l: GameLink = { id: nextId(s, 'link'), kind: c.kind, n: numbered(s.links, c.kind), from: c.from, to: c.to, pts: c.pts.map((q) => tidy({ lon: wrapLon(q.lon), lat: q.lat })), built: 0 }
    if (corners(l, s.items).length < 2 || lengthOf(course(l, s.items)) < 1) return 'That line is too short.'
    const why = crosses(l, s.items)
    if (why) return why
    s.links.push(l)
    // A road is packed soil, so diggers make it.
    addTask(s, l.kind === 'road' ? 'dig' : 'link', l.id, linkHours(l, s.items))
    log('info', `${linkTitle(l)} planned.`, player.id)
  },
  unlink(s, c, { player, log }) {
    const l = s.links.find((o) => o.id === c.id)
    if (!l) return GONE
    s.links = s.links.filter((o) => o !== l)
    drop(s, (t) => t.target === l.id)
    log('info', `${linkTitle(l)} removed.`, player.id)
  },
  send(s, c) {
    const u = s.units.find((o) => o.id === c.unit), p = u && itemOf(s, u.id)
    if (!u || !p) return GONE
    if (c.to === null) { u.goal = null; return }
    if (!spotOk(c.to)) return PICK
    if (metresApart(c.to, s.site) > REACH) return FAR
    if (broken(p)) return `${title(p)} is broken. Repair it first.`
    const to = c.to, wall = s.items.find((o) => o.kind !== 'garage' && o.kind !== 'pad' && covers(o, to, 1))
    if (wall) return `${title(wall)} is in the way.`
    u.goal = tidy({ lon: wrapLon(to.lon), lat: to.lat }); u.task = null
    crews(s)
  },
  assign(s, c) {
    const u = s.units.find((o) => o.id === c.unit), p = u && itemOf(s, u.id)
    if (!u || !p) return GONE
    if (c.task === null) { u.task = null; u.goal = null; crews(s); return }
    const t = s.tasks.find((o) => o.id === c.task)
    if (!t) return 'That work is already done.'
    if (broken(p)) return `${title(p)} is broken. Repair it first.`
    if (!canDo(u, t)) return t.kind === 'dig' ? 'Only a digger can do that.' : u.kind === 'truck' ? 'A truck can only carry cargo to where robots are building.' : `A ${CATALOG[u.kind].name.toLowerCase()} can’t do that. Send robots.`
    if (u.kind === 'truck' && !helped(s, t)) return 'Send robots there first. A truck only helps them.'
    u.task = t.id; u.goal = null
    crews(s)
  },
  first(s, c) {
    const t = s.tasks.find((o) => o.id === c.task)
    if (!t) return 'That work is already done.'
    t.order = Math.min(...s.tasks.map((o) => o.order)) - 1
    pull(s, t, 2)
  },
  repair(s, c, { player, log }) {
    const p = itemOf(s, c.id), l = s.links.find((o) => o.id === c.id)
    if (!p && !l) return GONE
    if (s.tasks.some((t) => t.kind === 'repair' && t.target === c.id)) return 'Robots are already on it.'
    if (p ? p.health >= 1 : !troubled(s, c.id)) return 'Nothing is wrong with it.'
    const parts = p ? partsFor(p) : LEAK_PARTS
    if (s.stores.parts < parts) return `That takes ${parts} kg of spare parts, and you have ${Math.floor(s.stores.parts)} kg.`
    s.stores.parts -= parts
    // Our guess: half a day for one team, and longer for heavy things with a lot of damage.
    addTask(s, 'repair', c.id, p ? clamp(8 + heavy(p.kind) * 2 * damage(p), 8, 60) : 8)
    log('info', `Robots will repair ${p ? title(p) : linkTitle(l!)}.`, player.id)
  },
  clean(s, c) {
    const p = itemOf(s, c.id)
    if (!p) return GONE
    if (p.kind !== 'solar') return 'Only solar fields need cleaning.'
    if (p.built < 1) return 'It isn’t finished yet.'
    if ((p.dust ?? 0) < 0.02) return 'The panels are clean.'
    if (s.tasks.some((t) => t.kind === 'clean' && t.target === p.id)) return 'Robots are already on it.'
    // Our guess: about 100 m² of panels an hour. It is short, so it goes before the long work.
    const t = addTask(s, 'clean', p.id, 10)
    t.order = Math.min(...s.tasks.map((o) => o.order)) - 1
    pull(s, t, 1)
  },
}

const unitOf = (p: GameItem): Unit => ({ id: p.id, kind: p.kind as Unit['kind'], lon: p.lon, lat: p.lat, heading: p.heading, charge: 1, task: null, goal: null, state: 'idle' })
const kindOf = (s: GameState, id: string) => s.units.find((u) => u.id === id)?.kind
const helped = (s: GameState, t: Task) => t.kind === 'unload' || t.units.some((id) => kindOf(s, id) === 'robot')

/** Where a task is: the object, the end of the finished part of a line, or a broken unit. size is how much room to leave. */
function where(s: GameState, t: Task): { at: Spot; size: number } | null {
  const l = s.links.find((o) => o.id === t.target)
  if (l) {
    const c = course(l, s.items)
    if (c.length < 2) return null
    const w = walk(c, 25), k = t.kind === 'repair' ? 0.5 : clamp(t.hours ? t.done / t.hours : 0)
    return { at: w[Math.round(k * (w.length - 1))].at, size: l.kind === 'road' ? 4 : 1 }
  }
  const ship = s.ships.find((o) => o.id === t.target), p = itemOf(s, ship ? ship.item : t.target)
  if (p) return { at: s.units.find((u) => u.id === p.id) ?? p, size: CATALOG[p.kind].radius }
  return ship ? { at: s.site, size: 10 } : null
}
/** A free spot beside something, on a side that differs for every unit so that they don't stand in each other. */
function beside(s: GameState, u: Unit, at: Spot, size: number): Spot {
  const n = s.units.indexOf(u), r = CATALOG[u.kind].radius
  for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 8; k++) {
    const a = n * 2.4 + (k * Math.PI) / 4, d = size + r + 1 + ring * 8, q = shift(at, Math.sin(a) * d, Math.cos(a) * d)
    if (!s.items.some((o) => covers(o, q, r))) return q
  }
  return shift(at, size + r + 1, 0)
}
/** Travels for up to `days`, and gives the days left over. Below 0 means it is not there yet. */
function go(u: Unit, to: Spot, days: number): number {
  const [e, n] = offset(u, to), far = Math.hypot(e, n)
  if (far < 0.5) return days
  const need = far / (SPEED[u.kind] * DAY), k = Math.min(1, days / need)
  u.heading = bearing(u, to)
  Object.assign(u, tidy(k < 1 ? shift(u, e * k, n * k) : to))
  u.charge = Math.max(0, u.charge - Math.min(days, need) / LASTS)
  if (k < 1) { u.state = 'moving'; return -1 }
  return days - need
}
/** Goes next to something and faces it. A unit that is already close stays where it is. */
function reach(s: GameState, u: Unit, at: Spot, size: number, days: number) {
  const d = metresApart(u, at), r = CATALOG[u.kind].radius
  const near = d < size + r + 18 && d >= size + r && !s.items.some((p) => covers(p, u, r - 0.5))
  const left = near ? days : go(u, beside(s, u, at, size), days)
  if (left >= 0) u.heading = bearing(u, at)
  return left
}
/** The nearest garage that has power, or else a Starship, which has its own. */
function charger(s: GameState, u: Unit, t: Tick): { p: GameItem; rate: number } | null {
  let best: { p: GameItem; rate: number } | null = null, near = Infinity
  for (const kind of ['garage', 'starship'] as const) {
    for (const p of s.items) if (p.kind === kind && p.built >= 1 && p.health > 0 && !p.off) {
      const works = kind === 'garage' ? t.flow.works[p.id] ?? 0 : 1, d = metresApart(u, p)
      if (works > 0.1 && d < near) { near = d; best = { p, rate: kind === 'garage' ? GARAGE * works : SHIP } }
    }
    if (best) break
  }
  return best
}

const nameOf = (s: GameState, id: string) => {
  const p = itemOf(s, s.ships.find((o) => o.id === id)?.item ?? id), l = s.links.find((o) => o.id === id)
  return p ? title(p) : l ? linkTitle(l) : 'The ship'
}
/** Adds hours to a task, and finishes it when they are all done. */
function add(s: GameState, k: Task, hours: number, t: Tick) {
  const before = k.hours - k.done, over = before - hours < 1e-3
  k.done = over ? k.hours : +(k.done + hours).toFixed(4)
  const p = itemOf(s, k.target), l = s.links.find((o) => o.id === k.target)
  // Repairs count only at the end, because anything with some health works.
  if (k.kind === 'clean' && p) p.dust = over ? 0 : (p.dust ?? 0) * ((k.hours - k.done) / before)
  if (l && k.kind !== 'repair') l.built = over ? 1 : Math.min(0.999, k.done / k.hours)
  if (over) drop(s, (o) => o === k)
  if (p && (k.kind === 'build' || k.kind === 'dig')) {
    let left = 0, more = false
    for (const o of s.tasks) if (o.target === p.id && (o.kind === 'build' || o.kind === 'dig')) { left += o.hours - o.done; more = true }
    const all = buildHours(p.kind) + digHours(soil(p.kind))
    p.built = more ? clamp(all ? 1 - left / all : 0, 0, 0.999) : 1
  }
  if (!over) return
  const name = nameOf(s, k.target)
  if (k.kind === 'repair') {
    if (p) p.health = 1
    const u = s.units.find((o) => o.id === k.target)
    if (u) u.state = 'idle'
    t.log('good', `${name} is repaired.`)
  } else if (k.kind === 'clean') t.log('good', `${name} is clean.`)
  else if (k.kind === 'unload') t.log('good', `${name} is unloaded.`)
  else if (l || p?.built === 1) t.log('good', `${name} is ready.`)
  else t.log('info', k.kind === 'dig' ? `The digging for ${name} is done.` : `${name} is set up. It still needs digging.`)
}

/** The first task that nobody is on, or else the one with the fewest units. A truck joins the first robots that build. */
function pick(s: GameState, u: Unit, sorted: Task[]): Task | null {
  let best: Task | null = null
  for (const t of sorted) if (canDo(u, t) && s.tasks.includes(t)) {
    if (u.kind === 'truck') { if (helped(s, t)) return t; continue }
    if (!t.units.length) return t
    if (!best || t.units.length < best.units.length) best = t
  }
  return best
}

function step(s: GameState, t: Tick) {
  const items = new Map(s.items.map((p) => [p.id, p])), known = new Set(s.units.map((u) => u.id))
  s.units = s.units.filter((u) => items.has(u.id))
  for (const p of s.items) if (isUnit(p.kind) && p.built >= 1 && !known.has(p.id)) s.units.push(unitOf(p))
  const targets = new Set([...items.keys(), ...s.links.map((l) => l.id), ...s.ships.map((o) => o.id)])
  drop(s, (k) => !targets.has(k.target))
  crews(s)
  const sorted = [...s.tasks].sort((a, b) => a.order - b.order)
  let able = false
  for (const u of s.units) {
    const p = items.get(u.id)!
    if (broken(p) || p.off) {
      if (u.task) { u.task = null; crews(s) }
      if (broken(p)) u.goal = null
      u.state = broken(p) ? 'broken' : 'idle'
      continue
    }
    if (u.kind === 'robot') able = true
    let left = t.days, charging = u.state === 'charging'
    u.state = 'idle'
    for (let n = 0; n < 16 && left > 1e-9; n++) {
      if (charging || u.charge <= LOW) {
        const c = charger(s, u, t), rate = c?.rate ?? SLOW
        if (c) left = reach(s, u, c.p, CATALOG[c.p.kind].radius, left)
        if (left < 0) break
        const d = Math.min(left, (1 - u.charge) / rate)
        u.charge += d * rate; left -= d; u.state = 'charging'; charging = u.charge < 1 - 1e-5
        if (charging) break
        u.charge = 1; u.state = 'idle'
        continue
      }
      // A unit that was sent somewhere waits there until it is told to go back to work.
      if (u.goal) { go(u, u.goal, left); break }
      let k: Task | null = s.tasks.find((o) => o.id === u.task) ?? null
      if (k && u.kind === 'truck' && !helped(s, k)) { k = null; u.task = null; crews(s) }
      if (!k && (k = pick(s, u, sorted))) { u.task = k.id; k.units.push(u.id) }
      if (!k) {
        if (u.charge < 0.9) { charging = true; continue }
        if (metresApart(u, p) > 1) left = go(u, p, left)
        if (left >= 0) u.heading = p.heading
        break
      }
      const own = k.target === u.id
      if (!own) {
        const to = where(s, k)
        if (!to) { const lost = k; drop(s, (o) => o === lost); continue }
        left = reach(s, u, to.at, to.size, left)
        if (left < 0) break
      }
      // Each kind is counted by itself, so a truck never makes the robots slower.
      const place = k.units.filter((id) => kindOf(s, id) === u.kind).indexOf(u.id)
      // A damaged unit works more slowly, down to a quarter.
      const rate = TEAM * SHARE ** Math.max(0, place) * (u.kind === 'truck' ? TRUCK : 1) * (0.25 + 0.75 * clamp(p.health))
      const d = Math.min(left, Math.max(0, u.charge - LOW) * LASTS, (k.hours - k.done) / rate)
      u.charge -= d / LASTS; left -= d
      if (u.charge < LOW + 1e-5) u.charge = LOW
      u.state = 'working'
      add(s, k, d * rate, t)
    }
    u.charge = +clamp(u.charge).toFixed(6)
  }
  // When every robot team is broken, the robots that still move fix their own team, slowly.
  if (!able) {
    const k = sorted.find((o) => o.kind === 'repair' && items.get(o.target)?.kind === 'robot' && s.tasks.includes(o))
    if (k) add(s, k, (TEAM / 4) * t.days, t)
  }
}

export const work: Rule = { step, commands }
