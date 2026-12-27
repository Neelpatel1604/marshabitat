import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEPTHS, loadIce, words, type IceMap } from '../mars/ice'
import type { Sources } from '../mars/sources'
import { DUNDAS, GROUND, groundAt, MISSION_PAGE, NAME_LIST, PLANET_COLOUR, PLANET_HEIGHTS, SKY, SOUNESS, STUDY, SWIM, TREK, WORKSHOP, type Ref } from '../explore/cite'
import { FAMOUS, GROUPS, readPosition, search, short, sites, type Group, type Item, type Places } from '../explore/places'
import { useExplore, type Layer, type Page } from '../explore/store'
import { position, type Mission } from '../missions/missions'
import { useMissions } from '../missions/store'
import { From } from './From'
import { IceKey, signed, type IceView } from './IcePanel'
import { Icon, type IconName } from './Icons'
import { lookOf } from './Markers'
import { focus, MissionsPanel, years } from './MissionsPanel'
import { COVERS, LANDS, VIEWS } from './pictures'

const num = (v: number, d = 0) => v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d })
const RAD = Math.PI / 180
/** Kilometres between two places anywhere on Mars. */
const far = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => {
  const h = Math.sin(((a.lat - b.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((a.lon - b.lon) * RAD) / 2) ** 2
  return 2 * 3389.5 * Math.asin(Math.min(1, Math.sqrt(h)))
}
/** Metres between heights at the finest map level of an area. */
export const detailOf = (level: number) => (level >= 16 ? '2.5 m' : level >= 15 ? '5 m' : level >= 14 ? '10 m' : level >= 13 ? '20 m' : '40 m')

const TITLES = { missions: 'Rovers and landers', sites: 'Places for a base', zones: 'NASA’s 2015 ideas', names: 'Named places', ice: 'Signs of ice', sharp: 'Sharpest ground', lands: 'Jezero’s old lake' }
const LAYERS: { l: Layer; look: string; icon: IconName; name: string; line: string; refs: Ref[] }[] = [
  { l: 'missions', look: 'mission', icon: 'rover', name: 'Rovers and landers', line: 'Where 17 of them came down', refs: [MISSION_PAGE, TREK] },
  { l: 'sites', look: 'site', icon: 'site', name: 'Places for a base', line: '7 on a 2021 Starship shortlist', refs: [STUDY] },
  { l: 'names', look: 'name', icon: 'name', name: 'Place names', line: 'More appear as you zoom in', refs: [NAME_LIST] },
  { l: 'zones', look: 'zone', icon: 'zone', name: 'NASA’s 2015 ideas', line: '48 areas suggested for people', refs: [WORKSHOP] },
  { l: 'ice', look: 'ice', icon: 'ice', name: 'Icy craters', line: '22 new craters that uncovered ice', refs: [DUNDAS] },
  { l: 'glaciers', look: 'glacier', icon: 'glacier', name: 'Glacier-like shapes', line: '1,309 from a 2012 list', refs: [SOUNESS] },
]

interface Props {
  src: Sources; base: { lon: number; lat: number }; iceOn: boolean; ice: IceView; onIce: () => void; onLight: () => void; lightOn: boolean
  onOpen: (i: Item) => void; onFly: (i: Item) => void; onSharp: (i: number) => void; onStop: (i: number) => void
  onFoundStop: (m: Mission, stop: string) => void; onClose: () => void
}

const Head = ({ title, line, onBack, onClose }: { title: string; line?: string; onBack?: () => void; onClose: () => void }) => (
  <div className="top">
    {onBack && <button className="back" onClick={onBack} aria-label="Back"><Icon name="back" /></button>}
    <h2 tabIndex={-1} ref={focus}>{title}{line && <small>{line}</small>}</h2>
    <button className="x" onClick={onClose} aria-label="Close Explore"><Icon name="close" /></button>
  </div>
)
const Chips = <T extends string>({ label, list, on, pick }: { label: string; list: readonly (readonly [T, string])[]; on: T; pick: (v: T) => void }) => (
  <div className="filters" role="group" aria-label={label}>{list.map(([k, t]) => <button key={k} className={k === on ? 'on' : ''} aria-pressed={k === on} onClick={() => pick(k)}>{t}</button>)}</div>
)
const Row = ({ picture, icon, look = '', name, line, end, onClick }: { picture?: string; icon: IconName; look?: string; name: string; line: ReactNode; end?: ReactNode; onClick: () => void }) => (
  <li><button className="place" onClick={onClick}>
    {picture ? <img src={picture} alt="" width={64} height={48} loading="lazy" /> : <i className={`mark ${look}`}><Icon name={icon} /></i>}
    <span><b>{name}</b><small>{line}</small></span>{end && <small className="end">{end}</small>}
  </button></li>
)
const ItemRow = ({ i, end, onOpen }: { i: Item; end?: string; onOpen: (i: Item) => void }) => (
  <Row picture={i.kind === 'mission' ? COVERS[i.id] : VIEWS[i.id] ?? LANDS[i.id]} icon={lookOf(i)} look={i.id === 'base' ? 'base' : i.kind} name={i.name} line={i.mission ? missionLine(i.mission) : i.line} end={end} onClick={() => onOpen(i)} />
)
const missionLine = (m: Mission) => `${years(m)}${m.km ? `, ${num(m.km, m.km < 1 ? 1 : 0)} km` : ''}`
const mission = (m: Mission): Item => ({ id: m.id, kind: 'mission', name: m.name, lon: m.lon, lat: m.lat, line: '', mission: m })

/** The home of everything on the map: things to find, and what the map shows. */
export function ExplorePanel(p: Props) {
  const ex = useExplore(), { all, mission: chosen, stop, failed: noMissions, load } = useMissions()
  const page = ex.pages[ex.pages.length - 1], failed = ex.failed || noMissions
  const body = chosen ? <MissionsPanel src={p.src} online={p.src.streaming} onStop={p.onStop} onClose={p.onClose} />
    : page.at !== 'home' ? <PageOf page={page} {...p} />
      : (
        <div className="page">
          <Head title="Explore Mars" onClose={p.onClose} />
          <div className="tabs" role="tablist" aria-label="Explore">
            {([['find', 'Things to see'], ['layers', 'Map layers']] as const).map(([k, t]) => (
              <button key={k} id={`tab-${k}`} role="tab" aria-selected={ex.tab === k} aria-controls="tab-body" tabIndex={ex.tab === k ? 0 : -1} onClick={() => ex.set({ tab: k })}
                onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const to = k === 'find' ? 'layers' : 'find'; ex.set({ tab: to }); document.getElementById(`tab-${to}`)?.focus() } }}><Icon name={k === 'find' ? 'explore' : 'layers'} />{t}</button>
            ))}
          </div>
          <div id="tab-body" role="tabpanel" aria-labelledby={`tab-${ex.tab}`}>
            {failed && <p className="bad" role="alert">Some of the lists couldn’t load. <button className="link" onClick={() => { ex.load(); load() }}>Try again</button></p>}
            {ex.tab === 'find' ? <Home {...p} all={all} places={ex.places} /> : <LayerList {...p} />}
          </div>
        </div>
      )
  // Going deeper starts at the top, so that a picture is never out of sight. Going back returns to where the list was.
  const box = useRef<HTMLDivElement>(null), kept = useRef<number[]>([]), was = useRef(0)
  const depth = ex.pages.length + (chosen ? 1 : 0) + (stop !== null ? 1 : 0), shown = `${depth} ${chosen?.id} ${stop} ${ex.tab}`
  useLayoutEffect(() => { if (depth >= was.current) kept.current[depth] = 0; was.current = depth; box.current!.scrollTop = kept.current[depth] ?? 0 }, [depth, shown])
  return (
    <section className={ex.small ? 'explore small' : 'explore'} aria-label="Explore Mars">
      <button className="fold" onClick={() => ex.set({ small: !ex.small })} aria-expanded={!ex.small}><Icon name={ex.small ? 'up' : 'down'} />{ex.small ? 'Show the list' : 'Show more map'}</button>
      <div className="scroll" ref={box} key={`${ex.pages.length} ${chosen?.id} ${stop !== null} ${ex.tab}`} onScroll={(e) => { kept.current[depth] = e.currentTarget.scrollTop }}>{body}</div>
    </section>
  )
}

