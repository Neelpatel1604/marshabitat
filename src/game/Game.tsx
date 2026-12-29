// The page of the game: the map with the shared base on it, and the game's own screens over it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { maxTilt, OrbitView } from '../mars/camera'
import { openSources, type Sources } from '../mars/sources'
import { PLACES } from '../places'
import { CATALOG, type Kind } from '../plan/catalog'
import { check, type Warning } from '../plan/checks'
import { LINK_KINDS, LINKS, type Spot } from '../plan/links'
import { checkLink } from '../plan/route'
import { usePlan } from '../plan/store'
import { siteOf, useGround, useRoads } from '../plan/useGround'
import type { Frame } from '../ui/Markers'
import { MarsView, type Live, type Now, type Reading } from '../ui/MarsView'
import { bridge, drawKind, pickKind } from './bridge'
import { leaveRoom, point, send, useGame } from './net/room'
import { useMode } from './mode'
import { GameView } from './view/GameView'
import { Cargo } from './ui/Cargo'
import { Ending } from './ui/Ending'
import { Guide } from './ui/Guide'
import { Hud } from './ui/Hud'
import { Lobby } from './ui/Lobby'
import { Robots, useSending } from './ui/Robots'
import { muted, setMuted, useSounds } from './ui/sound'
import './game.css'

/** The first base stands on the sharpest ground. */
const HOME = PLACES[0].view
const site = { lon: HOME.lon, lat: HOME.lat }
const nothing = () => {}
/** Said before placing, so that nobody has to be refused first. The distances come from plan/checks. */
const FAR: Partial<Record<Kind, string>> = { reactor: 'Keep it 1 km from where people live.', pad: 'Keep it 1 km from every building, as landings blast the ground.' }

/** The moving parts of the game, for the map. */
function liveMap(): Live {
  const view = new GameView()
  const live: Live = {
    group: view.group, onChange: nothing,
    things: (now) => { const { state } = useGame.getState(); return state && view.pose(state, now) },
    draw(planet, eye, now, chosen, light) {
      const { state, you, points } = useGame.getState()
      if (!state) return
      view.selected = chosen; view.you = you; view.light = light
      view.update(planet, eye, state, points, now)
    },
    dispose() { off(); view.dispose() },
  }
  view.onChange = () => live.onChange()
  const off = useGame.subscribe(() => live.onChange())
  return live
}

