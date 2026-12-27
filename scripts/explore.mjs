// Checks Explore: that it is easy to find, search, markers, layers, keyboard and fit. Usage: node scripts/explore.mjs <url> [laptop|phone|small] [picture folder]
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
page.on('console', (m) => { if (m.type() === 'error' && /shader|webgl|react/i.test(m.text())) errors.push(m.text().slice(0, 300)) })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const calm = async () => { await page.evaluate(() => { window.q = 0 }); await page.waitForFunction(() => { window.q = window.mars?.idle ? window.q + 1 : 0; return window.q > 5 }, { timeout: 40000, polling: 60 }).catch(() => check('the ground finished loading', false)) }
const find = (label) => page.evaluateHandle((l) => { const all = [...document.querySelectorAll('button')].filter((e) => e.checkVisibility({ visibilityProperty: true })); return all.find((e) => e.ariaLabel === l || e.textContent.trim() === l) ?? all.find((e) => e.textContent.trim().startsWith(l)) }, label)
/** Presses where a finger or mouse would, so that a covered button fails. */
const press = async (label) => { const b = (await find(label)).asElement(); if (!b) throw new Error(`No button ${label}`); await b.scrollIntoView(); await wait(60); if (phone) await b.tap(); else await b.click(); await wait(350) }
const text = (s = '.explore') => page.$eval(s, (e) => e.innerText.replace(/\s*\n\s*/g, ' | ')).catch(() => '')
const save = async (name) => { if (shot) await page.screenshot({ path: `${shot}/explore-${size}-${name}.png` }) }
/** Controls that lie on top of each other, leave the window, have cut-off words or are too small to press. */
const faults = () => page.evaluate(() => {
  const out = [], on = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1
  const parts = ['header h1', '.open-explore', '.hint', '.tools > div', '.corner > *', 'footer', '.explore'].flatMap((s) => [...document.querySelectorAll(s)]).filter(on).map((e) => ({ n: e.className || e.tagName, r: e.getBoundingClientRect() }))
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

await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.reload(); await calm(); await wait(400); await save('first')
const big = await page.$eval('.open-explore', (e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { ok: e.contains(t) && r.width >= 200 && r.height >= 52 && !e.disabled, w: r.width, h: r.height } })
check('Explore is large, uncovered and ready at first load', big.ok, JSON.stringify(big))
check('a first visit gets a hint', /Every marker opens something/.test(await text('.hint')))
await fits('first visit')
check('labelled markers are on the globe at once', (await page.$$('.markers button:not(.name)')).length >= 2)
await press('Got it'); await fits('after the hint'); await page.reload(); await calm()
check('the hint stays away after that', !(await page.$('.hint')))

// Every mission in three presses: Explore, Rovers and landers, the mission.
await press('Explore Mars'); await wait(400); await calm(); await fits('Explore'); await save('home')
check('Explore says what it holds', /Rovers and landers.*17 of them.*Places for a base.*Signs of ice.*Named places.*Sharpest ground/.test(await text()), await text())
await press('Rovers and landers'); await fits('the list of missions')
const names = await page.$$eval('.mission-list b', (l) => l.map((e) => e.textContent)), missed = []
for (const n of names) {
  await press('Close Explore'); await press('Explore Mars'); await press('Rovers and landers')
  await page.evaluate((x) => [...document.querySelectorAll('.mission-list button')].find((b) => b.querySelector('b').textContent === x).click(), n); await wait(250)
  if (await page.$eval('.explore h2', (e) => e.firstChild.textContent).catch(() => '') !== n) missed.push(n)
}
check('all 17 missions open in three presses', names.length === 17 && !missed.length, `${names.length}, not ${missed.join()}`)
await press('Close Explore'); await press('Explore Mars'); await press('Rovers and landers'); await press('Working now')
check('the filter leaves the two that still work', (await page.$$eval('.mission-list b', (l) => l.map((e) => e.textContent).join())) === 'Curiosity,Perseverance')

// Search, by keyboard.
await press('Back'); await page.focus('#find')
const type = async (t) => { await page.$eval('#find', (e) => { e.focus(); e.select() }); await page.keyboard.type(t); await wait(400) }
await type('jezero'); check('search finds a place by name', /^.*Jezero Crater/.test(await text('.rows')), await text('.rows')); await fits('search')
await type('zzqx'); check('says so when nothing is found', /Nothing found/.test(await text()))
await type('van zyl'); check('search finds a stop on a rover’s path', /On Perseverance’s path/.test(await text('.rows')), await text('.rows'))
await page.keyboard.press('Enter'); await wait(3800); await calm()
check('and opens that stop', /Van Zyl.*Perseverance, place/.test(await text()), (await text()).slice(0, 200)); await fits('a stop')
await page.keyboard.press('Escape'); await wait(150); await page.keyboard.press('Escape'); await wait(300)
await type('39.1, -169.8'); check('search reads a position', /39\.10° N, 190\.20° E/.test(await text('.rows')), await text('.rows'))
await page.keyboard.press('Enter'); await wait(3600); await calm()
const seen = await page.evaluate(() => window.mars.view)
check('and goes there', Math.abs(seen.lat - 39.1) < 0.02 && Math.abs(((seen.lon + 540) % 360) - 180 + 169.8) < 0.02, JSON.stringify(seen))
await page.waitForFunction(() => document.querySelector('.depth-list'), { timeout: 15000 })
check('a place says how much ice there may be', /0 to 1 m \| .*ice/.test(await text()), await text()); await fits('a place'); await save('place')

// The land around Jezero.
await press('Back')
await page.$eval('#find', (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })) }); await wait(200)
await press('Named places'); await press('Jezero’s old lake')
check('lists the seven parts of Jezero', (await page.$$('.explore .rows li')).length === 7, await text()); await fits('Jezero')
await press('Jezero’s western delta'); await wait(3600); await calm()
check('a part of Jezero says what it is, with a picture', /Old river delta.*Picture: NASA’s Mars Trek.*Source: NASA’s Mars Trek/.test(await text()) && await page.$eval('.explore .from a', (e) => e.href.includes('western-delta-deposit')) && await page.$eval('.cover img', (e) => e.complete && e.naturalWidth > 0), await text()); await fits('a part of Jezero'); await save('jezero')

