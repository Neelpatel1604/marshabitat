// Checks roads, cables, pipes and the ice view. Usage: node scripts/lines.mjs <url> [laptop|phone]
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
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl|model|parts/i.test(m.text())) errors.push(m.text().slice(0, 400)) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 4 }, { timeout: 25000, polling: 80 }) }
const press = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label)
const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180), c = { lon: -167.94, lat: 39.85 }
const at = (e, n) => ({ lon: c.lon + e * E, lat: c.lat + n * M })
const fly = async (v) => { await page.evaluate((x) => window.mars.fly(x), v); await wait(150); await calm() }
// On a phone the plan card covers half of the map, so it is folded first, like a person would.
const fold = () => phone && page.evaluate(() => document.querySelector('[aria-label="Hide this card"]')?.click())
const tap = async (e, n) => { await fold(); const s = at(e, n), [x, y] = await page.evaluate((a, b) => window.mars.at(a, b), s.lon, s.lat); if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await wait(320) }
const plan = () => page.evaluate(() => JSON.parse(localStorage.getItem('mars-plan')))
/** Unfolds the lower half of the plan card. */
const more = () => page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'More details')?.click()).then(() => wait(120))
const card = async () => { await page.evaluate(() => document.querySelector('.pill')?.click()); await more(); const t = await page.evaluate(() => [...document.querySelectorAll('.card')].at(-1)?.innerText.replace(/\n/g, ' | ') ?? ''); await press('Fewer details').catch(() => {}); return t }
const draw = async (name) => { await press('Connect'); await wait(120); await press(name); await wait(120); await press('Start drawing'); await wait(80) }

const items = [['h', 'habitat', 0, 120], ['g', 'greenhouse', 0, 200], ['w', 'well', -90, 160], ['s', 'solar', 90, 180], ['f', 'fuel', -80, 240], ['t', 'tanks', 80, 260]].map(([id, kind, e, n]) => ({ id, kind, n: 1, ...at(e, n), heading: 0 }))
await page.goto(url)
await page.evaluate((s) => localStorage.setItem('mars-plan', s), JSON.stringify({ version: 1, items }))
await page.reload(); await calm()
check('a plan from before connections still opens, and says what to connect', /6 objects.*Placement: no problems.*6 still to connect/.test(await card()), await card())
const top = { ...at(0, phone ? 130 : 150), range: phone ? 760 : 520, heading: 0, tilt: 0 }
await fly(top)

await draw('Power cable'); await tap(-40, 70)
check('a cable has to start on a building', /Start on a building/.test(await card()), await card())
await tap(90, 180); await tap(45, 150)
const view0 = await page.evaluate(() => window.mars.view.lon)
if (!phone) { await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(730, 320, { steps: 5 }); await page.mouse.up(); await calm() }
check('dragging while drawing moves the map and adds no bend', phone || ((await page.evaluate(() => window.mars.view.lon)) !== view0 && /From Solar field 1/.test(await card())))
await fly(top); await tap(0, 120)
let p = await plan()
check('a cable joins two buildings with a bend', p.links?.length === 1 && p.links[0].from === 's' && p.links[0].to === 'h' && p.links[0].pts.length === 1, await card())
check('its card gives its length and ends', /^Power cable 1.*\d+ m.*Solar field 1 to Habitat 1.*No problems/.test(await card()), await card())
await press('Close'); await wait(500); await tap(0, 120)
check('the habitat has power now but still needs water', !/No power/.test(await card()) && /No water yet/.test(await card()), await card())
await press('Close')
await draw('Water pipe'); await tap(90, 180)
check('a water pipe cannot join a solar field, and it says so', /can’t be joined/.test(await card()), await card())
await tap(-90, 160); await tap(0, 120); await press('Close')
await draw('Fuel pipe'); await tap(-80, 240); await tap(80, 260); await press('Close')
await draw('Power cable'); await tap(0, 120); await tap(0, 200); await press('Close')
p = await plan()
check('all three kinds of line are saved', p.links.map((l) => l.kind).join() === 'cable,water,gas,cable', p.links.length)
await wait(500); await tap(0, 200)
check('power passes on through the habitat to the greenhouse', !/No power/.test(await card()) && /No water/.test(await card()), await card())
await press('Close')

