// The parts that `wrangler dev` can't show. scripts/bases-api.mjs checks the rest against a real database.
import { expect, it, vi } from 'vitest'
import worker from './worker.js'

const site = 'https://mars.example', plan = { version: 1, items: [], links: [], ships: [] }
const save = (env, headers = { origin: site }) => worker.fetch(new Request(`${site}/api/bases`, { method: 'POST', headers, body: JSON.stringify({ plan }) }), env, {})
const db = (run) => ({ prepare: (sql) => ({ bind: (...v) => ({ run: () => run(sql, v) }), run: () => run(sql, []) }) })

it('is off without a database, and the tiles still work', async () => {
  const r = await save({}); expect([r.status, await r.json()]).toEqual([503, { error: 'off' }])
  const t = await worker.fetch(new Request(`${site}/tiles/x.json`, { method: 'HEAD' }), { TILES: { head: async () => ({ httpEtag: '"a"', writeHttpMetadata() {} }) } }, {})
  expect(t.status).toBe(200)
})
it('makes the table in a new database, then saves', async () => {
  let made = false; const seen = []
  const r = await save({ DB: db(async (sql, v) => { seen.push(v); if (sql.startsWith('CREATE')) { made = true; return {} } if (!made) throw new Error('D1_ERROR: no such table: bases'); return { meta: { changes: 1 } } }) })
  const { id, key } = await r.json()
  expect(r.status).toBe(201); expect(id).toMatch(/^[\w-]{22}$/); expect(key).toMatch(/^[\w-]{43}$/)
  expect(JSON.stringify(seen)).toContain(id); expect(JSON.stringify(seen)).not.toContain(key)
})
it('says busy when the database is over its limit', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const r = await save({ DB: db(async () => { throw new Error('D1 daily limit') }) }); expect([r.status, await r.json()]).toEqual([503, { error: 'busy' }]); quiet.mockRestore()
})
it('limits how often one visitor saves', async () => {
  const limit = vi.fn(async () => ({ success: false })), run = vi.fn()
  const r = await save({ DB: db(run), LIMIT: { limit } }, { origin: site, 'cf-connecting-ip': '192.0.2.1' })
  expect(r.status).toBe(429); expect(limit).toHaveBeenCalledWith({ key: '192.0.2.1' }); expect(run).not.toHaveBeenCalled()
})