export function Game() {
  const orbit = useMemo(() => { const o = new OrbitView(); o.view = { ...HOME, range: 2600, tilt: 58, heading: 0 }; return o }, [])
  const [src, setSrc] = useState<Sources | null>(null), [error, setError] = useState(''), [read, setRead] = useState<Reading | null>(null)
  const [panel, setPanel] = useState<'cargo' | 'robots' | null>(null), [opening, setOpening] = useState<(() => void) | null>(null), [seen, setSeen] = useState(false), [noModels, setNoModels] = useState(false)
  const phase = useGame((g) => g.state?.phase ?? 'lobby'), at = useGame((g) => g.state?.site), code = useGame((g) => g.state?.code)
  const sending = useSending((s) => s.unit), { items, links, tool, note, pick, undo, finish } = usePlan(), close = useMode((m) => m.close)
  const ground = useGround(src, items), steep = useRoads(src, links, items), frame = useRef<((f: Frame) => void) | null>(null)
  const live = useMemo(liveMap, [])
  useSounds()

  useEffect(() => { openSources().then(setSrc, (e: Error) => setError(e.message)) }, [])
  useEffect(() => bridge(async (kind, spot) => {
    const s = src && (await siteOf(src).under({ kind, ...spot }))
    return s ? s.slope : undefined
  }), [src])
  // Opening a panel puts down what was in the hand.
  useEffect(() => { if (panel) usePlan.getState().pick(null) }, [panel])
  useEffect(() => { setSeen(false); setPanel(null) }, [code, phase])
  const fly = useCallback((to: Spot, range = 260) => orbit.flyTo({ ...orbit.view, lon: to.lon, lat: to.lat, range, tilt: 62 }, 1800), [orbit])
  const lon = at?.lon, lat = at?.lat
  useEffect(() => {
    if (lon === undefined || lat === undefined) return
    const base = () => orbit.flyTo({ ...orbit.view, lon, lat, range: 480, tilt: 55, heading: 0 }, 3500)
    const s = useGame.getState().state, ship = s?.phase === 'playing' && s.day < 10 ? s.items.find((p) => p.kind === 'starship') : null
    if (!ship) { base(); return }
    // A new game opens with the first Starship coming down. Then the view moves to where the base goes, unless the player already looks around.
    orbit.flyTo({ ...orbit.view, lon: ship.lon, lat: ship.lat, range: 420, tilt: 74, heading: 250 }, 0)
    const end = (go: boolean) => { clearTimeout(then); setOpening(null); orbit.onUser = was; if (go) base() }
    const then = setTimeout(() => end(true), 9000), was = orbit.onUser
    orbit.onUser = () => { end(false); was() }
    // The panels stay away while it lands.
    setOpening(() => () => end(true))
    return () => { clearTimeout(then); setOpening(null); orbit.onUser = was }
  }, [orbit, lon, lat, code, phase])

  // A unit that waits for a place takes the next tap on the ground.
  useEffect(() => {
    if (!sending) return
    const before = usePlan.getState().tapGround
    usePlan.setState({ tool: null, selected: null, tapGround: (to) => { send({ type: 'send', unit: sending, to: { lon: to.lon, lat: to.lat } }); useSending.setState({ unit: null }) } })
    return () => usePlan.setState({ tapGround: before })
  }, [sending])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (useSending.getState().unit) useSending.setState({ unit: null }); else if (usePlan.getState().tool) usePlan.getState().pick(null); else if (panel) setPanel(null); else usePlan.getState().select(null)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [panel])

  const warnings = useMemo(() => new Map<string, Warning[]>([
    ...items.map((p) => [p.id, check(p, items, ground)] as [string, Warning[]]), ...links.map((l) => [l.id, checkLink(l, items, steep(l))] as [string, Warning[]]),
  ]), [items, links, ground, steep])
  const now = useMemo((): Now => ({ later: new Map(), links, building: new Set() }), [links])
  const onRead = useCallback((r: Reading) => setRead(r), []), onModelError = useCallback(() => setNoModels(true), [])
  const map = useMemo(() => src && (
    <MarsView src={src} orbit={orbit} onRead={onRead} ground={ground} warnings={warnings} onModelError={onModelError} steep={steep} now={now} light={null} ice={null} onStop={nothing} onFrame={frame} game={live} />
  ), [src, orbit, onRead, ground, warnings, onModelError, steep, now, live])
  /** Leaving gives up the seat, so it takes a second tap. */
  const [sure, setSure] = useState(false), [quiet, setQuiet] = useState(muted)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t) }, [sure])
  const choose = (kind: Kind) => {
    pickKind(kind)
    // Far enough out to see where 1 km ends, also on a tall screen, where the panels at the top take more room.
    const range = innerWidth < innerHeight ? 6500 : 4000
    if (FAR[kind] && at && orbit.view.range < range) orbit.flyTo({ ...orbit.view, lon: at.lon, lat: at.lat, range, tilt: 15 }, 1400)
  }
  const leave = () => { leaveRoom(); close() }
  const drawing = tool && 'draw' in tool ? tool : null, playing = phase === 'playing' && !opening, over = phase === 'won' || phase === 'lost'
  const tilted = read ? Math.min(read.tilt, maxTilt(read.range)) > 20 : false
  /** Friends see where this player points. */
  const unpoint = useRef(0)
  const show = () => { if (!read) return; point({ lon: read.lon, lat: read.lat }); clearTimeout(unpoint.current); unpoint.current = window.setTimeout(() => point(null), 8000) }

  return (
    <main className={tool || sending ? 'game holding' : 'game'} data-phase={phase}>
      <div className="stage">
        {map}
        {!read?.ready && <div className="notice" role="status">{error ? <>The Mars map couldn’t load. Check your connection, then <button onClick={() => location.reload()}>reload</button></> : 'Loading Mars…'}</div>}
        {noModels && <div className="notice" role="alert">The 3D objects couldn’t load. Reload the page to try again.</div>}
        {(playing || over) && <nav className="tools" aria-label="View">
          <div><button onClick={() => orbit.zoomBy(0.45)} aria-label="Zoom in"><b>+</b></button><button onClick={() => orbit.zoomBy(2.2)} aria-label="Zoom out"><b>−</b></button></div>
          <div>
            <button onClick={() => orbit.flyTo({ ...orbit.view, tilt: tilted ? 0 : 62 }, 700)} aria-label={tilted ? 'Look straight down' : 'Tilt the view'}><b>{tilted ? '2D' : '3D'}</b></button>
            <button onClick={() => at && fly(at, 480)} aria-label="Back to the base"><small>Base</small></button>
            <button onClick={show} aria-label="Show friends where you are looking"><small>Point</small></button>
            <button onClick={() => { setMuted(!quiet); setQuiet(!quiet) }} aria-pressed={!quiet} aria-label="Sound"><small>{quiet ? 'Sound off' : 'Sound'}</small></button>
            <button onClick={() => (sure ? leave() : setSure(true))} aria-label={sure ? 'Tap again to leave the game for good' : 'Leave the game'}><small>{sure ? 'Sure?' : 'Leave'}</small></button>
          </div>
        </nav>}
        {opening && <div className="hold" role="status"><p>The first Starship is landing with your robots and cargo.</p><button onClick={opening}>Skip</button></div>}
        {playing && !panel && <Hud onPick={choose} onFly={(s) => fly(s)} onOpen={setPanel} />}
        {playing && !panel && !tool && !sending && <div className="joins" role="group" aria-label="Connect"><b>Connect</b>{LINK_KINDS.map((k) => <button key={k} onClick={() => drawKind(k)}>{LINKS[k].name}</button>)}</div>}
        {playing && (tool || sending) && <div className="hold" role="status">
          <p>{sending ? 'Tap the ground where it should go.' : drawing ? (drawing.from || drawing.pts.length ? 'Tap the next building, or the ground for a bend.' : `${LINKS[drawing.draw].name}: tap where it starts.`) : tool && 'place' in tool ? `Tap the ground to place the ${CATALOG[tool.place].name.toLowerCase()}. ${FAR[tool.place] ?? ''}` : 'Tap where it should go.'}</p>
          {note && <p className="bad" role="alert">{note}</p>}
          {drawing && (drawing.from || drawing.pts.length > 0) && <button onClick={undo}>Undo</button>}
          {drawing?.draw === 'road' && drawing.pts.length + Number(!!drawing.from) > 1 && <button onClick={finish}>End here</button>}
          <button onClick={() => { useSending.setState({ unit: null }); pick(null) }}>Cancel</button>
        </div>}
        {playing && panel === 'cargo' && <Cargo onClose={() => setPanel(null)} />}
        {playing && panel === 'robots' && <Robots onClose={() => setPanel(null)} onFly={(s: Spot) => { setPanel(null); fly(s) }} />}
        {playing && !panel && <Guide />}
        {phase === 'lobby' && <Lobby site={site} onClose={leave} />}
        {over && !seen && <Ending onClose={() => setSeen(true)} />}
      </div>
    </main>
  )
}
