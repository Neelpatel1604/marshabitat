// The way into a game: a name, a room or a game alone, then the seats and jobs until the host starts.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { Spot } from '../../plan/links'
import { Icon, type IconName } from '../../ui/Icons'
import { createRoom, joinRoom, leaveRoom, playAlone, roomLink, send, useGame } from '../net/room'
import { JOBS, MAX_PLAYERS, type GameState, type Job, type Player } from '../types'
import './lobby.css'

const JOB: Record<Job, { icon: IconName; name: string; text: string }> = {
  power: { icon: 'power', name: 'Power', text: 'Keep the lights on, also in a dust storm.' },
  supplies: { icon: 'supplies', name: 'Water and food', text: 'Keep water, air, food and fuel coming.' },
  builder: { icon: 'base', name: 'Building', text: 'Place the buildings and join them up.' },
  robots: { icon: 'robots', name: 'Robots', text: 'Send robots to work and fix what breaks.' },
}
const NAME = 'mars-game-name', CODE = /^[2-9A-HJKMNP-Z]{6}$/

export const savedName = () => { try { return localStorage.getItem(NAME) ?? '' } catch { return '' } }
const saveName = (n: string) => { try { localStorage.setItem(NAME, n) } catch { /* Private windows may refuse. The name still works for this game. */ } }
/** Takes a code, or a whole link with the code in it. */
export const codeIn = (text: string) => (/#play=([a-z0-9]+)/i.exec(text)?.[1] ?? text).replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 6)
/** A new room's address goes into the page's own, so that a reload finds the way back. Leaving takes it out again. */
const address = (code?: string) => history.replaceState(history.state, '', location.pathname + location.search + (code ? `#play=${code}` : ''))
const leave = () => { leaveRoom(); if (/^#play=/.test(location.hash)) address() }
/** Alone there is nobody to wait for, so the game starts at once. A game that was going on goes on. */
export const startAlone = (name: string, site: Spot) => { playAlone(name, site); if (useGame.getState().state?.phase === 'lobby') send({ type: 'start' }) }
/** The last code somebody typed, still there when joining didn't work. */
let typed = ''
const invited = () => { const h = typeof location === 'undefined' ? '' : location.hash; return h.startsWith('#play=') ? codeIn(h) : '' }

/** Why the host can't start yet, or null. Players who lost their connection don't hold up the rest. */
export function waitFor(players: Player[], host: string): string | null {
  const names = players.filter((p) => p.id !== host && p.online && !p.ready).map((p) => p.name)
  if (!names.length) return null
  return `Waiting for ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} to be ready.`
}

/** A dialog over the map. The browser keeps the focus inside. Without onEscape it stays open. view: what is on it, as the title gets the focus when that changes. */
export function Sheet({ label, view, onEscape, children }: { label: string; view: string; onEscape?: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal() }, [])
  useEffect(() => { const d = box.current; d?.scrollTo(0, 0); d?.querySelector('h2')?.focus({ preventScroll: true }) }, [view])
  const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); onEscape?.() }
  // The back gesture on a phone can close a dialog whatever the page says.
  const closed = () => { if (onEscape) onEscape(); else box.current?.showModal() }
  return <dialog ref={box} className="lobby" aria-label={label} onKeyDown={key} onCancel={(e) => { e.preventDefault(); onEscape?.() }} onClose={closed}>{children}</dialog>
}

