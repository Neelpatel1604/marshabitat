// Films the real app, one picture at a time, so that it is smooth however slow the computer is.
// Usage: node video/film.mjs <url> <wide|tall> <folder> [shot names] [every=<n> to make only every nth picture]
import { mkdirSync, existsSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { still } from '../scripts/still.mjs'

const [url, shape, out, ...rest] = process.argv.slice(2)
const every = Number(rest.find((r) => r.startsWith('every='))?.slice(6) ?? 1), only = rest.filter((r) => !r.includes('='))
const tall = shape === 'tall', FPS = 30
mkdirSync(out, { recursive: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], protocolTimeout: 120000 })

const SITE = { lon: -167.94, lat: 39.85 }, M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180)
const at = (e, n) => ({ lon: SITE.lon + e * E, lat: SITE.lat + n * M })
const smooth = (x) => x * x * x * (x * (x * 6 - 15) + 10), soft = (x) => 0.5 * x + 0.5 * x * x * (3 - 2 * x)
const mix = (a, b, k) => a + (b - a) * k
/** Moves between two views. Distances change by a steady factor, so a long way down feels even. */
const glide = (a, b, ease) => (k) => {
  const t = ease(k)
  return { lon: mix(a.lon, b.lon, t), lat: mix(a.lat, b.lat, t), range: Math.exp(mix(Math.log(a.range), Math.log(b.range), t)), heading: mix(a.heading, b.heading, t), tilt: mix(a.tilt, b.tilt, t) }
}
const far = tall ? 1.55e7 : 1.05e7

/** clean hides the app's buttons and names. */
const SHOTS = {
  planet: { frames: 165, clean: true, view: glide({ lon: -222, lat: 16, range: far, heading: 0, tilt: 0 }, { lon: -178, lat: 20, range: far * 0.82, heading: 0, tilt: 0 }, soft) },
  dive: {
    frames: 285, clean: true, view: (k) => {
      const t = smooth(k), a = { lon: -178, lat: 20 }, b = at(20, 30), near = Math.min(1, t * 1.7)
      return { lon: mix(a.lon, b.lon, smooth(near)), lat: mix(a.lat, b.lat, smooth(near)), range: Math.exp(mix(Math.log(far * 0.82), Math.log(tall ? 900 : 760), t)), heading: mix(0, 24, smooth(Math.max(0, t * 2 - 1))), tilt: 72 * smooth(Math.max(0, (t - 0.5) / 0.5)) }
    },
  },
  base: { frames: 210, clean: true, base: true, view: glide({ ...at(20, 30), range: tall ? 300 : 210, heading: 318, tilt: 77 }, { ...at(50, 32), range: tall ? 520 : 390, heading: 372, tilt: 70 }, soft) },
  // The sun goes down and the lamps come on.
  dusk: { frames: 210, clean: true, base: true, dusk: [17.4, 18.9], view: glide({ ...at(22, 26), range: tall ? 215 : 150, heading: 52, tilt: 78 }, { ...at(24, 30), range: tall ? 290 : 215, heading: 78, tilt: 76 }, soft) },
  // Using the app. Each step presses a button, or a place on the ground, at a picture number.
  place: {
    frames: 135, view: glide({ ...at(0, 0), range: tall ? 190 : 118, heading: 14, tilt: 60 }, { ...at(0, 0), range: tall ? 165 : 100, heading: 24, tilt: 62 }, soft),
    steps: [[28, 'Living'], [58, 'Habitat'], [92, at(tall ? 10 : 8, tall ? 34 : 4)]],
  },
  years: { frames: 165, base: true, view: glide({ ...at(70, 30), range: tall ? 620 : 430, heading: -8, tilt: 62 }, { ...at(70, 30), range: tall ? 580 : 390, heading: 8, tilt: 64 }, soft), steps: [[24, 'Later'], [44, 'Later'], [64, 'Later'], [84, 'Later'], [104, 'Later'], [124, 'Later'], [142, 'Later']] },
  safe: { frames: 150, base: true, view: glide({ ...at(70, 30), range: tall ? 580 : 390, heading: 8, tilt: 64 }, { ...at(70, 30), range: tall ? 540 : 360, heading: 16, tilt: 65 }, soft), steps: [[24, 'Supply check'], [78, 'Close supply check'], [96, 'Safe to send people?']] },
}

