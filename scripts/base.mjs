// Shows every object close up in a sample base.
// Usage: node scripts/base.mjs <url> <laptop|phone> <picture folder> [names]
// A name may carry its own view: starship@40@200@75 is 40 m away, looking towards 200 degrees, tilted by 75. night= before the names makes it dark, at17= shows five in the afternoon.
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size, out, list] = process.argv.slice(2), phone = size === 'phone', hour = list?.startsWith('night=') ? 23 : +(/^at([\d.]+)=/.exec(list ?? '')?.[1] ?? NaN), night = !Number.isNaN(hour), only = list?.replace(/^(night|at[\d.]+)=/, '')
const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180), C = { lon: -167.94, lat: 39.85 }
const spots = { pad: [0, 0], starship: [0, 0], habitat: [1200, 60], greenhouse: [1200, -20], storage: [1140, 30], solar: [1290, 60], reactor: [1500, 1200], well: [1130, -60],
  fuel: [1270, -40], tanks: [1320, -45], garage: [1150, 90], rover: [1176, 100], digger: [1165, -35], robot: [1180, 78] }
const items = Object.entries(spots).map(([kind, [e, n]]) => ({ id: kind, kind, n: 1, lon: C.lon + e * E, lat: C.lat + n * M, heading: kind === 'solar' ? 0 : 180 }))
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage(), errors = []
await still(page)
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1100, height: 760 })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl|model/i.test(m.text())) errors.push(m.text().slice(0, 900)) })
await page.evaluateOnNewDocument((t) => { localStorage.setItem('mars-plan', t); localStorage.setItem('mars-hint', '1') }, JSON.stringify({ version: 1, items }))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 6 }, { timeout: 40000, polling: 80 }) }
const press = async (label) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button, summary')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b) throw new Error(`No button ${l}`); b.click() }, label); await wait(250) }
/** Moves there, and makes sure the view really got there before the picture. */
const go = async (v) => {
  for (let i = 0; i < 3; i++) {
    await page.evaluate((o) => window.mars.fly(o), v); await wait(250); await calm()
    if (await page.evaluate((r) => window.mars.altitude < r * 1.5 + 30, v.range)) return
  }
  errors.push(`Never got to ${v.name}`)
}
let bad = 0
try {
  await page.goto(url); await calm()
  if (night) {
    await go({ lon: C.lon + 1200 * E, lat: C.lat, range: 200, heading: 0, tilt: 50 })
    await press('Map layers'); await press('Time of day'); await calm()
    await page.$eval('#hour', (e, h) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, h); e.dispatchEvent(new Event('input', { bubbles: true })) }, hour); await wait(400)
  }
  // Only the map is wanted in the pictures.
  await page.addStyleTag({ content: '#root *:not(:has(canvas)):not(canvas) { visibility: hidden !important }' })
  const view = { habitat: 62, greenhouse: 95, storage: 62, solar: 95, reactor: 48, well: 52, fuel: 78, tanks: 62, garage: 58, rover: 17, digger: 12, robot: 12, starship: 120, pad: 130, base: 330 }
  for (const [i, one] of (only ? only.split(',') : Object.keys(view)).entries()) {
    const [k, range, heading, tilt] = one.split('@'), p = items.find((o) => o.id === k) ?? { lon: C.lon + 1210 * E, lat: C.lat + 20 * M }
    await go({ name: k, lon: p.lon, lat: p.lat, range: +(range ?? view[k]), heading: +(heading ?? (k === 'solar' ? 25 : 20)), tilt: +(tilt ?? 66) })
    await page.screenshot({ path: `${out}/${size}-${night ? (hour === 23 ? 'night-' : `at${hour}-`) : ''}${k}${range ? `-${i}` : ''}.png` })
    const s = await page.evaluate(() => ({ draws: window.mars.draws, triangles: window.mars.triangles }))
    console.log(size, one, 'draw calls', s.draws, s.triangles ? `triangles ${s.triangles}` : '')
  }
} catch (e) { bad = 1; console.log('FAIL', e.message) }
console.log(size, 'errors', errors.length, errors.slice(0, 2).join('\n'))
await browser.close()
process.exit(bad || errors.length ? 1 : 0)
