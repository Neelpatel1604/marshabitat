import { beforeEach, expect, test, vi } from 'vitest'
import { example } from './example'
import type { Kind } from './catalog'
import { firstCargo, hasStarship, windowNear, WINDOWS } from './growth'

const site = { lon: -167.95, lat: 39.82 }
const M = 1 / 59274
let store: typeof import('./store')
const disk = new Map<string, string>()
beforeEach(async () => {
  disk.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) })
  vi.resetModules()
  store = await import('./store')
})
const s = () => store.usePlan.getState()
/** Everything but the Starships that place() lands. */
const own = () => s().items.filter((p) => p.kind !== 'starship')
const put = (kind: Kind, at = site) => { s().pick({ place: kind }); s().tapGround(at) }
/** Places something, after landing a Starship far away if there is none. */
const place = (kind: Kind, at = site) => { if (!hasStarship(s().items)) put('starship', { lon: 10, lat: 10 }); put(kind, at) }

test('placing selects the object and numbers each kind', () => {
  place('pad'); place('pad', { ...site, lat: 39.85 }); place('habitat')
  expect(own().map((p) => [p.kind, p.n])).toEqual([['pad', 1], ['pad', 2], ['habitat', 1]])
  expect(s().selected).toBe(own()[2].id)
  expect(s().tool).toBe(null)
})
test('a tap with no tool only clears the selection', () => {
  place('pad'); s().tapGround(site)
  expect(own().length).toBe(1)
  expect(s().selected).toBe(null)
})
test('a Starship snaps to a pad and moves with it', () => {
  place('pad'); put('starship', { ...site, lat: site.lat + 15 * M })
  const ship = s().items[2].id, lat = () => s().items.find((p) => p.id === ship)!.lat
  expect(lat()).toBe(site.lat)
  s().pick({ move: own()[0].id }); s().tapGround({ ...site, lat: 39.85 })
  expect([own()[0].lat, lat()]).toEqual([39.85, 39.85]); expect(s().tool).toBe(null)
  s().undo(); expect([own()[0].lat, lat()]).toEqual([site.lat, site.lat])
})
test('undo and redo cover place, turn and delete', () => {
  place('habitat'); const id = own()[0].id
  s().turn(id, -15); expect(own()[0].heading).toBe(345)
  s().remove(id); expect(own()).toEqual([])
  s().undo(); expect(own()[0].heading).toBe(345)
  s().undo(); expect(own()[0].heading).toBe(0)
  s().undo(); expect(own()).toEqual([])
  s().redo(); s().redo(); expect(own()[0].heading).toBe(345)
})
test('the plan is still there next time', async () => {
  place('pad'); vi.resetModules()
  expect((await import('./store')).usePlan.getState().items.length).toBe(2)
})
test('says so when the browser will not store the plan', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked') } })
  place('pad'); expect(s().kept).toBe(false); expect(own().length).toBe(1)
})
test('damaged saves are ignored', () => {
  expect(store.parsePlan('{oops')).toEqual([])
  expect(store.parsePlan('{"version":9,"items":[]}')).toEqual([])
  expect(store.parsePlan('{"version":1,"items":[{"id":"a","kind":"castle","n":1,"lon":0,"lat":0,"heading":0},null]}')).toEqual([])
})
test('plans saved before the new objects still load', () => {
  const old = ['starship', 'pad', 'habitat'].map((kind, i) => ({ id: kind, kind, n: 1, lon: -167.9, lat: 39.8 + i / 100, heading: 30 }))
  expect(store.parsePlan(JSON.stringify({ version: 1, items: old }))).toEqual(old)
})

