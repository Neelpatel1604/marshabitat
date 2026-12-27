import { useEffect } from 'react'
import { lasts, sceneOf, usePlay, yearOf } from '../plan/play'
import { Icon } from './Icons'
import './play.css'

/** Tells what happens in each step of the plan, with buttons to pause and to go through them. */
export function PlayCard({ onEnd }: { onEnd: () => void }) {
  const { list, at, running, go, run, start } = usePlay(), scene = sceneOf({ list, at }), last = !!list && at === list.length - 1
  useEffect(() => {
    if (!running || !scene) return
    const t = setTimeout(() => (last ? run(false) : go(at + 1)), last ? 400 : lasts(scene))
    return () => clearTimeout(t)
  }, [running, scene, at, last, go, run])
  if (!scene || !list) return null
  return (
    <section className="card play" aria-label="How the base grows">
      <div className="top"><h2>{yearOf(scene)}{scene.day !== null && <small>Day {scene.day} after landing</small>}</h2><button className="x" onClick={onEnd} aria-label="Stop playing"><Icon name="close" /></button></div>
      <p role="status">{scene.text}</p>
      <progress value={at + 1} max={list.length} aria-label={`Step ${at + 1} of ${list.length}`} />
      <div className="row">
        <button onClick={() => { run(false); go(at - 1) }} disabled={!at}>Back</button>
        {last ? <button className="main" onClick={() => start(list)}>Play again</button> : <button className="main" onClick={() => run(!running)}>{running ? 'Pause' : 'Play'}</button>}
        {last ? <button onClick={onEnd}>Done</button> : <button onClick={() => { run(false); go(at + 1) }}>Next</button>}
      </div>
    </section>
  )
}
