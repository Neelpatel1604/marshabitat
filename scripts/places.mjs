// Takes the small pictures of places that Explore shows, from the map itself. Usage: node scripts/places.mjs <url> <folder> [name,name]
import { writeFile } from 'node:fs/promises'
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, out, only] = process.argv.slice(2)
/** Longitude, latitude, metres away, tilt, heading. Positions are those in src/places.ts and src/explore/places.json. */
const views = {
  'site-EM-16': [-167.97, 39.89, 80000, 40, 0], 'site-AP-1': [-157.9, 39.8, 80000, 40, 0], 'site-AP-9': [-156.65, 40.02, 80000, 40, 0], 'site-PM-1': [163.95, 35.23, 80000, 40, 0],
  'site-EM-15': [-164.38, 39.75, 80000, 40, 0], 'site-AP-8': [-158.7, 40.75, 80000, 40, 0], 'site-PM-7': [162.16, 36.43, 80000, 40, 0],
  'name-Olympus Mons': [-133.8, 18.65, 1.25e6, 34, 0], 'name-Valles Marineris': [-70, -10.5, 1.5e6, 30, 0], 'name-Alba Mons': [-109.6, 40.5, 1.9e6, 25, 0], 'name-Kasei Valles': [-62.9, 25.1, 1.7e6, 25, 0],
  'name-Ares Vallis': [-24.5, 10.3, 1.4e6, 25, 0], 'name-Shalbatana Vallis': [-42.1, 7.4, 1.1e6, 25, 0], 'name-Gale': [137.81, -5.37, 260000, 38, 0], 'name-Jezero': [77.69, 18.41, 95000, 40, 0],
}
const made = []
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.setViewport({ width: 960, height: 700 })
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 14 }, { timeout: 40000, polling: 80 }) }
const open = async () => {
  await page.goto(url); await calm()
  await page.addStyleTag({ content: 'header, .tools, .corner, .markers, footer { display: none !important }' })
  await page.evaluate(() => { window.same = true })
}
await open()
for (const [name, [lon, lat, range, tilt, heading]] of Object.entries(views).filter(([k]) => !only || only.split(',').includes(k))) {
  for (let tries = 0; ; tries++) {
    if (tries > 4) throw new Error(`${name} never came out`)
    try {
      await page.evaluate((v) => window.mars.fly(v), { lon, lat, range, tilt, heading }); await new Promise((r) => setTimeout(r, 900)); await calm()
      const shot = await page.screenshot({ clip: { x: 60, y: 70, width: 840, height: 560 }, encoding: 'base64' })
      const small = await page.evaluate(async (d) => {
        const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode()
        const c = document.createElement('canvas'); c.width = 480; c.height = 320; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 480, 320)
        return window.same && c.toDataURL('image/webp', 0.8).split(',')[1]
      }, shot)
      // A change to the code reloads the page, and a picture can come out black while the map redraws.
      if (small && small.length > 2500) { made.push([name, small]); break }
    } catch { /* the page went away, so start again */ }
    await open()
  }
}
await browser.close()
// Written last, because the development server reloads the page when a picture changes.
for (const [name, d] of made) await writeFile(`${out}/${name}.webp`, Buffer.from(d, 'base64'))
