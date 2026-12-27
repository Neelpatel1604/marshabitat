import { useEffect, useRef } from 'react'
import { Icon, type IconName } from './Icons'
import { STEPS, useTour, type Step } from './tourSteps'

const touch = () => matchMedia('(pointer: coarse)').matches

const TEXT: Record<Step, { icon: IconName; title: string; text: () => string }> = {
  welcome: { icon: 'planet', title: 'Welcome to Mars', text: () => 'Plan a base on the real planet, built from spacecraft photos and heights. This short tour shows you around.' },
  move: { icon: 'plus', title: 'Move around', text: () => (touch() ? 'Drag to move and pinch to zoom. The buttons at the side tilt the view, turn it and take you back to the planet.' : 'Drag to move, scroll to zoom, and hold the right mouse button to turn. The buttons on the right do the same.') },
  explore: { icon: 'explore', title: 'Explore real places', text: () => 'Follow the rovers, compare places to land and see where ice may be. Every place links to its source.' },
  base: { icon: 'living', title: 'See an example base', text: () => 'This one stands at Erebus Montes, one of the places studied for Starship. Everything is at real size.' },
  check: { icon: 'supplies', title: 'Check that it works', text: () => 'The plan’s card counts water, air, food and power, checks if it’s safe for people, and shows how the base grows.' },
  build: { icon: 'landing', title: 'Build your own', text: () => 'Land a Starship first, anywhere on Mars. Then add whatever it carries from the Build bar. Your plan is saved in this browser.' },
}
const OWN = { title: 'Your base', text: 'This is the plan you already have. The tour doesn’t change it.' }

/** busy: something else is open, which a phone has no room for beside the tour. own: the plan is the visitor's, not the example. */
interface Props { busy: boolean; own: boolean; onStep: (step: number) => void; onEnd: () => void; onEmpty: () => void }

/** The first-visit tour: a small card that walks through the real app, which stays usable all along. */
export function Tour({ busy, own, onStep, onEnd, onEmpty }: Props) {
  const step = useTour((s) => s.step), title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [step])
  if (step === null) return null
  const id = STEPS[step], t = TEXT[id], mine = own && id === 'base', last = step === STEPS.length - 1
  return (
    <section className={`tour${busy ? ' busy' : ''}`} role="dialog" aria-label="Tour">
      <div className="tour-top">
        <i><Icon name={t.icon} /></i>
        <h2 ref={title} tabIndex={-1}><small>{step + 1} of {STEPS.length}</small>{mine ? OWN.title : t.title}</h2>
        <button className="x" onClick={onEnd} aria-label="Close the tour"><Icon name="close" /></button>
      </div>
      <p>{mine ? OWN.text : t.text()}</p>
      <div className="dots" aria-hidden="true">{STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}</div>
      <div className="row">
        {step === 0 ? <button onClick={onEnd}>Skip tour</button> : <button onClick={() => onStep(step - 1)}>Back</button>}
        {last && !own && <button onClick={onEmpty}>Start empty</button>}
        <button className="main" onClick={() => (last ? onEnd() : onStep(step + 1))}>{last ? (own ? 'Done' : 'Keep example') : step === 0 ? 'Start tour' : 'Next'}</button>
      </div>
    </section>
  )
}