const north = (m: number) => ({ ...site, lat: site.lat + m * M })
const cable = () => { place('habitat'); place('habitat', north(200)); s().pick({ draw: 'cable', from: null, pts: [] }); s().tapObject(own()[0].id); s().tapGround(north(100)); s().tapObject(own()[1].id) }
test('a cable goes from building to building, with bends', () => {
  cable()
  expect(s().links).toHaveLength(1)
  expect(s().links[0].pts).toHaveLength(1)
  expect([s().links[0].from, s().links[0].to]).toEqual(own().map((p) => p.id))
  expect(s().selected).toBe(s().links[0].id); expect(s().tool).toBe(null)
})
test('a cable cannot start on open ground, and says why', () => {
  place('habitat'); s().pick({ draw: 'cable', from: null, pts: [] }); s().tapGround(north(300))
  expect(s().note).toMatch(/Start on a building/); expect(s().links).toEqual([])
})
test('tapping the ground of a building counts as the building', () => {
  place('habitat'); s().pick({ draw: 'water', from: null, pts: [] }); s().tapGround(north(5))
  expect(s().tool).toMatchObject({ from: own()[0].id })
})
test('undo takes back taps while drawing, then whole lines', () => {
  cable(); s().pick({ draw: 'road', from: null, pts: [] }); s().tapGround(north(300)); s().tapGround(north(400)); s().undo()
  expect(s().tool).toMatchObject({ pts: [expect.anything()] }); expect(s().links).toHaveLength(1)
  s().pick(null); s().undo(); expect(s().links).toEqual([]); expect(own()).toHaveLength(2)
  s().redo(); expect(s().links).toHaveLength(1)
})
test('deleting a building takes its cables, keeps its roads, and undo restores both', () => {
  cable(); s().pick({ draw: 'road', from: null, pts: [] }); s().tapObject(own()[0].id); s().tapGround({ lon: site.lon + 200 * M, lat: site.lat }); s().finish()
  expect(s().links).toHaveLength(2)
  s().remove(own()[0].id)
  expect(s().links.map((l) => l.kind)).toEqual(['road'])
  expect(s().links[0]).toMatchObject({ from: null, to: null }); expect(s().links[0].pts).toHaveLength(2)
  s().undo(); expect(s().links).toHaveLength(2); expect(s().links[1].from).toBe(own()[0].id)
})
test('lines are saved, and damaged ones are dropped', async () => {
  cable(); const text = disk.get('mars-plan')!; vi.resetModules()
  expect((await import('./store')).usePlan.getState().links).toEqual(s().links)
  const d = JSON.parse(text), items = d.items
  expect(store.parseLinks(JSON.stringify({ ...d, links: [{ ...d.links[0], to: 'gone' }, { ...d.links[0], pts: [null] }, { ...d.links[0], from: null }, null] }), items)).toEqual([])
  expect(store.parseLinks(JSON.stringify({ version: 1, items }), items)).toEqual([])
})