function Home({ all, places, onOpen, onFoundStop }: Props & { all: Mission[]; places: Places | null }) {
  const { query, set, go } = useExplore(), q = useDeferredValue(query), typed = q.trim().length > 0
  const spot = readPosition(q), found = useMemo(() => (typed ? search(q, all, places) : []), [q, typed, all, places])
  const pictures = all.reduce((n, m) => n + m.pictures, 0)
  const cards: { at: keyof typeof TITLES; icon: IconName; look: string; line: string }[] = [
    { at: 'missions', icon: 'rover', look: 'mission', line: all.length ? `${all.length} of them, with ${num(pictures)} pictures` : 'Loading…' },
    { at: 'sites', icon: 'site', look: 'site', line: 'The 2021 Starship shortlist, and ideas sent to NASA' },
    { at: 'ice', icon: 'ice', look: 'ice', line: 'Buried ice map, icy craters and glacier-like shapes' },
    { at: 'names', icon: 'name', look: 'name', line: places ? `${num(places.names.length)} mountains, craters, valleys and plains` : 'Loading…' },
    { at: 'sharp', icon: 'sharp', look: 'sharp', line: 'Where you can zoom in closest' },
  ]
  return (
    <>
      <label className="find" htmlFor="find"><Icon name="search" /><input id="find" type="search" value={query} autoComplete="off" spellCheck={false} enterKeyHint="search" placeholder="Name, or 39.85, -167.94" aria-label="Search by name, or by latitude and longitude"
        onChange={(e) => set({ query: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && query) { e.stopPropagation(); set({ query: '' }) }
          if (e.key === 'Enter') { const at = readPosition(query), top = at ? null : search(query, all, places, 1)[0]; if (at) onOpen(spotItem(at)); else if (top) { if (top.stop) onFoundStop(top.item.mission!, top.stop.id); else onOpen(top.item) } }
        }} /></label>
      {typed ? (
        <>
          <p className="soft count" role="status">{spot ? 'A position on Mars' : q.trim().length < 2 ? 'Keep typing.' : !places ? 'Loading the names…' : found.length ? `${found.length === 40 ? 'The first 40' : found.length} found` : 'Nothing found. Try another name, or a position with latitude first, like 39.85, -167.94.'}</p>
          <ul className="rows">
            {spot && <ItemRow i={spotItem(spot)} onOpen={onOpen} />}
            {found.map(({ item, stop }) => stop
              ? <Row key={`${item.id}${stop.id}`} icon={lookOf(item)} look="mission" name={stop.name} line={`On ${item.name}’s path`} onClick={() => onFoundStop(item.mission!, stop.id)} />
              : <ItemRow key={item.id} i={item} onOpen={onOpen} />)}
          </ul>
        </>
      ) : (
        <>
          <ul className="doors">
            {cards.map((c) => (
              <li key={c.at}><button onClick={() => go({ at: c.at })}>
                <i className={`mark ${c.look}`}><Icon name={c.icon} /></i><span><b>{TITLES[c.at]}</b><small>{c.line}</small></span><Icon name="next" />
                {c.at === 'missions' && <span className="strip" aria-hidden="true">{['curiosity', 'perseverance', 'insight', 'spirit', 'pathfinder'].map((k) => <img key={k} src={COVERS[k]} alt="" />)}</span>}
              </button></li>
            ))}
          </ul>
          <h3>Well-known places</h3>
          <ul className="tiles">{places && FAMOUS.map((id) => places.names.find((n) => n.id === id)!).map((i) => <li key={i.id}><button onClick={() => onOpen(i)}><img src={VIEWS[i.id]} alt="" width={160} height={106} loading="lazy" /><b>{i.name}</b></button></li>)}</ul>
          <p className="soft">These small pictures are taken from this map.</p>
          <From refs={[PLANET_COLOUR, PLANET_HEIGHTS]} />
        </>
      )}
    </>
  )
}

