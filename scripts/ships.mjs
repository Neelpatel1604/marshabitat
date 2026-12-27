// Checks Starship first: landing anywhere, cargo, years, dragging and folding. Usage: node scripts/ships.mjs <url> [laptop|phone] [picture folder]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size = 'laptop', shot] = process.argv.slice(2), phone = size !== 'laptop'
const [width, height] = phone ? [390, 844] : [1360, 820]
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, ok ? '' : info) }
const page = await browser.newPage(), errors = []
await still(page)
await page.setViewport({ width, height, ...(phone && { deviceScaleFactor: 2, isMobile: true, hasTouch: true }) })
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
page.on('pageerror', (e) => errors.push(e.message))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await wait(250); await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 5 }, { timeout: 40000, polling: 60 }).catch(() => check('the ground finished loading', false)) }
const press = async (label) => {
  const b = (await page.evaluateHandle((l) => [...document.querySelectorAll('button')].find((e) => e.checkVisibility({ visibilityProperty: true }) && (e.ariaLabel === l || e.innerText.replace(/\s+/g, ' ').trim() === l)), label)).asElement()
  if (!b) throw new Error(`No button ${label}: ${await text()}`)
  await b.scrollIntoView(); await wait(60); if (phone) await b.tap(); else await b.click(); await wait(350)
}
const tap = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(500) }
const text = (s = '.corner') => page.$eval(s, (e) => e.innerText.replace(/\s*\n\s*/g, ' | ')).catch(() => '')
const plan = () => page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan') ?? '{}'); return { items: p.items ?? [], ships: p.ships ?? [] } })
const view = () => page.evaluate(() => { const { lon, lat, range, tilt } = window.mars.view; return { lon, lat, range, tilt } })
const fly = async (v) => { await page.evaluate((v) => window.mars.fly(v), v); await wait(300); await calm() }
const pin = (id) => page.$eval(`.pins button[data-id="${id}"]`, (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }).catch(() => null)
const save = async (name) => { if (shot) await page.screenshot({ path: `${shot}/ships-${size}-${name}.png` }) }
const cx = Math.round(width / 2), cy = Math.round(height * 0.36)

await page.goto(url); await calm()
await press('Living'); check('other groups ask for a Starship first', /Land a Starship first/.test(await text())); await save('locked')
await press('Land a Starship'); check('landing does not jump to the base', (await view()).range > 5e6, JSON.stringify(await view()))
await tap(cx, cy); await calm(); const near = await view()
check('a tap from far flies down there', near.range < 3000 && !(await plan()).items.length, JSON.stringify(near))
if (!phone) { await page.mouse.move(cx + 40, cy + 40); await page.mouse.move(cx, cy + 20); await wait(900); check('the slope shows, or that there is no data', /slope|steep|°/i.test(await text()), await text()) }
await save('placing'); await tap(cx, cy); await calm()
let p = await plan(), ship = p.items[0]
check('the Starship landed, far from the first base', p.items.length === 1 && ship.kind === 'starship' && Math.abs(ship.lon + 167.94) > 1 && p.ships.length === 1, JSON.stringify(p))
await save('landed')
await page.evaluate((s) => window.mars.fly({ lon: s.lon, lat: s.lat, range: 20, heading: 0, tilt: 60 }), ship); await wait(300); await calm()
const close = await view(); check('you can go right up to it', close.range < 60, JSON.stringify(close)); await save('close')

// Years far ahead, and cargo.
const year = async (v) => { await page.$eval('[aria-label="Launch year"]', (e) => { e.focus(); e.select() }); await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await wait(400) }
await year(2900); check('a ship may fly in 2900', /29\d\d|2899/.test(await page.$eval('[aria-label="Launch year"]', (e) => e.value)) && /estimated/i.test(await text()), await text())
await year(2033); check('and in 2033', (await page.$eval('[aria-label="Launch year"]', (e) => e.value)) === '2033')
const slide = async (v) => { await page.$eval('.corner input[type=range]', (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })) }, v); await wait(300) }
await slide(20); check('it carries 20 tonnes now', (await plan()).ships[0].payload === 20, JSON.stringify((await plan()).ships)); await save('ship')

// Two greenhouses are too much for it.
await fly({ lon: ship.lon + 0.02, lat: ship.lat, range: 700, heading: 0, tilt: 40 })
for (const dx of [-90, 60]) { await press('Living'); await press('Greenhouse'); await press('Place it'); await tap(cx + dx, cy); await calm() }
p = await plan(); check('both are placed on the same ship, though it is too heavy', p.items.length === 3 && p.ships.length === 1 && p.items.every((i) => i.ship === p.items[0].ship), JSON.stringify(p))
check('the overload is told, not blocked', /too (much|heavy)|over|more than/i.test(await text()), await text()); await save('heavy')

// Dragging moves an object at once, and Undo takes it back.
const g = p.items[2]; await fly({ lon: g.lon, lat: g.lat, range: 260, heading: 0, tilt: 40 })
const at = await pin(g.id), was = await view()
if (!at) check('the object has a label', false)
else if (!phone) {
  await page.mouse.move(at.x, at.y); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(at.x + i * 10, at.y - i * 3); await wait(20) }
  await save('drag'); await page.mouse.up(); await wait(500)
  const moved = (await plan()).items[2], now = await view()
  check('dragging moves the object', moved.lon !== g.lon, JSON.stringify([g, moved])); check('and not the map', Math.abs(now.lon - was.lon) < 1e-7)
  await press('Undo'); const back = (await plan()).items[2]; check('one Undo puts it back', back.lon === g.lon && back.lat === g.lat)
  const a = await view(); await page.mouse.move(cx, 200); await page.mouse.down({ button: 'right' }); for (let i = 1; i <= 15; i++) { await page.mouse.move(cx + i * 4, 200 - i * 6); await wait(16) } await page.mouse.up({ button: 'right' }); await wait(700)
  const b = await view(); check('the right button turns without zooming', Math.abs(b.range / a.range - 1) < 1e-6 && Math.abs(b.lon - a.lon) < 1e-7 && b.tilt !== a.tilt, JSON.stringify([a, b]))
}
await page.keyboard.press('Escape'); await wait(200); await page.keyboard.press('Escape'); await wait(200)
await press('Hide this card'); await save('folded')
const small = await page.$eval('.corner', (e) => [...e.children].reduce((a, c) => a + c.getBoundingClientRect().height, 0)); check('the card folds away', small < 70, small)
await page.reload(); await calm(); check('and stays folded', (await page.$eval('.corner', (e) => [...e.children].reduce((a, c) => a + c.getBoundingClientRect().height, 0))) < 70)
check('no page errors', !errors.length, [...new Set(errors)].slice(0, 3).join(' || '))
await browser.close()
process.exit(bad ? 1 : 0)
