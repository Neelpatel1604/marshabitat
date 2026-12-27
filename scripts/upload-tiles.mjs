// Copies public/tiles to the Cloudflare R2 bucket. See docs/r2.md.
//   node scripts/upload-tiles.mjs                 says what would be sent, and sends nothing
//   node scripts/upload-tiles.mjs --go            sends it. Run it again to carry on after a stop
// A changed file is sent under a new name, so the website keeps working with the old one. The new names go in
// src/tile-names.json: commit that file, and the next version of the app uses the new files.
//   node scripts/upload-tiles.mjs --check <url>   compares the website with this computer. The address ends in /tiles
// Other options: --from <folder>, --bucket <name>.
// Log in first with `npx wrangler login`. This script never sees or asks for a key.
import { execFile, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const NAMES = path.join(ROOT, 'src', 'tile-names.json')
/** How each kind of file is sent. The lists go last, so the app never sees a list of files that aren't there yet. */
export const KINDS = [
  { end: '.bin', type: 'application/octet-stream', cache: 'public, max-age=86400' },
  { end: '.json', type: 'application/json', cache: 'public, max-age=300' },
]
// Small, because connections to Cloudflare break now and then, and wrangler gives up on the whole batch when one does.
export const BATCH = 10
const TURNS = 10, HUNG = 3 * 60_000
// Cloudflare blocks an account for five minutes after 1,200 requests in five minutes. This leaves room for the dashboard.
export const LIMIT = 1000, WINDOW = 5 * 60_000

/** Milliseconds to wait before sending `n` more files, given earlier batches as [time, files]. */
export function pause(sent, n, now) {
  let free = LIMIT - sent.filter(([t]) => t > now - WINDOW).reduce((a, [, k]) => a + k, 0)
  if (free >= n) return 0
  for (const [t, k] of sent) if (t > now - WINDOW && (free += k) >= n) return t + WINDOW - now
  return WINDOW
}

/** The start of a file's fingerprint, as used in its name. */
const short = (f) => f.md5.slice(0, 10)
const renamed = (f) => ({ ...f, name: f.key.replace(/\.(\w+)$/, `.${short(f)}.$1`) })

/** Gives each file its name in the bucket: its own if the bucket has exactly that file, else one with its fingerprint. Nothing is ever overwritten. */
export const named = (files, sent) => files.map((f) => (sent[f.key] === f.md5 ? { ...f, name: f.key } : renamed(f)))

/** The new names, for the app. See src/tiles.ts. */
export const newNames = (files) => Object.fromEntries(files.filter((f) => f.name !== f.key).map((f) => [f.key, short(f)]))

/** Files that aren't in the record of what was sent, in batches of one kind. */
export function batches(files, sent) {
  const todo = files.filter((f) => sent[f.name] !== f.md5)
  return KINDS.flatMap((kind) => {
    const own = todo.filter((f) => f.key.endsWith(kind.end)), out = []
    for (let i = 0; i < own.length; i += BATCH) out.push({ kind, files: own.slice(i, i + BATCH) })
    return out
  })
}

const md5 = async (file) => {
  const h = createHash('md5')
  for await (const part of fs.createReadStream(file)) h.update(part)
  return h.digest('hex')
}

/** Every tile file with its size and fingerprint. Folders ending in .new are half-built, so they are left out. */
export async function list(dir) {
  const files = [], odd = []
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue
    const file = path.join(e.parentPath, e.name), key = path.relative(dir, file).split(path.sep).join('/')
    if (/\.new\//.test(key)) continue
    if (!KINDS.some((k) => key.endsWith(k.end)) || !/^[\w./-]+$/.test(key)) { odd.push(key); continue }
    files.push({ key, file, size: fs.statSync(file).size, md5: await md5(file) })
  }
  return { files: files.sort((a, b) => (a.key < b.key ? -1 : 1)), odd }
}

const sum = (files) => files.reduce((a, f) => a + f.size, 0)
const mb = (n) => (n < 1e6 ? `${(n / 1e3).toFixed(1)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

function table(files) {
  const by = new Map()
  for (const f of files) { const d = f.key.includes('/') ? path.posix.dirname(f.key) : '(lists)'; by.set(d, [...(by.get(d) ?? []), f]) }
  for (const [d, fs] of by) console.log(`  ${d.padEnd(16)} ${String(fs.length).padStart(6)} files  ${mb(sum(fs)).padStart(9)}`)
}

/** Runs wrangler, shows what it says, and gives back whether it worked. */
export function wrangler(args) {
  return new Promise((done) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js'), ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } })
    // It sometimes hangs. Its helper program has to be stopped too.
    const hung = setTimeout(() => { text += '\nNo answer for 3 minutes.'; if (process.platform === 'win32') execFile('taskkill', ['/T', '/F', '/PID', String(p.pid)], () => {}); else p.kill() }, HUNG)
    let text = ''
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { text = (text + d).slice(-20000) })
    p.on('error', (e) => { clearTimeout(hung); done({ ok: false, text: e.message }) })
    p.on('close', (code) => { clearTimeout(hung); done({ ok: code === 0, text }) })
  })
}

/** Sends each batch, and notes it as sent only once it worked. `run` is wrangler, except in the tests. */
export async function upload(todo, bucket, sent, save, run = wrangler, sleep = wait) {
  const total = todo.reduce((a, b) => a + b.files.length, 0), began = Date.now(), past = []
  const listFile = path.join(os.tmpdir(), `r2-batch-${process.pid}.json`)
  let done = 0
  try {
    for (const { kind, files } of todo) {
      fs.writeFileSync(listFile, JSON.stringify(files.map((f) => ({ key: f.name, file: f.file }))))
      for (let turn = 1; ; turn++) {
        const ms = pause(past, files.length, Date.now())
        if (ms) { console.log(`  waiting ${Math.ceil(ms / 1000)} s, to stay under Cloudflare's limit`); await sleep(ms) }
        const r = await run(['r2', 'bulk', 'put', bucket, '--filename', listFile, '--content-type', kind.type, '--cache-control', kind.cache, '--concurrency', '6', '--remote', '--force'])
        past.push([Date.now(), files.length])
        if (r.ok) break
        const lost = /fetch failed|ECONNRESET|No answer/i.test(r.text)
        if (!lost || turn === TURNS) console.log(r.text.trim().split('\n').slice(-12).join('\n'))
        if (turn === (lost ? TURNS : 3) || /not (logged in|authenticated)|wrangler login|does not exist|more than one account|CLOUDFLARE_ACCOUNT_ID/i.test(r.text)) {
          console.log(`\nStopped after ${done} of ${total} files. Fix what it says above, then run the same command to carry on.`)
          return false
        }
        const busy = /\b429\b|too many requests/i.test(r.text)
        const rest = busy ? WINDOW : lost ? 2000 * turn : 15_000
        console.log(`  ${lost ? 'the connection broke' : 'that batch failed'}, trying again in ${rest / 1000} s`)
        await sleep(rest)
      }
      for (const f of files) sent[f.name] = f.md5
      save()
      done += files.length
      console.log(`  ${done} of ${total} files sent, ${((Date.now() - began) / 60_000).toFixed(1)} min`)
    }
  } finally { fs.rmSync(listFile, { force: true }) }
  return true
}