await draw('Road'); await tap(-130, 60); await tap(-40, 60); await tap(0, 85)
await press('Undo last tap')
check('undo while drawing takes back one tap', (await plan()).links.length === 4 && /Road/.test(await card()))
await tap(50, 60); await press('Done'); await wait(400)
p = await plan()
check('a road can start and end on open ground', p.links.at(-1).kind === 'road' && p.links.at(-1).pts.length === 3, await card())
const slope = (await card()).match(/Climbs up to [\d.]+°, leans up to [\d.]+°/)?.[0]
await fly({ ...top, range: 90 }); const near = (await card()).includes(slope); await fly({ ...top, range: 9000 }); const far = (await card()).includes(slope)
check('a road’s slope is the same at every zoom', !!slope && near && far, slope)
await fly(top); await press('Close'); await tap(-90, 60)
check('tapping a road selects it', /^Road 1/.test(await card()), await card()); await press('Close')
await fly({ ...top, ...at(45, 150), range: 200 }); await tap(45, 150)
check('tapping a cable selects it', /^Power cable 1/.test(await card()), await card()); await press('Close'); await fly(top)

await tap(0, 200); await press('Move'); await tap(60, 90); await calm()
check('lines stay joined when a building moves', (await plan()).links[3].to === 'g' && /^Greenhouse 1/.test(await card()))
await press('Undo'); await press('Close').catch(() => {})
await tap(0, 120); await press('Delete')
check('deleting a building takes its cables and pipes', (await plan()).links.map((l) => l.kind).join() === 'gas,road')
await press('Undo'); check('undo brings back the building and its lines', (await plan()).links.length === 5 && (await plan()).items.length === 6)
const kept = JSON.stringify(await plan()); await page.reload(); await calm()
check('connections are still there after a reload', JSON.stringify(await plan()) === kept && /5 connections/.test(await card()), await card())
if (!phone) { await fly(top); await tap(-90, 60); await page.keyboard.press('Delete'); await wait(100); check('the Delete key removes a line', (await plan()).links.length === 4) }

// A hill at this place is steeper than a road should be.
await page.evaluate((s) => localStorage.setItem('mars-plan', s), JSON.stringify({ version: 1, items: [], links: [{ id: 'r', kind: 'road', n: 1, from: null, to: null, pts: [at(-1700, 1500), at(1200, 900)] }] }))
await page.reload(); await calm(); await wait(500)
check('a road over steep ground gets a warning', /1 with problems/.test(await card()), await card())

await fly({ lon: -167.952, lat: 39.858, range: 60000, heading: 0, tilt: 0 }); await press('Map layers'); await wait(200); await press('Buried ice'); await wait(200); await press('Close Explore')
await page.waitForFunction(() => /Middle of the map/.test(document.querySelector('.ice')?.innerText ?? ''), { timeout: 15000 })
const ice = () => page.$eval('.ice', (e) => e.innerText.replace(/\n/g, ' '))
check('the ice view reads the first base', /Signs of ice \(\+0\.45\)/.test(await ice()))
await press('1 to 5 m'); check('another depth gives another reading', /\+0\.30/.test(await ice()))
const blue = async () => { await wait(300); await calm(); const s = await page.screenshot({ encoding: 'base64', clip: { x: phone ? 60 : 440, y: 150, width: 80, height: 60 } }); return page.evaluate(async (b) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), g = new OffscreenCanvas(i.width, i.height).getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let r = 0, u = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; u += d[k + 2] } return u / r }, s) }
const on = await blue(); await press('Close ice view'); const offIce = await blue()
check('ice colours the ground, and goes away again', on > offIce * 1.25, `${on.toFixed(2)} and ${offIce.toFixed(2)}`)
const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetHeight && e.offsetHeight < 36).map((e) => e.textContent))
check('buttons are large enough to tap', !small.length, small.join())
check('page fits the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
check('no script or drawing errors', !errors.length, errors[0])
await browser.close(); process.exit(bad ? 1 : 0)
