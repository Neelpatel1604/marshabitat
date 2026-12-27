// Films the app for the longer video, one picture at a time, so that it is smooth however slow the computer is.
// Usage: node video/film-tour.mjs <url> <wide|tall> <folder> [shot names] [every=<n> to make only every nth picture]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { still } from '../scripts/still.mjs'

const [url, shape, out, ...rest] = process.argv.slice(2)
const every = Number(rest.find((r) => r.startsWith('every='))?.slice(6) ?? 1), only = rest.filter((r) => !r.includes('='))
const tall = shape === 'tall'
mkdirSync(out, { recursive: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180), at = (e, n) => ({ lon: -167.94 + e * E, lat: 39.85 + n * M })
const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10), soft = (x) => 0.5 * x + 0.5 * x * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k
/** Moves between two views. Distances change by a steady factor, so a long way down feels even. */
const glide = (a, b, ease = soft) => (k) => {
  const t = ease(k), o = { range: Math.exp(mix(Math.log(a.range), Math.log(b.range), t)) }
  for (const n of ['lon', 'lat', 'heading', 'tilt']) o[n] = mix(a[n], b[n], t)
  return o
}
const far = tall ? 1.6e7 : 1.05e7
const view = (lon, lat, range, heading = 0, tilt = 0) => ({ lon, lat, range, heading, tilt })
/** On the phone shape everything is a bit further off. */
const far2 = (r) => (tall ? r * 1.4 : r)
const PLAY = { frames: 110, clean: true, base: true }

/** clean hides the app's buttons and names. before: buttons to press first. steps: a picture number, and a button or a place on the ground to press then. play: which part of Play, and where in it to begin (ms). */
const SHOTS = {
  planet: { frames: 300, clean: true, view: glide(view(-240, 14, far * (tall ? 1 : 0.84)), view(-176, 20, far * (tall ? 0.86 : 0.7))) },
  // The globe with its markers, for "all in one place".
  globe: { frames: 330, markers: true, view: glide(view(-205, 16, far * (tall ? 0.82 : 1)), view(-158, 20, far * (tall ? 0.76 : 0.94))) },
  dive: {
    frames: 450, clean: true, view: (k) => {
      const t = smooth(k), b = at(20, 30), near = smooth(Math.min(1, t * 1.7))
      return view(mix(-178, b.lon, near), mix(20, b.lat, near), Math.exp(mix(Math.log(far * 0.86), Math.log(tall ? 900 : 760), t)), mix(0, 24, smooth(Math.max(0, t * 2 - 1))), 72 * smooth(Math.max(0, (t - 0.5) / 0.5)))
    },
  },
  path: { frames: 170, before: ['Explore Mars', 'Rovers and landers', 'Curiosity'], view: glide(view(137.401, tall ? -4.76 : -4.709, far2(30000), -14, 35), view(137.401, tall ? -4.74 : -4.709, far2(20500), 12, 48)) },
  photo: { frames: 130, before: ['Explore Mars', 'Rovers and landers', 'Curiosity', 'Mont Mercou|Rocknest|Murray Buttes', '.shot'], pan: [0.42, 0.9] },
  ice: { frames: 160, before: ['Explore Mars', 'Signs of ice', '#Buried ice'], view: glide(view(-172, 24, far * 0.62), view(-160, 38, far * 0.36, 0, 12)) },
  site: { frames: 160, before: ['Explore Mars', 'Places for a base', 'EM-16'], from: (v) => glide({ ...v, range: v.range * 1.7, heading: v.heading - 16 }, { ...v, range: v.range * 0.95, heading: v.heading + 10 }) },
  land: { frames: 176, view: glide({ ...at(0, 0), range: far2(330), heading: 10, tilt: 62 }, { ...at(0, 0), range: far2(290), heading: 20, tilt: 64 }), steps: [[20, 'Landing'], [44, 'Starship'], [78, 'Choose where to land'], [116, at(tall ? 10 : 26, tall ? 40 : 4)]] },
  join: { frames: 170, base: true, plain: true, view: glide({ ...at(70, 30), range: far2(430), heading: -8, tilt: 60 }, { ...at(70, 30), range: far2(390), heading: 6, tilt: 62 }), steps: [[16, '.build button:last-of-type'], [38, 'Power cable'], [64, 'Start drawing'], [96, { on: 'ex-antenna-1' }], [126, { on: 'ex-garage-1' }]] },
  check: { frames: 260, base: true, before: ['More details'], view: glide({ ...at(70, 30), range: far2(390), heading: 6, tilt: 63 }, { ...at(70, 30), range: far2(345), heading: 18, tilt: 65 }), steps: [[20, 'Supply check'], [126, 'Close supply check'], [144, 'More details'], [168, 'Safe to send people?']] },
  // Parts of Play, without its card.
  landing: { ...PLAY, frames: 240, play: ['The first 5 Starships land', 4700] },
  lift: { ...PLAY, play: ['The lift brings robots, diggers and a rover', 5200] },
  truck: { ...PLAY, play: ['The truck takes the cargo to where the reactors', 7300] },
  fleet: { ...PLAY, frames: 130, play: ['20 more Starships', 12300] },
  power: { ...PLAY, play: ['Robots set up power', 4300] },
  homes: { ...PLAY, play: ['build the first homes', 2600] },
  whole: { ...PLAY, frames: 130, play: ['This is the whole base', 2600] },
  // The sun goes down and the lamps come on.
  dusk: { frames: 560, clean: true, base: true, plain: true, hours: [17.2, 18.55], view: glide({ ...at(22, 26), range: far2(150), heading: 40, tilt: 78 }, { ...at(26, 30), range: far2(250), heading: 82, tilt: 75 }) },
}

