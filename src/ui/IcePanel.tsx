import { DEPTHS, words, type IceMap } from '../mars/ice'
import { SWIM } from '../explore/cite'
import { From } from './From'
import { Icon } from './Icons'

export interface IceView { map: IceMap | null; failed: boolean; depth: number; onDepth: (d: number) => void; at: { lon: number; lat: number } }

export const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`

/** Chooses a depth, explains the ice colours, and reads them out for the middle of the map. */
export function IceKey({ map, failed, depth, onDepth, at }: IceView) {
  const v = map?.at(at.lon, at.lat)[depth]
  return (
    <>
      <div className="depths" role="group" aria-label="Depth">
        {DEPTHS.map((d, i) => <button key={d} className={i === depth ? 'on' : ''} aria-pressed={i === depth} onClick={() => onDepth(i)}>{d}</button>)}
      </div>
      <div className="scale" aria-hidden="true"><i /><span>Against</span><span>Unclear</span><span>For</span></div>
      <p role="status">{failed ? <span className="bad">The ice map couldn’t load. Turn it off and on to try again.</span>
        : v === undefined ? 'Loading the ice map…' : <>Middle of the map: <b>{words(v)}</b>{v !== null && ` (${signed(v)})`}</>}</p>
      <p className="soft">Each square is about 3 km wide, so this helps choose an area, not an exact spot to drill. Nobody has drilled here to check.</p>
      <From refs={SWIM} />
    </>
  )
}

export function IcePanel({ onClose, ...view }: IceView & { onClose: () => void }) {
  return (
    <section className="card ice" aria-label="Buried ice">
      <div className="top"><h2>Signs of buried ice</h2><button className="x" onClick={onClose} aria-label="Close ice view"><Icon name="close" /></button></div>
      <IceKey {...view} />
    </section>
  )
}