test('settings are saved, and one slider is one step to undo', () => {
  s().adjust('area', 90); s().adjust('area', 91); s().adjust('area', 92); s().adjust('recycle', 90)
  expect(s().settings).toEqual({ area: 92, recycle: 90 })
  expect(store.readSettings(disk.get('mars-plan')!)).toEqual({ area: 92, recycle: 90 })
  s().undo(); expect(s().settings).toEqual({ area: 92 })
  s().undo(); expect(s().settings).toEqual({})
  s().adjust('area', 90); s().adjust('area', 107); expect(s().settings).toEqual({})
})
test('placing something keeps the settings', () => {
  s().adjust('area', 90); place('habitat')
  expect(s().settings).toEqual({ area: 90 })
  s().undo(); expect(own()).toHaveLength(0); expect(s().settings).toEqual({ area: 90 })
})
const crews = () => s().ships.map((o) => [o.window, o.crew])
test('a new plan starts in 2031 with cargo and nobody on board', () => {
  place('habitat'); place('pad'); expect(crews()).toEqual([[1, 0]])
})
test('an empty plan saved by just opening the old app counts as new, but a chosen crew stays', async () => {
  const open = async (ships: object[]) => { disk.set('mars-plan', JSON.stringify({ version: 1, items: [], links: [], settings: {}, ships })); vi.resetModules(); store = await import('./store'); return crews() }
  expect(await open([{ id: 'x', window: 1, crew: 12 }])).toEqual([])
  expect(await open([{ id: 'x', window: 1, crew: 8 }])).toEqual([[1, 8]])
})
test('the crew can move, one step to undo each', () => {
  place('habitat'); s().send(4); expect(crews()).toEqual([[1, 0], [4, 4]])
  s().send(5); expect(crews()).toEqual([[1, 0], [5, 4]])
  s().undo(); expect(crews()).toEqual([[1, 0], [4, 4]]); s().undo(); expect(crews()).toEqual([[1, 0]])
})
test.each([[-1, 2028], [2, 2035]])('a plan once moved by %i windows, to start in %i, still opens without loss', async (by, year) => {
  // The app used to move every ship and road together. Those plans keep their own dates.
  const b = example(), ships = b.ships.map((o) => ({ ...o, window: o.window + by })), links = b.links.map((l) => ({ ...l, window: l.window! + by }))
  const text = store.writePlan(b.items, links, {}, ships, 'Moved')
  expect(opened(text)).toEqual({ plan: { name: 'Moved', items: b.items, links, settings: {}, ships }, dropped: 0 })
  disk.set('mars-plan', text); vi.resetModules(); store = await import('./store')
  expect([s().items, s().links, s().ships]).toEqual([b.items, links, ships])
  expect(WINDOWS[firstCargo(s().items, s().ships)!].year).toBe(year)
  // New things join the ships that are there, so the plan stays together.
  place('robot'); expect(s().ships).toEqual(ships)
})
test('the example only fills an empty plan, and reads back the same', () => {
  s().loadExample(); const n = s().items.length
  expect(n).toBeGreaterThan(30)
  const saved = disk.get('mars-plan')!, items = store.parsePlan(saved)
  expect(items).toEqual(s().items); expect(store.parseLinks(saved, items)).toEqual(s().links); expect(store.parseShips(saved)).toEqual(s().ships)
  s().undo(); expect(own()).toEqual([])
  place('habitat'); s().loadExample(); expect(own()).toHaveLength(1)
})
test('plans from before there were ships still open, with their people', async () => {
  const old = { id: 'h', kind: 'habitat', n: 1, ...site, heading: 0 }
  disk.set('mars-plan', JSON.stringify({ version: 1, items: [old, { ...old, id: 'r', kind: 'reactor' }], settings: { crew: 24 } }))
  vi.resetModules(); store = await import('./store')
  expect(crews()).toEqual([[1, 24], [0, 0]])
  expect(new Set(own().map((p) => p.ship)).size).toBe(1)
  s().adjust('area', 90)
  vi.resetModules(); store = await import('./store')
  expect(crews()).toEqual([[1, 24], [0, 0]])
})
test('things land in the window being looked at, and moving them to another ship can be undone', () => {
  s().look(2); place('habitat'); const id = own()[0].id
  s().board(1, 12); expect(crews()).toEqual([[2, 0], [1, 12]])
  s().carry(id, 3); expect(crews()).toEqual([[2, 0], [1, 12], [3, 0]])
  s().undo(); expect(crews()).toEqual([[2, 0], [1, 12]])
  s().carry(id, s().ships[1].id); s().remove(id); expect(crews()).toEqual([[2, 0], [1, 12]])
  s().board(s().ships[1].id, 0); expect(crews()).toEqual([[2, 0]])
  s().board(1, 500); expect(crews()).toEqual([[2, 0], [1, 100]])
})
test('damaged ships are dropped', () => {
  const ok = { id: 'a', window: 1, crew: 5 }
  expect(store.parseShips(JSON.stringify({ version: 1, ships: [ok, ok, { id: 'b', window: 9999, crew: 1 }, { id: 'c', window: 0, crew: -1 }, null] }))).toEqual([ok])
})
test('a road with a damaged launch window still opens', () => {
  const road = { id: 'r', kind: 'road', n: 1, from: null, to: null, pts: [site, { ...site, lat: 39.83 }] }
  const read = (window: unknown) => store.parseLinks(JSON.stringify({ version: 1, items: [], links: [{ ...road, window }] }), [])[0]
  expect(read(2).window).toBe(2)
  for (const w of [9999, -1, 1.5, 'x', null]) expect(read(w)).toEqual(road)
})

