// Checks the time of day, night and dust. Usage: node scripts/light.mjs <url> [laptop|phone] [picture folder]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size = 'laptop', shot] = process.argv.slice(2), phone = size === 'phone'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, ok ? '' : info) }
const page = await browser.newPage(), errors = []
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl/i.test(m.text())) errors.push(m.text().slice(0, 300)) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle && document.querySelector('.card') ? window.q + 1 : 0; return window.q > 5 }, { timeout: 30000, polling: 60 }) }
const press = async (label) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button, summary')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label); await wait(250) }
const hour = async (v) => { await page.$eval('#hour', (e, n) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, n); e.dispatchEvent(new Event('input', { bubbles: true })) }, v); await wait(450); await calm() }
/** Brightness, 0 to 255, of open ground at the right of the map, away from panels. */
const box = phone ? { x: 20, y: 150, width: 250, height: 90 } : { x: 700, y: 480, width: 500, height: 120 }
const glow = async (b = box) => { const s = await page.screenshot({ clip: b, encoding: 'base64' }); return page.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const p = g.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < p.length; k += 4) n += p[k] * 0.3 + p[k + 1] * 0.6 + p[k + 2] * 0.1; return n / (p.length / 4) }, s) }
const text = () => page.$eval('.light', (e) => e.innerText.replace(/\s*\n\s*/g, ' | '))

const layer = async (name) => { await press('Map layers'); await wait(200); await press(name); await wait(200); if (await page.$('.explore')) { await press('Close Explore'); await wait(200) } }
await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.reload(); await calm()
await press('Load an example base'); await wait(3300)
await page.evaluate(() => window.mars.fly({ lon: -167.9402, lat: 39.8505, range: 260, heading: 20, tilt: 60 })); await wait(300); await calm()
const usual = await glow()
await layer('Time of day'); await calm()
check('opens in the evening with the sun low', /17:30 \| Sun \d° up/.test(await text()), await text())
const fit = await page.evaluate(() => { const c = document.querySelector('.light').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth && c.top >= 50 && c.height < 340 && document.querySelector('.light').scrollWidth <= document.querySelector('.light').clientWidth + 1 })
check('the panel fits', fit, await page.evaluate(() => { const e = document.querySelector('.light'), r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, e.scrollWidth, e.clientWidth].join() }))
await hour(12); const noon = await glow(); if (shot) await page.screenshot({ path: `${shot}/light-${size}-noon.png` })
await hour(23); const night = await glow(); if (shot) await page.screenshot({ path: `${shot}/light-${size}-night.png` })
check('night is dark but the ground still shows', night < noon * 0.45 && night > 12, `noon ${noon.toFixed()}, night ${night.toFixed()}`)
check('says it is night', /23:00 \| Night/.test(await text()))
await hour(12); await press('Winter'); await calm(); check('the winter sun is low at noon', /Sun 25° up/.test(await text()), await text())
await press('Summer'); check('summer days are longer', /Sunrise 4:\d\d, sunset 19:\d\d/.test(await text()), await text())
await press('Dust storm'); await calm(); const storm = await glow()
check('a storm is darker and says by how much', storm < noon && /About \d\d% of a normal day/.test(await text()), `${storm.toFixed()} ${await text()}`)
await press('Normal day')
const before = await page.$eval('#hour', (e) => +e.value); await press('Play a day'); await wait(2000)
const during = await page.$eval('#hour', (e) => +e.value); await press('Stop'); await wait(200)
const a = await page.$eval('#hour', (e) => +e.value); await wait(400)
check('plays through the day and stops', during > before + 1 && Math.abs(await page.$eval('#hour', (e) => +e.value) - a) < 0.01, `${before} ${during}`)
await hour(23)
if (!phone) { await press('Whole planet'); await wait(3200); await calm(); if (shot) await page.screenshot({ path: `${shot}/light-globe.png` }) }
check('the night side follows the base, not the camera', await page.evaluate(() => window.mars.sky.high < -0.3))
await layer('Buried ice'); await calm()
check('the ice view goes back to the usual light', !(await page.$('.light')) && await page.evaluate(() => !window.mars.sky))
await layer('Buried ice')
await page.evaluate(() => window.mars.fly({ lon: -167.9402, lat: 39.8505, range: 260, heading: 20, tilt: 60 })); await wait(300); await calm()
check('the usual look comes back exactly', Math.abs(await glow() - usual) < 0.6, `${usual} ${await glow()}`)
check('no page errors', !errors.length, errors.join())
await browser.close()
process.exit(bad ? 1 : 0)
