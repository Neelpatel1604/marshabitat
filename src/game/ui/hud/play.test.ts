import { expect, it } from 'vitest'
import { apply, flowOf, join, newGame, tick } from '../../engine'
import { goalsOf, winGoals } from '../../rules/crew'
import { nextStep } from './next'

it('has useful advice on every day of a game that nobody plays', () => {
  let s = apply(join(newGame('ABCDEF', 7, { lon: 77.4, lat: 18.4 }), 'a', 'Ada').state, 'a', { type: 'start' }).state
  const said = new Set<string>()
  for (let i = 0; i < 90 && s.phase === 'playing'; i++) {
    const flow = flowOf(s), n = nextStep(s, flow, (s.crew.there ? winGoals : goalsOf)(s, flow))
    expect(n.text).not.toMatch(/NaN|undefined|Infinity|null/)
    // Advice with a button that the server would refuse is worse than none.
    if (n.act?.do === 'send') expect(apply(s, 'a', n.act.c).why).toBeUndefined()
    said.add(n.text)
    s = tick(s, 10)
  }
  expect([...said][0]).toContain('Place the reactor')
  expect(s.phase).toBe('lost')
})
