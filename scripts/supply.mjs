// Checks the supply check panel. Usage: node scripts/supply.mjs <url> [laptop|phone]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size = 'laptop'] = process.argv.slice(2), phone = size === 'phone'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, info) }
const page = await browser.newPage(), errors = []
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
page.on('pageerror', (e) => errors.push(e.message))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 4 }, { timeout: 25000, polling: 80 }) }
const press = async (label) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label); await wait(120) }
/** Unfolds the lower half of the plan card. */
const more = () => page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'More details')?.click()).then(() => wait(120))
const line = () => page.evaluate(() => [...document.querySelectorAll('.supplies')].find((b) => b.textContent.includes('Supply check'))?.textContent ?? '')
const open = async () => { await more(); await page.evaluate(() => [...document.querySelectorAll('.supplies')].find((b) => b.textContent.includes('Supply check')).click()); await wait(150) }
const text = () => page.$eval('.supply', (e) => e.innerText.replace(/\s*\n\s*/g, ' | '))
const state = async () => Object.fromEntries(await page.$$eval('.checks li', (l) => l.map((e) => [e.querySelector('h3').firstChild.textContent, e.className])))
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('mars-plan')))
const slide = async (id, v) => { await page.$eval(`#set-${id}`, (e, x) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })) }, String(v)); await wait(100) }
const load = async (p) => { await page.evaluate((s) => localStorage.setItem('mars-plan', s), JSON.stringify(p)); await page.reload(); await calm() }

const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180)
/** A row of joined buildings: [kind, how many]. */
const base = (...list) => {
  const items = list.flatMap(([kind, count]) => Array.from({ length: count }, (_, i) => ({ id: `${kind}${i}`, kind, n: i + 1, heading: 0 })))
  items.forEach((p, i) => { p.lon = -167.94 + ((i % 6) - 3) * 90 * E; p.lat = 39.85 + (Math.floor(i / 6) - 2) * 90 * M })
  const chain = (kind, kinds) => { const l = items.filter((p) => kinds.includes(p.kind)); return l.slice(1).map((p, i) => ({ id: `${kind}${i}`, kind, n: i + 1, from: l[i].id, to: p.id, pts: [] })) }
  return { version: 1, items, links: [...chain('cable', ['reactor', 'solar', 'habitat', 'greenhouse', 'storage', 'well', 'fuel', 'tanks']), ...chain('water', ['well', 'habitat', 'greenhouse', 'fuel']), ...chain('gas', ['fuel', 'tanks'])] }
}
await page.goto(url)
await page.evaluate(() => localStorage.clear()); await page.reload(); await calm()
check('no supply check on an empty plan', !(await page.$('.supplies')))

await load(base(['habitat', 2], ['solar', 1], ['well', 1], ['storage', 1], ['fuel', 1]))
check('the plan card says how many things are short', /\d short/.test((await more(), await line())))
await open()
let s = await state()
check('a small base is short of the right things', s.Room === 'short' && s.Oxygen === 'short' && s.Power === 'short' && s['Fuel to fly home'] === 'short', JSON.stringify(s))
check('things that are short come first', (await page.$$eval('.checks li', (l) => l.map((e) => e.className).join())).replace(/(short,?)+/, '').includes('short') === false)
check('each short thing says how to fix it', await page.$$eval('.checks .short', (l) => l.every((e) => e.querySelector('.fix')?.textContent.length > 10)))
check('power is shown for three kinds of day', /Average day.*Midwinter.*Dust storm/.test(await text()))
check('nothing reads as broken', !/NaN|Infinity|undefined|null/.test(await text()))

await load(base(['reactor', 23], ['habitat', 3], ['well', 3], ['storage', 2], ['fuel', 1], ['tanks', 1]))
check('a big enough base passes everything', /enough/.test((await more(), await line())))
await open(); s = await state()
check('the panel agrees', Object.values(s).length === 6 && Object.values(s).every((v) => v === 'ok'), JSON.stringify(s))

await press('Change the numbers')
check('every number has a source or is called a guess', await page.$$eval('.numbers li, .facts li', (l) => l.length > 20 && l.every((e) => e.querySelector('a[href^="https://"], em'))))
await slide('area', 150); await slide('energy', 20)
check('changes are saved with the plan', JSON.stringify((await saved()).settings) === '{"area":150,"energy":20}', JSON.stringify((await saved()).settings))
await press('Back to the check'); s = await state()
check('hungrier machines make it fall short', s.Room === 'ok' && s['Fuel to fly home'] === 'short' && /for 12 people/.test(await text()), JSON.stringify(s))
await page.reload(); await calm(); await open()
await press('Change the numbers')
check('changes are still there after a reload', (await page.$eval('#set-energy', (e) => e.value)) === '20')
 await press('Reset all')
check('reset brings back the starting numbers', Object.keys((await saved()).settings).length === 0 && (await page.$eval('#set-energy', (e) => e.value)) === '12')
await press('Undo'); check('undo brings the changes back', (await saved()).settings.area === 150); await press('Redo')
await press('Close numbers'); await press('Close supply check')
check('closing goes back to the plan', !!(await page.$('.story')))

await open(); await press('Map layers'); await wait(200); check('opening the map layers closes it', !(await page.$('.supply'))); await press('Close Explore'); await wait(200)
await more()
await page.evaluate(() => [...document.querySelectorAll('.list button')].find((b) => b.textContent.startsWith('Habitat 1')).click()); await wait(200)
check('a building’s card says what it uses', /Uses 12\.1 kW/.test(await page.$eval('.card', (e) => e.innerText)))
await press('Close'); await open()
const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetHeight && e.offsetHeight < 36).map((e) => e.textContent))
check('buttons are large enough to tap', !small.length, small.join())
check('the panel stays on the screen', await page.$eval('.supply', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth }))
check('page fits the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
check('no script errors', !errors.length, errors[0])
await browser.close(); process.exit(bad ? 1 : 0)