export const spotItem = ({ lon, lat }: { lon: number; lat: number }): Item => ({ id: `spot-${lon}-${lat}`, kind: 'spot', name: short(lon, lat), lon, lat, line: 'The position you typed' })

const Switch = ({ on, name, line, icon, look, onChange }: { on: boolean; name: string; line: string; icon: IconName; look: string; onChange: () => void }) => (
  <button className="switch" role="switch" aria-checked={on} aria-label={name} onClick={onChange}><i className={`mark ${look}`}><Icon name={icon} /></i><span><b>{name}</b><small>{line}</small></span><i className="knob" /></button>
)
function LayerList({ src, iceOn, ice, onIce, onLight, lightOn }: Props) {
  const { layers, toggle } = useExplore()
  return (
    <>
      <h3>Colour the ground</h3>
      <Switch on={iceOn} name="Buried ice" line="Signs of ice at three depths" icon="ice" look="heat" onChange={onIce} />
      {iceOn ? <div className="ice inset"><IceKey {...ice} /></div> : <From refs={SWIM} />}
      <Switch on={lightOn} name="Time of day" line="Sun, night, seasons and dust storms" icon="sun" look="sun" onChange={onLight} />
      <From refs={SKY} />
      <h3>Markers on the map</h3>
      {LAYERS.map((x) => <div key={x.l}><Switch on={layers[x.l]} name={x.name} line={x.line} icon={x.icon} look={x.look} onChange={() => toggle(x.l)} /><From refs={x.refs} /></div>)}
      <h3>The ground itself</h3>
      <p className="soft">Open any place to see which photos and heights were used there.</p>
      <From refs={[PLANET_COLOUR, PLANET_HEIGHTS, ...groundAt({ lon: 0, lat: 0 }, [], src.ctxBox).photo]} />
      <p className="soft">A marker with a number holds several places that are too close to show apart. Tap it to see them.</p>
    </>
  )
}