const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 120000 })
const find = (page, what) => page.evaluateHandle((w) => {
  if (w.startsWith('.')) return document.querySelector(w)
  const all = [...document.querySelectorAll('button, summary')].filter((e) => e.getClientRects().length)
  const name = (e) => e.ariaLabel ?? '', words = (e) => e.textContent.trim()
  for (const l of w.split('|')) { const b = all.find((e) => name(e) === l || words(e) === l) ?? all.find((e) => words(e).startsWith(l) || name(e).startsWith(l)) ?? all.find((e) => !e.closest('.markers, .marks') && words(e).includes(l)); if (b) return b }
  return null
}, what)
async function press(page, what) {
  if (what.startsWith('.')) await page.$eval(what, (e) => e.click())
  else if (what.startsWith('#')) await page.evaluate((w) => { const row = [...document.querySelectorAll('.explore label, .explore li, .explore .switch')].find((e) => e.textContent.trim().startsWith(w)); (row.querySelector('input') ?? row).click() }, what.slice(1))
  else { const b = (await find(page, what)).asElement(); if (!b) throw new Error(`No button ${what}`); await b.evaluate((e) => e.click()) }
  await wait(500)
}
/** Waits for the picture to be complete. Gives up after a while, because the last far tiles never matter. */
const ready = (page, most = 6000) => page.evaluate((ms) => new Promise((done) => {
  const start = performance.now(); let ok = 0
  const step = () => { ok = window.mars.sharp ? ok + 1 : 0; if (ok > 2 || performance.now() - start > ms) done(ok > 2); else requestAnimationFrame(step) }
  requestAnimationFrame(step)
}), most)

/** Takes the picture straight from the 3D view, which is far quicker than a screenshot. It has to happen just after the view is drawn. */
const grab = async (page) => {
  const data = await page.evaluate(() => new Promise((done, fail) => {
    if (!window.mars.play.getState().list) window.mars.fly({ ...window.mars.view })
    requestAnimationFrame(() => {
      const c = document.querySelector('.map canvas'), copy = window.copy ??= document.createElement('canvas')
      copy.width = c.width; copy.height = c.height; copy.getContext('2d').drawImage(c, 0, 0)
      copy.toBlob((b) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(b) }, 'image/jpeg', 0.93)
    })
  }))
  const file = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64')
  if (file.length < 12000) throw new Error('empty picture')
  return file
}

/** Moves the drawn hand to the next thing and really clicks it when its time comes. */
async function steps(page, list, f, hand) {
  const next = list.find(([n]) => n >= f && n - f <= 20)
  if (next) {
    let xy
    if (typeof next[1] === 'string') { const r = await (await find(page, next[1])).asElement()?.boundingBox(); if (!r) throw new Error(`No button ${next[1]}`); xy = [r.x + r.width / 2, r.y + r.height / 2] }
    else xy = await page.evaluate((w) => { const p = w.on ? JSON.parse(localStorage.getItem('mars-plan')).items.find((o) => o.id === w.on) : w; return window.mars.at(p.lon, p.lat) }, next[1])
    if (hand.to !== next) Object.assign(hand, { to: next, from: [hand.x, hand.y], start: f })
    const k = next[0] === hand.start ? 1 : smooth((f - hand.start) / (next[0] - hand.start))
    hand.x = mix(hand.from[0], xy[0], k); hand.y = mix(hand.from[1], xy[1], k)
    if (f + every > next[0]) { await page.mouse.click(...xy); hand.x = xy[0]; hand.y = xy[1]; await wait(300) }
  }
  const since = Math.min(...list.map(([n]) => (f >= n ? f - n : 99)))
  await page.evaluate((x, y, k) => { document.getElementById('hand').style.transform = `translate(${x}px, ${y}px) scale(${k})` }, hand.x, hand.y, since < 7 ? 0.78 + since * 0.03 : 1)
}

