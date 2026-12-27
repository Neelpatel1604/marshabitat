import { afterEach, describe, expect, it, vi } from 'vitest'
import { openSources } from './mars/sources'
import { tilesUrl } from './tiles'

describe('tile address', () => {
  it('is the folder next to the app when nothing is set', () => {
    for (const VITE_TILES_URL of [undefined, '', '  ', '/']) expect(tilesUrl({ VITE_TILES_URL })).toBe('./tiles')
  })
  it('takes another address, without a slash at the end', () => {
    expect(tilesUrl({ VITE_TILES_URL: ' https://tiles.example.com/ ' })).toBe('https://tiles.example.com')
    expect(tilesUrl({ VITE_TILES_URL: 'http://localhost:5190/mars//' })).toBe('http://localhost:5190/mars')
    expect(tilesUrl({ VITE_TILES_URL: '/tiles' })).toBe('/tiles')
  })
  it('adds https:// when it was left out', () => {
    expect(tilesUrl({ VITE_TILES_URL: 'tiles.example.com' })).toBe('https://tiles.example.com')
  })
  it('never sends the phone version to another server', () => {
    expect(tilesUrl({ VITE_BUNDLED: '1', VITE_TILES_URL: 'https://tiles.example.com' })).toBe('./tiles')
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
