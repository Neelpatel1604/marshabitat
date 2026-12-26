import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { GLOBE, maxTilt, OrbitView } from '../mars/camera'
import { loadIce, type IceMap } from '../mars/ice'
import type { Light } from '../mars/light'
import { openSources, type Sources } from '../mars/sources'
import { placeAt, PLACES, type Place } from '../places'
import { CATALOG, GROUPS, type Kind, type Placed } from '../plan/catalog'
import { check, type Warning } from '../plan/checks'
import { apart, type Mission } from '../missions/missions'
import { useMissions } from '../missions/store'
import { usePlan, type Plan } from '../plan/store'
import { LINKS, unconnected, type Link, type LinkKind } from '../plan/links'
import { linkWindow, stages, windowOf, WINDOWS } from '../plan/growth'
import { START } from '../plan/settings'
import { checkLink, course } from '../plan/route'
import { safety } from '../plan/safety'
import { supplyOf } from '../plan/summary'
import { useGround, useRoads } from '../plan/useGround'
import { BuildPicker } from './BuildPicker'
import { GrowthPanel } from './GrowthPanel'
import { IcePanel } from './IcePanel'
import { LightPanel } from './LightPanel'
import { MarsView, PLACE_RANGE, type Now, type Reading } from './MarsView'
import { MissionsPanel } from './MissionsPanel'
import { PlanPanel } from './PlanPanel'
import { PlansPanel } from './PlansPanel'
import { SafetyPanel } from './SafetyPanel'
import { SupplyPanel } from './SupplyPanel'

const num = (v: number, d = 0) => v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d })
const distance = (m: number) => (m >= 10000 ? `${num(m / 1000)} km` : m >= 1000 ? `${num(m / 1000, 1)} km` : `${num(m)} m`)

/** Says how good the ground data is, so blurry areas are not mistaken for real detail. */
function quality(r: Reading, src: Sources) {
  const [w, s, e, n] = src.siteBox
  if (r.level >= 9 && r.level < 14 && r.lon > w && r.lon < e && r.lat > s && r.lat < n) return 'Medium detail: zoom in here for the best detail'
  if (src.zones.some(({ box: b }) => r.lon > b[0] && r.lon < b[2] && r.lat > b[1] && r.lat < b[3]) ) return r.level >= 7 ? `Mission site: sharp photo from orbit, a height every ${r.level >= 16 ? '2.5 m' : r.level >= 15 ? '5 m' : r.level >= 14 ? '10 m' : r.level >= 13 ? '20 m' : '40 m or more'}` : 'Mission site: sharp photo from orbit, but only a height every 1.9 km'
  if (r.level >= 14) return `Best detail: a height every ${src.streaming ? '1 m' : '2.5 m'}, photo dots ${src.streaming ? '25 cm' : '64 cm'} wide`
  if (r.level >= 7) return `Medium detail: a height every 22 m, photo dots 5 m wide`
  return 'Low detail: a height every 1.9 km. Zoom in at Erebus Montes for more'
}

const mid = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]
/** Where most of a plan stands. */
const middle = (items: Placed[]) => (items.length ? { lon: mid(items.map((p) => p.lon)), lat: mid(items.map((p) => p.lat)) } : null)
const isLine = (k: Kind | LinkKind): k is LinkKind => k in LINKS

