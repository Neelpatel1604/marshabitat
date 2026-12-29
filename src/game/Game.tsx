// The page of the game: the map with the shared base on it, and the game's own screens over it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { maxTilt, OrbitView } from '../mars/camera'
import { openSources, type Sources } from '../mars/sources'
import { PLACES } from '../places'
import { CATALOG } from '../plan/catalog'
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
import { useSounds } from './ui/sound'
import './game.css'

/** The first base stands on the sharpest ground. */
const HOME = PLACES[0].view
const site = { lon: HOME.lon, lat: HOME.lat }
const nothing = () => {}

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
  const [panel, setPanel] = useState<'cargo' | 'robots' | null>(null), [seen, setSeen] = useState(false), [noModels, setNoModels] = useState(false)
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
  useEffect(() => { setSeen(false); setPanel(null) }, [code, phase])
  const fly = useCallback((to: Spot, range = 260) => orbit.flyTo({ ...orbit.view, lon: to.lon, lat: to.lat, range, tilt: 62 }, 1800), [orbit])
  const lon = at?.lon, lat = at?.lat
  useEffect(() => { if (lon !== undefined && lat !== undefined) orbit.flyTo({ ...orbit.view, lon, lat, range: 1500, tilt: 55 }, 2500) }, [orbit, lon, lat, code])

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
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t) }, [sure])
  const leave = () => { leaveRoom(); close() }
  const drawing = tool && 'draw' in tool ? tool : null, playing = phase === 'playing', over = phase === 'won' || phase === 'lost'
  const tilted = read ? Math.min(read.tilt, maxTilt(read.range)) > 20 : false
  /** Friends see where this player points. */
  const show = () => { if (read) point({ lon: read.lon, lat: read.lat }) }

  return (
    <main className={`game ${phase}`}>
      <div className="stage">
        {map}
        {!read?.ready && <div className="notice" role="status">{error ? <>The Mars map couldn’t load. Check your connection, then <button onClick={() => location.reload()}>reload</button></> : 'Loading Mars…'}</div>}
        {noModels && <div className="notice" role="alert">The 3D objects couldn’t load. Reload the page to try again.</div>}
        {(playing || over) && <nav className="tools" aria-label="View">
          <div><button onClick={() => orbit.zoomBy(0.45)} aria-label="Zoom in"><b>+</b></button><button onClick={() => orbit.zoomBy(2.2)} aria-label="Zoom out"><b>−</b></button></div>
          <div>
            <button onClick={() => orbit.flyTo({ ...orbit.view, tilt: tilted ? 0 : 62 }, 700)} aria-label={tilted ? 'Look straight down' : 'Tilt the view'}><b>{tilted ? '2D' : '3D'}</b></button>
            <button onClick={() => at && fly(at, 1500)} aria-label="Back to the base"><small>Base</small></button>
            <button onClick={show} aria-label="Show friends where you are looking"><small>Point</small></button>
            <button onClick={() => (sure ? leave() : setSure(true))} aria-label={sure ? 'Tap again to leave the game for good' : 'Leave the game'}><small>{sure ? 'Sure?' : 'Leave'}</small></button>
          </div>
        </nav>}
        {playing && !panel && <Hud onPick={pickKind} onFly={(s) => fly(s)} onOpen={setPanel} />}
        {playing && !panel && !tool && !sending && <div className="joins" role="group" aria-label="Connect">{LINK_KINDS.map((k) => <button key={k} onClick={() => drawKind(k)}>{LINKS[k].name}</button>)}</div>}
        {playing && (tool || sending) && <div className="hold" role="status">
          <p>{sending ? 'Tap the ground where it should go.' : drawing ? (drawing.from || drawing.pts.length ? 'Tap the next building, or the ground for a bend.' : `${LINKS[drawing.draw].name}: tap where it starts.`) : tool && 'place' in tool ? `Tap the ground to place the ${CATALOG[tool.place].name.toLowerCase()}.` : 'Tap where it should go.'}</p>
          {note && <p className="bad" role="alert">{note}</p>}
          {drawing && (drawing.from || drawing.pts.length > 0) && <button onClick={undo}>Undo</button>}
          {drawing?.draw === 'road' && drawing.pts.length + Number(!!drawing.from) > 1 && <button onClick={finish}>End here</button>}
          <button onClick={() => { useSending.setState({ unit: null }); pick(null) }}>Cancel</button>
        </div>}
        {playing && panel === 'cargo' && <Cargo onClose={() => setPanel(null)} />}
        {playing && panel === 'robots' && <Robots onClose={() => setPanel(null)} onFly={(s: Spot) => { setPanel(null); fly(s) }} />}
        {playing && !panel && <Guide />}
        {!playing && !over && <Lobby site={site} onClose={leave} />}
        {over && !seen && <Ending onClose={() => setSeen(true)} />}
      </div>
    </main>
  )
}
