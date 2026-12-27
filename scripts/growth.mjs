// Checks the launch windows, ships and growth panel. Usage: node scripts/growth.mjs <url> [laptop|phone]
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
const press = async (label) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label); await wait(150) }
const row = (name) => page.evaluate((n) => { [...document.querySelectorAll('.supplies')].find((b) => b.textContent.includes(n)).click() }, name).then(() => wait(150))
const text = (sel = '.card') => page.$eval(sel, (e) => e.innerText.replace(/\s*\n\s*/g, ' | '))
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('mars-plan')))
const load = async (p) => { await page.evaluate((s) => localStorage.setItem('mars-plan', s), JSON.stringify(p)); await page.reload(); await calm(); await page.evaluate(() => window.mars.fly({ lon: -167.9395, lat: 39.8505, range: 420, heading: 0, tilt: 40 })); await wait(300); await calm() }
const send = (name, to) => page.evaluate((n, t) => { const e = document.querySelector(`[aria-label="Ship for ${n}"]`), o = [...e.options].find((x) => x.textContent === t); if (!o) throw new Error(`No ${t}`); e.value = o.value; e.dispatchEvent(new Event('change', { bubbles: true })) }, name, to).then(() => wait(150))

const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180)
const kinds = ['reactor', 'habitat', 'storage', 'well', 'robot', 'robot', 'digger', 'digger'], seen = {}
const items = kinds.map((kind, i) => ({ id: `i${i}`, kind, n: (seen[kind] = (seen[kind] ?? 0) + 1), lon: -167.94 + ((i % 3) - 1) * 70 * E, lat: 39.85 + (Math.floor(i / 3) - 1) * 60 * M, heading: 0 }))
const line = (kind, a, b) => ({ id: `${kind}${a}${b}`, kind, n: 1, from: a, to: b, pts: [] })
const links = [line('cable', 'i0', 'i1'), line('cable', 'i1', 'i2'), line('cable', 'i2', 'i3'), line('water', 'i3', 'i1')]

await page.goto(url)
await load({ version: 1, items, links, settings: { crew: 4 } })
check('an old plan opens with its people on a ship', /Your plan: 8 objects.*Whole plan/.test(await text()))
await row('Growth over time')
let t = await text()
check('old cargo lands first and people one window later', /2028 \| 1 ship/.test(t) && /2031 \| 1 ship, 0 t, 4 people/.test(t), t.slice(0, 260))
check('basics built in time are not called missing, but the safety checks still count', /4 people \| [2-6] checks fail/.test(t) && !/not safe to land/.test(t), t.slice(0, 260))
check('a town’s needs are shown', /For 1,000 people.*Greenhouses\s+376\s+0/.test(t), t.slice(-420))

await press('2028'); t = await text()
check('a window says when it leaves and when work ends', /2 December 2028/.test(t) && /done about \d+ days? after landing/.test(t))
check('the ship shows its cargo', /Ship 1 \| 56 of 100 tonnes/.test(t), t.match(/Ship 1[^|]*\|[^|]*/)?.[0])
await send('Habitat 1', 'New ship in 2031'); 
check('moving the habitat to a later ship is saved', (await saved()).ships.length === 3)
await press('2031'); t = await text()
check('people landing with their home get a warning', /Not safe for 4 people to land/.test(t) && /Room\. Beds for 0\. The crew is 4/.test(t), t.slice(0, 300))
await press('2028'); await press('Close growth'); await calm()
check('the plan card counts what has landed', /2028 ships.*7 of 8 objects are there/.test(await text()))
check('what comes later is a faint name with its year', (await page.$$eval('.pins .later', (l) => l.map((e) => e.textContent).join())) === 'Habitat 1 · 2031')
/** The map around a spot, as raw pixels, without names or panels. */
const look = async (p) => {
  const [x, y] = await page.evaluate((q) => window.mars.at(q.lon, q.lat), p)
  const style = await page.addStyleTag({ content: '.pins, .markers, .corner, .tools, header { visibility: hidden !important } .pins * { visibility: hidden !important }' })
  const shot = await page.screenshot({ encoding: 'base64', clip: { x: x - 14, y: y - 18, width: 28, height: 28 } })
  await style.evaluate((e) => e.remove())
  return page.evaluate(async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(0, 0, c.width, c.height).data] }, shot)
}
const change = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length
const home = items[1], other = items[2], was = [await look(home), await look(other)]
await press('Later'); await calm()
const is = [await look(home), await look(other)], moved = [change(was[0], is[0]), change(was[1], is[1])]
check('it appears on the map in its year', moved[0] > 8 && moved[1] < 2 && !(await page.$('.pins .later')), `changed ${moved.map((v) => v.toFixed(1))}`)
await press('Undo'); check('undo puts it back on its first ship', (await saved()).ships.length === 2 && /8 of 8/.test(await text()))

await row('Growth over time')
await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan')); p.settings = { payload: 50 }; localStorage.setItem('mars-plan', JSON.stringify(p)) })
await page.reload(); await calm(); await row('Growth over time')
check('a ship that is too heavy is not called ready', /1 ship, 56 t \| ship too heavy/.test(await text()), (await text()).match(/2028 \|[^|]*\|[^|]*\|[^|]*/g)?.at(-1))
await press('2028'); check('and says so', /Too heavy/.test(await text()))
await load({ version: 1, items, links: links.map((l) => ({ ...l, window: 1 })), settings: { crew: 4 } })
await row('Growth over time'); check('a cable drawn while looking at a later year still counts for earlier buildings', /4 people \| [2-6] checks fail/.test(await text()) && !/not safe to land/.test(await text()))
await press('2031'); await press('Close growth')
await press('Later'); await press('Living'); await press('Habitat'); await calm()
const [x, y] = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.width * 0.55, r.height * 0.3] })
await page.mouse.click(x, y); await wait(400)
check('a new object lands in the year being shown', /Habitat 2/.test(await text()) && (await saved()).ships.at(-1).window === 2 && (await saved()).ships.length === 3)
check('its card says its mass and ship', /Mass: 19\.3 tonnes/.test(await text()) && (await page.$eval('.ship-pick select', (e) => e.selectedOptions[0].textContent)) === '2033, ship 1')
await press('Close'); await row('Growth over time')
check('food that was eaten is replaced', /Also bring \d+(\.\d)? tonnes of food/.test(await text()), (await text()).match(/Also bring[^|]*/)?.[0])
await press('Add a ship with 4 people'); t = await text()
check('a crew ship can be added', /Not safe for 4 people/.test(t) && /Ship 2/.test(t))
await press('Fewer people on ship 2'); check('people can be changed one by one', /3 people/.test(await text()))
await page.reload(); await calm()
check('ships are still there after a reload', (await saved()).ships.some((o) => o.crew === 3) && /Whole plan/.test(await text()))

await press('Later'); await row('Supply check')
check('the supply check looks at the next crew before anyone lands', /Ready for the next 4 people/.test(await text()) && !/Fuel to fly/.test(await text()))
await press('Close supply check'); await row('Growth over time')
const small = await page.evaluate(() => [...document.querySelectorAll('button, select')].filter((e) => e.offsetHeight && e.offsetHeight < 36).map((e) => e.textContent))
check('buttons are large enough to tap', !small.length, small.join())
check('the panel stays on the screen', await page.$eval('.growth', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth }))
check('page fits the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
check('no script errors', !errors.length, errors[0])
await browser.close(); process.exit(bad ? 1 : 0)