// Markers.
await press('Close Explore'); await press('Whole planet'); await wait(3000); await calm()
const at = await page.evaluate(() => { const f = [...document.querySelectorAll('.markers button:not(.name)')].map((b) => ({ b, r: b.getBoundingClientRect() })).find(({ b, r }) => b.contains(document.elementFromPoint(r.x + 22, r.y + 22))); return f && { x: f.r.x + 22, y: f.r.y + 22, name: f.b.dataset.name } })
if (at) { if (phone) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y); await wait(500) }
check('tapping a marker opens what it is', !!at && !!(await page.$('.explore h2')), JSON.stringify(at)); await save('marker')
await press('Close Explore'); await wait(3500); await calm()

// Layers.
await press('Map layers'); await wait(300); await fits('layers')
const count = () => page.$$eval('.markers button:not(.name)', (l) => l.length), rovers = () => page.$$eval('.markers .mission', (l) => l.length)
await press('Whole planet'); await wait(3000); await calm(); const before = await count()
await press('Glacier-like shapes'); await wait(500); check('a layer adds its markers', (await count()) > before, `${before} ${await count()}`); await save('layers')
await press('Glacier-like shapes'); await press('Rovers and landers'); await wait(400); check('and another can be hidden', (await rovers()) === 0, await rovers())
await press('Rovers and landers'); await press('Buried ice')
await page.waitForFunction(() => /Middle of the map/.test(document.querySelector('.ice')?.innerText ?? ''), { timeout: 20000 }).catch(() => {})
check('the ice map comes with its key', /Against.*Unclear.*For.*Middle of the map/.test(await text('.ice')), await text('.ice')); await fits('the ice key'); await calm(); await save('ice')
await press('Buried ice')
if (phone) {
  const tall = () => page.$eval('.map', (e) => e.clientHeight), was = await tall()
  check('the sheet leaves the map in sight', was > height * 0.4, was); await press('Show more map'); check('and folds down for more', (await tall()) > height * 0.75, await tall()); await press('Show the list')
}

// Keyboard only.
await page.keyboard.press('Escape'); await wait(300)
check('Escape closes Explore and gives the button back the keyboard', !(await page.$('.explore')) && await page.evaluate(() => document.activeElement?.className === 'open-explore'), await page.evaluate(() => document.activeElement?.className))
await page.keyboard.press('Enter'); await wait(400)
check('Enter opens it with the keyboard on its title', await page.evaluate(() => document.activeElement?.textContent === 'Explore Mars'))
for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.textContent.startsWith('Places for a base'))); i++) await page.keyboard.press('Tab')
await page.keyboard.press('Enter'); await wait(300)
check('Tab and Enter open a list', /2021 study.*EM-16/.test(await text()), (await text()).slice(0, 200)); await fits('places for a base')
await page.keyboard.press('Escape'); await wait(200); check('Escape goes back one step', !!(await page.$('#find')))
await page.keyboard.press('Escape'); await wait(300)
await press('Landing'); check('Build opens from beside it', /Starship/.test(await text('.picker'))); await fits('Build')
check('no page errors', !errors.length, [...new Set(errors)].slice(0, 3).join(' || '))
await browser.close()
process.exit(bad ? 1 : 0)
