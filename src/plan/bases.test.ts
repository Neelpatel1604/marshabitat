import { beforeEach, expect, it, vi } from 'vitest'

const net = vi.hoisted(() => ({ createOnline: vi.fn(), updateOnline: vi.fn(), deleteOnline: vi.fn(), readOnline: vi.fn() }))
vi.mock('./online', async (real) => ({ ...await real<object>(), ...net }))
let disk = new Map<string, string>(), blocked = false
vi.stubGlobal('localStorage', {
  getItem: (k: string) => disk.get(k) ?? null,
  setItem: (k: string, v: string) => { if (blocked) throw new Error('full'); disk.set(k, v) },
})
vi.stubGlobal('location', { origin: 'http://x', pathname: '/' })
type Store = typeof import('./store'); type Lib = typeof import('./bases'); type Net = typeof import('./online')
let store: Store, lib: Lib, online: Net
const start = async () => { vi.resetModules(); store = await import('./store'); lib = await import('./bases'); online = await import('./online') }
const s = () => store.usePlan.getState(), b = () => lib.useBases.getState()
const state = () => lib.stateOf(b().list, s().base, s())
const put = (lon = -168) => { s().pick({ place: 'starship' }); s().tapGround({ lon, lat: 39.85 }) }
beforeEach(async () => { disk = new Map(); blocked = false; Object.values(net).forEach((f) => f.mockReset()); await start() })

