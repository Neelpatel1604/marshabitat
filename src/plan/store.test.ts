import { beforeEach, expect, test, vi } from 'vitest'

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
const place = (kind: 'starship' | 'pad' | 'habitat', at = site) => { s().pick({ place: kind }); s().tapGround(at) }

test('placing selects the object and numbers each kind', () => {
  place('pad'); place('pad', { ...site, lat: 39.85 }); place('habitat')
  expect(s().items.map((p) => [p.kind, p.n])).toEqual([['pad', 1], ['pad', 2], ['habitat', 1]])
  expect(s().selected).toBe(s().items[2].id)
  expect(s().tool).toBe(null)
})
test('a tap with no tool only clears the selection', () => {
  place('pad'); s().tapGround(site)
  expect(s().items.length).toBe(1)
  expect(s().selected).toBe(null)
})
test('a Starship snaps to a pad and moves with it', () => {
  place('pad'); place('starship', { ...site, lat: site.lat + 15 * M })
  expect(s().items[1].lat).toBe(site.lat)
  s().pick({ move: s().items[0].id }); s().tapGround({ ...site, lat: 39.85 })
  expect(s().items.map((p) => p.lat)).toEqual([39.85, 39.85])
})
test('undo and redo cover place, turn and delete', () => {
  place('habitat'); const id = s().items[0].id
  s().turn(id, -15); expect(s().items[0].heading).toBe(345)
  s().remove(id); expect(s().items).toEqual([])
  s().undo(); expect(s().items[0].heading).toBe(345)
  s().undo(); expect(s().items[0].heading).toBe(0)
  s().undo(); expect(s().items).toEqual([])
  s().redo(); s().redo(); expect(s().items[0].heading).toBe(345)
})
test('the plan is still there next time', async () => {
  place('pad'); vi.resetModules()
  expect((await import('./store')).usePlan.getState().items.length).toBe(1)
})
test('says so when the browser will not store the plan', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked') } })
  place('pad'); expect(s().kept).toBe(false); expect(s().items.length).toBe(1)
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
const cable = () => { place('habitat'); place('habitat', north(200)); s().pick({ draw: 'cable', from: null, pts: [] }); s().tapObject(s().items[0].id); s().tapGround(north(100)); s().tapObject(s().items[1].id) }
test('a cable goes from building to building, with bends', () => {
  cable()
  expect(s().links).toHaveLength(1)
  expect(s().links[0].pts).toHaveLength(1)
  expect([s().links[0].from, s().links[0].to]).toEqual(s().items.map((p) => p.id))
  expect(s().selected).toBe(s().links[0].id); expect(s().tool).toBe(null)
})
test('a cable cannot start on open ground, and says why', () => {
  place('habitat'); s().pick({ draw: 'cable', from: null, pts: [] }); s().tapGround(north(300))
  expect(s().note).toMatch(/Start on a building/); expect(s().links).toEqual([])
})
test('tapping the ground of a building counts as the building', () => {
  place('habitat'); s().pick({ draw: 'water', from: null, pts: [] }); s().tapGround(north(5))
  expect(s().tool).toMatchObject({ from: s().items[0].id })
})
test('undo takes back taps while drawing, then whole lines', () => {
  cable(); s().pick({ draw: 'road', from: null, pts: [] }); s().tapGround(north(300)); s().tapGround(north(400)); s().undo()
  expect(s().tool).toMatchObject({ pts: [expect.anything()] }); expect(s().links).toHaveLength(1)
  s().pick(null); s().undo(); expect(s().links).toEqual([]); expect(s().items).toHaveLength(2)
  s().redo(); expect(s().links).toHaveLength(1)
})
test('deleting a building takes its cables, keeps its roads, and undo restores both', () => {
  cable(); s().pick({ draw: 'road', from: null, pts: [] }); s().tapObject(s().items[0].id); s().tapGround({ lon: site.lon + 200 * M, lat: site.lat }); s().finish()
  expect(s().links).toHaveLength(2)
  s().remove(s().items[0].id)
  expect(s().links.map((l) => l.kind)).toEqual(['road'])
  expect(s().links[0]).toMatchObject({ from: null, to: null }); expect(s().links[0].pts).toHaveLength(2)
  s().undo(); expect(s().links).toHaveLength(2); expect(s().links[1].from).toBe(s().items[0].id)
})
test('lines are saved, and damaged ones are dropped', async () => {
  cable(); const text = disk.get('mars-plan')!; vi.resetModules()
  expect((await import('./store')).usePlan.getState().links).toEqual(s().links)
  const d = JSON.parse(text), items = d.items
  expect(store.parseLinks(JSON.stringify({ ...d, links: [{ ...d.links[0], to: 'gone' }, { ...d.links[0], pts: [null] }, { ...d.links[0], from: null }, null] }), items)).toEqual([])
  expect(store.parseLinks(JSON.stringify({ version: 1, items }), items)).toEqual([])
})

test('settings are saved, and one slider is one step to undo', () => {
  s().adjust('crew', 13); s().adjust('crew', 14); s().adjust('crew', 15); s().adjust('recycle', 90)
  expect(s().settings).toEqual({ crew: 15, recycle: 90 })
  expect(store.readSettings(disk.get('mars-plan')!)).toEqual({ crew: 15, recycle: 90 })
  s().undo(); expect(s().settings).toEqual({ crew: 15 })
  s().undo(); expect(s().settings).toEqual({})
  s().adjust('crew', 14); s().adjust('crew', 12); expect(s().settings).toEqual({})
})
test('placing something keeps the settings', () => {
  s().adjust('crew', 20); place('habitat')
  expect(s().settings).toEqual({ crew: 20 })
  s().undo(); expect(s().items).toHaveLength(0); expect(s().settings).toEqual({ crew: 20 })
})
