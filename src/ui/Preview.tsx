import { useEffect, useRef, useState } from 'react'
import { CATALOG, title, type Kind, type Placed } from '../plan/catalog'
import { cargo, loadingShip, payloadOf, shipName, standing, tonnes } from '../plan/growth'
import { LINKS, type LinkKind } from '../plan/links'
import { START, type Settings } from '../plan/settings'
import { usePlan } from '../plan/store'
import { BEDS, BEDS_AREA, PLANT_FUEL, rating, REACTOR, solarPower, supplies, WELL } from '../plan/supply'
import { Icon } from './Icons'
import { ModelView } from './ModelView'
import './preview.css'

const DOES: Record<Kind, string> = {
  starship: 'Brings everything your base is built from.',
  pad: 'A firm, level place for Starships to land.',
  habitat: 'A home where people live, sleep and work.',
  greenhouse: 'Grows fresh food for your crew.',
  storage: 'Keeps packed food, parts and tools.',
  solar: 'Makes power from sunlight.',
  reactor: 'Makes power day and night, even in dust storms.',
  well: 'Melts buried ice into water.',
  fuel: 'Makes fuel for the trip home from Mars air and water.',
  tanks: 'Holds the fuel for the trip home.',
  garage: 'Charges and shelters rovers and robots.',
  rover: 'Drives people around on Mars.',
  truck: 'Carries cargo from Starships to your base.',
  antenna: 'Keeps the base in touch with Earth.',
  digger: 'Moves soil to level the ground and cover habitats.',
  robot: 'Builds and looks after the base.',
}
const isLine = (k: Kind | LinkKind): k is LinkKind => k in LINKS
const num = (v: number) => v.toLocaleString('en', { maximumFractionDigits: v < 100 ? 1 : 0 })

function size(k: Kind) {
  if (k === 'starship') return '52 m tall, 9 m wide'
  if (k === 'rover') return '6 m long, 3.8 m tall'
  if (k === 'truck') return '6 m long, 3.6 m wide'
  if (k === 'robot') return '1.73 m tall'
  const { foot, height } = CATALOG[k]
  return `${!foot ? '' : foot.round ? `${foot.w} m across, ` : `${foot.w} × ${foot.d} m, `}${height} m tall`
}

/** The numbers the planner really counts with, for one object. */
function facts(k: Kind, lat: number, s: Settings): [string, string][] {
  const one = (kind: Kind): Placed => ({ id: kind, kind, n: 1, lon: 0, lat, heading: 0 })
  const alone = supplies([one(k)], [], { ...s, crew: BEDS }), t = tonnes(k, s), out: [string, string][] = [['Size', size(k)]]
  if (k === 'starship') return [...out, ['Carries', `${num(s.payload)} tonnes`]]
  out.push(['Weight', t ? `${num(t)} tonnes` : 'Made on Mars from soil'])
  if (k === 'solar') out.push(['Makes', `${num(solarPower(lat, 'year', s))} kW on average`])
  if (k === 'reactor') out.push(['Makes', `${REACTOR} kW`])
  if (k === 'well') out.push(['Makes', `${WELL} kg of water a day`])
  if (k === 'fuel') out.push(['Makes', `${num(PLANT_FUEL)} kg of fuel a day`], ['Uses power', `${num((PLANT_FUEL * s.energy) / 24)} kW`], ['Uses water', `${num(alone.water.fuel)} kg a day`])
  // Robots and rovers only draw power through a garage.
  const need = CATALOG[k].mobile ? supplies([one(k), one('garage')], []).power.year.need - supplies([one('garage')], []).power.year.need : alone.power.year.need
  if (need) out.push([CATALOG[k].mobile ? 'Charging' : 'Uses power', `${num(need)} kW`])
  if (k === 'greenhouse') out.push(['Feeds', `about ${num(BEDS_AREA / s.area)} people`], ['Grow lights', `${num(alone.power.year.lamps)} kW`], ['Uses water', `${num(alone.water.crops)} kg a day`])
  if (k === 'habitat') out.push(['Room for', `${BEDS} people`], ['Uses water', `${num(alone.water.people)} kg a day`])
  if (k === 'storage') out.push(['Holds', `${num(s.packed)} tonnes of food`])
  return out
}

/** The real model, which can be turned. A still picture stands in until it is there, or if it can't be drawn. */
function Model({ kind, picture }: { kind: Kind; picture: string }) {
  const host = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  useEffect(() => {
    let v: ModelView | null = null
    try { v = new ModelView(host.current!, kind, () => setReady(true), () => setReady(false)) } catch (e) { console.warn(e) }
    return () => { v?.dispose(); setReady(false) }
  }, [kind])
  const { name } = CATALOG[kind]
  return (
    <div className={`model${ready ? ' ready' : ''}`} ref={host} role="img" tabIndex={0} aria-label={ready ? `3D model of ${name}. Drag or use the arrow keys to turn it.` : name}>
      <img src={picture} alt="" draggable={false} />
      {ready && <span aria-hidden="true">Drag to turn</span>}
    </div>
  )
}

/** Whether the ship that would bring it has room. */
function Fits({ kind }: { kind: Kind }) {
  const { items, ships, settings, loading } = usePlan(), s = { ...START, ...settings }, t = tonnes(kind, s)
  if (kind === 'starship' || !t) return null
  const ship = loadingShip(loading, t, items, ships, s)
  if (!ship) return null
  const most = payloadOf(ship, s), left = most - cargo(ship.id, items, s), over = t - left, stands = standing(ship.id, items), name = stands ? title(stands) : shipName(ship, ships)
  return over > 1e-6
    ? <p className="fits over">Too heavy for {name} by {num(over)} tonnes. You can still place it.</p>
    : <p className="fits">Fits. {name} has {num(left)} of {num(most)} tonnes free.</p>
}

/** What something looks like and does, before it is placed. */
export function Preview({ kind, picture, onPlace, onBack, onClose }: { kind: Kind | LinkKind; picture: string; onPlace: () => void; onBack: () => void; onClose: () => void }) {
  const { items, settings } = usePlan(), s = { ...START, ...settings }, head = useRef<HTMLHeadingElement>(null)
  useEffect(() => { head.current?.focus({ preventScroll: true }); head.current?.closest('.card')?.scrollTo(0, 0) }, [kind])
  const line = isLine(kind), name = line ? LINKS[kind].name : CATALOG[kind].name, lat = items[0]?.lat ?? 39.85
  const more = line || kind !== 'solar' ? null : rating({ id: kind, kind, n: 1, lon: 0, lat, heading: 0 }, settings)
  return (
    <section className="card preview" aria-label={`About ${name}`}>
      <div className="top"><h2 ref={head} tabIndex={-1}>{name}</h2><button className="x" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
      {line
        ? <><div className="model"><img src={picture} alt="" /></div><p>{LINKS[kind].note}</p></>
        : <>
          <Model kind={kind} picture={picture} />
          <p className="does">{DOES[kind]}</p>
          <Fits kind={kind} />
          <dl>{facts(kind, lat, s).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="soft">{more ?? CATALOG[kind].note}</p>
        </>}
      <div className="row acts">
        <button className="main" onClick={onPlace}>{line ? 'Start drawing' : kind === 'starship' ? 'Choose where to land' : 'Place it'}</button>
        <button onClick={onBack}>Back</button>
      </div>
    </section>
  )
}
