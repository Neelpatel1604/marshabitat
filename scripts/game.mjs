// Two friends in one room, one on a laptop and one on a phone. Start `npm run dev` and wrangler first, see docs/game/server.md.
// Usage: node scripts/game.mjs [url] [picture folder]
import puppeteer from 'puppeteer-core'
const [url = 'http://localhost:5173/', out] = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] })
let bad = 0, n = 0
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', name, ok ? '' : more) }
const errors = []
async function open(size, to) {
  const page = await (await browser.createBrowserContext()).newPage()
  page.on('pageerror', (e) => errors.push(`${size}: ${e.message}`)); page.on('console', (m) => m.type() === 'error' && errors.push(`${size}: ${m.text()}`))
  await page.setViewport(size === 'phone' ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
  await page.goto(to)
  return page
}
const press = (page, l) => page.evaluate((l) => {
  const b = [...document.querySelectorAll('button')].find((e) => !e.disabled && e.getClientRects().length && (e.ariaLabel === l || e.textContent.trim() === l || e.textContent.trim().startsWith(l)))
  if (!b) throw new Error(`no button ${l}: ${[...document.querySelectorAll('button')].map((e) => (e.ariaLabel || e.textContent.trim()) + (e.disabled ? ' (off)' : '')).join(' / ')}`)
  b.click()
}, l)
const text = (page) => page.evaluate(() => document.querySelector('main').innerText.replace(/\s*\n\s*/g, ' | '))
const shot = async (page, name) => { if (out) { await page.bringToFront(); await wait(400); await page.screenshot({ path: `${out}/${++n}-${name}.png` }) } }
const says = async (page, re, ms = 8000) => { for (let t = 0; t < ms; t += 200) { if (re.test(await text(page))) return true; await wait(200) } return false }
const game = (page) => page.evaluate(() => window.marsGame.getState().state)

const a = await open('laptop', url)
await a.waitForFunction(() => window.mars?.idle, { timeout: 60000 }); await shot(a, 'planner')
await press(a, 'Play with friends'); await a.waitForSelector('input'); await a.waitForFunction(() => window.mars?.idle, { timeout: 60000 }); await shot(a, 'lobby')
await a.type('input', 'Ann'); await press(a, 'Make a room'); await a.waitForFunction(() => /^#play=/.test(location.hash), { timeout: 10000 })
const link = a.url(), b = await open('phone', link)
await b.waitForSelector('input', { timeout: 20000 }); await b.type('input', 'Bo'); await shot(b, 'phone-join'); await press(b, 'Join')
check('both are in the lobby', (await says(a, /Bo/)) && (await says(b, /Ann/)), await text(b)); await shot(a, 'room'); await shot(b, 'phone-room')
await b.bringToFront(); await press(b, 'Ready').catch((e) => check('there is a Ready button', false, e.message)); await wait(500)
await a.bringToFront(); await press(a, 'Start'); await a.waitForFunction(() => window.marsGame.getState().state.phase === 'playing', { timeout: 8000 })
check('the game starts for both', (await b.waitForFunction(() => window.marsGame.getState().state.phase === 'playing', { timeout: 8000 }).then(() => true, () => false)))
await wait(4200); await shot(a, 'landing'); await wait(9000); await shot(a, 'play'); await shot(b, 'phone-play')

/** Taps the ground a number of metres east and north of the middle. */
const tap = async (page, e, n) => {
  await page.bringToFront()
  await page.waitForFunction(() => window.mars.idle, { timeout: 20000 }).catch(() => {})
  const { site } = await game(page), [x, y] = await page.evaluate((lo, la) => window.mars.at(lo, la), site.lon + e / 59274 / Math.cos((site.lat * Math.PI) / 180), site.lat + n / 59274)
  const under = await page.evaluate((x, y) => document.elementFromPoint(x, y)?.closest('canvas, .pins') ? '' : `${document.elementFromPoint(x, y)?.className || 'nothing'} at ${Math.round(x)}, ${Math.round(y)}`, x, y)
  check('the spot can be reached', !under, under)
  await page.mouse.click(x, y); await wait(700)
}
const has = async (page, f) => { for (let i = 0; i < 25; i++) { if (f(await game(page))) return true; await wait(200) } return false }
await press(a, 'Place: Habitat, 1 unpacked'); await wait(300); await tap(a, 0, 0)
check('Ann places the habitat, and Bo sees it', await has(b, (s) => s.items.some((p) => p.kind === 'habitat')), await text(a))
await b.bringToFront(); await press(b, 'Place: Ice well, 1 unpacked').catch(async () => { await b.evaluate(() => [...document.querySelectorAll('[role=tab], button')].find((e) => /^Place\s*\d/.test(e.textContent)).click()) }); await wait(300); await shot(b, 'phone-stock'); await press(b, 'Place: Ice well, 1 unpacked').catch((e) => check('Bo finds the well', false, e.message)); await wait(300); await tap(b, 60, -60)
check('Bo places the well, and Ann sees it', await has(a, (s) => s.items.some((p) => p.kind === 'well')), await text(b)); await shot(a, 'placed')
const spot = (page, kind) => page.evaluate((k) => { const s = window.marsGame.getState().state, p = s.items.find((o) => o.kind === k); return p ? [((p.lon - s.site.lon) * Math.cos((s.site.lat * Math.PI) / 180)) * 59274, (p.lat - s.site.lat) * 59274] : [0, 0] }, kind)
await a.bringToFront(); await press(a, 'Water pipe'); await wait(300); await tap(a, ...(await spot(a, 'well'))); await shot(a, 'pipe'); await tap(a, ...(await spot(a, 'habitat')))
check('a pipe joins them', await has(b, (s) => s.links.some((l) => l.kind === 'water')), await text(a))
// The reactor has to stand 1 km away. That is the first thing the game asks for, and hardest on a phone.
await b.bringToFront(); await press(b, 'Place it'); await wait(1900); await shot(b, 'phone-far'); await tap(b, 150, 1080)
check('Bo places the reactor 1 km away', await has(a, (s) => s.items.some((p) => p.kind === 'reactor')), await text(b))
await a.bringToFront(); await a.evaluate(() => { const v = window.mars.view; window.mars.fly({ ...v, range: 4000, tilt: 15 }) }); await wait(500)
await press(a, 'Power cable'); await wait(300); await tap(a, ...(await spot(a, 'reactor'))); await tap(a, ...(await spot(a, 'habitat')))
check('a cable joins it to the habitat', await has(b, (s) => s.links.some((l) => l.kind === 'cable')), await text(a)); await shot(a, 'cable'); await press(a, 'Back to the base'); await wait(2200)
await press(a, '4×'); await wait(9000)
check('robots build it', await has(b, (s) => s.items.some((p) => p.kind === 'habitat' && p.built > 0)), JSON.stringify((await game(b)).tasks)); await shot(a, 'building')
await press(a, 'Order cargo'); await wait(600); await shot(a, 'cargo')
await b.bringToFront(); await press(b, 'Work').catch(() => {}); await wait(400); await shot(b, 'phone-work')
const s = await game(b); check('time passes and cargo is there', s.day > 1 && s.items.length > 5, JSON.stringify(s).slice(0, 300))
// Alone, close to the end: the last day brings the last screen.
const c = await open('laptop', url); await c.waitForFunction(() => window.mars?.idle, { timeout: 60000 })
await press(c, 'Play with friends'); await c.waitForSelector('input'); await c.type('input', 'Cy'); await press(c, 'Play alone')
check('one person can play alone', await has(c, (s) => s?.phase === 'playing')); await wait(5600)
await c.goto('about:blank'); await c.goto(url)
await c.evaluate(() => { const s = JSON.parse(localStorage.getItem('mars-game-alone')); s.day = 1557; s.crew.there = 4; s.stores.food = s.stores.water = s.stores.oxygen = 5000; localStorage.setItem('mars-game-alone', JSON.stringify(s)) })
await c.waitForFunction(() => window.mars?.idle, { timeout: 60000 }); await press(c, 'Play with friends'); await c.waitForSelector('input'); await press(c, 'Play alone')
check('the game can be won', await has(c, (s) => s?.phase === 'won') || await has(c, (s) => s?.phase === 'won'), JSON.stringify((await game(c)))?.slice(0, 400)); await wait(500); await shot(c, 'won')
check('your own plan is untouched', await c.evaluate(() => !JSON.parse(localStorage.getItem('mars-plan') ?? '{"items":[]}').items.length))
check('no errors', !errors.length, errors.slice(0, 5).join('\n'))
console.log(bad ? `${bad} failed` : 'all passed'); await browser.close(); process.exit(bad ? 1 : 0)