const KINDS = [['all', 'All'], ['moved', 'Rovers and helicopter'], ['stayed', 'Landers'], ['now', 'Working now']] as const

function PageOf({ page, ...p }: Props & { page: Page }) {
  const { back, go, places, layers, toggle } = useExplore(), { all } = useMissions()
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>('all'), [group, setGroup] = useState<Group | 'all'>('all'), [most, setMost] = useState(60)
  const icy = useMemo(() => places && [...places.ice].map((i) => ({ i, d: far(i, p.base) })).sort((a, b) => a.d - b.d), [places, p.base])
  const names = useMemo(() => places?.names.filter((n) => group === 'all' || n.group === group) ?? [], [places, group])
  const loading = <p className="soft" role="status">Loading…</p>
  if (page.at === 'home') return null
  if (page.at === 'item') return <ItemCard key={page.item.id} {...p} i={page.item} />
  if (page.at === 'group') return (
    <div className="page"><Head title={`${page.items.length} places here`} line="Too close together to show apart from this far out" onBack={back} onClose={p.onClose} />
      <ul className="rows">{page.items.slice(0, 100).map((i) => <ItemRow key={i.id} i={i} onOpen={p.onOpen} />)}</ul>
      {page.items.length > 100 && <p className="soft">These are the first 100. Zoom in to see the others.</p>}</div>
  )
  const shown = all.filter((m) => kind === 'all' || (kind === 'moved' ? m.km !== null : kind === 'stayed' ? m.km === null : m.status.startsWith('Active')))
  return (
    <div className="page">
      <Head title={TITLES[page.at]} onBack={back} onClose={p.onClose} />
      {page.at === 'missions' && <>
        <Chips label="Which ones" list={KINDS} on={kind} pick={setKind} />
        {!all.length && loading}
        <ul className="rows mission-list">{shown.map((m) => <Row key={m.id} picture={COVERS[m.id]} icon={m.kind} look="mission" name={m.name} line={missionLine(m)} end={m.other ? m.status.split(/[;,]/)[0] : `${num(m.pictures)} pictures`} onClick={() => p.onOpen(mission(m))} />)}</ul>
        {kind === 'all' && places && <><h3>Where two were aimed</h3><p className="soft">Planned landing areas. No craft stood at these points.</p>
          <ul className="rows">{places.targets.map((i) => <ItemRow key={i.id} i={i} onOpen={p.onOpen} />)}</ul></>}
      </>}
      {page.at === 'sites' && <>
        <p className="soft">Seven places from a 2021 study written with SpaceX. SpaceX hasn’t said which one it will use.</p>
        <From refs={[STUDY]} />
        <ul className="rows">{sites.map((i) => <ItemRow key={i.id} i={i} onOpen={p.onOpen} />)}
          <Row icon="zone" look="zone" name="NASA’s 2015 ideas" line="48 more areas, suggested at a workshop" onClick={() => go({ at: 'zones' })} /></ul>
      </>}
      {page.at === 'zones' && <>
        <p className="soft">Areas that people suggested to NASA in 2015 for landing and exploring. Three more had no position, so they aren’t here.</p>
        <From refs={[WORKSHOP]} />
        <Switch on={layers.zones} name="Show them on the map" line="48 round markers" icon="zone" look="zone" onChange={() => toggle('zones')} />
        {places ? <ul className="rows">{places.zones.map((i) => <Row key={i.id} icon="zone" look="zone" name={i.name} line={short(i.lon, i.lat)} onClick={() => p.onOpen(i)} />)}</ul> : loading}
      </>}
      {page.at === 'lands' && <>
        <p className="soft">Perseverance explores a crater that once held a lake. These are the parts of it that NASA’s Mars Trek points out.</p>
        <From refs={[TREK]} />
        {places ? <ul className="rows">{places.lands.map((i) => <ItemRow key={i.id} i={i} onOpen={p.onOpen} />)}</ul> : loading}
      </>}
      {page.at === 'names' && <>
        {places && group === 'all' && <ul className="rows"><Row picture={LANDS['land-western-delta-deposit']} icon="name" look="name" name={TITLES.lands} line="7 parts of the crater Perseverance explores" onClick={() => go({ at: 'lands' })} /></ul>}
        <Chips label="Kind of place" list={GROUPS} on={group} pick={(g) => { setGroup(g); setMost(60) }} />
        {places ? <><p className="soft count" role="status">{num(names.length)} places, largest first</p>
          <From refs={[NAME_LIST]} />
          <ul className="rows">{names.slice(0, most).map((i) => <ItemRow key={i.id} i={i} onOpen={p.onOpen} />)}</ul>
          {names.length > most && <div className="row"><button onClick={() => setMost(most + 100)}>Show 100 more</button></div>}</> : loading}
      </>}
      {page.at === 'ice' && <>
        <Switch on={p.iceOn} name="Buried ice" line="Colours the ground by signs of ice" icon="ice" look="heat" onChange={p.onIce} />
        {p.iceOn ? <div className="ice inset"><IceKey {...p.ice} /></div> : <From refs={SWIM} />}
        <Switch on={layers.glaciers} name="Glacier-like shapes" line="1,309 markers from a 2012 list" icon="glacier" look="glacier" onChange={() => toggle('glaciers')} />
        <From refs={[SOUNESS]} />
        <Switch on={layers.ice} name="Icy craters" line="22 markers" icon="ice" look="ice" onChange={() => toggle('ice')} />
        <From refs={[DUNDAS]} />
        <h3>New craters that uncovered ice, nearest to the base first</h3>
        {icy ? <ul className="rows">{icy.map(({ i, d }) => <Row key={i.id} icon="ice" look="ice" name={short(i.lon, i.lat)} line={`${num(d)} km from the base`} onClick={() => p.onOpen(i)} />)}</ul> : loading}
      </>}
      {page.at === 'sharp' && <>
        <p className="soft">All ground here is measured from orbit. In these areas it was measured most finely, so you can zoom in closest. Open a place to see its photos and heights at their source.</p>
        <ul className="rows">
          <Row picture={VIEWS['site-EM-16']} icon="site" look="site" name="Erebus Montes" line={`The first base. A height every ${p.src.streaming ? '1 m' : '2.5 m'}`} onClick={() => p.onSharp(-1)} />
          {p.src.zones.map((z, n) => { const m = all.find((x) => x.id === z.id); return m && <Row key={z.id} picture={COVERS[z.id]} icon={m.kind} look="mission" name={m.name} line={`A height every ${detailOf(z.max)}`} onClick={() => p.onSharp(n)} /> })}
        </ul>
        <h3>The ground at the first base</h3>
        <From what="Photos" refs={GROUND.base.photo} />
        <From what="Heights" refs={GROUND.base.heights} />
      </>}
    </div>
  )
}

