import { DEPTHS, words, type IceMap } from '../mars/ice'

interface Props { map: IceMap | null; failed: boolean; depth: number; onDepth: (d: number) => void; at: { lon: number; lat: number }; onClose: () => void }

/** Explains the ice colours, and reads them out for the middle of the map. */
export function IcePanel({ map, failed, depth, onDepth, at, onClose }: Props) {
  const v = map?.at(at.lon, at.lat)[depth]
  return (
    <section className="card ice" aria-label="Buried ice">
      <div className="top"><h2>Signs of buried ice</h2><button className="x" onClick={onClose} aria-label="Close ice view">×</button></div>
      <div className="depths" role="group" aria-label="Depth">
        {DEPTHS.map((d, i) => <button key={d} className={i === depth ? 'on' : ''} aria-pressed={i === depth} onClick={() => onDepth(i)}>{d}</button>)}
      </div>
      <div className="scale" aria-hidden="true"><i /><span>Against</span><span>Unclear</span><span>For</span></div>
      <p role="status">{failed ? <span className="bad">The ice map couldn’t load. Close this and try again.</span>
        : v === undefined ? 'Loading the ice map…' : <>Middle of the map: <b>{words(v)}</b>{v !== null && ` (${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)})`}</>}</p>
      <p className="soft">Each square is about 3 km wide, so this helps choose an area, not an exact spot to drill. Nobody has drilled here to check.</p>
    </section>
  )
}
