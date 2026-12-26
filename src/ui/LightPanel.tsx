import { useEffect, useRef, useState } from 'react'
import { clock, dayAt, SEASONS, skyAt, type Light, type Season } from '../mars/light'
import { Icon } from './Icons'

interface Props { light: Light; at: { lon: number; lat: number }; haze: number; onLight: (l: Light) => void; onClose: () => void }
/** Seconds for one Mars day while playing. */
const RUN = 24

/** Chooses the time of day, season and weather that the map is shown in. */
export function LightPanel({ light, at, haze, onLight, onClose }: Props) {
  const [playing, setPlaying] = useState(false), now = useRef(light)
  now.current = light
  useEffect(() => {
    if (!playing) return
    let last = performance.now(), id = 0
    const step = (t: number) => {
      if (t - last > 30) { onLight({ ...now.current, hour: (now.current.hour + ((t - last) / 1000) * (24 / RUN)) % 24 }); last = t }
      id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [playing, onLight])
  const { rise, set, share } = dayAt(light, at.lat, haze), high = Math.round((Math.asin(skyAt(light, at.lon, at.lat, haze).high) * 180) / Math.PI)
  return (
    <section className="card light" aria-label="Light">
      <div className="top"><h2>{clock(light.hour)}</h2><span className="soft">{high > 0 ? `Sun ${high}° up` : high > -8 ? 'Twilight' : 'Night'}</span><button className="x" onClick={onClose} aria-label="Back to the usual light"><Icon name="close" /></button></div>
      <div className="hour">
        <button onClick={() => setPlaying(!playing)}>{playing ? 'Stop' : 'Play a day'}</button>
        <input id="hour" type="range" min={0} max={23.75} step={0.25} value={light.hour} aria-label="Time of day" aria-valuetext={clock(light.hour)} onChange={(e) => { setPlaying(false); onLight({ ...light, hour: Number(e.target.value) }) }} />
      </div>
      <div className="chips" role="group" aria-label="Season">{(Object.keys(SEASONS) as Season[]).map((s) => <button key={s} className={light.season === s ? 'on' : ''} aria-pressed={light.season === s} onClick={() => onLight({ ...light, season: s })}>{SEASONS[s]}</button>)}</div>
      <div className="chips" role="group" aria-label="Weather">{[false, true].map((s) => <button key={String(s)} className={light.storm === s ? 'on' : ''} aria-pressed={light.storm === s} onClick={() => onLight({ ...light, storm: s })}>{s ? 'Dust storm' : 'Normal day'}</button>)}</div>
      <p role="status">Sunrise {clock(rise)}, sunset {clock(set)}.{light.storm && ` About ${Math.round(share * 100)}% of a normal day’s sunlight gets through.`}</p>
      <details><summary>How real is this?</summary><p className="soft">The sun’s path is worked out for the place where you’re building. Sky colours are matched to pictures from NASA’s rovers, taken in other parts of Mars. Brightness is our estimate, and night is drawn brighter than it would be so you can see the ground. Hills don’t cast shadows yet, only buildings, cables and pipes do.</p></details>
    </section>
  )
}
