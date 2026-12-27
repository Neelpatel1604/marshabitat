// Checks that dragging holds the grabbed spot and that touchpad zoom is steady. Usage: node scripts/drag.mjs <url>
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', name, info) }
const page = await browser.newPage(), errors = []
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
page.on('pageerror', (e) => errors.push(e.message))
await page.setViewport({ width: 1280, height: 800 })
await page.goto(process.argv[2]); await page.waitForFunction(() => window.mars?.idle, { polling: 100 })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = () => page.waitForFunction(() => { window.q = window.mars.idle ? (window.q ?? 0) + 1 : 0; return window.q > 4 }, { timeout: 25000, polling: 80 })
const fly = async (v) => { await page.evaluate((x) => window.mars.fly(x), v); await wait(150); await calm() }
const view = () => page.evaluate(() => ({ ...window.mars.view }))
const under = (x, y) => page.evaluate((a, b) => window.mars.under(a, b), x, y)
/** Drags and reports how far the grabbed spot ends up from the pointer, in pixels. */
const drag = async (x, y, dx, dy, steps = 12) => {
  const g = await under(x, y)
  await page.mouse.move(x, y); await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps }); await wait(120)
  const p = g && await page.evaluate((a, b) => window.mars.at(a, b), g.lon, g.lat)
  await page.mouse.up(); await calm()
  return p ? Math.hypot(p[0] - x - dx, p[1] - y - dy) : NaN
}
const globe = { lon: -128, lat: 14, range: 8.4e6, heading: 0, tilt: 0 }, site = { lon: -167.952, lat: 39.858 }
const views = { 'whole planet': globe, 'region from above': { ...site, range: 300000, heading: 0, tilt: 0 }, 'base in 3D': { ...site, range: 3400, heading: 18, tilt: 60 }, 'close up in 3D': { ...site, range: 200, heading: 130, tilt: 60 } }
const ways = { right: [150, 0], left: [-150, 0], up: [0, -110], down: [0, 110], slanted: [110, 90] }
for (const [name, v] of Object.entries(views)) {
  const slips = []
  for (const [dx, dy] of Object.values(ways)) { await fly(v); slips.push(await drag(640, 330, dx, dy)) }
  check(`${name}: the ground stays under the pointer`, slips.every((s) => s < 6), Object.keys(ways).map((w, i) => `${w} ${slips[i].toFixed(0)}`).join(', ') + ' px off')
}
await fly({ ...globe, lat: 60 }); let most = 0, last = await view(), poles = 0
for (let i = 0; i < 3; i++) await drag(640, 200, 0, 220)
const far = await view()
check('dragging down goes over the pole', Math.abs(((far.lon - last.lon + 540) % 360) - 180) > 150, `ends at ${far.lat.toFixed(0)}° N, ${far.lon.toFixed(0)}° E`)
await fly({ ...globe, lat: 84 }); await page.mouse.move(640, 330); await page.mouse.down()
const angle = (a, b) => { const r = Math.PI / 180, s = Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lon - b.lon) * r); return Math.acos(Math.min(1, s)) / r }
last = await view()
for (let i = 1; i <= 20; i++) { await page.mouse.move(640 + i * 5, 330); await wait(25); const n = await view(); most = Math.max(most, angle(last, n), Math.abs(((n.heading - last.heading + 540) % 360) - 180) - 1e3); last = n }
await page.mouse.up()
check('no jumps near the pole', most < 3, `largest step ${most.toFixed(2)}° for 5 px`)
await fly(globe); const w0 = await view()
await page.mouse.move(80, 420); await page.mouse.down(); await page.mouse.move(80, 300, { steps: 8 }); await page.mouse.up(); await calm(); const w1 = await view()
check('dragging from empty space also moves up and down', Math.abs(w1.lat - w0.lat) > 5 && Math.abs(w1.lat - w0.lat) < 60, `${w0.lat.toFixed(0)}° to ${w1.lat.toFixed(0)}°`)
// Letting go while moving glides on and stops by itself. Pausing first stops at once.
const base = { ...site, range: 900, heading: 20, tilt: 55 }
const flick = async (button, pause = 0) => {
  await fly(base); await page.mouse.move(640, 420); await page.mouse.down({ button })
  for (let i = 1; i <= 10; i++) { await page.mouse.move(640 + i * 12, 420 + i * 3); await wait(12) }
  if (pause) await wait(pause)
  const a = await view(); await page.mouse.up({ button }); await calm()
  const b = await view()
  return { metres: angle(a, b) * 59274, turned: Math.abs(b.heading - a.heading), tilt: b.tilt }
}
let f = await flick('left')
check('the ground glides on after a flick', f.metres > 20 && f.metres < 900, `${f.metres.toFixed(0)} m on`)
f = await flick('left', 150)
check('no glide after a pause', f.metres < 2, `${f.metres.toFixed(1)} m on`)
f = await flick('right')
check('turning glides on too', f.turned > 2 && f.turned < 90, `${f.turned.toFixed(0)}° on`)
await fly(base); const v0 = await view()
await page.mouse.move(700, 460); await page.mouse.down({ button: 'right' }); await page.mouse.move(800, 440, { steps: 12 }); await wait(120)
const v1 = await view()
await page.mouse.up({ button: 'right' })
check('turning goes around the middle, without zooming', Math.abs(v1.range / v0.range - 1) < 0.001 && angle(v0, v1) * 59274 < 0.5 && Math.abs(v1.heading - v0.heading) > 15, `${v0.range.toFixed(1)} to ${v1.range.toFixed(1)} m, moved ${(angle(v0, v1) * 59274).toFixed(1)} m`)
await page.click('[aria-label="Drag to turn the view"]'); await fly(base)
await page.mouse.move(640, 420); await page.mouse.down(); await page.mouse.move(740, 420, { steps: 8 }); await wait(120); const tv = await view(); await page.mouse.up()
check('the Turn button makes a plain drag turn', Math.abs(tv.heading - 20) > 15, `${(tv.heading - 20).toFixed(0)}°`)
await page.click('[aria-label="Drag to turn the view"]')
// A touchpad swipe is a burst of many small scroll events that fades out.
const swipe = async (total, ctrl = false) => {
  await page.evaluate(async (sum, ctrlKey) => {
    const el = document.querySelector('canvas'), n = 40, w = Array.from({ length: n }, (_, i) => Math.exp(-i / 12)), all = w.reduce((a, b) => a + b)
    for (const k of w) { el.dispatchEvent(new WheelEvent('wheel', { deltaY: (sum * k) / all, ctrlKey, clientX: 760, clientY: 260, bubbles: true, cancelable: true })); await new Promise(requestAnimationFrame) }
  }, total, ctrl); await calm()
}
await fly(globe); const g0 = await under(760, 260); await swipe(-900); let z = await view()
const p0 = await page.evaluate((a, b) => window.mars.at(a, b), g0.lon, g0.lat)
check('one touchpad swipe zooms gently', globe.range / z.range > 1.5 && globe.range / z.range < 3.5, `${(globe.range / z.range).toFixed(1)} times closer`)
check('zooming goes towards the pointer', Math.hypot(p0[0] - 760, p0[1] - 260) < 8, `${Math.hypot(p0[0] - 760, p0[1] - 260).toFixed(0)} px off`)
await fly(globe); await swipe(-60, true); z = await view()
check('pinching on a touchpad zooms', globe.range / z.range > 1.5 && globe.range / z.range < 2.5, `${(globe.range / z.range).toFixed(2)} times closer`)
await fly(globe); await page.mouse.move(640, 330); await page.mouse.wheel({ deltaY: -100 }); await wait(500); await calm(); z = await view()
check('one mouse wheel click is a small step', globe.range / z.range > 1.1 && globe.range / z.range < 1.25, `${(globe.range / z.range).toFixed(2)} times closer`)
// Names of objects lie on top of the map, and must not block it.
await page.evaluate((s) => localStorage.setItem('mars-plan', JSON.stringify({ version: 1, items: [{ id: 'a', kind: 'habitat', n: 1, ...s, heading: 0 }] })), site)
await page.reload(); await page.waitForFunction(() => window.mars?.idle, { polling: 100 })
await fly({ ...site, range: 5000, heading: 0, tilt: 0 })
const pin = () => page.$eval('[data-id=a]', (e) => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2] })
let [px, py] = await pin(); const slip = await drag(px, py, 120, 90)
check('dragging works when it starts on a name', slip < 3 && !(await page.$('[aria-label="Selected object"]')), `${slip.toFixed(0)} px off`)
;[px, py] = await pin(); const r0 = (await view()).range
await page.mouse.move(px, py); await page.mouse.wheel({ deltaY: -200 }); await wait(500); await calm()
check('scrolling works on top of a name', (await view()).range < r0 * 0.9)
;[px, py] = await pin(); await page.mouse.click(px, py); await wait(200)
check('a click on a name still selects it', !!(await page.$('[aria-label="Selected object"]')))
// Fingers
const cdp = await page.createCDPSession(), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) })
const off = async (g, x, y) => { const p = await page.evaluate((a, b) => window.mars.at(a, b), g.lon, g.lat); return Math.hypot(p[0] - x, p[1] - y) }
await fly({ ...globe }); let g = await under(600, 300)
await touch('touchStart', [[600, 300, 1]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[600 + i * 8, 300 + i * 9, 1]])
await wait(120); let o = await off(g, 680, 390)
check('one finger holds the ground', o < 3, `${o.toFixed(0)} px off`)
await touch('touchEnd', []); await fly({ ...globe }); g = await under(700, 300)
await touch('touchStart', [[660, 300, 1], [740, 300, 2]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[660 - i * 5, 300, 1], [740 + i * 5, 300, 2]])
await wait(120); o = await off(g, 700, 300)
check('two fingers zoom towards the middle', o < 3 && (await view()).range < globe.range * 0.6, `${o.toFixed(0)} px off`)
g = await under(790, 300); await touch('touchEnd', [[610, 300, 1]]); await wait(60)
for (let i = 1; i <= 10; i++) await touch('touchMove', [[790 - i * 6, 300 + i * 6, 2]])
await wait(120); o = await off(g, 730, 360)
check('lifting one finger keeps hold with the other', o < 3, `${o.toFixed(0)} px off`)
await touch('touchEnd', [])
check('no script errors', !errors.length, errors[0])
await browser.close(); process.exit(bad ? 1 : 0)