/** Asks the website about every file, without downloading it. */
export async function compare(files, url, sent) {
  const base = url.replace(/\/+$/, ''), wrong = [], odd = new Set(), queue = [...files]
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f; (f = queue.shift()); ) {
      const kind = KINDS.find((k) => f.key.endsWith(k.end))
      const r = await fetch(`${base}/${f.name}`, { method: 'HEAD', headers: { Origin: 'http://localhost:5173' } }).catch((e) => ({ ok: false, status: e.cause?.code ?? e.message }))
      if (r.ok && !r.headers.get('access-control-allow-origin')) odd.add('No CORS header: `npm run dev` will not be able to read the files. Look at DEV in cloudflare/worker.js.')
      if (r.ok && !r.headers.get('content-type')?.startsWith(kind.type)) odd.add(`${kind.end} files have the type ${r.headers.get('content-type')}, not ${kind.type}.`)
      if (r.ok && r.headers.get('cache-control') !== kind.cache) odd.add(`${kind.end} files have the cache time "${r.headers.get('cache-control')}", not "${kind.cache}".`)
      // R2's ETag is the MD5 of the file, for files sent in one piece like these.
      const there = r.ok && r.headers.get('etag')?.replace(/^W\/|"/g, '')
      if (there) sent[f.name] = there
      // A broken connection says nothing about the file, so the record stays.
      else if (r.status === 404) delete sent[f.name]
      if (there !== f.md5) { wrong.push(`${f.key} (${r.ok ? 'different' : r.status})`) }
    }
  }))
  return { wrong, odd: [...odd] }
}

