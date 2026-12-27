// Checks the controls. Usage: node scripts/controls.mjs <url>
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const url = process.argv[2]
// Each check gets its own browser, because Chrome pauses pages in background tabs.
const browsers = []
const launch = async () => {
  const b = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  })
  browsers.push(b)
  return b
}
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', name, info) }
const open = async (viewport, offline = false) => {
  const page = await (await launch()).newPage()
  await still(page)
  await page.setViewport(viewport)
  await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  if (offline) {
    await page.setRequestInterception(true)
    page.on('request', (r) => (r.url().includes('localhost') && !r.url().includes('/tiles/') ? r.continue() : r.abort()))
  }
  await page.goto(url)
  if (!offline) await page.waitForFunction(() => window.mars?.idle, { timeout: 20000, polling: 100 })
  return { page, errors }
}
const text = (page) => page.$eval('.reading', (e) => e.innerText)
const calm = (page) => page.waitForFunction(() => { window.q = window.mars.idle ? (window.q ?? 0) + 1 : 0; return window.q > 4 }, { timeout: 25000, polling: 100 })
const tap = (page, label) => page.evaluate((l) => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(l) || b.ariaLabel === l).click(), label)

/** The place named beside the position. */
const lit = (page) => page.$eval('.reading .at', (e) => e.textContent).catch(() => '')
/** Opens a place by typing its name in Explore, then closes the panel. */
const visit = async (page, name) => { await tap(page, 'Explore Mars'); await page.waitForSelector('#find'); await page.type('#find', name); await page.keyboard.press('Enter') }
const laptop = async () => {
  const { page, errors } = await open({ width: 1280, height: 800 })
  const start = await text(page)
  check('says Whole planet at the start', (await lit(page)) === 'Whole planet')
  await page.mouse.move(600, 300); await page.mouse.down(); await page.mouse.move(750, 340, { steps: 8 }); await page.mouse.up()
  await calm(page)
  check('drag moves the map', (await text(page)) !== start)
  const a = await page.evaluate(() => window.mars.altitude)
  await page.mouse.wheel({ deltaY: -600 }); await new Promise((r) => setTimeout(r, 700)); await calm(page)
  const b = await page.evaluate(() => window.mars.altitude)
  check('scroll zooms in', b < a * 0.7, `${Math.round(a / 1000)} to ${Math.round(b / 1000)} km`)
  await visit(page, 'EM-16'); await new Promise((r) => setTimeout(r, 150))
  check('a chosen place is named at once', (await lit(page)) === 'Erebus Montes', await lit(page))
  await new Promise((r) => setTimeout(r, 3900)); await calm(page)
  const t = await text(page)
  check('EM-16 flies to the site', t.includes('39.858° N, 192.048° E') && t.includes('3.9 km below'), t.replace(/\n/g, ' | '))
  await tap(page, 'Close Explore')
  for (const d of [-240, -240, 240, 240, 240]) { await page.mouse.wheel({ deltaY: d }); await new Promise((r) => setTimeout(r, 150)) }
  await calm(page)
  check('the place stays named while zooming', (await lit(page)) === 'Erebus Montes', await lit(page))
  await tap(page, 'Look straight down'); await new Promise((r) => setTimeout(r, 1000)); await calm(page)
  check('2D and 3D switch', await page.evaluate(() => [...document.querySelectorAll('.tools button')].some((e) => e.ariaLabel === 'Tilt the view')))
  for (let i = 0; i < 14; i++) await tap(page, 'Zoom in')
  await new Promise((r) => setTimeout(r, 1200)); await calm(page)
  const low = await page.evaluate(() => window.mars.altitude)
  check('zooming stops above the ground', low > 1.5 && low < 60, `${low.toFixed(1)} m`)
  check('full detail label at the site', (await text(page)).includes('Best detail: '))
  await visit(page, 'Gale Crater'); await new Promise((r) => setTimeout(r, 3900)); await calm(page); await tap(page, 'Close Explore')
  check('the name changes at the next place', (await lit(page)) === 'Gale Crater', await lit(page))
  for (let i = 0; i < 3; i++) { await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(1100, 300, { steps: 6 }); await page.mouse.up() }
  await calm(page)
  check('the name goes away after moving off', (await lit(page)) === '', await lit(page))
  await tap(page, 'Whole planet'); await new Promise((r) => setTimeout(r, 2900)); await calm(page)
  check('says Whole planet again', (await lit(page)) === 'Whole planet', await lit(page))
  await tap(page, 'Map data')
  check('credits open and Escape closes them', !!(await page.$('[role=dialog]')) && (await page.keyboard.press('Escape'), await new Promise((r) => setTimeout(r, 100)), !(await page.$('[role=dialog]'))))
  check('no script errors on laptop', !errors.length, errors[0])
}
const phone = async () => {
  const { page, errors } = await open({ width: 360, height: 740, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  check('phone page fits its width', await page.evaluate(() => document.documentElement.scrollWidth <= 360 && document.body.scrollHeight <= innerHeight))
  const a = await page.evaluate(() => window.mars.altitude)
  const c = await page.createCDPSession()
  const touch = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  await touch('touchStart', [[150, 300], [210, 300]])
  for (let i = 1; i <= 10; i++) await touch('touchMove', [[150 - i * 6, 300], [210 + i * 6, 300]])
  await touch('touchEnd', []); await calm(page)
  const b = await page.evaluate(() => window.mars.altitude)
  check('pinch zooms in', b < a * 0.6, `${Math.round(a / 1000)} to ${Math.round(b / 1000)} km`)
  const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetHeight && e.offsetHeight < 36).map((e) => e.textContent))
  check('buttons are large enough to tap', !small.length, small.join())
  check('no script errors on phone', !errors.length, errors[0])
}
const lost = async () => {
  const { page } = await open({ width: 800, height: 700 }, true)
  await new Promise((r) => setTimeout(r, 1500))
  check('says so when the map cannot load', (await page.$eval('main', (e) => e.innerText)).includes('couldn’t load'))
}
const results = await Promise.allSettled([laptop(), phone(), lost()])
for (const r of results) if (r.status === 'rejected') { bad++; console.log('FAIL', r.reason.message) }
await Promise.all(browsers.map((b) => b.close()))
process.exit(bad ? 1 : 0)
