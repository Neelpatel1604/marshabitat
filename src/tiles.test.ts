import { afterEach, describe, expect, it, vi } from 'vitest'
import { openSources } from './mars/sources'
import { onlineName, tilesUrl } from './tiles'

describe('tile address', () => {
  const VITE_TILES = 'cloud'
  it('is the folder next to the app unless cloud is chosen', () => {
    for (const v of [undefined, '', 'local', 'other']) expect(tilesUrl({ VITE_TILES: v, VITE_TILES_URL: 'https://tiles.example.com' })).toBe('./tiles')
  })
  it('takes the cloud address, without a slash at the end', () => {
    expect(tilesUrl({ VITE_TILES, VITE_TILES_URL: ' https://tiles.example.com/ ' })).toBe('https://tiles.example.com')
    expect(tilesUrl({ VITE_TILES: ' Cloud ', VITE_TILES_URL: 'http://localhost:5190/mars//' })).toBe('http://localhost:5190/mars')
  })
  it('adds https:// when it was left out', () => {
    expect(tilesUrl({ VITE_TILES, VITE_TILES_URL: 'tiles.example.com' })).toBe('https://tiles.example.com')
  })
  it('says so when cloud has no address', () => {
    expect(() => tilesUrl({ VITE_TILES, VITE_TILES_URL: ' ' })).toThrow('VITE_TILES_URL')
  })
  it('never sends the phone version to another server', () => {
    expect(tilesUrl({ VITE_BUNDLED: '1', VITE_TILES, VITE_TILES_URL: 'https://tiles.example.com' })).toBe('./tiles')
  })
})

describe('names of changed map files', () => {
  const names = { 'detail.json': 'abc', 'sites/height/1-2-3.bin': 'def' }
  it('puts the fingerprint in the name of a changed file only', () => {
    expect(onlineName('./tiles/detail.json', './tiles', names)).toBe('./tiles/detail.abc.json')
    expect(onlineName('https://a.b/tiles/sites/height/1-2-3.bin', 'https://a.b/tiles', names)).toBe('https://a.b/tiles/sites/height/1-2-3.def.bin')
    expect(onlineName('./tiles/height/1-2-3.bin', './tiles', names)).toBe('./tiles/height/1-2-3.bin')
  })
})

describe('opening the map', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('asks the given address for every list of tiles', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return new Response(JSON.stringify({ bands: [[0, 4, 0]], packs: [], mean: 1, zones: [] })) })
    await openSources(false, 'https://tiles.example.com')
    expect(asked).toContain('https://tiles.example.com/height.json')
    expect(asked.filter((u) => !u.startsWith('https://tiles.example.com/'))).toEqual([])
  })
})