/** One place: what it is, where, what is known about ice there, and a way to it. */
function ItemCard({ i, src, base, iceOn, onIce, onFly, onClose }: Props & { i: Item }) {
  const { back } = useExplore(), [map, setMap] = useState<IceMap | null | 'failed'>(null), [copied, setCopied] = useState('')
  const zone = i.kind === 'name' && (i.size ?? 0) > 60
  useEffect(() => { let on = true; loadIce().then((m) => { if (on) setMap(m) }, () => { if (on) setMap('failed') }); return () => { on = false } }, [])
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(''), 1800); return () => clearTimeout(t) }, [copied])
  const picture = LANDS[i.id === 'name-Jezero' ? 'land-jezero-crater' : i.id]
  const ground = groundAt(i, src.zones, src.ctxBox), d = far(i, base), values = map && map !== 'failed' ? map.at(i.lon, i.lat) : null
  return (
    <div className="page item">
      <Head title={i.name} line={i.line} onBack={back} onClose={onClose} />
      {picture && <figure className="cover"><img src={picture} alt={`${i.name}`} width={720} height={405} /><figcaption>Picture: <a href={i.refs![0][0]} target="_blank" rel="noreferrer">NASA’s Mars Trek</a></figcaption></figure>}
      {i.note && <p>{i.note}</p>}
      {i.origin && <p className="soft">Name: {i.origin}</p>}
      <div className="where"><span><b>{position(i.lon, i.lat)}</b><small>{d < 1 ? 'At the base' : `${num(d)} km from the base`}</small></span>
        <button onClick={() => navigator.clipboard.writeText(`${i.lat.toFixed(6)}, ${i.lon.toFixed(6)}`).then(() => setCopied('Copied'), () => setCopied('Couldn’t copy'))}>{copied || 'Copy'}</button></div>
      {i.refs && <From refs={i.refs} />}
      <h3>Signs of buried ice{zone ? ' at its middle' : ''}</h3>
      {values ? <dl className="depth-list">{DEPTHS.map((t, n) => <div key={t}><dt>{t}</dt><dd>{words(values[n])}{values[n] !== null && <small>{signed(values[n]!)}</small>}</dd></div>)}</dl>
        : <p className={map ? 'bad' : 'soft'} role="status">{map ? 'The ice map couldn’t load.' : 'Loading the ice map…'}</p>}
      <From refs={SWIM} />
      <p className="soft small">The study gives each spot a score from −1 (against ice) to +1 (for ice). The words are ours: strong signs start at 0.6, signs at 0.3 and weak signs at 0.1. Each spot is a square about 3 km wide, and the square next to it can read differently.</p>
      <h3>The ground you see here</h3>
      <From what="Photo" refs={ground.photo} />
      <From what="Heights" refs={ground.heights} />
      <div className="row"><button className="main" onClick={() => onFly(i)}>Show it on the map</button><button aria-pressed={iceOn} onClick={onIce}>{iceOn ? 'Hide the ice map' : 'Show the ice map'}</button></div>
    </div>
  )
}
