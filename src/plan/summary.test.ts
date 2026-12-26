import { expect, test } from 'vitest'
import { example } from './example'
import { changed, counts, summary } from './summary'

const base = { name: '', settings: {}, ...example() }
const get = (p: typeof base, name: string) => summary(p).find((r) => r.name === name)!.value
test('the example sums up as its panels do', () => {
  expect(get(base, 'First cargo leaves')).toBe('2031')
  expect(get(base, 'Base ready for people')).toBe('2039')
  expect(get(base, 'First crew leaves')).toBe('2039, 4 people')
  expect(get(base, 'Safety checks passed')).toBe('5 of 6')
  expect(get(base, 'Checks that fail')).toBe('Radiation')
  expect(get(base, 'Short of supplies')).toBe('Nothing (for 4)')
  expect(get(base, 'Too close together')).toBe('None')
})
test('an empty plan sums up without breaking', () => {
  const none = { name: '', settings: {}, items: [], links: [], ships: [] }
  expect(get(none, 'First cargo leaves')).toBe('Not planned')
  expect(summary(none).map((r) => r.name)).toEqual(summary(base).map((r) => r.name))
})
test('lists what differs', () => {
  const other = { ...base, settings: { flight: 120 }, items: base.items.filter((p) => p.kind !== 'greenhouse') }
  expect(changed(base, other)).toEqual([{ name: 'Flight time each way', a: '180 days', b: '120 days' }])
  expect(counts(base, other).find((r) => r.name === 'Greenhouse')).toEqual({ name: 'Greenhouse', a: 1, b: 0 })
  expect(get(other as typeof base, 'Safety checks passed')).toBe('6 of 6')
})