export function App() {
  const orbit = useMemo(() => new OrbitView(), [])
  const [src, setSrc] = useState<Sources | null>(null)
  const [error, setError] = useState('')
  const [read, setRead] = useState<Reading | null>(null)
  /** Where a tapped button is flying to, until the view gets there. */
  const [target, setTarget] = useState<Place | 'planet' | null>(null)
  const [about, setAbout] = useState(false)
  const [touched, setTouched] = useState(false)
  /** Which group of objects is open for picking. */
  const [group, setGroup] = useState<string | null>(null)
  const [noModels, setNoModels] = useState(false)
  /** Which depth of buried ice is coloured in, or null for none. */
  const [ice, setIce] = useState<number | null>(null)
  const [iceMap, setIceMap] = useState<IceMap | null>(null)
  const [noIce, setNoIce] = useState(false)
  /** A chosen time of day, or null for the usual light. */
  const [light, setLight] = useState<Light | null>(null)
  const { items, links, settings, ships, view, tool, past, future, pick, select, undo, redo, remove, selected } = usePlan()
  const ground = useGround(src, items)
  const steep = useRoads(src, links, items)
  const steps = useMemo(() => stages(items, links, ships, { ...START, ...settings }, view ?? 0), [items, links, ships, settings, view])
  // The safety check is the slowest sum, so it may follow a moving slider a little late.
  const plan = useDeferredValue(useMemo(() => ({ items, links, ships, settings }), [items, links, ships, settings]))
  const safe = useMemo(() => {
    const s = { ...START, ...plan.settings }
    return safety(plan.items, plan.links, plan.ships, s, stages(plan.items, plan.links, plan.ships, s))
  }, [plan])
  /** What has landed and what works in the year being looked at. */
  const now = useMemo((): Now => {
    if (view === null) return { later: new Map(), links, building: new Set() }
    return {
      later: new Map(items.filter((p) => windowOf(p, ships) > view).map((p) => [p.id, WINDOWS[windowOf(p, ships)].year])),
      links: links.filter((l) => linkWindow(l, items, ships) <= view), building: new Set(steps[view].late.map((l) => l.id)),
    }
  }, [items, links, ships, steps, view])
  // Spacing counts everything planned, so that nothing gets built where something comes later.
  // It is slow to measure, so it is kept apart from what changes with the year or a slider.
  const spacing = useMemo(() => new Map<string, Warning[]>([
    ...items.map((p) => [p.id, check(p, items, ground)] as [string, Warning[]]),
    ...links.map((l) => [l.id, checkLink(l, items, steep(l))] as [string, Warning[]]),
  ]), [items, links, ground, steep])
  const warnings = useMemo(() => {
    const todo = unconnected(items.filter((p) => !now.later.has(p.id)), now.links)
    return new Map([...spacing].map(([id, w]) => [id, [...w, ...(todo.get(id) ?? [])]]))
  }, [items, now, spacing])
  const { supply, waiting, short } = useMemo(() => supplyOf({ items, links, ships, settings }, steps, view), [items, links, ships, settings, steps, view])
  const [side, setSide] = useState<'supply' | 'growth' | 'safety' | 'plans' | null>(null)
  const missions = useMissions()
  const onModelError = useCallback(() => setNoModels(true), [])

  useEffect(() => { openSources().then(setSrc, (e: Error) => setError(e.message)) }, [])
  useEffect(() => { orbit.onUser = () => { setTouched(true); setTarget(null); setGroup(null) } }, [orbit])
  const onRead = useCallback((r: Reading) => setRead(r), [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if (e.key === 'Escape' && !about) { if (group) setGroup(null); else if (tool) pick(null); else if (selected) select(null); else if (side) setSide(null); else if (missions.stop !== null) missions.goStop(null); else if (missions.mission) missions.choose(null); else missions.hide() }
      else if (e.key === 'Delete' && selected && !tool) remove(selected)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [undo, redo, pick, select, remove, selected, tool, about, group, side, missions])
  /** These panels take the corner when nothing else needs it. */
  const inSide = !!side && !group && !tool && !selected
  const inMissions = missions.open && !group && !tool && !selected && !inSide

  /** The time of day is for where most of the plan stands, or the first base while there is none. */
  const site = useMemo(() => { const p = middle(items); return p ?? { lon: PLACES[0].view.lon, lat: PLACES[0].view.lat } }, [items])
  const haze = settings.haze ?? START.haze
  const lit = useMemo(() => light && ice === null ? { at: light, ...site, haze } : null, [light, site, haze, ice])
  const showLight = () => { if (light) setLight(null); else { setLight({ hour: 17.5, season: 'middle', storm: false }); setIce(null); setGroup(null); setSide(null); select(null) } }
  const showIce = () => {
    if (ice !== null) { setIce(null); return }
    setIce(0); setLight(null); setGroup(null); setSide(null); setNoIce(false)
    loadIce().then(setIceMap, () => setNoIce(true))
  }
  const goTo = (p: Placed) => {
    const { height, radius } = CATALOG[p.kind]
    setTarget(null)
    orbit.flyTo({ ...orbit.view, lon: p.lon, lat: p.lat, range: Math.max(height * 3.6, radius * 4.5), tilt: 70 }, 2200)
  }
  /** Shows the whole of a road, cable or pipe. */
  const goToLink = (l: Link) => {
    const c = course(l, items), lon = c.map((s) => s.lon), lat = c.map((s) => s.lat)
    const [w, e, s, n] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)]
    setTarget(null)
    orbit.flyTo({ ...orbit.view, lon: (w + e) / 2, lat: (s + n) / 2, range: Math.max(60, Math.max(e - w, n - s) * 59274 * 1.5), tilt: 45 }, 2200)
  }
  /** Shows the part of an opened plan where most of it stands. */
  const goToPlan = ({ items }: Plan) => {
    const at = middle(items)
    if (!at) return
    const { lon, lat } = at
    const far = mid(items.map((p) => Math.hypot(p.lon - lon, p.lat - lat) * 59274))
    setTarget(null)
    orbit.flyTo({ ...orbit.view, lon, lat, range: Math.min(6000, Math.max(620, far * 3)), tilt: 52 }, 3000)
  }
  /** Detailed ground is only at the first base so far, so placing starts there. */
  const build = (kind: Kind | LinkKind) => {
    setGroup(null)
    pick(isLine(kind) ? { draw: kind, from: null, pts: [] } : { place: kind })
    if ((!read || read.range > PLACE_RANGE || !src || read.lon < src.siteBox[0] || read.lon > src.siteBox[2] || read.lat < src.siteBox[1] || read.lat > src.siteBox[3])) go(PLACES[0])
  }
  const showMissions = () => {
    if (missions.open) { missions.hide(); return }
    missions.show()
    setSide(null); setGroup(null); setIce(null); setLight(null); pick(null); select(null); setTarget(null); setTouched(true)
    orbit.flyTo({ ...GLOBE, lon: orbit.view.lon, lat: 10 }, 2200)
  }
  const inZone = (lon: number, lat: number) => src?.zones.some(({ box: b }) => lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3])
  /** On a phone the card covers the lower part of the map, so aim a little nearer to keep the place in sight. */
  const aim = (lat: number, range: number, by = 0.55) => lat - (innerWidth < 600 ? (range * by) / 59274 : 0)
  const goMission = async (m: Mission) => {
    setTarget(null); select(null)
    const trip = await missions.choose(m)
    if (!trip) return
    const all = trip.path.length > 1 ? trip.path : trip.stops.filter((s) => apart(s, m) < 60000).map((s) => [s.lon, s.lat] as [number, number])
    const lon = all.map((p) => p[0]), lat = all.map((p) => p[1]), [w, e, s, n] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)]
    const range = Math.max(inZone(m.lon, m.lat) ? 500 : src?.streaming ? 5000 : 300000, Math.max((e - w) * Math.cos((n * Math.PI) / 180), n - s) * 59274 * (innerWidth < 600 ? 3 : 1.7))
    orbit.flyTo({ lon: (w + e) / 2, lat: aim((s + n) / 2, range, 0.2), range, heading: 0, tilt: 35 }, 3200)
  }
  const goStop = useCallback((i: number) => {
    const s = useMissions.getState().trip?.stops[i]
    if (!s) return
    setTarget(null); select(null); setSide(null)
    useMissions.getState().goStop(i)
    const range = Math.max(Math.min(orbit.view.range, 420), orbit.minRange(s.lon, s.lat))
    orbit.flyTo({ ...orbit.view, lon: s.lon, lat: aim(s.lat, range), range, heading: 0, tilt: 55 }, 1800)
  }, [orbit, select])
  const go = (p: Place) => {
    setTarget(p); setTouched(true)
    // The phone version has no close photos outside Erebus Montes, so stay higher there.
    const range = src?.streaming || p.id === 'erebus' ? p.view.range : Math.max(p.view.range, 620000)
    orbit.flyTo({ ...p.view, range }, 3600)
  }
  const here = read ? placeAt(read) : 'planet'
  useEffect(() => { if (target && target === here) setTarget(null) }, [target, here])
  const active = target ?? here
  const tilted = read ? Math.min(read.tilt, maxTilt(read.range)) > 20 : false
  const lost = read && !read.ready && read.failed > 2

  return (
    <main>
      <div className="stage">
      {src && <MarsView src={src} orbit={orbit} onRead={onRead} ground={ground} warnings={warnings} onModelError={onModelError} steep={steep} now={now} light={lit} onStop={goStop} onMission={goMission} ice={iceMap && ice !== null ? { map: iceMap, depth: ice } : null} />}
      <header>
        <h1>Mars habitat planner</h1>
        <p>{active && active !== 'planet' ? active.note : touched ? 'Drag to move, pinch or scroll to zoom.' : 'Spin the planet, or jump to a place below.'}</p>
      </header>

      {!read?.ready && (
        <div className="notice" role="status">
          {error || lost ? <>The Mars map couldn’t load. Check your connection, then <button onClick={() => location.reload()}>reload</button></> : 'Loading Mars…'}
        </div>
      )}

      <nav className="tools" aria-label="View">
        <button onClick={() => { setTarget(null); orbit.zoomBy(0.45) }} aria-label="Zoom in">+</button>
        <button onClick={() => { setTarget(null); orbit.zoomBy(2.2) }} aria-label="Zoom out">−</button>
        <button
          aria-pressed={tilted}
          onClick={() => { setTarget(null); const v = orbit.view; orbit.flyTo({ ...v, tilt: tilted ? 0 : 66 }, 700) }}
          disabled={!read || maxTilt(read.range) < 25}
        >{tilted ? '2D' : '3D'}</button>
        <button onClick={() => { setTarget(null); orbit.flyTo({ ...orbit.view, heading: 0 }, 500) }} aria-label="Turn north up">
          <svg viewBox="0 0 24 24" style={{ transform: `rotate(${-(read?.heading ?? 0)}deg)` }} aria-hidden="true"><path d="M12 2 17 12H7z" fill="#9fd0e8" /><path d="M12 22 7 12h10z" fill="currentColor" opacity=".55" /></svg>
        </button>
        <button className="word" aria-pressed={ice !== null} onClick={showIce} disabled={!read?.ready} aria-label="Buried ice">Ice</button>
        <button className="word" aria-pressed={!!light} onClick={showLight} disabled={!read?.ready} aria-label="Time of day">Sun</button>
        <button onClick={undo} disabled={!past.length && !(tool && 'draw' in tool)} aria-label="Undo">↶</button>
        <button onClick={redo} disabled={!future.length} aria-label="Redo">↷</button>
      </nav>
      {read?.ready && (
        <div className="corner">
          {noModels && <section className="card small"><p className="bad">The 3D objects couldn’t load. Reload the page to try again.</p></section>}
          {ice !== null && !group && !tool && !selected && !inSide && <IcePanel map={iceMap} failed={noIce} depth={ice} onDepth={setIce} at={read} onClose={() => setIce(null)} />}
          {light && !group && !tool && !selected && !inSide && <LightPanel light={light} at={site} haze={haze} onLight={setLight} onClose={() => setLight(null)} />}
          {group ? <BuildPicker group={group} onPick={build} onClose={() => setGroup(null)} /> : inSide ? side === 'growth' ? <GrowthPanel stages={steps} lat={items[0]?.lat ?? 39.85} safe={safe} onSafety={() => setSide('safety')} onClose={() => setSide(null)} /> : side === 'safety' ? <SafetyPanel safe={safe} view={view} onClose={() => setSide(null)} /> : side === 'plans' ? <PlansPanel onOpened={goToPlan} onClose={() => setSide(null)} /> : <SupplyPanel supply={supply} year={view === null ? null : WINDOWS[view].year} waiting={waiting} onClose={() => setSide(null)} /> : inMissions ? <MissionsPanel online={!!src?.streaming} onMission={goMission} onStop={goStop} onClose={missions.hide} /> : <PlanPanel warnings={warnings} high={read.range > PLACE_RANGE && !target} goTo={goTo} goToLink={goToLink} steep={steep} short={short.length} safe={safe} onSafety={() => setSide('safety')} onExample={() => { setTarget(null); orbit.flyTo({ ...orbit.view, lon: -167.94, lat: 39.8505, range: 620, heading: 0, tilt: 52 }, 3000) }} onSupplies={() => setSide('supply')} now={now} onGrowth={() => setSide('growth')} />}
        </div>
      )}
      </div>

      <footer>
        {read?.ready && src && (
          <div className="reading">
            <strong>{Number.isNaN(read.height) ? '' : `${distance(Math.abs(read.height))} ${read.height < 0 ? 'below' : 'above'} Mars datum`}</strong>
            <span>{num(Math.abs(read.lat), 3)}° {read.lat < 0 ? 'S' : 'N'}, {num((read.lon + 360) % 360, 3)}° E</span>
            {read.level >= 11 && <span>Spot slope {num(read.slope, 1)}°</span>}
            <span className="quality">{quality(read, src)}</span>
            <span className="busy" aria-live="polite">{read.busy ? 'Loading detail…' : ''}</span>
          </div>
        )}
        <div className="places build" role="group" aria-label="Build">
          <span>Build</span>
          {GROUPS.map((g) => {
            const on = group === g.name || (!group && !!tool && 'place' in tool && g.kinds.includes(tool.place))
            return <button key={g.name} className={on ? 'on' : ''} aria-expanded={group === g.name} onClick={() => setGroup(group === g.name ? null : g.name)} disabled={!read?.ready}>{g.name}</button>
          })}
          <button className={group === 'Connect' || (!group && !!tool && 'draw' in tool) ? 'on' : ''} aria-expanded={group === 'Connect'} onClick={() => setGroup(group === 'Connect' ? null : 'Connect')} disabled={!read?.ready}>Connect</button>
        </div>
        <div className="places" role="group" aria-label="Go to">
          <span>Go to</span>
          <button className={active === 'planet' ? 'on' : ''} aria-pressed={active === 'planet'} onClick={() => { setTarget('planet'); orbit.flyTo({ ...GLOBE, lon: orbit.view.lon }, 2600) }}>Whole planet</button>
          <button className={missions.open ? 'on' : ''} aria-pressed={missions.open} onClick={showMissions} disabled={!read?.ready}>Rovers and landers</button>
          {PLACES.map((p) => <button key={p.id} className={active === p ? 'on' : ''} aria-pressed={active === p} onClick={() => go(p)}>{p.name}{p.tag && <small>{p.tag}</small>}</button>)}
        </div>
        <div className="foot">
          <button onClick={() => { setGroup(null); select(null); setSide('plans') }} disabled={!read?.ready}>Save, open or compare</button>
          <button className="credit" onClick={() => setAbout(true)}>Map data and credits</button>
        </div>
      </footer>

      {about && (
        <div className="veil" onClick={() => setAbout(false)}>
          <section role="dialog" aria-modal="true" aria-label="Map data and credits" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setAbout(false)}>
            <h2>What you’re looking at</h2>
            <p>All the ground here comes from spacecraft data. None of it has been invented, so ground outside the detailed area looks soft up close.</p>
            <dl>
              <dt>Planet heights</dt><dd>MOLA laser altimeter, NASA/JPL/GSFC</dd>
              <dt>Planet colour</dt><dd>Viking colour mosaic, NASA/JPL/USGS, served by NASA Trek</dd>
              {src?.streaming && <><dt>Close photos</dt><dd>CTX mosaic, NASA/JPL/MSSS/Caltech Murray Lab/Esri</dd></>}
              <dt>Around Erebus Montes</dt><dd>CTX terrain and 5 m photo, NASA/JPL/MSSS/USGS. Both were moved a little, up to about 540 m, to line up with the detailed ground.</dd>
              <dt>Rovers and landers</dt><dd>Paths, stops and pictures from NASA/JPL-Caltech, the Planetary Data System and NASA’s Mars Trek. Every picture shows its own credit. Ground photos there are HiRISE, NASA/JPL-Caltech/University of Arizona, and CTX, NASA/JPL-Caltech/MSSS, with mosaics and heights by USGS Astrogeology.</dd>
              <dt>Sky colours</dt><dd>Matched to pictures from NASA’s rovers: a clear day from Perseverance, NASA/JPL-Caltech/ASU/MSSS, and a sunset and a dust storm from Curiosity, NASA/JPL-Caltech/MSSS/Texas A&M Univ.</dd>
              <dt>Erebus Montes detail</dt><dd>HiRISE terrain and photo, NASA/JPL/University of Arizona. The photo is black and white, coloured to match the planet map.</dd>
              <dt>Buried ice</dt><dd>SWIM project maps from the Planetary Science Institute and NASA/JPL, described by Morgan and others, 2025. They combine several kinds of measurement from orbit.</dd>
              <dt>Buildings</dt><dd>Made for this app at real size. The Starship’s 52 m height and 9 m width are published figures. The reactor follows a NASA design for the Moon. The crew rover uses the size planned for Toyota’s moon rover, and the robots use the height reported for Tesla’s Optimus. Everything else is our own design.</dd>
              <dt>Roads and lines</dt><dd>Road width and packed soil from a 1990 study of Moon roads for NASA. The 15° limit is what JPL gives for today’s Mars rovers on loose soil. We found no limit for loaded trucks. Cables and pipes are our own design.</dd>
              <dt>Warnings</dt><dd>Landing slope from Golombek and others, 2021. Building slope and the 1 km landing distance from NASA’s exploration zone paper. The 1 km between people and the reactor from NASA’s 40 kW reactor paper.</dd>
              <dt>Safety check</dt><dd>Radiation measured by NASA’s Curiosity rover, with soil depths from Zhang and others, 2022. The 600 mSv limit is NASA’s. The other five rules are our own choice.</dd>
              <dt>Supplies</dt><dd>Mostly NASA studies of life support, power and ice wells, and a 2024 study of SpaceX’s plans. Open the supply check, then “Change the numbers”, to see the source of each one.</dd>
              <dt>Growth over time</dt><dd>Launch dates from NASA’s handbook of Mars launch windows, 2010. Cargo weights mostly from NASA studies. How long building takes is our own guess, which you can change.</dd>
              <dt>Landing sites</dt><dd>2021 Starship shortlist, Golombek and others. Not a final choice.</dd>
            </dl>
            <button autoFocus onClick={() => setAbout(false)}>Close</button>
          </section>
        </div>
      )}
    </main>
  )
}
