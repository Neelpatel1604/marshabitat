import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { GLOBE, maxTilt, OrbitView } from '../mars/camera'
import { loadIce, type IceMap } from '../mars/ice'
import type { Light } from '../mars/light'
import { openSources, type Sources } from '../mars/sources'
import { placeAt, PLACES, type Place } from '../places'
import { CATALOG, GROUPS, type Kind, type Placed } from '../plan/catalog'
import { check, metresApart, type Warning } from '../plan/checks'
import { apart, type Mission } from '../missions/missions'
import { useMissions } from '../missions/store'
import { useExplore } from '../explore/store'
import type { Item } from '../explore/places'
import { scenes, sceneOf, usePlay } from '../plan/play'
import { wavesOf } from '../plan/example'
import { usePlan, type Plan } from '../plan/store'
import { LINKS, unconnected, type Link, type LinkKind } from '../plan/links'
import { hasStarship, linkWindow, loadingShip, standing, tonnes, stages, windowOf, WINDOWS } from '../plan/growth'
import { START, type Settings } from '../plan/settings'
import { checkLink, course, offset, shift } from '../plan/route'
import { DOSE_ONLY, safety, withDose } from '../plan/safety'
import { supplyOf } from '../plan/summary'
import { siteOf, useGround, useRoads } from '../plan/useGround'
import { findRoute } from '../walk/find'
import { MiniMap } from '../walk/MiniMap'
import { RouteCard } from '../walk/RouteCard'
import { routing, useWalk } from '../walk/store'
import { WalkView } from '../walk/WalkView'
import { BuildPicker } from './BuildPicker'
import { ExplorePanel } from './ExplorePanel'
import { GrowthPanel } from './GrowthPanel'
import { CTX, CTX_HEIGHTS, DUNDAS, GROUND, MESA, MISSION_PAGE, NAME_LIST, PLANET_COLOUR, PLANET_HEIGHTS, SKY, SOUNESS, STUDY, SWIM, TREK, WALKS, WORKSHOP } from '../explore/cite'
import { From } from './From'
import { IcePanel } from './IcePanel'
import { Icon, type IconName } from './Icons'
import { LightPanel } from './LightPanel'
import { MarsView, PLACE_RANGE, type Now, type Reading } from './MarsView'
import { Markers, type Frame } from './Markers'
import { PlanPanel } from './PlanPanel'
import { PlayCard } from './PlayCard'
import { PlansPanel, useBaseLinks } from './PlansPanel'
import { SafetyPanel } from './SafetyPanel'
import { SupplyPanel } from './SupplyPanel'
import { Tour } from './Tour'
import { STEPS, useTour } from './tourSteps'

const num = (v: number, d = 0) => v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d })
const distance = (m: number) => (m >= 10000 ? `${num(m / 1000)} km` : m >= 1000 ? `${num(m / 1000, 1)} km` : `${num(m)} m`)

/** Says how good the ground data is, so blurry areas are not mistaken for real detail. */
function quality(r: Reading, src: Sources) {
  const [w, s, e, n] = src.siteBox
  if (r.level >= 9 && r.level < 14 && r.lon > w && r.lon < e && r.lat > s && r.lat < n) return 'Medium detail: zoom in here for the best detail'
  const zone = src.zones.find(({ box: b }) => r.lon > b[0] && r.lon < b[2] && r.lat > b[1] && r.lat < b[3])
  const step = r.level >= 17 ? '1 m' : r.level >= 16 ? '2.5 m' : r.level >= 15 ? '5 m' : r.level >= 14 ? '10 m' : r.level >= 13 ? '20 m' : r.level >= 12 ? '40 m' : r.level >= 11 ? '80 m' : r.level >= 10 ? '160 m' : r.level >= 9 ? '330 m' : r.level >= 8 ? '650 m' : r.level >= 7 ? '1.3 km' : '2.6 km or more'
  if (zone && !zone.place) return `Mission site: sharp photo from orbit, a height every ${step}`
  if (r.level >= 14 && (!zone || zone.id === 'base')) return `Best detail: a height every ${step}, photo dots ${src.streaming ? '25 cm' : '64 cm'} wide`
  if (zone) return `Sharp photo from orbit, a height every ${step}`
  const [cw, cs, ce, cn] = src.ctxBox, guess = src.streaming && !(r.lon > cw && r.lon < ce && r.lat > cs && r.lat < cn) && r.level >= 9 ? ' estimated by AI' : ''
  if (r.level >= 11) return `Medium detail: a height every ${step}${guess}, photo dots 5 m wide`
  if (r.level >= 7) return `Medium detail: 5 m photos up close, a height every ${step}${guess}`
  return 'Low detail: a height every 2.6 km or more. Zoom in for more'
}
const GROUP_ICONS: Record<string, IconName> = { Landing: 'landing', Living: 'living', Power: 'power', Supplies: 'supplies', Robots: 'robots', Connect: 'connect' }
/** Phones show Explore as a sheet under the map. Matches the width in app.css. */
const isPhone = () => innerWidth <= 700
const wholePlanet = (lon: number) => ({ ...GLOBE, lon, range: isPhone() ? 1.15e7 : GLOBE.range })

