// Checks the first-visit tour. Usage: node scripts/tour.mjs <url> [laptop|phone|small] [picture folder]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [url, size = 'laptop', shot] = process.argv.slice(2), phone = size !== 'laptop'
const [width, height] = { laptop: [1360, 820], phone: [390, 844], small: [360, 640] }[size]
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, ok ? '' : info) }
const page = await browser.newPage(), errors = []
await still(page)
await page.setViewport({ width, height, ...(phone && { deviceScaleFactor: 2, isMobile: true, hasTouch: true }) })
page.on('pageerror', (e) => errors.push(e.message))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 5 }, { timeout: 40000, polling: 60 }).catch(() => check('the ground finished loading', false)) }
/** Presses where a finger or mouse would, so that a covered button fails. */
const press = async (label, inside = '.tour') => { const b = (await page.evaluateHandle((l, s) => [...document.querySelectorAll(`${s} button`)].find((e) => e.ariaLabel === l || e.textContent.trim() === l), label, inside)).asElement(); if (!b) throw new Error(`No button ${label}`); if (phone) await b.tap(); else await b.click(); await wait(350) }
const title = () => page.$eval('.tour h2', (e) => e.innerText.replace(/\s*\n\s*/g, ' ')).catch(() => '')
const plan = () => page.evaluate(() => { const p = JSON.parse(localStorage.getItem('mars-plan') ?? '{}'); return { items: p.items ?? [], links: p.links ?? [], ships: p.ships ?? [] } })
const save = async (name) => { if (shot) await page.screenshot({ path: `${shot}/tour-${size}-${name}.png` }) }
const faults = () => page.evaluate(() => {
  const out = [], on = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1
  const parts = ['header h1', '.open-explore', '.tour', '.tools > div', '.corner > *', 'footer', '.explore'].flatMap((s) => [...document.querySelectorAll(s)]).filter(on).map((e) => ({ n: e.className || e.tagName, r: e.getBoundingClientRect() }))
  parts.forEach((a, i) => {
    if (a.r.left < -0.5 || a.r.top < -0.5 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) out.push(`${a.n} leaves the window`)
    for (const b of parts.slice(i + 1)) if (a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.n} over ${b.n}`)
  })
  for (const b of [...document.querySelectorAll('main button, main input')].filter(on)) {
    const r = b.getBoundingClientRect()
    if (b.type !== 'checkbox' && (r.height < 43.5 || r.width < 43.5)) out.push(`small: ${b.ariaLabel ?? b.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`)
    if (b.scrollWidth > b.clientWidth + 1 && !b.closest('.markers, .marks, .pins')) out.push(`cut: ${b.textContent}`)
  }
  // The words in the bottom bar: none cut short, and none on top of the link beside them.
  const words = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect() }, link = document.querySelector('.credit')
  if (link && on(link)) for (const e of [...document.querySelectorAll('.reading :is(strong, span)')].filter((e) => e.textContent && on(e))) {
    const a = words(e), b = words(link)
    if (e.scrollWidth > e.clientWidth + 1 || a.right > e.closest('.reading').getBoundingClientRect().right + 1) out.push(`cut: ${e.textContent}`)
    if (a.left < b.right && b.left < a.right && a.top < b.bottom - 3 && b.top < a.bottom - 3) out.push(`${e.textContent} runs into the link`)
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('page is too wide')
  return out
})
const fits = async (where) => { const f = await faults(); check(`nothing overlaps, is cut or too small: ${where}`, !f.length, f.join('; ')) }
const fresh = async (stored = {}) => { await page.goto(url); await page.evaluate((s) => { localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]) }, stored); await page.reload(); await calm(); await wait(300) }

await fresh()
const NAMES = ['Welcome to Mars', 'Move around', 'Explore real places', 'See an example base', 'Check that it works', 'Build your own']
for (const [i, name] of NAMES.entries()) {
  check(`step ${i + 1} is ${name}`, (await title()) === `${i + 1} of 6 ${name}`, await title())
  if (i > 1) await calm()
  await fits(name); await save(i + 1)
  if (i === 2) check('Explore is open', !!(await page.$('.explore')))
  if (i === 3) check('the example is loaded', (await plan()).items.length > 10 && !(await page.$('.explore')))
  if (i < 5) await press(i ? 'Next' : 'Start tour')
}
await press('Back'); await press('Back'); check('Back goes back', /example base/.test(await title()))
await press('Back'); check('Back opens Explore again', !!(await page.$('.explore')))
await press('Next'); await press('Next'); await press('Next'); await press('Keep example')
check('Keep example ends the tour and keeps the base', !(await page.$('.tour')) && (await plan()).items.length > 10)
await page.reload(); await calm(); check('a reload does not show it again', !(await page.$('.tour')))

// Again, with a plan of one's own: nothing in it may change.
const before = JSON.stringify(await plan())
if (phone) { await press('Map data', 'footer'); await press('Show the tour', '.veil') } else await press('Show the tour', '.tools')
for (let i = 0; i < 3; i++) await press(i ? 'Next' : 'Start tour')
check('an own plan is named as such', /Your base/.test(await title()), await title())
await press('Next'); await press('Next'); await press('Done')
check('the tour leaves an own plan alone', JSON.stringify(await plan()) === before)

await fresh(); for (let i = 0; i < 5; i++) await press(i ? 'Next' : 'Start tour')
await press('Start empty'); const empty = await plan()
check('Start empty leaves nothing behind', !(await page.$('.tour')) && !empty.items.length && !empty.links.length && !empty.ships.length, JSON.stringify(empty).slice(0, 200)); await fits('empty plan')
await fresh(); await press('Skip tour'); await page.reload(); await calm(); check('Skip is remembered, and loads nothing', !(await page.$('.tour')) && !(await plan()).items.length)
await fresh(); await press('Start tour'); await press('Next'); await page.keyboard.press('Escape'); await wait(300); check('Escape ends it half-way', !(await page.$('.tour')))
check('no page errors', !errors.length, [...new Set(errors)].slice(0, 3).join(' || '))
await browser.close()
process.exit(bad ? 1 : 0)