/** Opens the app and waits until the ground is sharp. */
async function open(base) {
  const page = await (await browser.createBrowserContext()).newPage()
  await still(page)
  await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
  await page.setViewport(tall ? { width: 432, height: 768, deviceScaleFactor: 2.5 } : { width: 1280, height: 720, deviceScaleFactor: 1.5 })
  await page.goto(url)
  await page.waitForFunction(() => window.mars?.idle, { timeout: 60000 })
  if (base) await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Load an example base').click())
  if (base) await wait(3600)
  return page
}
/** Waits for the view to be complete. Gives up after a while, because the last far tiles never matter. */
const ready = (page, most = 9000) => page.evaluate((ms) => new Promise((done) => {
  const start = performance.now(); let ok = 0
  const step = () => { ok = window.mars.idle ? ok + 1 : 0; if (ok > 2 || performance.now() - start > ms) done(ok > 2); else requestAnimationFrame(step) }
  requestAnimationFrame(step)
}), most)

const press = (page, label) => page.evaluate((l) => {
  const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim().startsWith(l) || e.ariaLabel === l)
  if (!b || b.disabled) throw new Error(`No button ${l}`)
  b.click()
}, label)
const where = (page, what) => page.evaluate((w) => {
  if (typeof w !== 'string') return window.mars.at(w.lon, w.lat)
  const b = [...document.querySelectorAll('button')].find((e) => e.ariaLabel?.startsWith(w) || e.textContent.trim().startsWith(w))
  if (!b) throw new Error(`No button ${w}`)
  const r = b.getBoundingClientRect()
  return [r.x + r.width / 2, r.y + r.height / 2]
}, what)
/** Moves the drawn hand to the next thing and really clicks it when its time comes. */
async function steps(page, list, f, hand, reach) {
  const next = list.find(([n]) => n >= f && n - f <= reach)
  if (next) {
    const [x, y] = await where(page, next[1])
    if (hand.to !== next) { hand.to = next; hand.from = [hand.x, hand.y]; hand.start = f }
    const k = next[0] === hand.start ? 1 : smooth((f - hand.start) / (next[0] - hand.start))
    hand.x = mix(hand.from[0], x, k); hand.y = mix(hand.from[1], y, k)
    if (next[0] === f) { await page.mouse.click(x, y); await wait(250) }
  }
  const since = Math.min(...list.map(([n]) => (f >= n ? f - n : 99)))
  await page.evaluate((x, y, k) => { document.getElementById('hand').style.transform = `translate(${x}px, ${y}px) scale(${k})` }, hand.x, hand.y, since < 7 ? 0.78 + since * 0.03 : 1)
}

for (const [name, s] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue
  const page = await open(s.base)
  if (s.dusk) {
    // Without the coloured planning lines.
    await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan')); p.links = []; localStorage.setItem('mars-plan', JSON.stringify(p)) })
    await page.reload(); await page.waitForFunction(() => window.mars?.idle, { timeout: 60000 })
    await press(page, 'Map layers'); await wait(300); await press(page, 'Time of day'); await wait(300)
    if (await page.$('.explore')) { await press(page, 'Close Explore'); await wait(300) }
  }
  if (s.clean) await page.addStyleTag({ content: '.stage > *:not(.map), .map .pins *, .map .marks *, .markers, .markers * { visibility: hidden !important } footer { display: none !important } main { grid-template-rows: 1fr !important }' })
  if (s.steps) await page.evaluate((touch) => {
    const c = Object.assign(document.createElement('div'), { id: 'hand', innerHTML: touch ? '' : '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-7 1 4 7-3 1.5-4-7-5 5z" fill="#fff" stroke="#1a100c" stroke-width="1.4"/></svg>' })
    c.style.cssText = `position:fixed;z-index:99;pointer-events:none;left:0;top:0;${touch ? 'width:44px;height:44px;margin:-22px;border-radius:50%;background:#ffffff66;border:2px solid #fff;' : 'margin:-3px;filter:drop-shadow(0 2px 3px #0008);'}`
    document.body.append(c)
  }, tall)
  const hand = { x: tall ? 300 : 800, y: tall ? 420 : 330, from: null, to: null }, REACH = 18
  const t0 = Date.now(); let late = 0, made = 0
  await page.evaluate((v) => window.mars.fly(v), s.view(0)); await wait(400); await ready(page, 25000)
  for (let f = 0; f < s.frames; f += every) {
    const path = `${out}/${name}-${String(f).padStart(4, '0')}.jpg`
    if (every === 1 && existsSync(path)) continue
    const file = f / (s.frames - 1)
    await page.evaluate((v) => window.mars.fly(v), s.view(file))
    if (s.dusk) await page.$eval('#hour', (e, n) => { e.step = 'any'; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, n); e.dispatchEvent(new Event('input', { bubbles: true })) }, mix(...s.dusk, file))
    if (s.steps) await steps(page, s.steps, f, hand, REACH)
    if (!await ready(page)) late++
    await page.screenshot({ path, type: 'jpeg', quality: 94 }); made++
  }
  console.log(`${shape} ${name}: ${made} pictures, ${((Date.now() - t0) / 1000 / made).toFixed(2)} s each, ${late} not complete`, FPS)
  await page.browserContext().close()
}
await browser.close()