const mid = (l: number[]) => l.sort((a, b) => a - b)[l.length >> 1]
/** Where most of a plan stands. */
const middle = (items: Placed[]) => (items.length ? { lon: mid(items.map((p) => p.lon)), lat: mid(items.map((p) => p.lat)) } : null)
const isLine = (k: Kind | LinkKind): k is LinkKind => k in LINKS

export function App() {
  // The side with the base sites faces you first. A narrow window looks from further out, to fit the planet.
  const orbit = useMemo(() => { const o = new OrbitView(); o.view = wholePlanet(-172); return o }, [])
  const [turns, setTurns] = useState(false)
  useEffect(() => { orbit.turns = turns }, [orbit, turns])
  const [src, setSrc] = useState<Sources | null>(null)
  const [error, setError] = useState('')
  const [read, setRead] = useState<Reading | null>(null)
  /** Where a tapped button is flying to, until the view gets there. */
  const [target, setTarget] = useState<Place | 'planet' | null>(null)
  const [about, setAbout] = useState(false)
  /** Which group of objects is open for picking. */
  const [group, setGroup] = useState<string | null>(null)
  /** Whether the plan's card is folded away. */
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem('mars-card') === 'folded' } catch { return false } })
  const [noModels, setNoModels] = useState(false)
  /** Which depth of buried ice is coloured in, or null for none. */
  const [ice, setIce] = useState<number | null>(null)
  const [iceMap, setIceMap] = useState<IceMap | null>(null)
  const [noIce, setNoIce] = useState(false)
  /** A chosen time of day, or null for the usual light. */
  const [light, setLight] = useState<Light | null>(null)
  const { items, links, settings, ships, view, tool, past, future, loading, pick, select, undo, redo, remove, selected } = usePlan()
  const ground = useGround(src, items), scene = usePlay(sceneOf)
  const steep = useRoads(src, links, items)
  const steps = useMemo(() => stages(items, links, ships, { ...START, ...settings }, view ?? 0), [items, links, ships, settings, view])
  // The safety check is the slowest sum, so it may follow a moving slider a little late.
  const plan = useDeferredValue(useMemo(() => ({ items, links, ships, settings }), [items, links, ships, settings]))
  const core = JSON.stringify({ ...plan.settings, ...Object.fromEntries(DOSE_ONLY.map((k) => [k, undefined])) })
  const checked = useMemo(() => {
    const s: Settings = { ...START, ...JSON.parse(core) }
    return safety(plan.items, plan.links, plan.ships, s, stages(plan.items, plan.links, plan.ships, s))
  }, [plan.items, plan.links, plan.ships, core])
  const safe = useMemo(() => withDose(checked, { ...START, ...plan.settings }), [checked, plan.settings])
  // Most sliders leave this alone, and then the map has nothing to redraw.
  const late = view === null ? '' : steps[view].late.map((l) => l.id).join(' ')
  /** What has landed and what works in the year being looked at. */
  const now = useMemo((): Now => {
    if (scene) return { later: new Map(items.filter((p) => !scene.shown.has(p.id)).map((p) => [p.id, 0])), links: scene.links, building: new Set(), quiet: true }
    if (view === null) return { later: new Map(), links, building: new Set() }
    return {
      later: new Map(items.filter((p) => windowOf(p, ships) > view).map((p) => [p.id, WINDOWS[windowOf(p, ships)].year])),
      links: links.filter((l) => linkWindow(l, items, ships) <= view), building: new Set(late.split(' ')),
    }
  }, [items, links, ships, late, view, scene])
  // Spacing counts everything planned, so that nothing gets built where something comes later.
  // It is slow to measure, so it is kept apart from what changes with the year or a slider.
  const spacing = useMemo(() => new Map<string, Warning[]>([
    ...items.map((p) => [p.id, check(p, items, ground)] as [string, Warning[]]),
    ...links.map((l) => [l.id, checkLink(l, items, steep(l))] as [string, Warning[]]),
  ]), [items, links, ground, steep])
  const warnings = useMemo(() => {
    // Nothing shows warnings while the plan plays, and working them out would make it stutter.
    if (now.quiet) return spacing
    const todo = unconnected(items.filter((p) => !now.later.has(p.id)), now.links)
    return new Map([...spacing].map(([id, w]) => [id, [...w, ...(todo.get(id) ?? [])]]))
  }, [items, now, spacing])
  const { supply, waiting, short } = useMemo(() => supplyOf({ items, links, ships, settings }, steps, view), [items, links, ships, settings, steps, view])
  const [side, setSide] = useState<'supply' | 'growth' | 'safety' | 'plans' | null>(null)
  const missions = useMissions(), explore = useExplore(), tour = useTour(), { load: loadMissions } = missions, { load: loadNames } = explore
  const frame = useRef<((f: Frame) => void) | null>(null), opener = useRef<HTMLButtonElement>(null)
  const onModelError = useCallback(() => setNoModels(true), [])

  useEffect(() => { openSources().then(setSrc, (e: Error) => setError(e.message)) }, [])
  useEffect(() => { orbit.onUser = () => { setTarget(null); setGroup(null); usePlay.getState().run(false) } }, [orbit])
  useEffect(() => { loadMissions(); loadNames() }, [loadMissions, loadNames])
  const onRead = useCallback((r: Reading) => setRead(r), [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo() }
      else if (e.key === 'Escape' && !about) { if (usePlay.getState().list) usePlay.getState().stop(); else if (routing(useWalk.getState())) useWalk.getState().clear(); else if (orbit.walker) orbit.rise(); else if (tour.step !== null) tour.end(); else if (group) setGroup(null); else if (tool) pick(null); else if (selected) select(null); else if (side) setSide(null); else if (missions.stop !== null) missions.goStop(null); else if (missions.mission) missions.choose(null); else if (explore.pages.length > 1) explore.back(); else if (explore.open) closeExplore() }
      else if (e.key === 'Delete' && selected && !tool) remove(selected)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [undo, redo, pick, select, remove, selected, tool, about, group, side, missions, explore, tour])
  /** These panels take the corner when nothing else needs it. */
  const inSide = !!side && !group && !tool && !selected
  const exploring = explore.open && !group && !tool && !selected && !inSide

  /** The time of day is for where most of the plan stands, or the first base while there is none. */
  const site = useMemo(() => { const p = middle(items); return p ?? { lon: PLACES[0].view.lon, lat: PLACES[0].view.lat } }, [items])
  const haze = settings.haze ?? START.haze, plannedAt = items.length ? site : null
  // Somebody who walks sees the time of day where they stand, which may be the other side of the planet. In steps of a few km, as the sun is the same there.
  const onFoot = useWalk((s) => s.on), stand = onFoot && read ? `${Math.round(read.lon * 10) / 10} ${Math.round(read.lat * 10) / 10}` : ''
  const lit = useMemo(() => {
    if (!light || ice !== null) return null
    const [lon, lat] = stand.split(' ').map(Number)
    return { at: light, ...(stand ? { lon, lat } : site), haze }
  }, [light, site, haze, ice, stand])
  const showLight = () => { if (light) setLight(null); else { explore.hide(); missions.hide(); setLight({ hour: 17.5, season: 'middle', storm: false }); setIce(null); setGroup(null); setSide(null); select(null) } }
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
  const openExplore = (tab: 'find' | 'layers' = 'find') => { setGroup(null); setSide(null); pick(null); select(null); missions.choose(null); explore.show(tab) }
  const closeExplore = () => { missions.hide(); explore.hide(); setTimeout(() => opener.current?.focus({ preventScroll: true })) }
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
  /** Shows how the base gets built, one step at a time, with the view on what is happening. */
  const play = () => { setTarget(null); setSide(null); select(null); setLight(null); setIce(null); usePlay.getState().start(scenes(items, links, ships, steps, wavesOf(ships)), orbit.now) }
  const endPlay = () => { usePlay.getState().stop(); goToPlan({ items } as Plan) }
  // Another plan, or a change to this one, no longer matches what plays.
  useEffect(() => { usePlay.getState().stop() }, [items, links, ships])
  const goToExample = () => { setTarget(null); orbit.flyTo({ ...orbit.view, lon: -167.94, lat: 39.8505, range: 620, heading: 0, tilt: 52 }, 3000) }
  /** Each step of the tour sets up all it needs, so that Back works too. */
  const goTour = (step: number) => {
    const id = STEPS[step], shown = step >= STEPS.indexOf('base')
    setGroup(null); setSide(null); pick(null); select(null); missions.hide(); explore.hide()
    if (id === 'welcome' || id === 'explore') goPlanet()
    if (id === 'explore') explore.show()
    if (shown && !items.length && !links.length) { tour.loaded(past.length); usePlan.getState().loadExample() }
    if (id === 'base') { if (items.length && tour.before === null) goToPlan({ items } as Plan); else goToExample() }
    if (id === 'check') foldCard(false)
    tour.to(step)
  }
  // The end of the tour can take back the example and all that came after it, so a link that opens a base ends the tour first.
  useBaseLinks(!!read?.ready, (p) => { if (p && tour.before !== null) tour.end(); if (p) goToPlan(p); setGroup(null); pick(null); select(null); missions.hide(); explore.hide(); setSide('plans') })
  /** Takes back the example that the tour loaded, and nothing older. */
  const startEmpty = () => {
    pick(null); select(null)
    const { before } = tour
    while (before !== null && usePlan.getState().past.length > before) usePlan.getState().undo()
    tour.end()
  }
  /** A Starship may land anywhere, so the view stays. Everything else goes near the ship that brings it. */
  const build = (kind: Kind | LinkKind) => {
    setGroup(null); explore.hide(); missions.hide()
    pick(isLine(kind) ? { draw: kind, from: null, pts: [] } : { place: kind })
    if (kind === 'starship') return
    const s = { ...START, ...settings }, on = loadingShip(loading, isLine(kind) ? 0 : tonnes(kind, s), items, ships, s)
    const by = (on && standing(on.id, items)) ?? items.filter((p) => p.kind === 'starship').at(-1)
    if (by && (orbit.view.range > PLACE_RANGE || metresApart(orbit.view, by) > 20000)) {
      setTarget(null)
      orbit.flyTo({ ...orbit.view, lon: by.lon, lat: by.lat, range: 1600, tilt: 45 }, 3000)
    }
  }
  /** Puts a new Starship on the map, or one from the plan that has no place there yet. */
  const land = (ship?: string) => { build('starship'); setSide(null); if (ship) pick({ place: 'starship', ship }) }
  const foldCard = (v: boolean) => { setFolded(v); try { localStorage.setItem('mars-card', v ? 'folded' : 'open') } catch { /* private window */ } }
  const inZone = (lon: number, lat: number) => src?.zones.some(({ box: b }) => lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3])
  const goMission = async (m: Mission, to?: string) => {
    setTarget(null); select(null)
    const trip = await missions.choose(m)
    if (!trip) return
    if (to) { const i = trip.stops.findIndex((x) => x.id === to); if (i >= 0) { goStop(i, true); return } }
    const all = trip.path.length > 1 ? trip.path : trip.stops.filter((s) => apart(s, m) < 60000).map((s) => [s.lon, s.lat] as [number, number])
    const lon = all.map((p) => p[0]), lat = all.map((p) => p[1]), [w, e, s, n] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)]
    const range = Math.max(inZone(m.lon, m.lat) ? 500 : src?.streaming ? 5000 : 300000, Math.max((e - w) * Math.cos((n * Math.PI) / 180), n - s) * 59274 * (isPhone() ? 2.4 : 1.7))
    orbit.flyTo({ lon: (w + e) / 2, lat: (s + n) / 2, range, heading: 0, tilt: 35 }, 3200)
  }
  const goStop = useCallback((i: number, fromFar = false) => {
    const s = useMissions.getState().trip?.stops[i]
    if (!s) return
    setTarget(null); select(null); setSide(null)
    useMissions.getState().goStop(i)
    const range = Math.max(Math.min(orbit.view.range, 420), orbit.minRange(s.lon, s.lat))
    orbit.flyTo({ ...orbit.view, lon: s.lon, lat: s.lat, range, heading: 0, tilt: 55 }, fromFar ? 3200 : 1800)
  }, [orbit, select])
  const go = (p: Place) => {
    setTarget(p)
    // The phone version has no close photos outside Erebus Montes, so stay higher there.
    const range = src?.streaming || p.id === 'erebus' ? p.view.range : Math.max(p.view.range, 620000)
    orbit.flyTo({ ...p.view, range }, 3600)
  }
  const here = read ? placeAt(read) : 'planet'
  useEffect(() => { if (target && target === here) setTarget(null) }, [target, here])
  /** Moves to a place, as near as suits its size and the photos there. */
  const flyToItem = (i: Item) => {
    setTarget(null)
    if (i.id === 'site-EM-16') { go(PLACES[0]); return }
    if (i.id === 'base') { goToPlan({ items } as Plan); return }
    const best = { mission: 5000, site: 60000, zone: 420000, name: Math.min(6e6, (i.size ?? 0) * 2600), ice: 40000, glacier: 40000, land: 16000, target: 60000, spot: 40000 }[i.kind]
    const range = Math.max(best, orbit.minRange(i.lon, i.lat), 3000)
    orbit.flyTo({ lon: i.lon, lat: i.lat, range, heading: 0, tilt: Math.min(range > 1e6 ? 0 : 40, maxTilt(range)) }, 3200)
  }
  /** Opens a place from the map, where Back leads to the start, or from a list, where it leads to the list. */
  const openItem = (i: Item, fresh = false) => {
    setGroup(null); setSide(null); select(null)
    if (i.id === 'base') { explore.hide(); goToPlan({ items } as Plan); return }
    if (i.mission) { if (fresh || !explore.open) { explore.show(); useExplore.setState({ pages: [{ at: 'home' }] }) } goMission(i.mission); return }
    explore.go({ at: 'item', item: i }, fresh); flyToItem(i)
  }
  const goSharp = (n: number) => {
    const z = src?.zones[n], m = z && missions.all.find((x) => x.id === z.id)
    if (m) goMission(m); else { explore.hide(); go(PLACES[0]) }
  }
  const goPlanet = () => { setTarget('planet'); orbit.flyTo(wholePlanet(orbit.view.lon), 2600) }
  /** Where the ground is sharp enough to stand on. */
  const sharp = (p: { lon: number; lat: number }) => { const b = src?.siteBox; return inZone(p.lon, p.lat) || (!!b && p.lon > b[0] && p.lon < b[2] && p.lat > b[1] && p.lat < b[3]) }
  const walk = useWalk(), onRoute = !walk.on && routing(walk), follow = useRef(false)
  const clean = () => { setTarget(null); setGroup(null); setSide(null); pick(null); select(null); setIce(null); explore.hide() }
  /** Stands where the view is looking, or by the base when that is blurry or far away. */
  const goWalk = () => {
    const v = orbit.view, ship = items.filter((p) => p.kind === 'starship').find(sharp), home = ship ?? items.find(sharp)
    clean(); missions.hide(); walk.clear()
    follow.current = false
    // The camera hangs back from the middle of the view, so that what was in the middle is in front.
    const here = v.range < 20000 && sharp(v), a = (v.heading * Math.PI) / 180, back = Math.min(110, v.range * 0.2)
    let at = here ? shift(v, -Math.sin(a) * back, -Math.cos(a) * back) : home ? shift(home, 0, -110) : PLACES[0].view, heading = here ? v.heading : 0
    for (let i = 0; i < 24 && orbit.solid(at.lon, at.lat); i++) at = shift(at, -Math.sin(a) * 8, -Math.cos(a) * 8)
    orbit.walkFrom({ lon: at.lon, lat: at.lat, heading, look: 4 })
  }
  const goRoute = () => { clean(); missions.hide(); walk.start(walk.on && orbit.walker ? { lon: orbit.walker.lon, lat: orbit.walker.lat } : null) }
  /** Walks the route that shows, from its start. */
  const goFollow = () => {
    const path = useWalk.getState().route!.path, [e, n] = offset(path[0], path[1])
    follow.current = true
    walk.set({ fast: true, going: true })
    orbit.fast = true
    if (orbit.walker && metresApart(orbit.walker, path[0]) < 30) orbit.walkTo(path, true)
    else orbit.walkFrom({ ...path[0], heading: (Math.atan2(e, n) * 180) / Math.PI, look: 0 })
    if (orbit.walker && follow.current) orbit.walkTo(path, true)
  }
  useEffect(() => {
    orbit.onWalk = (now) => {
      if (now === 'there') { follow.current = false; useWalk.getState().set({ going: false }); return }
      useWalk.getState().set(now === 'on' ? { on: true } : { on: false, going: false })
      const r = useWalk.getState().route
      if (now === 'on' && follow.current && r) orbit.walkTo(r.path, true)
    }
  }, [orbit])
  // Works out the route once both ends are chosen, and again when something is built in its way.
  const { from, to } = walk
  useEffect(() => {
    if (!src || !from || !to) return
    let gone = false
    useWalk.getState().set({ state: 'busy' })
    findRoute(siteOf(src), from, to, items).catch(() => 'unknown' as const).then((r) => {
      if (gone) return
      useWalk.getState().set(typeof r === 'string' ? { state: r, route: null } : { state: null, route: r })
      if (typeof r === 'string' || orbit.walker) return
      const lon = r.path.map((p) => p.lon), lat = r.path.map((p) => p.lat), wide = Math.max(...lon) - Math.min(...lon), tall = Math.max(...lat) - Math.min(...lat)
      orbit.flyTo({ ...orbit.view, lon: Math.min(...lon) + wide / 2, lat: Math.min(...lat) + tall / 2, range: Math.max(300, Math.max(wide * Math.cos((lat[0] * Math.PI) / 180), tall) * 59274 * (isPhone() ? 2.6 : 1.9)), tilt: 40 }, 1600)
    })
    return () => { gone = true }
  }, [src, from, to, items, orbit])
  const routeCard = <RouteCard onWalk={walk.route && sharp(walk.route.path[0]) ? goFollow : undefined} onClose={walk.clear} />
  const redraw = useCallback(() => orbit.onChange(), [orbit])
  const nearRef = useRef(goTo)
  nearRef.current = goTo
  const near = useCallback((p: Placed) => nearRef.current(p), [])
  const active = target ?? here
  const place = active === 'planet' ? 'Whole planet' : active?.name
  const tilted = read ? Math.min(read.tilt, maxTilt(read.range)) > 20 : false
  const lost = read && !read.ready && read.failed > 2
  const fromMap = useRef({ one: (_: Item) => {}, many: (_: Item[]) => {} })
  fromMap.current = { one: (i) => openItem(i, true), many: (g) => { setGroup(null); setSide(null); select(null); explore.go({ at: 'group', items: g }, true) } }
  const colours = useMemo(() => (iceMap && ice !== null ? { map: iceMap, depth: ice } : null), [iceMap, ice])
  const panels = `${exploring} ${group} ${side} ${selected} ${!!light} ${ice}`, placing = !!tool
  // The map is slow to go through, so it is left alone while only a number in a panel or the footer changes.
  const map = useMemo(() => src && (
    <MarsView src={src} orbit={orbit} onRead={onRead} ground={ground} warnings={warnings} onModelError={onModelError} steep={steep} now={now} light={lit} onStop={goStop} onNear={near} onFrame={frame} ice={colours}>
      <Markers link={frame} base={plannedAt} off={placing} panels={panels} redraw={redraw} onItem={(i) => fromMap.current.one(i)} onGroup={(g) => fromMap.current.many(g)} />
    </MarsView>
  ), [src, orbit, onRead, ground, warnings, onModelError, steep, now, lit, goStop, near, colours, plannedAt, placing, panels, redraw])

  return (
    <main className={walk.on ? 'walking' : scene ? 'playing' : exploring ? 'exploring' : ''} data-tour={tour.step === null ? undefined : STEPS[tour.step]}>
      <div className="stage">
      {map}
      <header>
        <h1>Mars habitat planner</h1>
        <button className="open-explore" ref={opener} onClick={() => openExplore()} disabled={!read?.ready}><i><Icon name="explore" /></i><span>Explore Mars<small>Rovers, landing places and ice</small></span></button>
      </header>

      {!read?.ready && (
        <div className="notice" role="status">
          {error || lost ? <>The Mars map couldn’t load. Check your connection, then <button onClick={() => location.reload()}>reload</button></> : 'Loading Mars…'}
        </div>
      )}

      <nav className="tools" aria-label="View">
        <div>
          <button onClick={() => { setTarget(null); orbit.zoomBy(0.45) }} aria-label="Zoom in"><Icon name="plus" /></button>
          <button onClick={() => { setTarget(null); orbit.zoomBy(2.2) }} aria-label="Zoom out"><Icon name="minus" /></button>
        </div>
        <div className="foot">
          <button onClick={goWalk} disabled={!read?.ready} aria-label="Walk on the ground"><Icon name="walk" /><small>Walk</small></button>
          <button onClick={goRoute} disabled={!read?.ready} aria-pressed={onRoute} aria-label="Find a safe route on foot"><Icon name="route" /><small>Route</small></button>
        </div>
        <div>
          <button onClick={goPlanet} disabled={!read?.ready} aria-label="Whole planet"><Icon name="planet" /><small>Planet</small></button>
          <button
            aria-pressed={tilted} aria-label={tilted ? 'Look straight down' : 'Tilt the view'}
            onClick={() => { setTarget(null); const v = orbit.view; orbit.flyTo({ ...v, tilt: tilted ? 0 : 66 }, 700) }}
            disabled={!read || maxTilt(read.range) < 25}
          ><b>{tilted ? '2D' : '3D'}</b></button>
          <button aria-pressed={turns} aria-label="Drag to turn the view" title={turns ? 'Dragging turns the view' : 'Dragging moves the ground. The right mouse button turns the view'} onClick={() => setTurns(!turns)}>
            <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3v5h-5" /></svg><small>Turn</small>
          </button>
          <button onClick={() => { setTarget(null); orbit.flyTo({ ...orbit.view, heading: 0 }, 500) }} aria-label="Turn north up">
            <svg className="icon" viewBox="0 0 24 24" style={{ transform: `rotate(${-(read?.heading ?? 0)}deg)` }} aria-hidden="true"><path d="M12 2 17 12H7z" fill="#9fd0e8" /><path d="M12 22 7 12h10z" fill="currentColor" opacity=".55" /></svg>
          </button>
          <button onClick={() => openExplore('layers')} disabled={!read?.ready} aria-label="Map layers"><Icon name="layers" /><small>Layers</small></button>
        </div>
        {(past.length > 0 || future.length > 0 || tool) && <div>
          <button onClick={undo} disabled={!past.length && !(tool && 'draw' in tool)} aria-label="Undo"><Icon name="undo" /></button>
          <button onClick={redo} disabled={!future.length} aria-label="Redo"><Icon name="redo" /></button>
        </div>}
        {tour.step === null && <div className="again"><button onClick={() => { tour.start(); goTour(0) }} disabled={!read?.ready} aria-label="Show the tour"><b>?</b><small>Tour</small></button></div>}
      </nav>
      {walk.on && read && src && <WalkView orbit={orbit} place={here && here !== 'planet' ? here.name : undefined} slope={read.slope} busy={read.busy} soft={!sharp(read)} low={!!light} onLow={() => setLight(light ? null : { hour: 17.2, season: 'middle', storm: false })} onLeave={() => orbit.rise()} onRoute={goRoute}
        card={routing(walk) && routeCard}
        map={<MiniMap src={src} at={read} heading={read.heading} items={items} links={links} route={walk.route} picking={!!walk.picking} onTap={(s) => { if (walk.picking) walk.tap(s); else if (!orbit.solid(s.lon, s.lat)) orbit.walkFrom({ ...orbit.walker!, ...s }) }} />} />}
      {read?.ready && !exploring && !walk.on && (
        <div className="corner">
          {noModels && <section className="card small"><p className="bad">The 3D objects couldn’t load. Reload the page to try again.</p></section>}
          {ice !== null && !group && !tool && !selected && !inSide && <IcePanel map={iceMap} failed={noIce} depth={ice} onDepth={setIce} at={read} onClose={() => setIce(null)} />}
          {light && !group && !tool && !selected && !inSide && <LightPanel light={light} at={site} haze={haze} onLight={setLight} onClose={() => setLight(null)} />}
          {onRoute ? routeCard : scene ? <PlayCard onEnd={endPlay} example={!!Object.keys(wavesOf(ships)).length} /> : group ? <BuildPicker group={group} locked={!hasStarship(items) && !(group === 'Connect' && items.length)} onPick={build} onClose={() => setGroup(null)} /> : inSide ? side === 'growth' ? <GrowthPanel stages={steps} lat={items[0]?.lat ?? 39.85} safe={safe} onSafety={() => setSide('safety')} onLand={land} onClose={() => setSide(null)} /> : side === 'safety' ? <SafetyPanel safe={safe} view={view} onClose={() => setSide(null)} /> : side === 'plans' ? <PlansPanel onOpened={goToPlan} onClose={() => setSide(null)} /> : <SupplyPanel supply={supply} year={view === null ? null : WINDOWS[view].year} waiting={waiting} onClose={() => setSide(null)} /> : <PlanPanel stages={steps} onBuild={setGroup} onPlay={play} warnings={warnings} high={read.range > PLACE_RANGE && !target} goTo={goTo} goToLink={goToLink} steep={steep} short={short.length} safe={safe} onSafety={() => setSide('safety')} onExample={goToExample} onSupplies={() => setSide('supply')} now={now} onGrowth={() => setSide('growth')} onPlans={() => setSide('plans')} onLand={() => land()} folded={folded} onFold={foldCard} />}
        </div>
      )}
      {read?.ready && !about && <Tour busy={!!group || !!tool || !!selected || inSide} own={tour.before === null && items.length + links.length > 0} onStep={goTour} onEnd={tour.end} onEmpty={startEmpty} />}
      </div>

      {src && exploring && <ExplorePanel src={src} base={site} iceOn={ice !== null} ice={{ map: iceMap, failed: noIce, depth: ice ?? 0, onDepth: setIce, at: read ?? site }} onIce={showIce} lightOn={!!light} onLight={showLight}
        onOpen={openItem} onFly={flyToItem} onSharp={goSharp} onStop={goStop} onFoundStop={goMission} onClose={closeExplore} />}

      <footer>
        <div className="build" role="group" aria-label="Build">
          <h2>Build</h2>
          {[...GROUPS.map((g) => g.name), 'Connect'].map((name) => {
            const on = group === name || (!group && !!tool && (name === 'Connect' ? 'draw' in tool : 'place' in tool && !!GROUPS.find((g) => g.name === name)?.kinds.includes(tool.place)))
            return <button key={name} className={on ? 'on' : ''} aria-expanded={group === name} onClick={() => setGroup(group === name ? null : name)} disabled={!read?.ready}><Icon name={GROUP_ICONS[name]} />{name}</button>
          })}
        </div>
        {read?.ready && src && (
          <div className="reading">
            <p>{place && <strong className="at">{place}</strong>}
            <span>{num(Math.abs(read.lat), 3)}° {read.lat < 0 ? 'S' : 'N'}, {num((read.lon + 360) % 360, 3)}° E</span>
            <span className="height">{Number.isNaN(read.height) ? '' : `${distance(Math.abs(read.height))} ${read.height < 0 ? 'below' : 'above'} Mars datum`}</span></p>
            <p>{read.level >= 11 && <span className="slope">Spot slope {num(read.slope, 1)}°</span>}
              <span className="busy" aria-live="polite">{read.busy ? 'Loading detail…' : ''}</span>
              <span className="quality">{quality(read, src)}</span></p>
          </div>
        )}
        <div className="credits">
          <button className="credit" onClick={() => setAbout(true)}>Map data</button>
          <a className="maker" href="https://neelbuilds.com" target="_blank" rel="noopener">Built by neelbuilds.com</a>
        </div>
      </footer>

      {about && (
        <div className="veil" onClick={() => setAbout(false)}>
          <section role="dialog" aria-modal="true" aria-label="Map data and credits" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && setAbout(false)}>
            <h2>What you’re looking at</h2>
            <p>All the ground here comes from spacecraft data. No rocks or bumps have been made up, so it looks soft up close. Only while you walk can you choose “Add made-up detail”, to compare: it adds small rocks, sand and bumps near you, and it never changes heights, slopes or routes. {src?.streaming && 'Outside the detailed areas, AI estimated the finer heights from photos taken from orbit.'}</p>
            <dl>
              <dt>Planet heights</dt><dd>MOLA laser altimeter, NASA/JPL/GSFC{src?.streaming && '. From nearer, joined by USGS with heights from Mars Express, ESA/DLR/FU Berlin'} <From refs={[PLANET_HEIGHTS]} /></dd>
              {src?.streaming && <><dt>Nearer heights</dt><dd>MESA by MIT, CC BY 4.0: a height every 18 m, shown here about every 20 m, or every 40 m on a phone. AI estimated them from CTX photos, matched to laser heights. We compared them with measured ground at seven places: they were off by about 6 m on average, and small bumps came out too low. Our own measured heights are used wherever we have them. <From refs={[MESA]} /></dd></>}
              <dt>Safe routes</dt><dd>The path search is adapted from Marswalk by Team NASASpaceHacks, Apache License 2.0. The 20° limit and the 2 km from a lander are NASA’s for the first Artemis crews on the Moon. <From refs={WALKS} /></dd>
              <dt>Planet colour</dt><dd>Viking colour mosaic, NASA/JPL/USGS, served by NASA Trek <From refs={[PLANET_COLOUR]} /></dd>
              {src?.streaming && <><dt>Close photos</dt><dd>CTX mosaic, NASA/JPL/MSSS/Caltech Murray Lab/Esri <From refs={[CTX]} /></dd></>}
              <dt>Around Erebus Montes</dt><dd>CTX terrain and 5 m photo, NASA/JPL/MSSS/USGS. Both were moved a little, up to about 540 m, to line up with the detailed ground. <From refs={[CTX_HEIGHTS]} /></dd>
              <dt>Rovers and landers</dt><dd>Paths, stops and pictures from NASA/JPL-Caltech, the Planetary Data System and NASA’s Mars Trek. Every picture shows its own credit. Ground photos there are HiRISE, NASA/JPL-Caltech/University of Arizona, and CTX, NASA/JPL-Caltech/MSSS, with mosaics and heights by USGS Astrogeology. <From refs={[MISSION_PAGE, TREK]} /></dd>
              <dt>Sky colours</dt><dd>Matched to pictures from NASA’s rovers: a clear day from Perseverance, NASA/JPL-Caltech/ASU/MSSS, and a sunset and a dust storm from Curiosity, NASA/JPL-Caltech/MSSS/Texas A&M Univ. <From refs={SKY} /></dd>
              <dt>Erebus Montes detail</dt><dd>HiRISE terrain and photo, NASA/JPL/University of Arizona. The photo is black and white, coloured to match the planet map. <From refs={GROUND.base.photo} /></dd>
              <dt>Buried ice</dt><dd>SWIM project maps from the Planetary Science Institute and NASA/JPL, described by Morgan and others, 2025. They combine several kinds of measurement from orbit. <From refs={SWIM} /></dd>
              <dt>Buildings</dt><dd>Made for this app at real size. The Starship’s 52 m height and 9 m width are published figures. The reactor follows a NASA design for the Moon. The crew rover uses the size planned for Toyota’s moon rover, and the robots use the height reported for Tesla’s Optimus. Everything else is our own design, also the cargo door and lift: SpaceX hasn’t shown how Starship will unload on Mars.</dd>
              <dt>Roads and lines</dt><dd>Road width and packed soil from a 1990 study of Moon roads for NASA. The 15° limit is what JPL gives for today’s Mars rovers on loose soil. We found no limit for loaded trucks. Cables and pipes are our own design.</dd>
              <dt>Warnings</dt><dd>Landing slope from Golombek and others, 2021. Building slope and the 1 km landing distance from NASA’s exploration zone paper. The 1 km between people and the reactor from NASA’s 40 kW reactor paper.</dd>
              <dt>Safety check</dt><dd>Radiation measured by NASA’s Curiosity rover, with soil depths from Zhang and others, 2022. The 600 mSv limit is NASA’s. The other five rules are our own choice.</dd>
              <dt>Supplies</dt><dd>Mostly NASA studies of life support, power and ice wells, and a 2024 study of SpaceX’s plans. Open “More details”, then the supply check and “Change the numbers”, to see the source of each one.</dd>
              <dt>Ships and cargo</dt><dd>Launch dates from NASA’s handbook of Mars launch windows, 2010. Cargo weights mostly from NASA studies. How long building takes is our own guess, which you can change.</dd>
              <dt>Landing sites</dt><dd>2021 Starship shortlist, Golombek and others. Not a final choice. The 48 other areas are from NASA’s 2015 exploration zone workshop, listed by NASA/JPL Mars Trek. <From refs={[STUDY, WORKSHOP]} /></dd>
              <dt>Place names</dt><dd>Names adopted by the International Astronomical Union, listed by NASA/JPL Mars Trek and USGS. <From refs={[NAME_LIST]} /></dd>
              <dt>Icy craters and glaciers</dt><dd>Icy impact sites from Dundas and others, 2014, and glacier-like forms from a 2012 list, both from NASA/JPL Mars Trek. <From refs={[DUNDAS, SOUNESS]} /></dd>
            </dl>
            <button autoFocus onClick={() => setAbout(false)}>Close</button> <button onClick={() => { setAbout(false); tour.start(); goTour(0) }}>Show the tour</button>
          </section>
        </div>
      )}
    </main>
  )
}
