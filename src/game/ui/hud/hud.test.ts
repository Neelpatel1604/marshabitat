import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Kind } from '../../../plan/catalog'
import type { LinkKind } from '../../../plan/links'
import { newGame } from '../../rules/start'
import { RESOURCES, type Flow, type GameItem, type GameState, type Resource, type Task } from '../../types'
import { activeEvents, amount, chosen, CLOSES, daysText, itemState, LAST_CALL, leftOf, missingLine, momentText, nextMoment, nextStep, powerTone, spotOf, taskPart, toneOf, trendOf } from './next'
import { Alerts, Chips, Clock, Goals, NextLine, Picked, Stock, Team, Work } from './Panels'

const all = (v: number) => Object.fromEntries(RESOURCES.map((r) => [r, v])) as Record<Resource, number>
const flowWith = (o: Partial<Flow> = {}): Flow => ({ made: all(0), used: all(0), power: { made: 40, need: 20, share: 1 }, left: all(Infinity), beds: 0, works: {}, ...o })
const item = (kind: Kind, o: Partial<GameItem> = {}): GameItem => ({ id: `${kind}-1`, kind, n: 1, lon: 10, lat: 20, heading: 0, built: 1, health: 1, ...o })
const line = (kind: LinkKind, from: string, to: string) => ({ id: `${kind}-${from}-${to}`, kind, n: 1, from, to, pts: [], built: 1 })
const task = (o: Partial<Task> = {}): Task => ({ id: 't1', kind: 'build', target: 'well-1', hours: 10, done: 4, order: 1, units: [], ...o })
const game = (o: Partial<GameState> = {}): GameState => ({ ...newGame('ABCDEF', 1, { lon: 10, lat: 20 }), phase: 'playing', speed: 1, day: 10, stores: all(500), ...o })
const people = { there: 4, lost: 0, health: 1, dose: 0 }
const ordered = { kinds: { solar: 1 }, stores: {}, crew: 0 }
const why = (s: GameState, f = flowWith(), goals = [{ id: 'a', text: 'Beds', ok: false, part: 0, fix: 'Build a habitat.' }]) => nextStep(s, f, goals)

describe('words and numbers', () => {
  it('writes amounts and days plainly', () => {
    expect(amount('water', 640.4)).toBe('640 kg')
    expect(amount('food', 7500)).toBe('7.5 t')
    expect(amount('energy', 2400)).toBe('2,400 kWh')
    expect([0.4, 1.9, 12.7].map(daysText)).toEqual(['less than a day', '1 day', '12 days'])
  })
  it('counts days left only when a store runs down', () => {
    const s = game(), f = flowWith({ used: { ...all(0), water: 10 }, left: { ...all(Infinity), water: 12 } })
    expect([leftOf('water', s, f), toneOf('water', s, f), trendOf('water', f).text]).toEqual([12, 'bad', '−10 kg a day'])
    expect([leftOf('food', s, f), toneOf('food', s, f), trendOf('food', f).way]).toEqual([null, 'ok', 'flat'])
    expect(leftOf('water', game({ stores: all(0) }), f)).toBe(0)
    expect(leftOf('food', game({ stores: all(0) }), flowWith({ used: all(1 + 1e-9), made: all(1) }))).toBeNull()
    // Nobody eats yet, so an empty store is no alarm.
    expect(toneOf('food', game({ stores: all(0) }), f)).toBe('ok')
  })
  it('judges power by the share met, not by what is made', () => {
    expect(powerTone(flowWith({ power: { made: 90, need: 40, share: 0.5 } }))).toBe('bad')
    expect(powerTone(flowWith({ power: { made: 0, need: 0, share: 0 } }))).toBe('ok')
  })
})

describe('the next day that matters', () => {
  it('goes from the order to the landing to the end', () => {
    const ship = { id: 'ship-9', window: 1, lands: 780, landed: false, manifest: { ...ordered, crew: 4 }, item: null }
    expect(nextMoment(game())).toEqual({ text: 'The order closes', day: CLOSES })
    expect(nextMoment(game({ day: CLOSES }))).toEqual({ text: 'Last chance to send people', day: LAST_CALL })
    expect(nextMoment(game({ day: CLOSES, ships: [ship] }))).toEqual({ text: 'People land', day: 780 })
    expect(nextMoment(game({ day: 800 })).day).toBe(840)
    const end = game({ day: 1500, crew: people })
    expect(momentText(end, nextMoment(end))).toBe('The game ends in 60 days')
  })
})

