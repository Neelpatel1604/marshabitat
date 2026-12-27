// Checks My bases: saving here and online, links, copies, deleting and undo. The online answers are made up here; scripts/bases-api.mjs checks the real ones.
// Usage: node scripts/bases.mjs <url> [laptop|phone|small] [picture folder]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const [at0, size = 'laptop', out] = process.argv.slice(2), url = at0.replace(/\/?$/, '/'), S = { laptop: { width: 1360, height: 820 }, phone: { width: 390, height: 844, isMobile: true, hasTouch: true }, small: { width: 360, height: 640, isMobile: true, hasTouch: true } }[size]
const br = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0, mode = 'ok'
const server = new Map(), errors = [], calls = []
const check = (n, ok, i = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', size, n, ok ? '' : i) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
await br.defaultBrowserContext().overridePermissions(url, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write'])
async function open(ctx = br, at = url) {
  const p = await ctx.newPage(); await still(p); await p.setViewport(S)
  await p.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
  p.on('pageerror', (e) => errors.push(e.message))
  await p.setRequestInterception(true)
  p.on('request', (q) => {
    const u = new URL(q.url())
    if (!u.pathname.startsWith('/api/bases')) { if (!q.isInterceptResolutionHandled()) q.continue().catch(() => {}); return }
    calls.push(q.method()); const id = u.pathname.split('/')[3], m = q.method()
    const send = (status, b) => q.respond({ status, contentType: 'application/json', body: b === undefined ? '' : JSON.stringify(b) })
    if (mode === 'down') return q.abort()
    if (mode === 'off') return send(503, { error: 'off' })
    if (m === 'POST') { server.set('Abc123', JSON.parse(q.postData()).plan); return send(201, { id: 'Abc123', key: 'test' }) }
    if (!server.has(id)) return send(404, { error: 'gone' })
    if (m === 'GET') return send(200, { name: server.get(id).name, plan: server.get(id), updated: 1 })
    if (m === 'PUT') { server.set(id, JSON.parse(q.postData()).plan); return send(200, {}) }
    server.delete(id); send(204)
  })
  await p.goto(at); await ready(p); return p
}
const ready = (p) => p.waitForFunction(() => window.mars?.idle && document.querySelector('.card'), { timeout: 60000, polling: 100 })
let page = await open()
const press = async (l, n = 0) => { await page.evaluate((l, n) => { const b = [...document.querySelectorAll('button, summary')].filter((e) => e.innerText?.trim().split('\n')[0] === l || e.ariaLabel === l)[n]; if (!b || b.disabled) throw new Error('No button ' + l + ' in ' + document.querySelector('.card')?.innerText); b.scrollIntoView({ block: 'nearest' }); b.click() }, l, n); await wait(250) }
const text = () => page.$eval('.card', (e) => e.innerText.replace(/\s*\n\s*/g, ' | '))
const get = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), k)
const shot = (n) => out && page.screenshot({ path: `${out}/bases-${size}-${n}.png` })
const small = () => page.evaluate(() => { const c = document.querySelector('.bases'); return [...c.querySelectorAll('button, input:not([hidden]), summary')].filter((b) => b.checkVisibility()).map((b) => [b.innerText || b.id, b.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5 || r.right > innerWidth).map(([n, r]) => `${n} ${r.width}x${r.height}`).concat(c.scrollWidth > c.clientWidth ? ['card scrolls sideways'] : []) })
const name = async (v) => { await page.$eval('#plan-name', (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })) }, v); await wait(150) }

