// Shows every object close up in a sample base. Usage: node scripts/base.mjs <url> <laptop|phone> <picture folder> [names]
import puppeteer from 'puppeteer-core'
const [url, size, out, only] = process.argv.slice(2), phone = size === 'phone'
const M = 1 / 59274, E = M / Math.cos((39.85 * Math.PI) / 180), C = { lon: -167.94, lat: 39.85 }
const spots = { pad: [0, 0], starship: [0, 0], habitat: [1200, 60], greenhouse: [1200, -20], storage: [1140, 30], solar: [1290, 60], reactor: [1500, 1200], well: [1130, -60],
  fuel: [1270, -40], tanks: [1320, -45], garage: [1150, 90], rover: [1176, 100], digger: [1165, -35], robot: [1180, 78] }
const items = Object.entries(spots).map(([kind, [e, n]]) => ({ id: kind, kind, n: 1, lon: C.lon + e * E, lat: C.lat + n * M, heading: kind === 'solar' ? 0 : 180 }))
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage(), errors = []
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1100, height: 760 })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl|model/i.test(m.text())) errors.push(m.text().slice(0, 300)) })
await page.evaluateOnNewDocument((t) => localStorage.setItem('mars-plan', t), JSON.stringify({ version: 1, items }))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 5 }, { timeout: 25000, polling: 80 }) }
await page.goto(url); await calm()
const view = { habitat: 62, greenhouse: 95, storage: 62, solar: 95, reactor: 48, well: 52, fuel: 78, tanks: 62, garage: 58, rover: 17, digger: 12, robot: 12, starship: 120, pad: 130 }
for (const k of only ? only.split(',') : Object.keys(view)) {
  const p = items.find((i) => i.id === k)
  await page.evaluate((v) => window.mars.fly(v), { lon: p.lon, lat: p.lat, range: view[k], heading: k === 'solar' ? 25 : 20, tilt: 66 })
  await wait(200); await calm(); await page.screenshot({ path: `${out}/${size}-${k}.png` })
}
await page.evaluate((v) => window.mars.fly(v), { lon: C.lon + 1210 * E, lat: C.lat + 20 * M, range: 330, heading: 20, tilt: 62 })
await wait(200); await calm(); await page.screenshot({ path: `${out}/${size}-base.png` })
console.log(size, 'draw calls', await page.evaluate(() => window.mars.draws), 'errors', errors.length, errors[0] ?? '')
await browser.close()
