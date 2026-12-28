import { useEffect, type ReactNode } from 'react'
import type { OrbitView } from '../mars/camera'
import { Icon } from '../ui/Icons'
import { WALK_SLOPE } from './astar'
import { useWalk } from './store'
import './walk.css'

const KEYS: Record<string, 'ahead' | 'back' | 'left' | 'right'> = { KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' }
const touch = () => matchMedia('(pointer: coarse)').matches

interface Props { orbit: OrbitView; place: string | undefined; slope: number; busy: boolean; soft: boolean; map: ReactNode; card: ReactNode; low: boolean; onLow: () => void; onLeave: () => void; onRoute: () => void }

/** Everything on the screen while somebody walks on the ground. */
export function WalkView({ orbit, place, slope, busy, soft, map, card, low, onLow, onLeave, onRoute }: Props) {
  const { fast, made, set } = useWalk()
  useEffect(() => { orbit.fast = fast }, [orbit, fast])
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof Element && !!e.target.closest('input, textarea, select'))
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift') orbit.fast = true
      const k = KEYS[e.code]
      if (!k || typing(e)) return
      e.preventDefault(); orbit.keys.add(k); orbit.onChange()
    }
    const up = (e: KeyboardEvent) => { if (e.key === 'Shift') orbit.fast = useWalk.getState().fast; const k = KEYS[e.code]; if (k) orbit.keys.delete(k) }
    const stop = () => orbit.keys.clear()
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', stop)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', stop); stop() }
  }, [orbit])
  return (
    <div className="walk">
      <div className="walk-top">
        <button className="leave" onClick={onLeave}><Icon name="back" />Back to map</button>
        <p><strong>{place ?? 'On Mars'}</strong><span className={slope > WALK_SLOPE ? 'warned' : ''}>{Number.isNaN(slope) ? '' : `Slope here ${slope > WALK_SLOPE ? Math.ceil(slope) : Math.round(slope)}°${slope > WALK_SLOPE ? `, over NASA’s ${WALK_SLOPE}° limit for walking` : ''}`}</span>{busy ? <span>Loading detail…</span> : soft && <span>Soft photo here: 5 m dots</span>}</p>
        <div className="compare" role="group" aria-label="Ground close to you">
          <div>
            <button aria-pressed={!made} onClick={() => set({ made: false })}>Mars data only</button>
            <button aria-pressed={made} onClick={() => set({ made: true })}>Add made-up detail</button>
          </div>
          <small>{made ? 'Small rocks, sand and bumps near you are made up. Hills, slopes and routes still come from Mars data.' : 'This is all that photos and heights from orbit can show. Nothing is made up.'}</small>
        </div>
      </div>
      <div className="walk-side">{card}{map}</div>
      <div className="walk-bar">
        <p className="hint">{touch() ? 'Drag to look around. Tap the ground to walk there.' : 'Drag to look around. Click the ground to walk there, or use W A S D.'}</p>
        <div>
          <button aria-pressed={fast} onClick={() => set({ fast: !fast })}>{fast ? 'Fast' : 'Walking pace'}</button>
          <button onClick={onRoute}><Icon name="route" />Safe route</button>
          <button aria-pressed={low} onClick={onLow}>Low sun</button>
        </div>
      </div>
    </div>
  )
}
