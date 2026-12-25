import { describe, expect, it } from 'vitest'
import { KINDS, type Kind, type Placed } from './catalog'
import { canJoin, LINK_KINDS, reached, unconnected, type Link, type LinkKind } from './links'
import { checkLink, corners, course, covers, crossings, inside, lengthOf, nearest, offset, port, profile, shift, walk } from './route'

const site = { lon: -167.95, lat: 39.82 }
const at = (id: string, kind: Kind, e = 0, n = 0, heading = 0): Placed => ({ id, kind, n: 1, ...shift(site, e, n), heading })
const join = (kind: LinkKind, from: string | null, to: string | null, pts: Link['pts'] = []): Link => ({ id: `${kind}${from}${to}`, kind, n: 1, from, to, pts })
const texts = (items: Placed[], links: Link[], id: string) => (unconnected(items, links).get(id) ?? []).map((w) => w.text)

describe('connections', () => {
  const items = [at('r', 'reactor', 1500), at('h1', 'habitat'), at('h2', 'habitat', 100), at('w', 'well', 0, 200)]
  it('says what each building still needs', () => {
    expect(texts(items, [], 'h1').map((t) => t.split('.')[0])).toEqual(['No power yet', 'No water yet'])
    expect(texts(items, [], 'w')).toHaveLength(1)
    expect(texts(items, [], 'r')[0]).toMatch(/goes nowhere/)
  })
  it('passes power on through a building', () => {
    const links = [join('cable', 'r', 'h1'), join('cable', 'h2', 'h1')]
    expect(reached('cable', items, links)).toEqual(new Set(['r', 'h1', 'h2']))
    expect(texts(items, links, 'h2').join()).not.toMatch(/power/)
  })
  it('does not count buildings joined only to each other', () => {
    expect(texts(items, [join('cable', 'h1', 'h2')], 'h1').join()).toMatch(/No power/)
  })
  it('keeps kinds apart', () => {
    expect(texts(items, [join('water', 'w', 'h1')], 'h1').join()).toMatch(/power/)
    expect(texts(items, [join('water', 'w', 'h1')], 'h1').join()).not.toMatch(/water/)
  })
  it('never asks ships, rovers or robots for a connection', () => {
    const all = [at('a', 'starship'), at('b', 'rover'), at('c', 'robot'), at('d', 'pad', 500), at('e', 'digger')]
    expect(unconnected(all, []).size).toBe(0)
    expect(canJoin('road', 'rover')).toBe(false)
    expect(canJoin('water', 'solar')).toBe(false)
    expect(canJoin('road', 'solar')).toBe(true)
  })
})

describe('routes', () => {
  it('starts just outside the edge that faces the next spot, whichever way the building is turned', () => {
    for (const turn of [0, 30, 90, 215]) for (const [e, n] of [[300, 0], [0, 300], [-200, -250]]) for (const kind of ['road', 'cable', 'water', 'gas'] as const) {
      const h = at('h', 'habitat', 0, 0, turn), q = port(h, shift(site, e, n), kind), [x, y] = inside(h, q)
      expect(covers(h, q)).toBe(false)
      expect(covers(h, q, 2.3)).toBe(true)
      expect(Math.hypot(x, y)).toBeLessThan(26)
      expect(offset(q, shift(site, e, n)).reduce((a, v) => a + v * v, 0)).toBeLessThan(e * e + n * n)
    }
  })
  it('follows a building that moves', () => {
    const l = join('cable', 'a', 'b'), far = lengthOf(course(l, [at('a', 'solar'), at('b', 'habitat', 500)])), near = lengthOf(course(l, [at('a', 'solar'), at('b', 'habitat', 200)]))
    expect(far - near).toBeCloseTo(300, 0)
  })
  it('rounds the corners of roads only', () => {
    const pts = [shift(site, 0, 0), shift(site, 100, 0), shift(site, 100, 100)]
    expect(course(join('road', null, null, pts), [])).toHaveLength(13)
    expect(lengthOf(course(join('road', null, null, pts), []))).toBeLessThan(200)
    expect(corners(join('road', null, null, pts), [])).toHaveLength(3)
  })
  it('spaces spots evenly around corners', () => {
    const w = walk([shift(site, 0, 0), shift(site, 100, 0), shift(site, 100, 100)], 10)
    expect(w).toHaveLength(21)
    expect(w[5].dir[0]).toBeCloseTo(1, 5); expect(w[15].dir[1]).toBeCloseTo(1, 5)
    expect(offset(site, w[15].at)[1]).toBeCloseTo(50, 1)
  })
  it('finds where a pipe goes under a road', () => {
    const line = [shift(site, -50, 0), shift(site, 50, 0)], road = [shift(site, 10, -50), shift(site, 10, 50)]
    const [[a, b]] = crossings(line, [road])
    expect(a).toBeCloseTo(54, 0); expect(b).toBeCloseTo(66, 0)
    expect(crossings(line, [[shift(site, 80, -50), shift(site, 80, 50)]])).toEqual([])
  })
  it('measures climb and sideways lean, and marks the steep part', () => {
    const road = [shift(site, 0, 0), shift(site, 200, 0)], tan = Math.tan(Math.PI / 9)
    const hill = (s: { lon: number; lat: number }) => { const e = offset(site, s)[0]; return e > 100 ? (e - 100) * tan : 0 }
    const p = profile(road, hill)!
    expect(p.climb).toBeCloseTo(20, 0); expect(p.tilt).toBeLessThan(0.1)
    expect(p.steep[0][0]).toBeGreaterThan(90)
    expect(profile(road, (s) => offset(site, s)[1] * tan)!.tilt).toBeCloseTo(20, 0)
    expect(profile(road, () => null)).toBe(null)
    expect(checkLink(join('road', null, null, road), [], p).map((w) => w.type)).toEqual(['slope'])
    expect(checkLink(join('road', null, null, road), [], { climb: 14.9, tilt: 14.9, steep: [] })).toEqual([])
  })
  it('notices a line through a building, but not at its own ends', () => {
    const items = [at('a', 'solar'), at('b', 'habitat', 300), at('c', 'storage', 150)]
    expect(checkLink(join('cable', 'a', 'b'), items, undefined).map((w) => w.text)).toEqual(['Goes through Storage 1. Bend it around.'])
    expect(checkLink(join('cable', 'a', 'b', [shift(site, 150, 60)]), items, undefined)).toEqual([])
  })
  it('finds the nearest spot on a line', () => {
    const q = nearest([shift(site, 0, 0), shift(site, 100, 0)], shift(site, 40, 7))!
    expect(q.d).toBeCloseTo(7, 1); expect(q.s).toBeCloseTo(40, 1)
  })
})

it('never gives a line the same name as an object, so the Build buttons stay apart', () => {
  expect(LINK_KINDS.filter((k) => (KINDS as string[]).includes(k))).toEqual([])
})
