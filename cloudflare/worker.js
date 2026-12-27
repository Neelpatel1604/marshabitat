// The website on Cloudflare: the built app, with the map tiles read from the R2 bucket. See docs/hosting.md.
// Cloudflare serves the app's own files itself. Only /tiles/ comes here, so the bucket can stay private.
export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
    const url = new URL(request.url), key = url.pathname.replace(/^\/tiles\//, '')
    if (key === url.pathname || !/^[\w./-]+\.(bin|json)$/.test(key)) return new Response('Not found', { status: 404 })
    // A copy kept near the visitor saves the trip to the bucket.
    const cache = caches.default, at = new Request(url.origin + url.pathname), revisit = request.headers.has('if-none-match')
    if (request.method === 'GET' && !revisit) {
      const kept = await cache.match(at)
      if (kept) return kept
    }
    const file = await env.TILES.get(key, { onlyIf: request.headers })
    if (!file) return new Response('Not found', { status: 404 })
    const headers = new Headers({ ETag: file.httpEtag, 'X-Content-Type-Options': 'nosniff' })
    file.writeHttpMetadata(headers)
    if (!('body' in file)) return new Response(null, { status: 304, headers })
    if (request.method === 'HEAD') return new Response(null, { headers })
    const answer = new Response(file.body, { headers })
    ctx.waitUntil(cache.put(at, answer.clone()))
    return answer
  },
}
