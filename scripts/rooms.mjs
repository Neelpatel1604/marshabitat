// Plays with two friends against the live rooms on this computer, without a browser. Start this first:
// npx wrangler dev --local -c cloudflare/wrangler.test.jsonc --ip 127.0.0.1 --port 8787 --persist-to data/wrangler-test
const at = process.env.API ?? 'http://127.0.0.1:8787', wait = (ms) => new Promise((r) => setTimeout(r, ms))
let failed = 0
const ok = (name, yes, more = '') => { if (!yes) failed++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${name} ${more}`) }
const post = (body, origin = at) => fetch(`${at}/api/rooms`, { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

/** The parts that changed, put into the state like the browser does. */
function patch(old, p) {
  const s = { ...old, ...p.whole }
  for (const [k, l] of Object.entries(p.lists ?? {})) { const m = new Map(old[k].map((x) => [x.id, x])); for (const x of l.set ?? []) m.set(x.id, x); s[k] = (l.ids ?? old[k].map((x) => x.id)).map((id) => m.get(id)) }
  return s
}
async function friend(code, name, key = `${name}-key-${Math.random()}-long-enough`) {
  const f = { state: null, you: null, no: [], points: [], bytes: 0, count: 0, bye: null, key }
  // Node sends the origin of the page only when it is told to.
  const ws = new WebSocket(`${at.replace('http', 'ws')}/api/rooms/${code}`, { headers: { origin: at } })
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', key, name }))
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data); f.bytes += e.data.length; f.count++
    if (m.t === 'welcome') { f.state = m.state; f.you = m.you } else if (m.t === 'state') f.state = m.state
    else if (m.t === 'part') f.state = patch(f.state, m.part); else if (m.t === 'no') f.no.push(m.why); else if (m.t === 'point') f.points.push(m); else if (m.t === 'bye') f.bye = m.why
  }
  f.do = (c) => ws.send(JSON.stringify({ t: 'do', n: 1, c })); f.raw = (t) => ws.send(t); f.close = () => ws.close()
  for (let i = 0; i < 60 && !f.state && !f.bye; i++) await wait(50)
  return f
}
const strangers = await post({ site: { lon: 1, lat: 2 } }, 'https://elsewhere.example')
ok('another website may not make a room', strangers.status === 403)
const made = await post({ site: { lon: -167.94, lat: 39.85 } }), { code } = await made.json()
ok('makes a room', made.status === 201 && /^[2-9A-HJKMNP-Z]{6}$/.test(code), code)
const a = await friend(code, 'Ann'), b = await friend(code, 'Bo'); await wait(200)
ok('two friends are in one room', a.state?.players.length === 2 && b.state?.players.length === 2 && a.you !== b.you)
ok('keys stay secret', !JSON.stringify(b.state).includes(a.key))
b.do({ type: 'start' }); await wait(200); ok('only the host starts', b.no.length === 1, b.no[0])
a.do({ type: 'start' }); await wait(1500)
ok('the game runs for both', b.state.phase === 'playing' && b.state.day > 0 && b.state.items.length > 5, `day ${b.state.day}, ${b.state.items.length} things`)
const { lon, lat } = b.state.site
b.do({ type: 'place', kind: 'habitat', lon, lat, heading: 0, slope: 1 }); await wait(300)
ok('what one builds the other sees', a.state.items.some((p) => p.kind === 'habitat' && p.lon === lon))
b.do({ type: 'place', kind: 'garage', lon, lat, heading: 0, slope: 1 }); await wait(300)
ok('a refusal says why', b.no.length === 2, b.no[1])
b.raw(JSON.stringify({ t: 'point', at: { lon, lat } })); await wait(200); ok('pointing reaches the other', a.points.length === 1 && a.points[0].who === b.you)
b.raw('rubbish'); b.raw('{"t":"do","n":1,"c":{"type":"__proto__"}}'); await wait(200); ok('rubbish does no harm', a.state.phase === 'playing')
const from = [a.bytes, a.count], t = Date.now(); await wait(6000)
const perSecond = (a.bytes - from[0]) / ((Date.now() - t) / 1000)
ok('sends little', perSecond < 20000, `${(perSecond / 1000).toFixed(1)} kB a second, ${((perSecond * 2400) / 1e6).toFixed(0)} MB in 40 minutes`)
b.close(); await wait(300); ok('sees a friend leave', a.state.players.find((p) => p.id === b.you)?.online === false)
const again = await friend(code, 'Bo', b.key); await wait(200)
ok('and come back to the same seat', again.you === b.you && a.state.players.length === 2 && a.state.players[1].online)
const c = await friend(code, 'C'), d = await friend(code, 'D'), e = await friend(code, 'E'); ok('a fifth is told it is full', c.state && d.state && e.bye === 'full', e.bye)
const lost = await friend('ZZZZZZ', 'Lost'); ok('a wrong code is told so', lost.bye === 'gone', lost.bye)
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0)
