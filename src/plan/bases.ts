import { create } from 'zustand'
import { example } from './example'
import { createOnline, deleteOnline, OnlineError, readOnline, updateOnline } from './online'
import { NAME_MAX, newBase, openPlan, planLine, usePlan, type Plan } from './store'

/** One saved base. online is the copy on the website, with the key that lets this browser change it. */
export interface Base { id: string; name: string; text: string; saved: number; online?: { id: string; key: string } }
export interface Note { text: string; bad?: boolean; undo?: () => void }

const LIST = 'mars-bases', UNDO_MS = 8000
const EMPTY: Plan = { name: '', items: [], links: [], settings: {}, ships: [] }
const text = (v: unknown): v is string => typeof v === 'string' && !!v
const valid = (b: Base) => !!b && text(b.id) && text(b.text) && typeof b.name === 'string' && Number.isFinite(b.saved) && (!b.online || (text(b.online.id) && text(b.online.key)))

/** Reads the saved bases. Throws when the browser doesn't let the page store anything. */
function read(): Base[] {
  const t = localStorage.getItem(LIST)
  if (!t) return []
  try {
    const d: unknown = JSON.parse(t)
    if (Array.isArray(d)) return d.filter(valid)
  } catch { /* Damaged. */ }
  // Set aside instead of written over, in case it can still be rescued.
  localStorage.setItem(`${LIST}-damaged`, t)
  return []
}

/** Whether there is anything in a plan that someone could miss. */
export const full = (p: Plan) => p.items.length + p.links.length + p.ships.length + Object.keys(p.settings).length > 0
/** Two plans are the same when what they would open as is the same, however they were written. */
const seen = new Map<string, string>()
function same(line: string) {
  let v = seen.get(line)
  if (v === undefined) {
    const r = openPlan(line)
    if (seen.size > 60) seen.clear()
    seen.set(line, (v = 'plan' in r ? planLine(r.plan) : line))
  }
  return v
}
const contents = (p: Plan) => JSON.stringify([p.items, p.links, p.settings, p.ships.map(({ window, crew, payload }) => [window, crew, payload])])
/** The example, just as it was loaded, is nobody's work. */
const isExample = (p: Plan) => !p.name && contents(p) === contents({ ...EMPTY, ...example() })
/** Whether a saved base holds this plan. A plan without a name has nothing to lose by getting one. */
const holds = (b: Base, p: Plan) => (!p.name.trim() || p.name.trim() === b.name) && same(planLine({ ...p, name: '' })) === bare(b)
const bare = (b: Base) => { const r = openPlan(b.text); return 'plan' in r ? same(planLine({ ...r.plan, name: '' })) : b.text }

export const dateOf = (t: number) => new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' })
export const browserLink = (b: Base) => `${location.origin}${location.pathname}#my=${b.id}`
export const onlineLink = (b: Base) => `${location.origin}${location.pathname}#base=${b.online!.id}`
/** Whether the open base is saved, has changes since, or was never saved. */
export function stateOf(list: Base[], base: string, plan: Plan): 'new' | 'changed' | 'saved' {
  const b = list.find((o) => o.id === base)
  return !b ? 'new' : holds(b, plan) ? 'saved' : 'changed'
}
const why = (e: unknown) => (e instanceof OnlineError ? e.message : 'Something went wrong online. Try again later.')
const FULL = 'This browser won’t store it: it is full, or it blocks storage. Save the base to a file instead.'

interface State {
  list: Base[]
  note: Note | null
  /** True while the website is being asked something. */
  busy: boolean
  say(note: Note | null): void
  /** Keeps the open base in this browser. */
  save(): boolean
  /** Keeps it in this browser and on the website. */
  saveOnline(): Promise<boolean>
  open(id: string): Plan | null
  /** Opens something from a file, a link or a text, after keeping what is open now. */
  openText(source: string, fallback?: string, what?: string): Plan | null
  fresh(): void
  /** Works on the plan being compared with, after keeping the open one. */
  swap(): Plan | null
  rename(id: string, name: string): Promise<void>
  copy(id: string): void
  /** Deletes a saved base, or the open one. */
  remove(id: string): Promise<void>
  /** Follows a link to a base, and returns the plan it opened. */
  follow(hash: string): Promise<Plan | null>
}