function Home({ site, error, onClose }: { site: Spot; error: string; onClose: () => void }) {
  const [name, setName] = useState(savedName), [code, setCode] = useState(() => invited() || typed), [guest, setGuest] = useState(() => CODE.test(invited())), [note, setNote] = useState<{ on: 'name' | 'code'; text: string } | null>(null)
  const nameBox = useRef<HTMLInputElement>(null), codeBox = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const read = () => { const c = invited(); if (c) { setCode(c); setGuest(CODE.test(c)) } }
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])
  const go = (what: (n: string) => unknown) => {
    const n = name.trim()
    if (!n) { setNote({ on: 'name', text: 'Type your name first.' }); nameBox.current?.focus(); return }
    saveName(n); setNote(null)
    // What went wrong comes back in the store's error.
    Promise.resolve(n).then(what).catch(() => {})
  }
  const make = () => go((n) => createRoom(n, site))
  const enter = () => {
    if (!CODE.test(code)) { setNote({ on: 'code', text: code.length < 6 ? 'A code has 6 letters and digits.' : 'That code can’t be right. Codes never use 0, O, 1, I or L.' }); codeBox.current?.focus(); return }
    typed = code
    go((n) => joinRoom(code, n))
  }
  const on = (f: () => void) => (e: FormEvent) => { e.preventDefault(); f() }
  const text = note?.text ?? error
  return (
    <>
      <div className="lobby-top"><h2 tabIndex={-1}>{guest ? 'You’re invited to Mars' : 'Build a base together'}</h2><button className="x" onClick={onClose} aria-label="Close the game"><Icon name="close" /></button></div>
      <ul className="lobby-what">
        <li>Up to four friends build one Mars base, live.</li>
        <li>Robots land first. Get power, water and food going.</li>
        <li>Then four people land. Keep them all alive to win.</li>
      </ul>
      {text && <p className="lobby-bad" id="lobby-note" role="alert">{text}</p>}
      <form onSubmit={on(guest ? enter : make)}>
        <label className="lobby-field">Your name<input ref={nameBox} value={name} maxLength={20} autoComplete="nickname" enterKeyHint="go" aria-invalid={note?.on === 'name'} aria-describedby={note?.on === 'name' ? 'lobby-note' : undefined} onChange={(e) => setName(e.target.value)} /></label>
        <button className="lobby-main">{guest ? `Join room ${code}` : 'Make a room'}</button>
      </form>
      {!guest && <form className="lobby-join" onSubmit={on(enter)}>
        <label className="lobby-field">Have a code?<input ref={codeBox} value={code} placeholder="6 letters and digits" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" aria-invalid={note?.on === 'code'} aria-describedby={note?.on === 'code' ? 'lobby-note' : undefined} onChange={(e) => setCode(codeIn(e.target.value))} /></label>
        <button>Join</button>
      </form>}
      <div className="lobby-row">
        {guest && <button onClick={() => { setGuest(false); setNote(null) }}>Other room</button>}
        <button onClick={() => go((n) => startAlone(n, site))}>Play alone</button>
      </div>
    </>
  )
}

function Invite({ code }: { code: string }) {
  const [said, setSaid] = useState(''), box = useRef<HTMLInputElement>(null), link = roomLink(code)
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(''), 4000); return () => clearTimeout(t) }, [said])
  // Copying is refused on some pages, so the link is then selected to copy by hand.
  const copy = async () => { try { await navigator.clipboard.writeText(link); setSaid('Link copied.') } catch { box.current?.focus(); box.current?.select(); setSaid('Copy the selected link.') } }
  const share = async () => { try { await navigator.share({ title: 'Mars base game', text: `Build a Mars base with me. Room ${code}`, url: link }) } catch (e) { if ((e as Error).name !== 'AbortError') copy() } }
  const phone = typeof navigator !== 'undefined' && 'share' in navigator && matchMedia('(pointer: coarse)').matches
  return (
    <section className="lobby-invite" aria-label="Invite friends">
      <p>Room code <strong aria-label={[...code].join(' ')}>{code}</strong></p>
      <label className="lobby-field">Link for your friends<input ref={box} readOnly value={link} onFocus={(e) => e.target.select()} /></label>
      <button onClick={copy}>Copy</button>
      {phone && <button onClick={share}>Share</button>}
      <p className="lobby-soft" role="status">{said}</p>
    </section>
  )
}

