// Checks rovers and landers: paths, stops, pictures. Usage: node scripts/missions.mjs <url> [laptop|phone] [picture folder]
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
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl|react/i.test(m.text())) errors.push(m.text().slice(0, 300)) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 5 }, { timeout: 40000, polling: 60 }).catch(() => check('the ground finished loading', false)) }
const press = async (label, inside = '') => { await page.evaluate((l, s) => { const b = [...document.querySelectorAll(`${s} button, ${s} a`)].find((e) => e.textContent.trim().startsWith(l) || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label, inside); await wait(300) }
const text = (s = '.missions') => page.$eval(s, (e) => e.innerText.replace(/\s*\n\s*/g, ' | ')).catch(() => '')
const photo = () => page.waitForFunction(() => { const i = document.querySelector('.shot img'); return i?.complete && i.naturalWidth > 100 }, { timeout: 15000 }).then(() => true, () => false)
const save = async (name) => { if (shot) await page.screenshot({ path: `${shot}/missions-${size}-${name}.png` }) }

await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.reload(); await calm()
await press('Explore Mars'); await press('Rovers and landers', '.explore'); await wait(400); await calm(); await save('list')
const text0 = await text('.explore')
check('lists every mission', (await page.$$('.mission-list li')).length === 17, text0)
check('marks them on the globe', await page.$$eval('.markers .mission', (l) => l.length) >= 2)
await press('Curiosity', '.mission-list'); await wait(3600); await calm(); await save('path')
check('says what it is and what it means for a base', /For your base:/.test(await text()), await text())
const named = (await page.$$('.places-list li')).length
check('lists its named places', named >= 14, named)
check('draws the path and its stops', await page.evaluate(() => window.mars.path?.shown && window.mars.path.points > 1000 && window.mars.path.stops > 1000), await page.evaluate(() => JSON.stringify(window.mars.path)))
await press('Follow the journey'); await wait(2200); await calm()
check('shows a real picture from the stop', await photo()); await save('stop')
check('shows the exact position', /\d\.\d{5}° S, 137\.\d{5}° E/.test(await text()), await text())
const first = await text(); await press('Next', '.steps'); await wait(2200); await calm()
check('next goes to the next place', await text() !== first && /place 2 of/.test(await text()), await text()); await save('next')
await page.focus('.steps .main'); await page.keyboard.press('Enter'); await wait(500); await page.keyboard.press('Enter'); await wait(2200); await calm()
check('Enter on Next works again and again', /place 4 of/.test(await text()) && await page.evaluate(() => document.activeElement?.textContent === 'Next'), (await text()).slice(0, 80))
await page.focus('.steps button'); for (let i = 0; i < 3; i++) { await page.keyboard.press('Enter'); await wait(400) }
check('at the first place the keyboard moves to the title', /place 1 of/.test(await text()) && await page.evaluate(() => document.activeElement?.tagName === 'H2'), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)))
await press('Next', '.steps'); await wait(2200); await calm()
const seen = await page.evaluate(() => { const c = document.querySelector('.explore').getBoundingClientRect(), b = document.querySelector('.marks .on')?.getBoundingClientRect(); return b && !(b.x + 22 > c.left && b.x + 22 < c.right && b.y + 22 > c.top) })
check('the stop is not hidden behind the card', seen)
const fit = await page.evaluate(() => { const c = document.querySelector('.explore'), r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && c.scrollWidth <= c.clientWidth + 1 })
check('the card fits', fit)
await page.click('.shot'); await wait(500); await page.waitForSelector('.viewer img'); await wait(400); await save('viewer')
check('opens the picture full size with a link to NASA', await page.$eval('.viewer a', (a) => a.href.startsWith('https://')))
await page.keyboard.press('Escape'); await wait(200)
check('escape closes only the picture', !(await page.$('.viewer')) && !!(await page.$('.missions.stop')))
await page.keyboard.press('Escape'); await wait(200); check('then goes back to the mission', !!(await page.$('.places-list')))
await page.click('.explore .back'); await wait(300); await press('Perseverance', '.mission-list'); await wait(3600); await calm()
await page.$eval('.explore .scroll', (e) => { e.scrollTop = 700 }); await wait(200); await press('Van Zyl', '.places-list'); await wait(2200); await photo()
check('a stop opened from down the list starts with its picture in sight', await page.evaluate(() => { const a = document.querySelector('.explore .scroll').getBoundingClientRect(), b = document.querySelector('.shot').getBoundingClientRect(); return b.top >= a.top && b.top < a.top + 110 }))
await page.click('.shot'); await page.waitForSelector('.viewer .pan img'); await wait(700)
const turn = async (f) => { await page.$eval('.pan', (e, f) => { e.scrollLeft = f * (e.scrollWidth - e.clientWidth) }, f); await wait(200); return page.$eval('.facing', (e) => e.innerText) }
const from = await turn(0), half = await turn(0.5)
check('looking around names the direction', /^Looking (north|east|south|west)/.test(from) && from !== half, `${from}, ${half}`); await save('around')
await page.keyboard.press('Escape'); await wait(200); await page.keyboard.press('Escape'); await wait(200)
check('and going back returns to that part of the list', await page.$eval('.explore .scroll', (e) => e.scrollTop > 500))
await page.keyboard.press('Escape'); await wait(200); check('then to all missions', !!(await page.$('.mission-list')))
await page.keyboard.press('Escape'); await wait(200); await page.keyboard.press('Escape'); await wait(200); check('then closes', !(await page.$('.explore')) && !(await page.$('.marks button')))
check('no page errors', !errors.length, errors.join())
await browser.close()
process.exit(bad ? 1 : 0)
