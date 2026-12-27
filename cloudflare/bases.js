// Bases that people saved online, in a D1 database. See docs/bases.md.
// Whoever saves a base gets a key. Only its fingerprint is stored, so nobody can read the key from the database.

const MOST = 300 * 1024, NAME_MAX = 60
const TABLE = 'CREATE TABLE IF NOT EXISTS bases (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, name TEXT NOT NULL, plan TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL)'

const reply = (status, body, more) => new Response(body === undefined ? null : JSON.stringify(body), {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(body !== undefined && { 'Content-Type': 'application/json; charset=utf-8' }), ...more },
})
const no = (status, error, more) => reply(status, { error }, more)

/** A random code of plain letters, digits, - and _. */
function code(bytes) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}
async function fingerprint(key) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The text of a request, or null once it is larger than allowed, whatever its header says. */
async function read(request) {
  if (Number(request.headers.get('content-length')) > MOST) return null
  if (!request.body) return ''
  const reader = request.body.getReader(), parts = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MOST) { await reader.cancel(); return null }
    parts.push(value)
  }
  return new Blob(parts).text()
}

/** The plan in a request, or the answer that refuses it. The app checks each object again when it opens a base. */
async function planOf(request) {
  const text = await read(request)
  if (text === null) return { refuse: no(413, 'big') }
  let plan
  try { plan = JSON.parse(text)?.plan } catch { /* refused below */ }
  if (plan?.version !== 1 || ![plan.items, plan.links, plan.ships].every(Array.isArray)) return { refuse: no(400, 'plan') }
  const name = typeof plan.name === 'string' ? plan.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : ''
  return { name, text: JSON.stringify(plan) }
}

/** Runs one statement, and makes the table first if this is a new database. */
async function run(db, sql, ...values) {
  const go = () => db.prepare(sql).bind(...values).run()
  try { return await go() } catch (e) {
    if (!/no such table/i.test(String(e?.message))) throw e
    await db.prepare(TABLE).run()
    return go()
  }
}

async function answer(request, env) {
  const url = new URL(request.url), { method } = request, writes = method !== 'GET'
  const [, id] = url.pathname.match(/^\/api\/bases(?:\/([\w-]{16,64}))?$/) ?? [null, null]
  if (id === null) return no(404, 'gone')
  const allowed = id ? ['GET', 'PUT', 'DELETE'] : ['POST']
  if (!allowed.includes(method)) return no(405, 'method', { Allow: allowed.join(', ') })
  // Browsers always say which site a change comes from. Other sites may not make any.
  if (writes && request.headers.get('origin') !== url.origin) return no(403, 'refused')
  if (!env.DB) return no(503, 'off')
  // The address is only used to count, and never stored here.
  if (writes && env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' })).success) return no(429, 'busy', { 'Retry-After': '60' })

  if (method === 'GET') {
    const [row] = (await run(env.DB, 'SELECT name, plan, updated FROM bases WHERE id = ?', id)).results
    return row ? reply(200, { name: row.name, plan: JSON.parse(row.plan), updated: row.updated }) : no(404, 'gone')
  }
  if (method === 'POST') {
    const plan = await planOf(request)
    if (plan.refuse) return plan.refuse
    const made = { id: code(16), key: code(32) }, now = Date.now()
    await run(env.DB, 'INSERT INTO bases (id, key_hash, name, plan, created, updated) VALUES (?, ?, ?, ?, ?, ?)', made.id, await fingerprint(made.key), plan.name, plan.text, now, now)
    return reply(201, made)
  }
  const key = request.headers.get('authorization')?.match(/^Bearer ([\w-]{16,64})$/)?.[1]
  const hash = key ? await fingerprint(key) : '', plan = method === 'PUT' ? await planOf(request) : null
  if (plan?.refuse) return plan.refuse
  const done = plan
    ? await run(env.DB, 'UPDATE bases SET name = ?, plan = ?, updated = ? WHERE id = ? AND key_hash = ?', plan.name, plan.text, Date.now(), id, hash)
    : await run(env.DB, 'DELETE FROM bases WHERE id = ? AND key_hash = ?', id, hash)
  if (done.meta.changes) return plan ? reply(200, { ok: true }) : reply(204)
  // Nothing changed: either there is no such base, or the key is not its own.
  return (await run(env.DB, 'SELECT 1 FROM bases WHERE id = ?', id)).results.length ? no(403, 'refused') : no(404, 'gone')
}

export async function bases(request, env) {
  // The database may be full or over its free daily limit. The rest of the site goes on.
  try { return await answer(request, env) } catch (e) { console.error('bases:', e?.message); return no(503, 'busy') }
}
