import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BATCH, batches, compare, LIMIT, list, named, newNames, pause, upload, WINDOW } from './upload-tiles.mjs'

const file = (key, md5 = 'a') => ({ key, name: key, md5, size: 1, file: `C:/tiles/${key}` })
const keys = (todo) => todo.flatMap((b) => b.files.map((f) => f.key))
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('choosing map tiles to send', () => {
  it('skips what was sent before, but not what changed', () => {
    expect(keys(batches([file('a.bin'), file('b.bin'), file('c.bin', 'new')], { 'a.bin': 'a', 'c.bin': 'old' }))).toEqual(['b.bin', 'c.bin'])
  })
  it('gives a changed or new file a new name, and leaves the rest alone', () => {
    const files = [file('a.bin'), file('x/b.bin', '0123456789abcdef'), file('new.json', 'fedcba9876543210')], sent = { 'a.bin': 'a', 'x/b.bin': 'old' }
    const all = named(files, sent)
    expect(all.map((f) => f.name)).toEqual(['a.bin', 'x/b.0123456789.bin', 'new.fedcba9876.json'])
    expect(newNames(all)).toEqual({ 'x/b.bin': '0123456789', 'new.json': 'fedcba9876' })
    expect(keys(batches(all, sent))).toEqual(['x/b.bin', 'new.json'])
    // Once sent, the same names come out and nothing is left to send.
    for (const f of all) sent[f.name] = f.md5
    expect(named(files, sent)).toEqual(all)
    expect(batches(named(files, sent), sent)).toEqual([])
    expect(sent['x/b.bin']).toBe('old')
  })
  it('sends the lists after the tiles, in batches of one kind', () => {
    const got = batches([file('a.json'), ...Array.from({ length: BATCH + 1 }, (_, i) => file(`x/${i}.bin`))], {})
    expect(got.map((b) => [b.kind.end, b.files.length])).toEqual([['.bin', BATCH], ['.bin', 1], ['.json', 1]])
  })
  it('stays under the limit in any five minutes', () => {
    const sent = []
    let now = 1e9
    for (let i = 0; i < 60; i++) {
      now += pause(sent, BATCH, now)
      sent.push([now, BATCH])
      expect(sent.filter(([t]) => t > now - WINDOW).reduce((a, [, n]) => a + n, 0)).toBeLessThanOrEqual(LIMIT)
      now += 4000
    }
    expect((now - 1e9) / WINDOW).toBeLessThan((60 * BATCH) / LIMIT + 0.5)
  })
  it('lists tiles only, not half-built folders or other files', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tiles-'))
    for (const f of ['height.json', 'sites/gray/1-2-3.bin', 'colour.new/1.bin', 'notes.txt']) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true })
      fs.writeFileSync(path.join(dir, f), 'hello')
    }
    const { files, odd } = await list(dir)
    fs.rmSync(dir, { recursive: true })
    expect(files.map((f) => f.key)).toEqual(['height.json', 'sites/gray/1-2-3.bin'])
    expect(files[0]).toMatchObject({ size: 5, md5: '5d41402abc4b2a76b9719d911017c592' })
    expect(odd).toEqual(['notes.txt'])
  })
})

describe('sending them', () => {
  const files = [...Array.from({ length: BATCH + 5 }, (_, i) => file(`x/${i}.bin`)), file('x.json')]
  it('tries a failed batch again, and sends each kind with its own type', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const calls = [], sent = {}
    const run = async (args) => { calls.push(args); return { ok: calls.length !== 1, text: 'fetch failed' } }
    expect(await upload(batches(files, sent), 'test', sent, () => {}, run, async () => {})).toBe(true)
    expect(calls).toHaveLength(4)
    expect(calls[0]).toEqual(calls[1])
    expect(calls[0]).toContain('--remote')
    expect(calls[0]).toContain('application/octet-stream')
    expect(calls[3]).toContain('application/json')
    expect(batches(files, sent)).toEqual([])
  })
  it('stops when wrangler needs the user, and carries on from there', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const sent = {}
    let calls = 0
    const run = async () => (++calls === 1 ? { ok: true, text: '' } : { ok: false, text: 'You are not logged in.' })
    expect(await upload(batches(files, sent), 'test', sent, () => {}, run, async () => {})).toBe(false)
    expect(calls).toBe(2)
    expect(keys(batches(files, sent))).toHaveLength(6)
  })
})

describe('checking the public address', () => {
  it('finds missing and changed files, and corrects the record', async () => {
    const headers = { etag: 'W/"a"', 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' }
    vi.stubGlobal('fetch', async (url) => (url.endsWith('gone.bin') ? new Response(null, { status: 404 }) : url.endsWith('lost.bin') ? Promise.reject(new Error('lost')) : new Response(null, { headers })))
    const sent = { 'gone.bin': 'a', 'new.bin': 'b', 'lost.bin': 'a' }
    const r = await compare([file('ok.bin'), file('gone.bin'), file('lost.bin'), file('new.bin', 'b')], 'https://tiles.example.com/', sent)
    expect(r.wrong.sort()).toEqual(['gone.bin (404)', 'lost.bin (lost)', 'new.bin (different)'])
    expect(r.odd).toEqual([])
    expect(sent).toEqual({ 'ok.bin': 'a', 'new.bin': 'a', 'lost.bin': 'a' })
  })
})
