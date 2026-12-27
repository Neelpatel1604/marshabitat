import { useEffect, useRef } from 'react'
import { over, played, sceneOf, usePlay, yearOf } from '../plan/play'
import { Icon } from './Icons'
import './play.css'

/** Tells what is happening while the plan plays, with one button to pause and go on. */
export function PlayCard({ onEnd, example }: { onEnd: () => void; /** Whether this is the example, which follows SpaceX's steps. */ example: boolean }) {
  const state = usePlay(), { list, running, run, start, first } = state, scene = sceneOf(state), bar = useRef<HTMLProgressElement>(null)
  useEffect(() => {
    const show = () => { if (bar.current) bar.current.value = played(usePlay.getState()) }
    show()
    if (!running) return
    const t = setInterval(show, 200)
    return () => clearInterval(t)
  }, [running, scene])
  if (!scene || !list) return null
  const ended = over(state)
  return (
    <section className="card play" aria-label="How the base grows">
      <div className="top"><h2>{yearOf(scene)}<small className="beta">Beta</small>{scene.day !== null && <small>Day {scene.day} after landing</small>}</h2><button className="x" onClick={onEnd} aria-label="Stop playing"><Icon name="close" /></button></div>
      <p role="status">{scene.text}</p>
      <progress ref={bar} max={1} aria-label="How much has played" />
      <button className="main" onClick={() => (ended ? start(list, first) : run(!running))}>{ended ? 'Play again' : running ? 'Pause' : 'Play'}</button>
      <small className="soft">{example ? 'SpaceX’s plan from May 2025, moved one launch window later. ' : ''}Shown much faster than real. Building times are our estimates.</small>
    </section>
  )
}
