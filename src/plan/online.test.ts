import { afterEach, expect, it, vi } from 'vitest'
import { createOnline, deleteOnline, OnlineError, readOnline, updateOnline } from './online'

const answer = (status: number, body?: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })))
const why = (p: Promise<unknown>) => p.then(() => 'none', (e) => (e instanceof OnlineError && e.message ? e.why : String(e)))
afterEach(() => vi.unstubAllGlobals())

it('saves without the spaces of a file, and sends the key only when changing', async () => {
  answer(201, '{"id":"i","key":"k"}')
  expect(await createOnline('{\n  "version": 1 }')).toEqual({ id: 'i', key: 'k' })
  expect(vi.mocked(fetch).mock.calls[0][1]).toMatchObject({ method: 'POST', body: '{"plan":{"version":1}}' })
  answer(200, '{"ok":true}'); await updateOnline('i', 'k', '{}')
  expect(vi.mocked(fetch).mock.calls[0]).toMatchObject(['/api/bases/i', { method: 'PUT', headers: { Authorization: 'Bearer k' } }])
  answer(204); await deleteOnline('i', 'k')
})
it('gives a base back as text', async () => {
  answer(200, '{"name":"A","plan":{"version":1},"updated":5}')
  expect(await readOnline('i')).toEqual({ name: 'A', plan: '{"version":1}', updated: 5 })
})
it('says why it failed', async () => {
  for (const [status, body, is] of [[503, '{"error":"off"}', 'off'], [503, '{"error":"busy"}', 'busy'], [429, '{"error":"busy"}', 'busy'], [404, '{"error":"gone"}', 'gone'], [413, '{"error":"big"}', 'big'], [403, '{"error":"refused"}', 'refused'], [200, '<!doctype html>', 'off'], [404, 'Not found', 'off']] as const) {
    answer(status, body); expect(await why(readOnline('i')), `${status} ${body}`).toBe(is)
  }
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('no') })); expect(await why(readOnline('i'))).toBe('network')
})