async function film(name, s) {
  const page = await (await browser.createBrowserContext()).newPage(), idle = () => page.waitForFunction(() => window.mars?.idle, { timeout: 60000, polling: 80 }).catch(() => {})
  await page.bringToFront(); await still(page)
  await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
  await page.setViewport(tall ? (s.clean ? { width: 540, height: 960, deviceScaleFactor: 2 } : { width: 432, height: 768, deviceScaleFactor: 2.5 }) : { width: 1280, height: 720, deviceScaleFactor: 1.5 })
  await page.goto(url); await idle()
  if (s.base) { await press(page, 'Load an example base'); await wait(3300); await idle() }
  if (s.plain) {
    // Without the coloured planning lines.
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan')); p.links = []; localStorage.setItem('mars-plan', JSON.stringify(p)) })
    await page.reload(); await idle()
  }
  if (s.hours) { await press(page, 'Map layers'); await press(page, 'Time of day'); if (await page.$('.explore')) await press(page, 'Close Explore') }
  for (const b of s.before ?? []) { await press(page, b); await wait(b.startsWith('.') ? 1800 : 1100) }
  if (s.before) { await wait(3300); await idle() }
  const css = s.clean ? '.stage > *:not(.map), .map .pins *, .map .marks *, .markers, .markers * { visibility: hidden !important } footer { display: none !important } main { grid-template-rows: 1fr !important }'
    : s.markers ? '.stage > *:not(.map) { visibility: hidden !important } .stage .markers, .stage .markers * { visibility: visible } footer { display: none !important } main { grid-template-rows: 1fr !important }' : ''
  if (css) await page.addStyleTag({ content: css })
  if (s.steps) await page.evaluate((touch) => {
    const c = Object.assign(document.createElement('div'), { id: 'hand', innerHTML: touch ? '' : '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1 4 7-3 1.5-4-7-5 5z" fill="#fff" stroke="#1a100c" stroke-width="1.4"/></svg>' })
    c.style.cssText = `position:fixed;z-index:99;pointer-events:none;left:0;top:0;${touch ? 'width:44px;height:44px;margin:-22px;border-radius:50%;background:#ffffff66;border:2px solid #fff;' : 'margin:-3px;filter:drop-shadow(0 2px 3px #0008);'}`
    document.body.append(c)
  }, tall)
  if (s.play) {
    // Play's own clock stands still, and is moved on by hand before every picture.
    await press(page, 'Play, beta')
    await page.evaluate(([words, ms]) => {
      const p = window.mars.play; window.tick = p.getState().tick; p.setState({ tick: () => {} })
      const { list, go } = p.getState(); go(list.findIndex((x) => x.text.includes(words)), ms)
    }, s.play)
    await wait(2500)
  }
  const move = s.from ? s.from(await page.evaluate(() => ({ ...window.mars.view }))) : s.view
  const hand = { x: tall ? 300 : 800, y: tall ? 420 : 330 }, t0 = Date.now(); let late = 0, made = 0
  if (move) await page.evaluate((v) => window.mars.fly(v), move(0))
  await wait(400); await ready(page, 20000)
  for (let f = 0; f < s.frames; f += every) {
    const path = `${out}/${name}-${String(f).padStart(4, '0')}.jpg`, k = f / (s.frames - 1), done = every === 1 && existsSync(path)
    if (done && !s.steps && !s.play) continue
    if (move) await page.evaluate((v) => window.mars.fly(v), move(k))
    if (s.play && f) await page.evaluate((n) => { for (let i = 0; i < n; i++) window.tick(1000 / 30) }, every)
    if (s.pan) await page.$eval('.pan', (e, x) => { e.scrollLeft = x * (e.scrollWidth - e.clientWidth) }, mix(...s.pan, soft(k)))
    if (s.hours) await page.$eval('#hour', (e, n) => { e.step = 'any'; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, n); e.dispatchEvent(new Event('input', { bubbles: true })) }, mix(...s.hours, Math.min(1, k * 1.25)))
    if (s.steps) await steps(page, s.steps, f, hand)
    if (done) continue
    if (!await ready(page)) late++
    if (s.clean) writeFileSync(path, await grab(page)); else await page.screenshot({ path, type: 'jpeg', quality: 93 })
    made++
  }
  console.log(`${shape} ${name}: ${made} pictures, ${((Date.now() - t0) / 1000 / Math.max(1, made)).toFixed(2)} s each, ${late} not complete`)
}
let bad = 0
for (const [name, s] of Object.entries(SHOTS)) if (!only.length || only.includes(name)) {
  // A second try goes on where the first one stopped.
  for (let n = 0; n < 2; n++) try { await film(name, s); break } catch (e) { if (n) bad++; console.log(n ? 'FAIL' : 'again', shape, name, e.message.slice(0, 200)) } finally { for (const c of browser.browserContexts()) if (c !== browser.defaultBrowserContext()) await c.close().catch(() => {}) }
}
await browser.close(); process.exit(bad ? 1 : 0)
