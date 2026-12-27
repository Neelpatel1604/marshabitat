// Checks Play: a Starship lands first, the lift brings robots down, things get built, and it moves smoothly.
// Usage: node scripts/play.mjs <url> [laptop|phone] [picture folder]
import puppeteer from 'puppeteer-core'
const [url, size = 'laptop', out] = process.argv.slice(2), phone = size === 'phone'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage(), errors = [], wait = (ms) => new Promise((r) => setTimeout(r, ms))
let bad = 0
const check = (n, ok, i = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${n}`, ok ? '' : i) }
page.on('pageerror', (e) => errors.push(e.message))
await page.setViewport(phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.goto(url); await page.waitForFunction(() => window.mars?.idle, { timeout: 60000 })
const press = async (l) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((e) => e.ariaLabel === l || e.textContent.trim() === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, l); await wait(150) }
const text = () => page.$eval('.card', (e) => e.innerText.replace(/\s*\n\s*/g, ' | ')), names = () => page.$$eval('.pins button', (l) => l.map((e) => e.dataset.id))
const saved = () => page.evaluate(() => localStorage.getItem('mars-plan')), now = () => page.evaluate(() => ({ at: window.mars.play.getState().at, ms: window.mars.clock.ms, on: window.mars.play.getState().running, v: { ...window.mars.view }, n: window.mars.play.getState().list?.length }))
const settle = async () => { await wait(300); await page.waitForFunction(() => window.mars.idle, { timeout: 15000, polling: 60 }) }
/** Lets the scene with these words play from a part of it, and pauses there. */
const show = async (words, part = 0.5) => {
  await page.evaluate(() => window.mars.play.getState().run(true)); await wait(1600)
  const ok = await page.evaluate((w, f) => { const s = window.mars.play.getState(), i = s.list.findIndex((x) => x.text.includes(w)); if (i >= 0) s.go(i, s.list[i].ms * f); return i >= 0 }, words, part)
  await wait(200); await page.evaluate(() => window.mars.play.getState().run(false)); await settle(); return ok
}
const seen = (id) => page.evaluate((id) => { const p = JSON.parse(localStorage.getItem('mars-plan')).items.find((o) => o.id === id), [x, y] = window.mars.at(p.lon, p.lat); return x > 0 && x < innerWidth && y > 0 && y < innerHeight }, id)
let n = 0; const picture = async () => { if (out) await page.screenshot({ path: `${out}/play-${size}-${++n}.png` }) }

await press('Load an example base'); await wait(3300); const plan = await saved()
await press('Play, beta'); await wait(400)
check('begins with the landing places, and nothing there yet', !(await names()).length && /2028–29 \| Beta \| The first 5 Starships will land inside the blue rings\. The ground there is flat, and at least 1\.1 km/.test(await text()), await text())
const buttons = await page.$$eval('button, a', (l) => l.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.pins')).map((e) => e.ariaLabel || e.textContent.trim()))
check('there is one button to pause, one to close, and nothing else to press', buttons.sort().join() === 'Built by neelbuilds.com,Map data,Pause,Stop playing', buttons.join())
check('says where the plan comes from', /SpaceX’s plan from May 2025, moved one launch window later/.test(await text()))

// How even the movement is, over the first landing and its unloading.
const run = await page.evaluate(async () => {
  const times = [], end = performance.now() + 22000; let last = await new Promise(requestAnimationFrame)
  while (performance.now() < end) { const t = await new Promise(requestAnimationFrame); times.push(t - last); last = t }
  times.sort((a, b) => a - b); return { mid: times[times.length >> 1], slow: times[Math.floor(times.length * 0.99)], worst: times.at(-1), n: times.length }
})
console.log(`     ${size}: ${run.mid.toFixed(0)} ms a picture, 1 in 100 over ${run.slow.toFixed(0)} ms, slowest ${run.worst.toFixed(0)} ms`)
check('it moves smoothly', run.mid < 25 && run.slow < 70, JSON.stringify(run))
check('it goes on by itself', (await now()).at >= 1 && /Starships land|lift brings/.test(await text()), await text())
await press('Pause'); await wait(200); const a = await now(); await wait(1200); const b = await now()
check('a pause stops everything exactly there', !b.on && a.at === b.at && a.ms === b.ms && JSON.stringify(a.v) === JSON.stringify(b.v), JSON.stringify([a, b]))
await press('Play'); await wait(600); const c = await now(); check('and Play goes on from there', c.on && (c.at > a.at || c.ms > a.ms), JSON.stringify(c))
const box = await page.$eval('canvas', (e) => { const r = e.getBoundingClientRect(); return [r.width * 0.6, r.height * 0.3] })
if (phone) await page.touchscreen.tap(...box); else await page.mouse.click(...box)
await wait(200); check('a tap on the map pauses it', !(await now()).on)
check('the card fits', await page.$eval('.play', (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.scrollHeight <= e.clientHeight + 1 && [...e.querySelectorAll('button')].every((x) => x.getBoundingClientRect().height >= 40) }))

for (const [words, part, id] of [['The first 5 Starships land', 0.95, 'ex-starship-1'], ['The lift brings robots, diggers and a rover', 0.6, null], ['20 more Starships', 0.8, 'ex-starship-12'], ['Robots set up power', 0.9, 'ex-reactor-10'], ['build the first homes', 0.6, 'ex-habitat-1'], ['The first 4 people', 0.9, 'ex-starship-30']]) {
  check(`shows: ${words}`, (await show(words, part)) && (!id || await seen(id)), await text()); await picture()
}
await page.evaluate(() => { const s = window.mars.play.getState(); s.run(true); s.go(s.list.length - 1, 0) }); await wait(9500)
const e = await now(); check('stops at the end with the whole base', !e.on && e.at === e.n - 1 && /This is the whole base\. SpaceX’s aim/.test(await text()) && /Play again/.test(await text()) && await seen('ex-habitat-1'), await text()); await settle(); await picture()
await press('Play again'); await wait(300); check('can play again', (await now()).at === 0 && (await now()).on)
await press('Stop playing'); await settle(); check('the plan card and the tools come back', /How it grows/.test(await text()) && await page.$eval('.build', (e) => e.getClientRects().length > 0), await text()); check('nothing in the plan changed', (await saved()) === plan)
check('no page errors', !errors.length, errors.join())
await browser.close(); process.exit(bad ? 1 : 0)
