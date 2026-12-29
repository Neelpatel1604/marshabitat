// The end of a game: how it went, a few numbers, and another go with the same friends.
import { useState } from 'react'
import { Icon } from '../../ui/Icons'
import { joinRoom, send, useGame } from '../net/room'
import { CREW, type GameItem, type GameState } from '../types'
import { savedName, Sheet, startAlone } from './Lobby'
import './lobby.css'

/** These come ready-made on a ship, so nobody built them. */
const ARRIVED: GameItem['kind'][] = ['starship', 'robot', 'digger', 'truck', 'rover']
const NEXT = /^Let’s play again in room ([2-9A-HJKMNP-Z]{6})\.$/

export function facts(s: GameState): { name: string; value: string }[] {
  return [
    { name: 'Days on Mars', value: Math.floor(s.day).toLocaleString('en') },
    { name: 'People alive', value: `${s.crew.there} of ${CREW}` },
    { name: 'Things built', value: String(s.items.filter((p) => p.built >= 1 && !ARRIVED.includes(p.kind)).length) },
    { name: 'Ships landed', value: String(s.ships.filter((p) => p.landed).length) },
  ]
}
/** The newest lines of each player. The log is short and also holds what people said, so these are not totals. */
export const deeds = (s: GameState) => [...s.players].sort((a, b) => a.seat - b.seat).map((player) => ({ player, lines: s.log.filter((l) => l.by === player.id && !NEXT.test(l.text)).slice(-3).reverse() }))
/** The newest room that somebody else made to play again. */
export function nextRoom(s: GameState, you: string | null) {
  const line = s.log.findLast((l) => l.by && l.by !== you && NEXT.test(l.text))
  return line ? { code: NEXT.exec(line.text)![1], who: s.players.find((p) => p.id === line.by)?.name ?? 'A friend' } : null
}

export function Ending({ onClose }: { onClose: () => void }) {
  const { state: s, you, alone } = useGame(), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  if (!s) return null
  const won = s.phase === 'won', next = nextRoom(s, you), name = s.players.find((p) => p.id === you)?.name ?? savedName(), friends = !alone && s.players.length > 1
  const again = async () => {
    if (alone) { startAlone(name, s.site); return }
    if (next) { joinRoom(next.code, name); return }
    setBusy(true); setNote('')
    // createRoom leaves this room first. Here the friends have to hear the new code before that.
    try {
      const r = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site: s.site }), signal: AbortSignal.timeout(15_000) })
      const { code } = (await r.json()) as { code?: string }
      if (!r.ok || !code) throw new Error('no room')
      send({ type: 'chat', text: `Let’s play again in room ${code}.` })
      joinRoom(code, name)
    } catch { setBusy(false); setNote('Couldn’t make a new room. Check your internet, wait a minute, then try again.') }
  }
  return (
    <Sheet label={won ? 'You won' : 'Game over'} view="ending" onEscape={onClose}>
      <div className="lobby-top"><h2 tabIndex={-1}>{won ? 'You won!' : 'Game over'}</h2><button className="x" onClick={onClose} aria-label="Close and look at the base"><Icon name="close" /></button></div>
      <p className="ending-why">{s.ending ?? (won ? 'Everybody is alive and the base works.' : 'The base didn’t make it this time.')}</p>
      <dl className="ending-facts">{facts(s).map((f) => <div key={f.name}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}</dl>
      <h3>{alone ? 'Your last moves' : 'Everyone’s last moves and messages'}</h3>
      <ul className="ending-who">
        {deeds(s).map(({ player: p, lines }) => (
          <li key={p.id} data-seat={p.seat}>
            <i aria-hidden="true">{[...p.name][0]?.toUpperCase()}</i>
            <div><b>{p.name}{p.id === you && !alone && ' (you)'}</b><ul>{lines.length ? lines.map((l) => <li key={l.id}>Day {Math.floor(l.day)}: {l.text}</li>) : <li>Nothing lately.</li>}</ul></div>
          </li>
        ))}
      </ul>
      <div className="lobby-go">
        <p role="status">{note || (next ? `${next.who} made a new room.` : friends ? 'Play again makes a new room, and your friends here can join it.' : '')}</p>
        <div className="lobby-row">
          <button onClick={onClose}>Close</button>
          <button className="lobby-main" disabled={busy} onClick={again}>{busy ? 'Making a room…' : next && !alone ? 'Join the new room' : 'Play again'}</button>
        </div>
      </div>
    </Sheet>
  )
}
