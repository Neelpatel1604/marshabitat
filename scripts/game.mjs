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
await wait(6000); await shot(a, 'play'); await shot(b, 'phone-play')
console.log(await text(a)); console.log('PHONE', await text(b))
const s = await game(b); check('time passes and cargo is there', s.day > 1 && s.items.length > 5, JSON.stringify(s).slice(0, 300))
check('no errors', !errors.length, errors.slice(0, 5).join('\n'))
console.log(bad ? `${bad} failed` : 'all passed'); await browser.close(); process.exit(bad ? 1 : 0)
