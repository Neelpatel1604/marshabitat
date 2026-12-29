// The browser's side of a game. See client.ts for how it works.
import * as engine from '../engine'
import { makeClient, type Socket } from './client'
import { linkTo } from './link'

export const { useGame, createRoom, joinRoom, playAlone, send, point, leaveRoom } = makeClient({
  engine,
  open: (path) => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`) as Socket,
  fetch: (path, init) => fetch(path, init),
  now: () => performance.now(),
  random: Math.random,
  // randomUUID is missing on a plain http address, such as a phone testing over wifi.
  secret: () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''),
  // Looked up each time, as even naming localStorage can throw in a private window.
  store: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) },
  hidden: () => document.hidden,
  watch(f) {
    document.addEventListener('visibilitychange', f); addEventListener('pagehide', f); addEventListener('online', f)
    return () => { document.removeEventListener('visibilitychange', f); removeEventListener('pagehide', f); removeEventListener('online', f) }
  },
})
if (typeof window !== 'undefined') (window as unknown as { marsGame: object }).marsGame = useGame // For tests, like window.mars.
export const roomLink = (code: string) => linkTo(location, code)
export { roomFrom } from './link'