it('saves, notices changes, and is still saved after a reload', async () => {
  put(); expect(state()).toBe('new')
  b().save(); expect(state()).toBe('saved'); expect(b().list[0].name).toBe('My base')
  await start(); expect(state()).toBe('saved')
  put(-167.9); expect(state()).toBe('changed')
  b().save(); expect(b().list).toHaveLength(1); expect(state()).toBe('saved')
})
it('keeps unsaved work when another base, a file or a new base takes its place', () => {
  put(); s().rename('One'); b().save(); const one = s().base
  b().fresh(); expect(s().items).toHaveLength(0); expect(b().list).toHaveLength(1)
  put(); put(-167.9); b().open(one)
  expect(s().name).toBe('One'); expect(state()).toBe('saved')
  const kept = b().list.find((o) => o.name.startsWith('Unsaved base'))!
  expect(store.openPlan(kept.text)).toMatchObject({ plan: { items: { length: 2 } } })
  s().undo(); expect(s().items).toHaveLength(2); expect(state()).toBe('saved')
  b().open(one); expect(b().list).toHaveLength(2)
  put(-167.8); b().openText(store.planText({ name: 'File', items: [], links: [], settings: { flight: 120 }, ships: [] }))
  expect(b().list.map((o) => o.name).some((n) => n.startsWith('Unsaved “One”'))).toBe(true)
  expect(store.openPlan(b().list.find((o) => o.id === one)!.text)).toMatchObject({ plan: { items: { length: 1 } } })
  expect(state()).toBe('new')
})
it('opens nothing when the open work can’t be kept', () => {
  put(); b().save(); const one = s().base; put(-167.9); blocked = true
  expect(b().openText(store.planText({ name: 'File', items: [], links: [], settings: {}, ships: [] }))).toBeNull()
  expect(b().open(one)).toBeNull(); b().fresh()
  expect(s().items).toHaveLength(2); expect(b().note?.bad).toBe(true)
})
it('doesn’t list the example nobody touched, also after a reload', async () => {
  s().loadExample(); await start()
  b().fresh(); expect(b().list).toHaveLength(0); expect(s().items).toHaveLength(0)
})
it('deletes the open base and brings it back, with its unsaved changes', async () => {
  put(); s().rename('One'); b().save(); put(-167.9)
  await b().remove(s().base); expect(b().list).toHaveLength(0); expect(s().items).toHaveLength(0)
  put(-167.5); b().note!.undo!()
  expect(s().items).toHaveLength(2); expect(state()).toBe('changed')
  expect(b().list.map((o) => o.name).filter((n) => n.startsWith('Unsaved'))).toHaveLength(1)
})
it('saves online once, then updates the same copy', async () => {
  net.createOnline.mockResolvedValue({ id: 'abc', key: 'k' }); put()
  expect(await b().saveOnline()).toBe(true); put(-167.9); await b().saveOnline()
  expect(net.createOnline).toHaveBeenCalledTimes(1); expect(net.updateOnline).toHaveBeenCalledWith('abc', 'k', expect.any(String))
  expect(lib.onlineLink(b().list[0])).toBe('http://x/#base=abc')
})
it('renames the online copy without sending changes that are only saved here', async () => {
  net.createOnline.mockResolvedValue({ id: 'abc', key: 'k' }); put(); await b().saveOnline()
  net.readOnline.mockResolvedValue({ name: 'My base', plan: net.createOnline.mock.calls[0][0], updated: 1 })
  put(-167.9); b().save(); await b().rename(s().base, 'New name')
  expect(store.openPlan(net.updateOnline.mock.calls[0][2])).toMatchObject({ plan: { name: 'New name', items: { length: 1 } } })
  expect(store.openPlan(b().list[0].text)).toMatchObject({ plan: { name: 'New name', items: { length: 2 } } })
})
it('keeps the browser copy when the website fails, and everything when the online copy can’t be deleted', async () => {
  net.createOnline.mockRejectedValueOnce(new online.OnlineError('network')).mockResolvedValue({ id: 'abc', key: 'k' }); put()
  expect(await b().saveOnline()).toBe(false); expect(state()).toBe('saved'); expect(b().note?.bad).toBe(true)
  await b().saveOnline(); net.deleteOnline.mockRejectedValueOnce(new online.OnlineError('network'))
  await b().remove(s().base); expect(b().list[0].online).toBeTruthy(); expect(s().items).toHaveLength(1)
  net.deleteOnline.mockRejectedValueOnce(new online.OnlineError('gone'))
  await b().remove(s().base); expect(b().list).toHaveLength(0); b().note!.undo!()
  expect(b().list[0].online).toBeUndefined(); expect(s().items).toHaveLength(1)
})
it('follows links, and changes nothing for a bad one', async () => {
  put(); b().save(); const one = s().base; b().fresh(); put(-167.9)
  expect(await b().follow('#my=nope')).toBeNull(); expect(s().items[0].lon).toBeCloseTo(-167.9)
  net.readOnline.mockRejectedValueOnce(new online.OnlineError('gone'))
  expect(await b().follow('#base=abc')).toBeNull(); expect(b().note?.bad).toBe(true); expect(b().list).toHaveLength(1)
  net.readOnline.mockResolvedValue({ name: 'Theirs', updated: 1, plan: store.planText({ name: 'Theirs', items: [], links: [], settings: { flight: 120 }, ships: [] }) })
  await b().follow('#base=abc'); expect(s().name).toBe('Theirs'); expect(state()).toBe('new'); expect(b().list).toHaveLength(2)
  await b().follow(`#my=${one}`); expect(s().base).toBe(one); expect(b().list).toHaveLength(3)
})
it('sets a damaged list aside, and never writes over another tab’s bases', async () => {
  disk.set('mars-bases', '{oops'); await start(); put(); b().save()
  expect(disk.get('mars-bases-damaged')).toBe('{oops')
  const other = { id: 'tab', name: 'Other tab', text: b().list[0].text, saved: 1 }
  disk.set('mars-bases', JSON.stringify([...b().list, other])); put(-167.9); b().save()
  expect(b().list.map((o) => o.id)).toContain('tab')
})
it('writes files people can read, that open as the same plan', () => {
  s().loadExample(); const t = store.planText(s()), lines = t.split('\n')
  expect(lines.filter((l) => l.includes('"heading"'))).toHaveLength(s().items.length)
  expect(JSON.parse(t)).toEqual(JSON.parse(store.planLine(s())))
})
