// Checks saving online against a local copy of the server. Usage: node scripts/bases-api.mjs [http://127.0.0.1:8787]
// Start it first, see cloudflare/wrangler.test.jsonc. Never point this at the live site: it saves test bases.
const site = new URL(process.argv[2] ?? 'http://127.0.0.1:8787').origin
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(site)) throw new Error('Only for a server on this computer.')
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', name, ok ? '' : info) }
const ask = async (method, path = '', { body, key, origin = site, raw } = {}) => {
  const r = await fetch(`${site}/api/bases${path}`, { method, headers: { ...(origin && { origin }), ...(key && { authorization: `Bearer ${key}` }) }, body: raw ?? (body && JSON.stringify(body)) })
  const text = await r.text(); let json = null; try { json = JSON.parse(text) } catch { /* empty */ }
  return { status: r.status, json, headers: r.headers }
}
const plan = { version: 1, name: '  My   base ', items: [{ id: 'a', kind: 'starship' }], links: [], ships: [], settings: {} }
const made = await ask('POST', '', { body: { plan } }), { id, key } = made.json ?? {}
check('saving gives an id and a key', made.status === 201 && /^[\w-]{22}$/.test(id) && /^[\w-]{43}$/.test(key), JSON.stringify(made.json))
const got = await ask('GET', `/${id}`, { origin: 'https://other.example' })
check('anyone with the link can read it, without the key', got.status === 200 && got.json.name === 'My base' && got.json.plan.items.length === 1 && Number.isFinite(got.json.updated) && !JSON.stringify(got.json).includes(key), JSON.stringify(got.json))
check('it is not kept in caches, or open to other sites', got.headers.get('cache-control') === 'no-store' && !got.headers.get('access-control-allow-origin'))
const next = { plan: { ...plan, name: 'New', items: [] } }
check('the key changes it', (await ask('PUT', `/${id}`, { body: next, key })).status === 200 && (await ask('GET', `/${id}`)).json.name === 'New')
for (const [name, method, body] of [['change', 'PUT', next], ['delete', 'DELETE']]) {
  check(`a wrong key can't ${name} it`, (await ask(method, `/${id}`, { body, key: 'x'.repeat(43) })).status === 403)
  check(`nor can no key (${name})`, (await ask(method, `/${id}`, { body })).status === 403)
  check(`nor another website (${name})`, (await ask(method, `/${id}`, { body, key, origin: 'https://other.example' })).status === 403)
  check(`an unknown base is not found (${name})`, (await ask(method, `/${'y'.repeat(22)}`, { body, key })).status === 404)
}
check('another website can’t save', (await ask('POST', '', { body: { plan }, origin: 'https://other.example' })).status === 403)
check('nor a request that hides where it is from', (await ask('POST', '', { body: { plan }, origin: '' })).status === 403)
for (const [name, raw] of [['nonsense', 'hello'], ['nothing', ''], ['null', 'null'], ['another version', '{"plan":{"version":2,"items":[],"links":[],"ships":[]}}'], ['no items', '{"plan":{"version":1}}']]) check(`${name} is refused`, (await ask('POST', '', { raw })).status === 400)
const big = (n) => ({ plan: { ...plan, items: ['x'.repeat(n)] } })
check('over 300 KB is refused', (await ask('POST', '', { body: big(301 * 1024) })).status === 413)
const fat = await ask('POST', '', { body: big(290 * 1024) }); check('just under is fine', fat.status === 201); await ask('DELETE', `/${fat.json?.id}`, { key: fat.json?.key })
check('other methods are refused', (await ask('POST', `/${id}`, { body: { plan } })).status === 405 && (await ask('GET')).status === 405)
check('other addresses are not found', (await ask('GET', '/a/b')).status === 404 && (await ask('GET', `/${'z'.repeat(22)}`)).status === 404)
check('it is still there after all that', (await ask('GET', `/${id}`)).json?.name === 'New')
check('the key deletes it', (await ask('DELETE', `/${id}`, { key })).status === 204 && (await ask('GET', `/${id}`)).status === 404)
process.exit(bad ? 1 : 0)