const file = () => store.planText(s())
const opened = (text: string) => { const r = store.openPlan(text); if ('error' in r) throw new Error(r.error); return r }
test('a saved file opens as the same plan', () => {
  s().loadExample(); s().adjust('cover', 3); s().rename('Base  one')
  const { items, links, settings, ships } = s(), text = file()
  s().undo(); s().undo(); s().undo()
  expect(own().length).toBe(0)
  const { plan, dropped } = opened(text)
  expect(dropped).toBe(0)
  s().open(plan)
  expect({ items: s().items, links: s().links, settings: s().settings, ships: s().ships, name: s().name }).toEqual({ items, links, settings, ships, name: 'Base one' })
  s().undo()
  expect([own().length, s().name]).toEqual([0, ''])
})
test('files that are not plans are refused', () => {
  for (const t of ['', 'hello', '[]', 'null', '{"version":1}', '{"version":1,"items":[]}', '{"version":2,"items":[],"links":[],"ships":[]}', `{"version":1,"items":[{"id":"a"}],"links":[],"ships":[]}`, ' '.repeat(3e6 + 1)]) expect(store.openPlan(t)).toHaveProperty('error')
})
test('unsafe ids and bad entries in a file are dropped and counted', () => {
  place('pad'); const d = JSON.parse(file())
  d.items.push({ ...d.items[0], id: '"]<b>' }, { ...d.items[0], id: 'x', lon: 1e9 }, { ...d.items[0], id: 'ok' })
  const { plan, dropped } = opened(JSON.stringify(d))
  expect(dropped).toBe(2)
  expect(plan.items.map((p) => p.id)).toEqual([d.items[0].id, d.items[1].id, 'ok'])
})
test('swapping plans and undoing brings both back', async () => {
  place('pad'); s().rename('A'); s().compare()
  place('habitat', { ...site, lat: 39.9 }); s().rename('B')
  s().swap()
  expect([s().name, s().items.length, s().other!.name, s().other!.items.length]).toEqual(['A', 2, 'B', 3])
  s().undo()
  expect([s().name, s().items.length, s().other!.name, s().other!.items.length]).toEqual(['B', 3, 'A', 2])
  vi.resetModules(); store = await import('./store')
  expect([s().name, s().other!.name, s().other!.items.length]).toEqual(['B', 'A', 2])
  s().compare(null)
  vi.resetModules(); store = await import('./store')
  expect(s().other).toBe(null)
})

test('nothing can be placed before a Starship has landed', () => {
  put('habitat'); expect(s().items).toEqual([]); expect(s().note).toMatch(/Land a Starship first/); expect(s().tool).toEqual({ place: 'habitat' })
  put('starship'); put('habitat', north(1500)); expect(s().items).toHaveLength(2); expect(s().note).toBe('')
  expect(s().items[1].ship).toBe(s().items[0].ship)
})
test('each Starship on the map is a ship of its own, also in the same year', () => {
  put('starship'); put('starship', north(200)); put('starship', north(400))
  expect(crews()).toEqual([[1, 0], [1, 0], [1, 0]]); expect(new Set(s().items.map((p) => p.ship)).size).toBe(3)
  s().carry(s().items[0].id, s().ships[1].id); expect(s().items[0].ship).toBe(s().ships[0].id)
})
test('new things go on the chosen ship, even when that is too much', () => {
  put('starship'); put('starship', north(200)); const [a, b] = s().ships
  put('fuel', north(1500)); put('fuel', north(1600)); expect(own().map((p) => p.ship)).toEqual([b.id, b.id])
  s().loadOn(a.id); put('fuel', north(1700)); expect(own()[2].ship).toBe(a.id); expect(s().ships).toHaveLength(2)
  s().loadOn('gone'); put('robot', north(1800)); expect(own()[3].ship).toBe(a.id)
})
test('a ship is changed one control and one undo step at a time, within limits', () => {
  put('starship'); const { id } = s().ships[0]
  s().plan(id, { payload: 150 }); s().plan(id, { payload: 500 }); s().plan(id, { window: windowNear(2500) }); s().plan(id, { crew: 12 })
  expect(s().ships[0]).toEqual({ id, window: windowNear(2500), crew: 12, payload: 200 }); expect(store.parseShips(file())).toEqual(s().ships)
  s().undo(); s().undo(); expect(s().ships[0]).toMatchObject({ window: 1, crew: 0, payload: 200 })
  s().undo(); expect(s().ships[0].payload).toBe(undefined)
  expect(store.parseShips(JSON.stringify({ version: 1, ships: [{ id: 'a', window: 1, crew: 0, payload: 1 }, { id: 'b', window: 1, crew: 0, payload: 'x' }] }))).toEqual([{ id: 'a', window: 1, crew: 0, payload: 20 }, { id: 'b', window: 1, crew: 0 }])
})
test('a ship without its Starship is off the map until it is placed again', () => {
  put('starship'); put('robot', north(1500)); const { id } = s().ships[0]
  s().remove(s().items[0].id); expect(s().ships.map((o) => o.id)).toEqual([id])
  s().pick({ place: 'starship', ship: id }); s().tapGround(north(900))
  expect(s().ships.map((o) => o.id)).toEqual([id]); expect(s().items.every((p) => p.ship === id)).toBe(true)
})
test('placing a later ship does not hide it', () => {
  put('starship'); s().look(1); s().plan(s().ships[0].id, { window: 5 }); expect(s().view).toBe(5)
})
