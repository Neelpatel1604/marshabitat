// Checks placing and editing objects. Usage: node scripts/plan.mjs <url> [laptop|phone] [picture folder]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size = 'laptop', shots] = process.argv.slice(2)
const phone = size === 'phone'
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
})
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, info) }
const page = await browser.newPage()
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl|model/i.test(m.text())) errors.push(m.text().slice(0, 400)) })

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => {
  await page.evaluate(() => { window.q = 0 })
  await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 4 }, { timeout: 25000, polling: 80 })
}
const press = (label) => page.evaluate((l) => {
  const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === l || e.ariaLabel === l)
  if (!b || b.disabled) throw new Error(`No button ${l}`)
  b.click()
}, label)
const GROUP = { Starship: 'Landing', 'Landing pad': 'Landing', Habitat: 'Living', Greenhouse: 'Living', Storage: 'Living', 'Solar field': 'Power', Reactor: 'Power', 'Ice well': 'Supplies', 'Fuel plant': 'Supplies', 'Fuel tanks': 'Supplies', 'Robot team': 'Robots', Digger: 'Robots', 'Crew rover': 'Robots', Garage: 'Robots' }
const build = async (name) => { await press(GROUP[name]); await wait(120); await press(name); await wait(120); await press(name === 'Starship' ? 'Choose where to land' : 'Place it'); await wait(60) }
const fly = async (v) => { await page.evaluate((x) => window.mars.fly(x), v); await wait(150); await calm() }
const tap = async (lon, lat) => {
  const [x, y] = await page.evaluate((a, b) => window.mars.at(a, b), lon, lat)
  if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y)
  await wait(350)
}
const plan = () => page.evaluate(() => JSON.parse(localStorage.getItem('mars-plan')).items.filter((p) => p.id !== 'first'))
/** Unfolds the lower half of the plan card. */
const more = () => page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'More details')?.click()).then(() => wait(120))
const card = async () => { await more(); const t = await page.evaluate(() => document.querySelector('.card')?.innerText.replace(/\n/g, ' | ') ?? ''); await press('Fewer details').catch(() => {}); return t }
const snap = async (name) => { if (shots) { await calm(); await page.screenshot({ path: `${shots}/${size}-${name}.png` }) } }
const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180)
const c = { lon: -167.94, lat: 39.85 }
const over = { ...c, range: 5200, heading: 0, tilt: 0 }

await page.goto(url)
await calm()
await press('Living'); await wait(150)
check('nothing else can be built before a Starship lands', /Land a Starship first/.test(await card()) && (await page.$eval('.picker button', (e) => e.disabled)), await card())
// One Starship that has landed 8 km away, which the rest of this check leaves alone.
await page.evaluate((p) => localStorage.setItem('mars-plan', p), JSON.stringify({ version: 1, items: [{ id: 'first', kind: 'starship', n: 0, lon: c.lon, lat: c.lat + 8000 * M, heading: 0, ship: 's' }], links: [], ships: [{ id: 's', window: 1, crew: 0 }], settings: {} }))
await page.reload(); await calm()

await fly(over)
await build('Landing pad'); await tap(c.lon, c.lat)
let p = await plan()
const off = Math.hypot((p[0].lon - c.lon) / E, (p[0].lat - c.lat) / M)
check('a tap places the pad where tapped', p.length === 1 && p[0].kind === 'pad' && off < 12, `${off.toFixed(1)} m off`)
await build('Starship'); await tap(c.lon + 12 * E, c.lat)
p = await plan()
check('a Starship snaps onto the pad', p[1].lon === p[0].lon && p[1].lat === p[0].lat)
check('a Starship on a pad is selected and has no warnings', /^Starship 1.*No problems/.test(await card()), await card())
await build('Habitat'); await tap(c.lon + 600 * E, c.lat)
check('a close habitat gets a distance warning', /Too close to Landing pad 1: \d+ m/.test(await card()), await card())
const seen = await card()
await snap('rings')
await fly({ ...over, range: 300, tilt: 60, lon: c.lon + 600 * E }); const closeUp = await card()
await fly({ ...over, range: 20000 }); const farOut = await card()
check('the warning is the same at every zoom', seen === closeUp && seen === farOut)

await fly(over)
await press('Move'); await tap(c.lon + 900 * E, c.lat - 600 * M)
check('moving it away clears the distance warning', !(await card()).includes('Too close'), await card())
const faced = (await plan())[2].heading
await press('Turn right'); await press('Turn right')
check('objects face you, and turning works', faced === 180 && (await plan())[2].heading === 210)
await press('Close')
await page.evaluate(() => [...document.querySelectorAll('.pins .starship')].find((e) => e.dataset.id !== 'first').click()); await wait(200)
check('a pin selects its object', (await card()).startsWith('Starship 1'))
await press('Look closer'); await wait(2500); await snap('ship')
await press('Close')
await page.evaluate(() => document.querySelector('.pins .habitat').click()); await wait(200)
await press('Look closer'); await wait(2500); await snap('habitat')
await press('Delete')
check('delete removes it', (await plan()).length === 2)
await press('Undo'); check('undo brings it back', (await plan()).length === 3)
await press('Redo'); check('redo removes it again', (await plan()).length === 2)
await press('Undo'); await wait(200)
await fly({ lon: c.lon, lat: c.lat, range: 420, heading: 25, tilt: 74 }); await snap('pad')

await fly(over)
const e = -1150
for (const [i, name] of Object.keys(GROUP).slice(3).entries()) {
  await build(name); await tap(c.lon + (e + (i % 4) * 400) * E, c.lat + (700 + Math.floor(i / 4) * 300) * M)
}
const all = await plan()
check('every kind of object can be placed', new Set(all.map((o) => o.kind)).size === 14, `${all.length} objects: ${all.map((o) => o.kind).join(' ')}`)
await build('Reactor'); await tap(c.lon + 650 * E, c.lat - 150 * M)
check('a reactor near people gets a warning', /Too close to Habitat 1: \d+ m.*radiation/.test(await card()), await card())
await press('Undo')
await build('Robot team'); await tap(c.lon + 45 * E, c.lat)
check('robots may work next to a ship', (await card()).includes('No problems'), await card())
for (let i = 0; i < 12; i++) await press('Undo')
check('undo goes back through all of them', (await plan()).length === 3)
if (!phone) {
  const n = (await plan()).length, before = await page.$eval('.reading', (e) => e.innerText)
  await build('Habitat')
  await page.mouse.move(500, 300); await page.mouse.down(); await page.mouse.move(640, 360, { steps: 6 }); await page.mouse.up(); await wait(300)
  check('dragging moves the map and places nothing', (await plan()).length === n && (await page.$eval('.reading', (e) => e.innerText)) !== before)
  await page.keyboard.press('Escape'); await wait(100)
  check('Escape cancels placing', !(await card()).includes('Tap the ground'))
}
const kept = JSON.stringify(await plan())
await page.reload(); await calm()
check('the plan is still there after a reload', JSON.stringify(await plan()) === kept && (await card()).includes('4 objects'), await card())
await build('Habitat'); await wait(3900); await calm()
await fly({ lon: -167.8, lat: 39.6, range: 9000, heading: 0, tilt: 0 }); await tap(-167.8, 39.6)
check('says when there is no detailed ground', (await card()).includes('No detailed slope data'), await card())
const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetHeight && e.offsetHeight < 36).map((e) => e.textContent || e.ariaLabel))
check('buttons are large enough to tap', !small.length, small.join())
check('page fits the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight))
check('no errors', !errors.length, errors.slice(0, 2).join(' || '))
await browser.close()
process.exit(bad ? 1 : 0)
