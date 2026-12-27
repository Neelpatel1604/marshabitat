// Saves pictures of set views. Usage: node scripts/shots.mjs <url> <out folder> [phone] [view,view]
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'

const [url, out, size = 'laptop', only = ''] = process.argv.slice(2)
const views = {
  globe: null,
  olympus: { lon: -133.8, lat: 17.2, range: 1.25e6, heading: 0, tilt: 42 },
  region: { lon: -167.95, lat: 39.83, range: 60000, heading: 0, tilt: 50 },
  site: { lon: -167.94, lat: 39.822, range: 14000, heading: 0, tilt: 0 },
  slope: { lon: -167.952, lat: 39.858, range: 3400, heading: 18, tilt: 68 },
  ground: { lon: -167.945, lat: 39.838, range: 60, heading: 0, tilt: 86 },
  gale: { lon: 137.6, lat: -5.4, range: 230000, heading: 0, tilt: 45 },
  ap1: { lon: -157.9, lat: 39.8, range: 60000, heading: 0, tilt: 45 },
  valles: { lon: -70, lat: -12.5, range: 1.1e6, heading: -40, tilt: 40 },
  dateline: { lon: 180, lat: 10, range: 3e6, heading: 0, tilt: 0 },
  pole: { lon: 0, lat: 88, range: 2.5e6, heading: 0, tilt: 0 },
}
mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars'],
  defaultViewport: size === 'phone' ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 },
})
const page = await browser.newPage()
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
const problems = new Set()
page.on('pageerror', (e) => problems.add(`error: ${e.message}`))
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') problems.add(`${m.type()}: ${m.text().slice(0, 300)}`) })
page.on('requestfailed', (r) => problems.add(`failed: ${r.url().slice(0, 120)}`))
await page.goto(url, { waitUntil: 'load' })
const settle = async () => {
  const t = Date.now()
  try {
    await page.waitForFunction(() => {
      const w = window
      w.calm = w.mars?.idle ? (w.calm ?? 0) + 1 : 0
      return w.calm > 5
    }, { timeout: 25000, polling: 120 })
  } catch { problems.add('timed out waiting for tiles') }
  return ((Date.now() - t) / 1000).toFixed(1)
}
await settle()
for (const [name, view] of Object.entries(views)) {
  if (only && !only.split(',').includes(name)) continue
  if (view) await page.evaluate((v) => { window.calm = 0; window.mars.fly(v) }, view)
  const s = await settle()
  await page.screenshot({ path: `${out}/${size}-${name}.png` })
  console.log(name, `${s}s`, JSON.stringify(await page.evaluate(() => { const { fly, ...m } = window.mars ?? {}; return m })))
}
console.log([...problems].slice(0, 12).join('\n') || 'no problems')
await browser.close()
