// Checks Play: a Starship lands first, robots come out, things get built, and the buttons work.
// Usage: node scripts/play.mjs <url> [laptop|phone] [picture folder]
import puppeteer from 'puppeteer-core'
const [url, size = 'laptop', out] = process.argv.slice(2), phone = size === 'phone'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const page = await browser.newPage(), errors = [], wait = (ms) => new Promise((r) => setTimeout(r, ms))
let bad = 0
const check = (n, ok, i = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${n}`, ok ? '' : i) }
page.on('pageerror', (e) => errors.push(e.message))
await page.setViewport(phone ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.goto(url); await page.waitForFunction(() => window.mars?.idle, { timeout: 60000 })
const press = async (l) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((e) => e.ariaLabel === l || e.textContent.trim() === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, l); await wait(150) }
const text = () => page.$eval('.card', (e) => e.innerText.replace(/\s*\n\s*/g, ' | ')), names = () => page.$$eval('.pins button', (l) => l.map((e) => e.dataset.id))
const step = () => page.$eval('.play progress', (e) => e.value), saved = () => page.evaluate(() => localStorage.getItem('mars-plan'))
const settle = async () => { await wait(300); await page.waitForFunction(() => window.mars.idle, { timeout: 15000, polling: 60 }) }

await press('Load an example base'); await wait(3300); const plan = await saved()
await press('▶ Play'); await wait(500); await press('Pause')
check('begins with one Starship and nothing else', (await names()).join() === 'ex-starship-1' && /2031 \| The first Starship lands/.test(await text()), `${await names()} ${await text()}`)
await settle(); if (out) await page.screenshot({ path: `${out}/play-${size}-1.png` })
await press('Next'); await settle()
check('robots come out next to it', /Robots, diggers and a rover/.test(await text()) && (await names()).length === 8, await text())
const near = await page.evaluate(() => { const [x, y] = window.mars.at(window.mars.view.lon, window.mars.view.lat); return x > 0 && x < innerWidth && y > 0 && y < innerHeight && window.mars.view.range < 400 })
check('the view goes there', near); if (out) await page.screenshot({ path: `${out}/play-${size}-2.png` })
await press('Next'); await press('Next'); await settle(); check('then robots set up power', /2033.*Day \d+ after landing.*Robots set up power/.test(await text()), await text())
await press('Back'); check('Back goes back', (await step()) === 3)
await press('Play'); await page.waitForFunction(() => document.querySelector('.play progress').value >= 5, { timeout: 12000 }); check('it goes on by itself', true)
const box = await page.$eval('canvas', (e) => { const r = e.getBoundingClientRect(); return [r.width * 0.5, r.height * 0.3] })
if (phone) await page.touchscreen.tap(...box); else await page.mouse.click(...box)
await wait(200); const at = await step(); await wait(4200); check('a tap on the map pauses it', (await step()) === at && /Play/.test(await text()))
check('the card fits', await page.$eval('.play', (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && e.scrollHeight <= e.clientHeight + 1 && [...e.querySelectorAll('button')].every((b) => b.offsetHeight >= 36) }))
const last = await page.$eval('.play progress', (e) => e.max); while ((await step()) < last) await press('Next')
await settle(); check('ends with the whole base', /This is the whole base/.test(await text()) && (await names()).length === JSON.parse(plan).items.length, await text()); if (out) await page.screenshot({ path: `${out}/play-${size}-3.png` })
check('and the view is on the homes', await page.evaluate((plan) => { const h = JSON.parse(plan).items.find((p) => p.kind === 'habitat'), [x, y] = window.mars.at(h.lon, h.lat); return x > 0 && x < innerWidth && y > 0 && y < innerHeight }, plan))
await press('Done'); check('the plan card comes back', /How it grows/.test(await text()), await text()); check('nothing in the plan changed', (await saved()) === plan)
await press('▶ Play'); await press('Stop playing'); check('it can be stopped', /How it grows/.test(await text()))
check('no page errors', !errors.length, errors.join())
await browser.close(); process.exit(bad ? 1 : 0)