async function main(args) {
  const option = (name, or) => { const i = args.indexOf(name); if (i < 0) return or; if (!args[i + 1]) throw new Error(`${name} needs a value`); return args[i + 1] }
  const dir = path.resolve(option('--from', path.join(ROOT, 'public', 'tiles'))), bucket = option('--bucket', 'mars-tiles'), url = option('--check')
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error(`"${bucket}" can't be a bucket name`)
  if (!fs.existsSync(dir)) throw new Error(`There is no folder ${dir}`)
  // The record is only a note on this computer. --check puts it right from the bucket itself.
  const record = path.join(ROOT, 'data', `r2-sent-${bucket}.json`)
  const sent = fs.existsSync(record) ? JSON.parse(fs.readFileSync(record, 'utf8')) : {}
  const save = () => { fs.mkdirSync(path.dirname(record), { recursive: true }); fs.writeFileSync(`${record}.part`, JSON.stringify(sent)); fs.renameSync(`${record}.part`, record) }

  const { files, odd } = await list(dir)
  const own = bucket === 'mars-tiles' && dir === path.join(ROOT, 'public', 'tiles')
  const names = own ? JSON.parse(fs.readFileSync(NAMES, 'utf8')) : {}
  console.log(`${dir}: ${files.length} files, ${mb(sum(files))}`)
  if (odd.length) console.log(`Left out, not map files: ${odd.slice(0, 5).join(', ')}${odd.length > 5 ? ` and ${odd.length - 5} more` : ''}`)

  if (url) {
    const r = await compare(files.map((f) => (names[f.key] ? renamed(f) : { ...f, name: f.key })), url, sent)
    save()
    for (const o of r.odd) console.log(o)
    if (r.wrong.length) console.log(`${r.wrong.length} files are missing or different, such as ${r.wrong.slice(0, 5).join(', ')}.\nRun with --go to send them. If you just did, Cloudflare may still hold old copies for up to a day.`)
    else console.log(`All ${files.length} files are there and the same as here.`)
    return !r.wrong.length && !r.odd.length
  }

  const all = named(files, sent), todo = batches(all, sent), due = todo.flatMap((b) => b.files)
  console.log(`To send to ${bucket}: ${due.length} files, ${mb(sum(due))}. Already sent: ${files.length - due.length}.`)
  table(due)
  const here = new Set(all.map((f) => f.name)), old = Object.keys(sent).filter((k) => !here.has(k))
  if (old.length) console.log(`${old.length} files were sent before and are not used by the new map. They stay in the bucket, for the version of the app that is online now.`)
  // Written only once every file is there, so the app is never told about a file that isn't.
  const text = `${JSON.stringify(newNames(all), null, 1)}\n`, note = () => {
    if (!own || text === `${JSON.stringify(names, null, 1)}\n`) return
    fs.writeFileSync(NAMES, text)
    console.log('The new names are in src/tile-names.json. Commit it: the website uses the new files once that is merged.')
  }
  if (!due.length) { if (args.includes('--go')) note(); return true }
  if (!args.includes('--go')) { console.log('Nothing was sent. Add --go to send.'); return true }
  const ok = await upload(todo, bucket, sent, save)
  if (ok) { console.log('Done.'); note() }
  return ok
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((ok) => { process.exitCode = ok ? 0 : 1 }, (e) => { console.error(e.message); process.exitCode = 1 })
}