function Room({ s, you, alone, cut, error }: { s: GameState; you: string | null; alone: boolean; cut: boolean; error: string }) {
  const me = s.players.find((p) => p.id === you), boss = s.players.find((p) => p.id === s.host), host = !!me && me.id === s.host, wait = waitFor(s.players, s.host)
  const seats = Array.from({ length: MAX_PLAYERS }, (_, n) => s.players.find((p) => p.seat === n))
  const why = cut ? 'Waiting for the connection.' : host ? wait ?? (alone ? 'Ready when you are.' : s.players.length > 1 ? 'Everybody is ready.' : 'Start alone, or wait for friends to join.')
    : boss && !boss.online ? `${boss.name} made this room and lost the connection. Wait a moment, or leave and make a new room.` : me?.ready ? wait ?? `Waiting for ${boss?.name ?? 'the host'} to start.` : 'Press Ready when you’ve chosen a job.'
  useEffect(() => { if (!alone && location.hash !== `#play=${s.code}`) address(s.code) }, [alone, s.code])
  return (
    <>
      <div className="lobby-top"><h2 tabIndex={-1}>{alone ? 'Play alone' : 'Your room'}</h2></div>
      {cut ? <p className="lobby-bad" role="alert">The connection was lost. Trying to get back in…</p> : error && <p className="lobby-bad" role="alert">{error}</p>}
      {!alone && <Invite code={s.code} />}
      <h3>Players</h3>
      <ul className="lobby-seats">
        {seats.map((p, n) => (
          <li key={n} data-seat={n} className={p ? '' : 'free'}>
            <i aria-hidden="true">{p ? [...p.name][0]?.toUpperCase() : ''}</i>
            {p ? <span><b>{p.name}{p.id === you && ' (you)'}</b><small>{p.job ? JOB[p.job].name : 'No job yet'}</small></span> : <span>Free seat</span>}
            {p && <em className={p.online && (p.ready || p.id === s.host) ? 'ok' : ''}>{!p.online ? 'Offline' : p.id === s.host ? 'Host' : p.ready ? 'Ready' : 'Not ready'}</em>}
          </li>
        ))}
      </ul>
      <h3 id="lobby-jobs">Choose a job</h3>
      <p className="lobby-soft">It’s only a guide. Everybody can do everything.</p>
      <div className="lobby-jobs" role="group" aria-labelledby="lobby-jobs">
        {JOBS.map((j) => {
          const mine = me?.job === j, who = s.players.filter((p) => p.job === j && p.id !== you).map((p) => p.name)
          return <button key={j} aria-pressed={mine} disabled={cut || !me} onClick={() => send({ type: 'job', job: mine ? null : j })}><Icon name={JOB[j].icon} /><span><b>{JOB[j].name}</b><small>{JOB[j].text}</small>{!!who.length && <small>Also {who.join(', ')}</small>}</span></button>
        })}
      </div>
      <div className="lobby-go">
        <p id="lobby-why" role="status">{why}</p>
        <div className="lobby-row">
          <button onClick={leave}>Leave room</button>
          {host ? <button className="lobby-main" disabled={cut || !!wait} aria-describedby="lobby-why" onClick={() => send({ type: 'start' })}>Start</button>
            : <button className="lobby-main" aria-pressed={!!me?.ready} disabled={cut || !me} onClick={() => send({ type: 'ready', ready: !me?.ready })}>{me?.ready ? 'Not ready after all' : 'Ready'}</button>}
        </div>
      </div>
    </>
  )
}

/** onClose leaves the game, so inside a room only the Leave button does anything. */
export function Lobby({ site, onClose }: { site: Spot; onClose: () => void }) {
  const { state, you, alone, status, error } = useGame()
  const view = state ? 'room' : status === 'joining' ? 'busy' : 'home'
  return (
    <Sheet label="Mars base game" view={view} onEscape={view === 'home' ? onClose : undefined}>
      {state ? <Room s={state} you={you} alone={alone} cut={status === 'lost'} error={error ?? ''} />
        : view === 'busy' ? <><div className="lobby-top"><h2 tabIndex={-1}>Joining…</h2></div><p role="status">This can take a few seconds.</p><div className="lobby-row"><button onClick={leave}>Cancel</button></div></>
        : <Home site={site} error={error ?? ''} onClose={onClose} />}
    </Sheet>
  )
}