describe('the next step', () => {
  it('leads through the start', () => {
    expect(why(game({ stock: { solar: 2, reactor: 1, well: 1 } })).act).toMatchObject({ do: 'pick', kind: 'reactor' })
    expect(why(game({ stock: { solar: 2, well: 1 }, items: [item('reactor')] })).act).toMatchObject({ do: 'pick', kind: 'well' })
    const both = [item('reactor'), item('well')]
    expect(why(game({ stock: { solar: 2 }, items: both })).act).toMatchObject({ do: 'draw', line: 'cable' })
    expect(why(game({ stock: { solar: 2 }, items: both, links: [line('cable', 'reactor-1', 'well-1')] })).act).toMatchObject({ do: 'pick', kind: 'solar' })
  })
  it('puts danger first', () => {
    const f = flowWith({ used: { ...all(0), oxygen: 4 }, left: { ...all(Infinity), oxygen: 3 } }), stock = { solar: 1 }
    expect(why(game({ stock, crew: people }), f)).toMatchObject({ tone: 'bad', text: expect.stringContaining('Oxygen runs out in 3 days') })
    const crew = { ...people, low: { water: { used: 4, calm: 0 } } }
    expect(why(game({ stock, crew }), f).text).toContain('Water has run out. The emergency reserve lasts 10 days.')
    const broken = [item('reactor', { health: 0 })]
    expect(why(game({ stock, items: broken })).act).toMatchObject({ do: 'send', c: { type: 'repair', id: 'reactor-1' } })
    expect(why(game({ stock, items: broken, tasks: [task({ kind: 'repair', target: 'reactor-1' })] })).act).toMatchObject({ do: 'pick' })
  })
  it('sends players to the order only while it is open', () => {
    const f = flowWith({ power: { made: 10, need: 20, share: 0.5 } })
    expect(why(game({ day: CLOSES - 20 })).text).toContain('closes in 20 days')
    expect(why(game(), f).act).toMatchObject({ do: 'open' })
    expect(why(game({ day: 1000, crew: people }), f).act).toBeUndefined()
  })
  it('finds out why power is short before asking for more', () => {
    const f = flowWith({ power: { made: 40, need: 10, share: 0 } }), items = [item('reactor'), item('well')], cable = { ...line('cable', 'reactor-1', 'well-1'), built: 0.3 }
    const tasks = [task({ id: 'other', target: 'x', order: 0 }), task({ id: 'c', kind: 'link', target: cable.id, order: 1 })], base = { stock: { solar: 2 }, items, links: [cable], tasks }
    expect(why(game(base), f)).toMatchObject({ text: 'Power is short until power cable 1 is finished.', act: { c: { type: 'first', task: 'c' } } })
    const links = [{ ...cable, built: 1 }]
    expect(why(game({ ...base, links }), f).act).toMatchObject({ do: 'pick', kind: 'solar' })
    expect(why(game({ ...base, links, items: [item('reactor', { off: true }), item('well')] }), f).act).toMatchObject({ c: { type: 'switch', off: false } })
    expect(why(game({ ...base, links, items: [item('reactor', { built: 0.5 }), item('well')] }), f).text).toContain('until reactor 1 is built')
  })
  it('keeps the alarm, but offers what fixes it', () => {
    const crew = { ...people, low: { water: { used: 4, calm: 0 } } }, n = why(game({ crew, items: [item('reactor', { health: 0 }), item('well')] }))
    expect(n.text).toMatch(/^Water has run out.*Reactor 1 is broken/)
    expect(n.act).toMatchObject({ c: { type: 'repair', id: 'reactor-1' } })
  })
  it('puts deadlines before missing lines', () => {
    const items = [item('reactor'), item('tanks')]
    expect(why(game({ items, day: CLOSES - 20 })).text).toContain('The order closes')
    expect(why(game({ items, day: CLOSES + 5 })).text).toContain('The last ship for people leaves')
  })
  it('offers to repair a leaking pipe', () => {
    const pipe = line('water', 'well-1', 'habitat-1'), events = [{ id: 'e', kind: 'leak' as const, from: 1, until: 90, strength: 1, text: 'Leak', target: pipe.id }]
    const s = game({ items: [item('well'), item('habitat')], links: [pipe], events })
    expect(why(s)).toMatchObject({ text: expect.stringContaining('Water pipe 1 is leaking'), act: { c: { type: 'repair', id: pipe.id } } })
    expect(why({ ...s, tasks: [task({ kind: 'repair', target: pipe.id })] }).text).not.toContain('leaking')
  })
  it('asks for people once the goals are met', () => {
    expect(nextStep(game({ order: ordered }), flowWith(), [{ id: 'a', text: '', ok: true, part: 1 }]).text).toContain('The base is ready')
  })
  it('falls back to the work, then the first open goal', () => {
    const s = game({ order: ordered, items: [item('well', { built: 0.4 })] })
    expect(why({ ...s, tasks: [task()] }).text).toBe('Robots are at work: build Ice well 1.')
    expect(why(s).text).toBe('Build a habitat.')
  })
})

