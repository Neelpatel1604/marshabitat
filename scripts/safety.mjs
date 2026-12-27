// Checks the safety panel and example base. Usage: node scripts/safety.mjs <url> [laptop|phone]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size = 'laptop'] = process.argv.slice(2), phone = size === 'phone'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, ok ? '' : info) }
const page = await browser.newPage(), errors = []
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
page.on('pageerror', (e) => errors.push(e.message))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const ready = () => page.waitForFunction(() => window.mars?.idle && document.querySelector('.card'), { timeout: 30000, polling: 100 })
const press = async (label) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button, summary')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label); await wait(250) }
/** Unfolds the lower half of the plan card. */
const more = () => page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'More details')?.click()).then(() => wait(250))
const row = async (name) => { await more(); await page.evaluate((n) => { [...document.querySelectorAll('.supplies')].find((b) => b.textContent.includes(n)).click() }, name); await wait(250) }
const text = (sel = '.card') => page.$eval(sel, (e) => e.innerText.replace(/\s*\n\s*/g, ' | '))
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('mars-plan')))
const slide = async (k, v) => { await page.$eval(`#set-${k}`, (e, n) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, n); e.dispatchEvent(new Event('input', { bubbles: true })) }, v); await wait(400) }
const crews = async () => (await saved()).ships.filter((s) => s.crew).map((s) => `${s.window}:${s.crew}`).join()

await page.goto(url)
// What someone has who only ever opened the older app.
await page.evaluate(() => localStorage.setItem('mars-plan', JSON.stringify({ version: 1, items: [], links: [], settings: {}, ships: [{ id: 'x', window: 1, crew: 12 }] })))
await page.reload(); await ready()
check('an empty plan has no crew', (await saved()).ships.length === 0)
check('an empty plan offers the example', /Load an example base/.test(await text()))
await press('Load an example base'); await wait(4500); await ready()
let t = await text()
check('the example is ready for people, with nothing to fix', /Ready for people in 2037/.test(t) && !/Fix next|Too much/.test(t) && !(await page.$$eval('.bad', (l) => l.filter((e) => e.getClientRects().length).length)), t)
await more(); t = await text()
check('the example has no warnings and enough supplies', /Placement: no problems/.test(t) && /Supply check \| ?enough/.test(t), t)
check('the plan card shows no failing check', !/checks? fails?/.test(t), t)
const fit = await page.evaluate(() => { const c = document.querySelector('.card').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth && [...document.querySelectorAll('.card .supplies')].every((b) => { const r = b.getBoundingClientRect(); return r.right <= c.right && b.scrollWidth <= b.clientWidth + 1 }) })
check('all three buttons fit on the card', fit)

await row('Safe to send people?'); t = await text()
check('every check passes, and it says that it counts on fast flights', /All 6 checks pass/.test(t) && /counts on fast flights of 120 days/.test(t), t.slice(0, 600))
await press('Change the trip'); await slide('flight', 180); t = await text()
check('with usual flights radiation is the only failure', /1 of 6 checks fails/.test(t) && /Radiation \| Fail/.test(t) && (t.match(/\| Pass\b/g) ?? []).length === 5, t.slice(0, 400))
check('the base is ready in 2037', /ready for people from 2037/.test(t))
await slide('flight', 120); t = await text()
check('shorter flights make every check pass', /All 6 checks pass/.test(t), t.slice(0, 200))
await slide('cover', 0.4); t = await text()
check('too little soil fails again', /1 of 6 checks fails/.test(t), t.slice(0, 200))
await slide('cover', 2)
await page.$$eval('details', (l) => l.forEach((d) => { d.open = true })); t = await text()
check('the plan starts in 2028, beside SpaceX’s plan', /first cargo in this plan leaves in 2028/.test(t) && /SpaceX’s plan: cargo flights to Mars start no earlier than 2028/.test(t), t.slice(-900))
check('there is one timeline, with nothing to choose', !/hopeful|realistic|cautious|our own estimates/i.test(t) && !(await page.$('[aria-label="Timeline"]')))
await press('Close safety check')

// A crew that goes too early.
await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan')); p.ships.find((s) => s.crew).window = 2; localStorage.setItem('mars-plan', JSON.stringify(p)) })
await page.reload(); await ready(); await more()
check('a crew sent too early is flagged on the card', /2033: \d checks fail/.test(await text()), await text())
await row('Ships and cargo'); t = await text()
check('the growth list agrees', !/4 people \| ready/.test(t), t.slice(0, 400))
await press('2033'); await press('Open the safety check'); t = await text()
check('the panel says the crew leaves too early', /first crew leaves too early, in 2033/.test(t), t.slice(0, 400))
await press('Move the first crew to 2037'); t = await text()
check('one tap moves the crew', (await crews()) === '4:4' && /All 6 checks pass/.test(t), t.slice(0, 200))
await press('Close safety check'); await press('Undo'); check('undo puts them back', (await crews()) === '2:4', await crews())

// Nobody on a ship.
await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan')); p.ships = p.ships.filter((s) => !s.crew); localStorage.setItem('mars-plan', JSON.stringify(p)) })
await page.reload(); await ready(); await more()
check('with no crew the card says when the base is ready', /base ready for 2037/.test(await text()), await text())
await row('Safe to send people?'); await press('Add a crew of 4 in 2037')
check('a crew can be added there', (await crews()) === '4:4', await crews())
const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.card *')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1))
check('nothing runs off the screen', wide)
// How long the page is stuck while a slider moves.
await page.$eval('details', (d) => { d.open = true })
if (phone) await page.emulateCPUThrottling(4)
// Days on Mars only changes the radiation. The other two change what is finished when people leave, so they are the slow ones.
for (const [k, from, step] of [['stay', 400, 10], ['flight', 100, 5], ['cover', 1, 0.1]]) {
const ms = await page.evaluate(async (k, from, step) => {
  const e = document.querySelector(`#set-${k}`), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, all = []
  for (let i = 0, v = from; i < 10; i++, v += step) { const a = performance.now(); set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); all.push(performance.now() - a) }
  return all.sort((a, b) => a - b)[Math.floor(all.length / 2)]
}, k, from, step)
check(`the ${k} slider keeps up`, ms < 250, `${ms.toFixed(0)} ms a step`); console.log(`     ${size}: ${k} ${ms.toFixed(0)} ms a slider step`)
}
check('no errors on the page', !errors.length, errors.join())
await browser.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
