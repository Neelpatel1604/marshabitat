// Checks saving, opening and comparing plans. Usage: node scripts/plans.mjs <url> [laptop|phone]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [url, size = 'laptop', shot] = process.argv.slice(2), phone = size === 'phone'
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'pass' : 'FAIL', `${size}: ${name}`, ok ? '' : info) }
const page = await browser.newPage(), errors = [], dir = mkdtempSync(join(tmpdir(), 'mars-'))
await still(page)
await page.evaluateOnNewDocument(() => localStorage.setItem('mars-hint', '1'))
await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 })
page.on('pageerror', (e) => errors.push(e.message))
await (await page.createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }).catch(async () => (await browser.target().createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const ready = () => page.waitForFunction(() => window.mars?.idle && document.querySelector('.card'), { timeout: 30000, polling: 100 })
const press = async (label) => { await page.evaluate((l) => { const b = [...document.querySelectorAll('button, summary')].find((e) => e.textContent.trim() === l || e.ariaLabel === l); if (!b || b.disabled) throw new Error(`No button ${l}`); b.click() }, label); await wait(300) }
const text = (sel = '.card') => page.$eval(sel, (e) => e.innerText.replace(/\s*\n\s*/g, ' | ').replace(/\t/g, ' '))
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('mars-plan')))
const pick = async (label, path) => { const [c] = await Promise.all([page.waitForFileChooser(), press(label)]); await c.accept([path]); await wait(700) }
const file = (name, body) => { const p = join(dir, name); writeFileSync(p, body); return p }

await page.goto(url); await page.evaluate(() => localStorage.clear()); await page.reload(); await ready()
await press('My bases'); await page.$$eval('.bases details', (l) => l.forEach((d) => { d.open = true })); await wait(200)
check('an empty plan can be opened over but not saved', await page.evaluate(() => { const b = (t) => [...document.querySelectorAll('button')].find((e) => e.textContent === t); return b('Save to a file').disabled && !b('Open a file').disabled }))
await press('Close my bases'); await press('Load an example base'); await wait(3500); await ready()
await press('My bases'); await page.$$eval('.bases details', (l) => l.forEach((d) => { d.open = true })); await wait(200)
await page.type('#plan-name', 'First idea'); await wait(200)
await press('Save to a file')
const made = () => readdirSync(dir).filter((f) => f.endsWith('.json'))
for (let i = 0; i < 80 && !made().length; i++) await wait(100)
const names = made()
check('saves a named file', names.join() === 'mars-plan-first-idea.json', names.join())
const before = await saved(), disk = names[0] ? JSON.parse(readFileSync(join(dir, names[0]), 'utf8')) : {}
check('each object and connection is on its own line', names[0] && readFileSync(join(dir, names[0]), 'utf8').split('\n').length > before.items.length + before.links.length + before.ships.length)
check('the file holds the whole plan', JSON.stringify(disk) === JSON.stringify(before))
await press('Keep a copy to compare')
let t = await text()
check('two equal plans have no differences', (await page.$$('.versus .differs')).length === 0 && /None\. Both plans/.test(t), t.slice(0, 300))
await press('Close my bases')
await press('More details'); await page.evaluate(() => [...document.querySelectorAll('.supplies')].find((b) => b.textContent.includes('Safe to send')).click()); await wait(300)
await press('Change the trip')
await page.$eval('#set-flight', (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 200); e.dispatchEvent(new Event('input', { bubbles: true })) }); await wait(400)
// One panel at a time: the plan and its buttons come back when the safety check closes.
await press('Close safety check'); await press('My bases'); await page.$$eval('.bases details', (l) => l.forEach((d) => { d.open = true })); await wait(200); t = await text()
check('shows what a change did', /Safety checks passed \| ?5 of 6 \| ?6 of 6/.test(t.replace(/ (\d of)/g, ' | $1').replace(/\| \|/g, '|')) && /Flight time each way/.test(t), t)
const fit = await page.evaluate(() => { const c = document.querySelector('.card'), r = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 })
check('the comparison fits the screen', fit)
if (shot) { await page.$eval('.versus', (e) => e.scrollIntoView()); await wait(200); await page.screenshot({ path: `${shot}/plans-${size}.png` }) }
await press('Work on the other plan')
check('swaps the two plans', (await saved()).settings.flight === 120 && JSON.parse(await page.evaluate(() => localStorage.getItem('mars-plan-other'))).settings.flight === 200)
await press('Undo')
check('undo swaps them back', (await saved()).settings.flight === 200)
await pick('Open a file', file('bad.json', '{"hello":1}')); t = await text()
check('refuses a wrong file and says so', /isn’t a plan saved from this app/.test(t) && (await saved()).items.length === before.items.length, t.slice(0, 300))
const odd = { ...disk, name: '', items: [...disk.items, { ...disk.items[0], id: '"]x' }] }
await pick('Open a file', file('mars-plan-odd one.json', JSON.stringify(odd))); await wait(3500); await ready(); t = await text()
check('opens a file, takes its name and says what was lost', /1 part of it couldn’t be read/.test(t) && (await saved()).name === 'odd one', t.slice(0, 300))
await press('Undo')
check('undo brings back the plan before', (await saved()).name === 'First idea' && (await saved()).settings.flight === 200)
await page.reload(); await ready(); await press('My bases'); await page.$$eval('.bases details', (l) => l.forEach((d) => { d.open = true })); await wait(200)
check('the other plan is still there after a reload', !!(await page.$('.versus')))
await press('Use text instead of a file')
await page.$eval('#plan-text', (e, v) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })) }, JSON.stringify({ ...disk, name: 'Pasted' })); await wait(200)
await press('Open it')
check('opens a pasted plan', (await saved()).name === 'Pasted')
await press('Stop comparing')
check('stops comparing', !(await page.$('.versus')))
check('no page errors', !errors.length, errors.join())
await browser.close()
process.exit(bad ? 1 : 0)