describe('finding things', () => {
  it('finds places, or says there is none', () => {
    const s = game({ items: [item('reactor')], links: [line('cable', 'reactor-1', 'gone')], ships: [{ id: 'ship-1', window: 1, lands: 780, landed: false, manifest: ordered, item: null }] })
    expect(spotOf(s, 'reactor-1')).toEqual({ lon: 10, lat: 20 })
    expect(spotOf(s, 'cable-reactor-1-gone')).toEqual({ lon: 10, lat: 20 })
    expect([spotOf(s, 'ship-1'), spotOf(s, 'nothing'), chosen(s, 'nothing')]).toEqual([null, null, null])
  })
  it('knows endless events and tasks without hours', () => {
    const e = { id: 'e', kind: 'leak' as const, from: 1, until: null as unknown as number, strength: 1, text: 'Leak' }
    expect(activeEvents(game({ events: [e, { ...e, until: 5 }, { ...e, from: 20 }] }))).toEqual([e])
    expect(taskPart(task({ hours: 0, done: 0 }))).toBe(0)
  })
  it('finds a missing line only when there is a source', () => {
    expect(missingLine(game({ items: [item('habitat')] }))).toBeNull()
    expect(missingLine(game({ items: [item('habitat'), item('well')] }))?.line).toBe('water')
    const joined = { items: [item('reactor'), item('reactor', { id: 'reactor-2', n: 2 }), item('well')], links: [line('cable', 'reactor-1', 'well-1')] }
    expect(missingLine(game(joined))).toMatchObject({ line: 'cable', source: true, item: { id: 'reactor-2' } })
  })
  it('says how an item is doing', () => {
    const f = flowWith({ works: { 'well-1': 0.8 } })
    expect([item('well'), item('well', { off: true }), item('well', { health: 0 }), item('well', { built: 0.5 })].map((p) => itemState(p, f).text)).toEqual(['Working at 80%', 'Switched off', 'Broken', 'Being built, 50% done'])
  })
})

it('draws every part, also with odd data', () => {
  const s = game({
    items: [item('well', { built: 0.4 }), item('solar', { health: 0.5, dust: 0.3 }), item('robot')], stock: { reactor: 2 }, tasks: [task(), task({ id: 't2', target: 'gone', order: 2 })],
    events: [{ id: 'e', kind: 'storm', from: 1, until: 50, strength: 1, text: 'Dust storm', target: 'solar-1' }],
    players: [{ id: 'p', name: 'Ada', job: 'power', seat: 0, ready: true, online: false }],
    log: [{ id: 1, day: 3, tone: 'info', text: 'Hello <b>', by: 'p' }, { id: 2, day: 4, tone: 'warn', text: 'From someone who left', by: 'x' }],
  })
  const flow = flowWith(), send = () => {}, no = () => {}, goals = [{ id: 'a', text: 'Beds', ok: false, part: 0.5, fix: 'Build a habitat.' }]
  const html = renderToStaticMarkup(h('div', null,
    h(Clock, { s, send, moment: nextMoment(s) }), h(NextLine, { next: why(s), onAct: no }), h(Chips, { s, flow }), h(Alerts, { s, onFly: no, why: 'Too steep.', onWhy: no, lost: true }),
    h(Goals, { s, goals }), h(Work, { s, send, onOpen: no, onFly: no }), h(Stock, { s, onPick: no, onOpen: no }), h(Team, { s, you: 'p', colours: ['#fff'], send }),
    h(Picked, { s, flow, id: 'solar-1', send, onClose: no, onFly: no, onMove: no, onRemove: no }), h(Picked, { s, flow, id: 'robot-1', send, onClose: no, onFly: no, onMove: no, onRemove: no }), h(Picked, { s, flow, id: 'gone', send, onClose: no, onFly: no, onMove: no, onRemove: no })))
  for (const t of ['Day 10', 'Dust storm', 'Too steep.', 'Build a habitat.', 'Do this first', 'Order cargo', 'Ada', 'Hello &lt;b&gt;', 'Repair', 'Clean', 'Switch off', 'Take away']) expect(html).toContain(t)
  expect(html).not.toMatch(/NaN|undefined|Infinity/)
})
