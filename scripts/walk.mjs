// Checks walking on the ground, the small map and safe routes. Usage: node scripts/walk.mjs <url> [laptop|phone]
import puppeteer from 'puppeteer-core'
import { still } from './still.mjs'
const bad = new Set(), phone = process.argv[3] === 'phone'
setTimeout(() => { console.log('stopped after 80 s', [...bad]); process.exit(1) }, 80000)
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: phone ? { width: 390, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1360, height: 820 } })
const p = await b.newPage(); await still(p)
p.on('pageerror', (e) => bad.add('ERR ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') bad.add(m.text().slice(0, 200)) })
await p.goto(process.argv[2], { waitUntil: 'load' })
const calm = async (ms = 20000) => { const t = Date.now(); try { await p.waitForFunction(() => { window.calm = window.mars?.idle ? (window.calm ?? 0) + 1 : 0; return window.calm > 5 }, { timeout: ms, polling: 100 }) } catch { bad.add('timed out') } return ((Date.now() - t) / 1000).toFixed(1) }
const click = (label) => p.evaluate((l) => { const e = [...document.querySelectorAll('button')].find((x) => x.offsetParent && (x.getAttribute('aria-label') === l || x.textContent.trim() === l)); if (!e) throw new Error('no ' + l); e.click() }, label)
const at = () => p.evaluate(() => { const w = window.mars.orbit.walker; return w && { ...w } })
const m = (a, c) => Math.hypot((c.lon - a.lon) * 59274 * Math.cos(a.lat * Math.PI / 180), (c.lat - a.lat) * 59274).toFixed(1)
await calm();
await click('Skip tour').catch(() => {}); await click('Load an example base').catch((e) => bad.add(e.message)); await calm()
 await click('Walk on the ground'); await p.waitForFunction(() => window.mars.orbit.walker, { timeout: 8000 }); console.log('landed, settled', await calm());
let a = await at()
if (!phone) { await p.keyboard.down('KeyW'); await new Promise((r) => setTimeout(r, 2000)); await p.keyboard.up('KeyW'); console.log('W for 2 s', m(a, await at()), 'm') }
a = await at(); const cx = phone ? 195 : 680, cy = phone ? 520 : 560
if (phone) await p.touchscreen.tap(cx, cy); else await p.mouse.click(cx, cy)
await new Promise((r) => setTimeout(r, 1500)); console.log('tap walk', m(a, await at()), 'm')
await p.mouse.move(cx, 400); await p.mouse.down(); await p.mouse.move(cx + 150, 380, { steps: 5 }); await p.mouse.up(); const c = await at(); console.log('look', a.heading.toFixed(0), '->', c.heading.toFixed(0), c.look.toFixed(0)); await calm();
await click('Safe route'); await calm(5000);
const box = await p.evaluate(() => { const r = document.querySelector('.mini canvas').getBoundingClientRect(); return [r.left, r.top, r.width] }); 
const tx = box[0] + box[2] * 0.85, ty = box[1] + box[2] * 0.15; if (phone) await p.touchscreen.tap(tx, ty); else await p.mouse.click(tx, ty)
await p.waitForFunction(() => { const s = window.mars.walk.getState(); return s.route || (s.state && s.state !== 'busy') }, { timeout: 15000 })
console.log(await p.evaluate(() => { const { route: r, state } = window.mars.walk.getState(); return JSON.stringify({ state, r: r && { ...r, path: r.path.length } }) })); await calm(5000);
if (await p.evaluate(() => !!window.mars.walk.getState().route)) { a = await at(); await click('Walk it'); await new Promise((r) => setTimeout(r, 5000)); console.log('following', m(a, await at()), 'm in 5 s'); }
await click('Close the route').catch(() => {}); await click('Back to map'); await calm(); console.log('walker after leaving', await at())
console.log([...bad].slice(0, 8).join('\n') || 'no problems'); await b.close(); process.exit(0)
