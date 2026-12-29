// The website on Cloudflare: the built app, with the map tiles read from the R2 bucket. See docs/hosting.md.
// Cloudflare serves the app's own files itself. Only /tiles/ and /api/ come here, so the bucket can stay private.
import { bases } from './bases.js'
import { Room, rooms } from './room'

// Cloudflare looks for the class of the live rooms here. See docs/game/server.md.
export { Room }

// `npm run dev` may read these tiles too, with VITE_TILES=cloud. Other websites may not.
const DEV = ['http://localhost:5173', 'http://127.0.0.1:5173']

async function tile(request, env, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  const url = new URL(request.url), key = url.pathname.replace(/^\/tiles\//, '')
  if (key === url.pathname || !/^[\w./-]+\.(bin|json)$/.test(key)) return new Response('Not found', { status: 404 })
  // Cloudflare may mark an ETag as weak (W/) on the way out. It is still the same file.
  const has = request.headers.get('if-none-match')?.replace(/W\//g, '')
  const reply = (file, body, status = 200) => {
    const headers = new Headers({ ETag: file.httpEtag, 'X-Content-Type-Options': 'nosniff' })
    file.writeHttpMetadata(headers)
    return new Response(body, { status, headers })
  }

  if (request.method === 'HEAD') {
    const file = await env.TILES.head(key)
    return file ? reply(file, null) : new Response('Not found', { status: 404 })
  }
  // A copy kept near the visitor saves the trip to the bucket. A revisit asks the bucket, which then sends no file.
  const at = new Request(url.origin + url.pathname)
  const kept = !has && (await caches.default.match(at))
  if (kept) return kept
  const file = await env.TILES.get(key, has ? { onlyIf: new Headers({ 'If-None-Match': has }) } : {})
  if (!file) return new Response('Not found', { status: 404 })
  if (!file.body) return reply(file, null, 304)
  const answer = reply(file, file.body)
  ctx.waitUntil(caches.default.put(at, answer.clone()))
  return answer
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    if (/^\/api\/rooms(\/|$)/.test(pathname)) return rooms(request, env)
    if (pathname.startsWith('/api/')) return bases(request, env)
    const found = await tile(request, env, ctx), origin = request.headers.get('origin')
    // Added after the cache, so a kept copy never carries one visitor's permission to another.
    const answer = new Response(found.body, found)
    answer.headers.set('Vary', 'Origin')
    if (DEV.includes(origin)) answer.headers.set('Access-Control-Allow-Origin', origin)
    return answer
  },
}
