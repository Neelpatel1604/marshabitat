import { Icon } from '../ui/Icons'
import { FAR, LONGEST, PACE } from './find'
import { WALK_SLOPE } from './astar'
import { useWalk } from './store'

const metres = (m: number) => (m >= 995 ? `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km` : `${Math.round(m)} m`)
export function minutes(m: number) {
  const t = Math.max(1, Math.round(m / PACE / 60))
  return t < 60 ? `${t} min` : `${Math.floor(t / 60)} h${t % 60 ? ` ${t % 60} min` : ''}`
}
const WHY = {
  busy: 'Finding a way…', near: 'Those two spots are too close together.', far: `That’s too far to walk. Choose spots less than ${LONGEST / 1000} km apart.`,
  from: 'The start is on ground that’s too steep. Choose another start.', to: 'The end is on ground that’s too steep. Choose another end.',
  none: 'We found no safe way between them. Steep ground is in between.', unknown: 'We couldn’t read the heights there. Check your connection and try again.',
}

/** What a route on foot is like. onWalk is left out where the ground is too blurry to stand on. */
export function RouteCard({ onWalk, onClose }: { onWalk?: () => void; onClose: () => void }) {
  const { picking, route: r, state, on, from, start, going } = useWalk()
  return (
    <section className={`card route${picking ? ' picking' : ''}`} aria-label="Safe route">
      <div className="top"><h2>Safe route</h2><button className="x" onClick={onClose} aria-label="Close the route"><Icon name="close" /></button></div>
      {picking && <p role="status">{picking === 'from' ? 'Tap the ground where the walk starts.' : `Now tap where ${on ? 'you want to go' : 'it ends'}.`}</p>}
      {state && <p role="status" className={state === 'busy' ? '' : 'bad'}>{WHY[state]}</p>}
      {r && <>
        <p className="long" role="status"><strong>{metres(r.length)}</strong> on foot, about <strong>{minutes(r.length)}</strong></p>
        {!going && <dl>
          <dt>Straight line</dt><dd>{metres(r.straight)}</dd>
          <dt>Steepest part</dt><dd>{r.rough ? 'About ' : ''}{r.steepest.toFixed(r.rough ? 0 : 1)}°, limit {WALK_SLOPE}°</dd>
          {r.away !== null && <><dt>From a Starship</dt><dd>Up to {metres(r.away)}</dd></>}
        </dl>}
        {r.steepest > WALK_SLOPE && <p className="warn">This is the best way we found, but part of it is steeper than {WALK_SLOPE}°.</p>}
        {r.away !== null && r.away > FAR && <p className="warn">It goes more than {FAR / 1000} km from a Starship. NASA’s first Moon crews stay within that, so an hour of emergency oxygen gets them back.</p>}
        {r.rough && <p className="warn">An estimate only. Heights here are {r.rough} m apart{r.guessed && r.rough < 100 ? ' and estimated from photos by AI' : ''}, so steep banks can be missed.</p>}
      </>}
      {!picking && !going && state !== 'busy' && <div className="row">
        {r && onWalk && <button className="main" onClick={onWalk}><Icon name="walk" />Walk it</button>}
        <button onClick={() => start(on ? from : null)}>Choose again</button>
      </div>}
      {r && !going && <details><summary>How this works</summary><p className="soft">It looks for the shortest way on foot that keeps to slopes of {WALK_SLOPE}° or less, NASA’s limit for walks on Artemis III, and goes round what you’ve built. Time is at {PACE} m a second. Loose sand and large rocks aren’t checked. The path search comes from <a href="https://github.com/NASASpaceHacks/NASASpaceHacks2026" target="_blank" rel="noopener">Marswalk</a> by Team NASASpaceHacks.</p></details>}
    </section>
  )
}