await press('Load an example base'); await wait(3300); await ready(page)
await press('My bases'); check('starts unsaved', /Not saved yet/.test(await text())); await name('First base')
await press('Save'); await wait(200); await shot('1-save'); check('sizes, save', !(await small()).length, (await small()).join())
await press('Save in this browser'); let t = await text(); const id = await get('mars-current').catch(() => page.evaluate(() => localStorage.getItem('mars-current')))
check('saved in the browser, one link', /Saved in this browser\./.test(t) && (await page.$eval('#base-link', (e) => e.value)) === `${url}#my=${id}`, t)
await press('Copy link'); check('link copied', /Link copied/.test(await text()), await text())
mode = 'down'; await press('Save'); await press('Save online'); t = await text(); check('failure is told and the browser copy kept', /Not saved online.*safe in this browser/.test(t) && (await get('mars-bases')).length === 1, t); await shot('2-offline')
mode = 'off'; await press('Save online'); check('off is told', /isn’t switched on/.test(await text()))
mode = 'ok'; await press('Save online'); await wait(200); t = await text(); check('online link', (await page.$eval('#base-link', (e) => e.value)) === `${url}#base=Abc123` && /and online/.test(t), t); await shot('3-online')
await name('First base B'); check('changes are noticed', /unsaved changes/.test(await text())); await press('Save'); await press('Save online'); await wait(200)
check('saving again updates the same copy', server.size === 1 && server.get('Abc123').name === 'First base B' && calls.filter((c) => c === 'POST').length === 3, calls.join())

// Someone else opens the link, with work of their own.
const ctx = await br.createBrowserContext(), mine = page
page = await open(ctx, `${url}#base=Abc123`); await wait(3500); await ready(page); t = await text()
check('a link opens a copy on another device', /Opened your own copy of First base B/.test(t) && /Not saved yet/.test(t) && (await get('mars-plan')).items.length > 20, t); await shot('4-visitor')
check('the link leaves the address', !page.url().includes('#'), page.url())
await name('Changed by me'); await page.evaluate(() => { location.hash = '#base=Gone' }); await wait(700)
check('a gone link changes nothing', /can’t be opened/.test(await text()) && (await get('mars-plan')).name === 'Changed by me', await text())
await page.evaluate(() => { location.hash = '#my=nope' }); await wait(500); check('a browser link from elsewhere is explained', /isn’t saved in this browser/.test(await text()))
await page.evaluate(() => { location.hash = '#base=Abc123' }); await wait(1000)
check('unsaved work is kept in the list', (await get('mars-bases')).some((b) => /^Unsaved “Changed by me”/.test(b.name)), await text())
await page.close(); page = mine; await page.bringToFront()

await press('Copy First base B'); await press('New base'); t = await text(); check('new base is empty', (await get('mars-plan')).items.length === 0 && /Nothing built yet/.test(t), t)
await press('Rename First base B copy'); await page.$eval('#base-name', (e) => e.select()); await page.type('#base-name', 'Second'); await press('Save name'); check('renames', (await get('mars-bases')).some((b) => b.name === 'Second'))
await shot('5-list'); check('sizes, list', !(await small()).length, (await small()).join())
await press('Delete Second'); await shot('6-sure'); await press('Yes, delete'); check('deleted', (await get('mars-bases')).length === 1); await shot('7-undo')
await press('Undo delete'); check('undo brings it back', (await get('mars-bases')).length === 2)
await press('Open First base B'); await wait(3300); await ready(page); check('opens', (await get('mars-plan')).name === 'First base B' && (await get('mars-plan')).items.length > 20)
await press('Delete this base'); check('warns about the link', /can’t be undone/.test(await text())); mode = 'down'; await press('Yes, delete'); check('nothing deleted when offline', /Nothing was deleted/.test(await text()) && (await get('mars-bases')).length === 2 && (await get('mars-plan')).items.length > 20)
mode = 'ok'; await press('Delete this base'); await press('Yes, delete'); await wait(200); check('clears the map and the online copy', (await get('mars-plan')).items.length === 0 && server.size === 0)
await press('Undo delete'); await wait(3300); await ready(page); check('undo brings the map back', (await get('mars-plan')).items.length > 20 && /link stays deleted/.test(await text()), await text())
await press('Delete Second'); await press('Yes, delete'); await wait(8300); check('undo goes after 8 s', !(await page.$$eval('.said button', (b) => b.length)))
await page.reload(); await ready(page); await press('My bases'); check('still saved after a reload', /Saved in this browser/.test(await text()))
await press('Files and comparing'); await press('Keep a copy to compare'); await page.$eval('.versus', (e) => e.scrollIntoView()); await shot('8-files'); check('compares', !!(await page.$('.versus'))); check('sizes, files', !(await small()).length, (await small()).join())
check('no page errors', !errors.length, errors.join())
await br.close(); process.exit(bad ? 1 : 0)