export const useBases = create<State>((set, get) => {
  /** Always starts from what is stored now, so that another tab's bases are never written over. */
  const write = (next: (list: Base[]) => Base[]) => {
    try { const list = next(read()); localStorage.setItem(LIST, JSON.stringify(list)); set({ list }); return true } catch { return false }
  }
  const put = (b: Base) => write((l) => (l.some((o) => o.id === b.id) ? l.map((o) => (o.id === b.id ? b : o)) : [b, ...l]))
  const find = (id: string) => { try { set({ list: read() }) } catch { /* Not allowed to store anything. */ } return get().list.find((b) => b.id === id) }
  const free = (name: string) => { const used = new Set(get().list.map((b) => b.name)); let n = name, i = 1; while (used.has(n)) n = `${name.slice(0, NAME_MAX - 4)} ${++i}`; return n }

  /** Puts unsaved work in the list before something else takes its place. False when that isn't possible. */
  const stash = (): { ok: boolean; kept: string } => {
    const now = usePlan.getState(), known = find(now.base)
    if (!full(now) || (known && stateOf(get().list, now.base, now) === 'saved') || (!known && isExample(now))) return { ok: true, kept: '' }
    if (get().list.some((b) => holds(b, now))) return { ok: true, kept: '' }
    const name = free(`Unsaved ${now.name ? `“${now.name.slice(0, NAME_MAX - 30)}”` : 'base'}, ${dateOf(Date.now())}`)
    // A base that was never saved keeps its id, so that Undo comes back to this very entry.
    return put({ id: known ? newBase() : now.base, name, text: planLine({ ...now, name }), saved: Date.now() }) ? { ok: true, kept: ` What you had open is in the list as ${name}.` } : { ok: false, kept: '' }
  }
  const swapIn = (plan: Plan, id: string | undefined, message: string, bad = false) => {
    const s = stash()
    if (!s.ok) { set({ note: { bad: true, text: `Nothing was opened, because your unsaved changes can’t be kept. ${FULL}` } }); return null }
    usePlan.getState().open(plan, id)
    set({ note: { bad, text: message + s.kept } })
    return plan
  }

  let list: Base[] = []
  try { list = read() } catch { /* Not allowed to store anything. */ }
  if (typeof addEventListener === 'function') addEventListener('storage', (e) => { if (e.key === LIST || e.key === null) try { set({ list: read() }) } catch { /* As above. */ } })

  return {
    list, note: null, busy: false,
    say: (note) => set({ note }),
    save() {
      const now = usePlan.getState(), old = find(now.base)
      const name = now.name.trim() || old?.name || free('My base')
      if (name !== now.name) now.rename(name)
      const plan = usePlan.getState(), ok = put({ ...old, id: plan.base, name, text: planLine(plan), saved: Date.now() })
      set({ note: ok ? { text: `Saved ${name} in this browser.${old?.online ? ' The online copy only changes when you save online.' : ''}` } : { bad: true, text: FULL } })
      return ok
    },
    async saveOnline() {
      if (get().busy || !get().save()) return false
      const b = find(usePlan.getState().base)!, r = openPlan(b.text)
      if ('error' in r) { set({ note: { bad: true, text: r.error } }); return false }
      set({ busy: true, note: null })
      try {
        const body = planLine(r.plan)
        if (b.online) await updateOnline(b.online.id, b.online.key, body)
        else {
          const online = await createOnline(body)
          // The key exists nowhere else. Without it the online copy could never be deleted, so it doesn't stay.
          if (!write((l) => l.map((o) => (o.id === b.id ? { ...o, online } : o))) || !get().list.some((o) => o.online?.id === online.id)) { await deleteOnline(online.id, online.key).catch(() => {}); set({ note: { bad: true, text: FULL } }); return false }
        }
        set({ note: { text: `Saved ${b.name} online.` } })
        return true
      } catch (e) {
        const gone = e instanceof OnlineError && e.why === 'gone' && !!b.online
        if (gone) write((l) => l.map(({ online, ...o }) => (o.id === b.id || !online ? o : { ...o, online })))
        set({ note: { bad: true, text: gone ? 'The online copy no longer exists, so its old link doesn’t work. Save online again for a new link. Your base is safe in this browser.' : `Not saved online. ${why(e)} Your base is safe in this browser.` } })
        return false
      } finally { set({ busy: false }) }
    },
    open(id) {
      const b = find(id)
      if (!b) { set({ note: { bad: true, text: 'That base isn’t in this browser any more.' } }); return null }
      const r = openPlan(b.text)
      if ('error' in r) { set({ note: { bad: true, text: `${b.name} can’t be opened. ${r.error}` } }); return null }
      return swapIn({ ...r.plan, name: b.name }, id, `Opened ${b.name}.`)
    },
    openText(source, fallback = '', what = '') {
      const r = openPlan(source, fallback)
      if ('error' in r) { set({ note: { bad: true, text: `${r.error} Your base hasn’t changed.` } }); return null }
      const n = r.dropped, lost = n ? ` ${n} ${n === 1 ? 'part' : 'parts'} of it couldn’t be read and ${n === 1 ? 'was' : 'were'} left out.` : ''
      return swapIn(r.plan, undefined, `${what || `Opened ${r.plan.name || 'the base'}.`}${lost}`, !!n)
    },
    fresh() { swapIn(EMPTY, undefined, 'This is a new, empty base.') },
    swap() {
      const { other } = usePlan.getState(), s = stash()
      if (!other) return null
      if (!s.ok) { set({ note: { bad: true, text: `Your unsaved changes can’t be kept. ${FULL}` } }); return null }
      usePlan.getState().swap()
      set({ note: { text: `Now working on ${other.name || 'the other plan'}.${s.kept}` } })
      return other
    },
    async rename(id, typed) {
      const name = typed.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX), b = find(id)
      if (!name || !b || name === b.name) return
      const r = openPlan(b.text), line = 'plan' in r ? planLine({ ...r.plan, name }) : b.text
      if (!put({ ...b, name, text: line })) { set({ note: { bad: true, text: FULL } }); return }
      if (usePlan.getState().base === id) usePlan.getState().rename(name)
      set({ note: { text: `Renamed to ${name}.` } })
      // Only the name changes online. The copy here may hold changes that were never saved online.
      if (b.online) try {
        const got = await readOnline(b.online.id), there = openPlan(got.plan)
        if ('error' in there) throw new Error(there.error)
        await updateOnline(b.online.id, b.online.key, planLine({ ...there.plan, name }))
      } catch (e) { set({ note: { bad: true, text: `Renamed in this browser. The online copy still has the old name. ${why(e)}` } }) }
    },
    copy(id) {
      const b = find(id)
      if (!b) return
      const name = free(`${b.name.slice(0, NAME_MAX - 9)} copy`), r = openPlan(b.text)
      const ok = 'plan' in r && put({ id: newBase(), name, text: planLine({ ...r.plan, name }), saved: Date.now() })
      set({ note: ok ? { text: `Made ${name}.` } : { bad: true, text: FULL } })
    },
    async remove(id) {
      if (get().busy) return
      const b = find(id)
      if (b?.online) {
        set({ busy: true, note: null })
        try { await deleteOnline(b.online.id, b.online.key) } catch (e) {
          if (!(e instanceof OnlineError && e.why === 'gone')) { set({ note: { bad: true, text: `Nothing was deleted. ${why(e)}` } }); return }
        } finally { set({ busy: false }) }
      }
      const at = get().list.findIndex((o) => o.id === id)
      if (b && !write((l) => l.filter((o) => o.id !== id))) { set({ note: { bad: true, text: FULL } }); return }
      const now = usePlan.getState(), was = now.base === id ? { name: now.name, items: now.items, links: now.links, settings: now.settings, ships: now.ships } : null
      if (was) now.open(EMPTY)
      const undo = () => {
        if (b) { const { online: _, ...back } = b; if (!write((l) => (l.some((o) => o.id === id) ? l : [...l.slice(0, at), back, ...l.slice(at)]))) { set({ note: { bad: true, text: FULL } }); return } }
        const back = `${b?.name || was?.name || 'Your base'} is back.${b?.online ? ' Its online link stays deleted.' : ''}`
        if (was) swapIn(was, id, back); else set({ note: { text: back } })
      }
      const note: Note = { text: `Deleted ${b?.name || was?.name || 'this base'}.`, undo }
      set({ note })
      setTimeout(() => { if (get().note === note) set({ note: { text: note.text } }) }, UNDO_MS)
    },
    async follow(hash) {
      const [, kind, id] = /^#(my|base)=([\w-]{1,80})$/.exec(hash) ?? []
      if (!id) { if (/^#(my|base)=/.test(hash)) set({ note: { bad: true, text: 'That link isn’t complete. Copy it again.' } }); return null }
      const mine = kind === 'my' ? find(id) : (find(''), get().list.find((b) => b.online?.id === id))
      if (mine && usePlan.getState().base === mine.id) { set({ note: { text: `${mine.name} is already open.` } }); return usePlan.getState() }
      if (mine) return get().open(mine.id)
      if (kind === 'my') { set({ note: { bad: true, text: 'That base isn’t saved in this browser. This kind of link only works where the base was saved.' } }); return null }
      set({ busy: true })
      try {
        const got = await readOnline(id)
        const r = openPlan(got.plan, got.name)
        if ('plan' in r && same(planLine(r.plan)) === same(planLine(usePlan.getState()))) { set({ note: { text: 'This base is already open.' } }); return r.plan }
        return get().openText(got.plan, got.name, `Opened your own copy of ${got.name || 'a shared base'}. Save it to keep it.`)
      } catch (e) { set({ note: { bad: true, text: `That base can’t be opened. ${why(e)}` } }); return null } finally { set({ busy: false }) }
    },
  }
})
