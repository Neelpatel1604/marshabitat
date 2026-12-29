import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addLog } from '../rules/kit'
import { newGame } from '../rules/start'
import type { GameState } from '../types'

const hook = vi.hoisted(() => ({ state: null as unknown }))
vi.mock('../net/room', () => ({ useGame: { getState: () => ({ state: hook.state }), subscribe: () => () => {} } }))

const game = (): GameState => ({ ...newGame('ABCDEF', 1, { lon: 0, lat: 0 }), phase: 'playing' })
const after = (f: (s: GameState) => void, was = game()) => { const s = structuredClone(was); f(s); return [was, s] as const }

describe('sounds for a change', async () => {
  const { soundsFor, windOf } = await import('./sound')
  const heard = (f: (s: GameState) => void, was?: GameState) => soundsFor(...after(f, was), 'me')
  it('is silent on joining and when nothing happened', () => {
    expect(soundsFor(null, game(), 'me')).toEqual([])
    expect(heard((s) => { s.day = 5 })).toEqual([])
  })
  it('follows the tone of new log lines', () => {
    expect(heard((s) => addLog(s, 'good', 'Built.'))).toEqual(['done'])
    expect(heard((s) => addLog(s, 'warn', 'Low.'))).toEqual(['warn'])
    expect(heard((s) => { addLog(s, 'warn', 'Low.'); addLog(s, 'bad', 'Out.'); addLog(s, 'bad', 'Out.') })).toEqual(['alarm'])
  })
  it('plays a message only for somebody else', () => {
    expect(heard((s) => addLog(s, 'info', 'Hi', 'you'))).toEqual(['message'])
    expect(heard((s) => addLog(s, 'info', 'Hi', 'me'))).toEqual([])
    expect(heard((s) => addLog(s, 'info', 'Day 10.'))).toEqual([])
  })
  it('plays placing, landing, events and the end', () => {
    const item = { id: 'a', kind: 'well' as const, n: 1, lon: 0, lat: 0, heading: 0, built: 0, health: 1 }
    expect(heard((s) => { s.items.push(item); addLog(s, 'info', 'Placed.', 'you') })).toEqual(['placed'])
    expect(heard((s) => { s.items.push(item); s.ships.push({ id: 's', window: 0, lands: 0, landed: true, manifest: { kinds: {}, stores: {}, crew: 0 }, item: 'a' }) })).toEqual(['landing'])
    const event = { id: 'e', from: 0, until: 9, strength: .7, text: '' }
    expect(heard((s) => s.events.push({ ...event, kind: 'storm' }))).toEqual(['warn'])
    expect(heard((s) => s.events.push({ ...event, kind: 'leak' }))).toEqual(['alarm'])
    expect(heard((s) => { s.phase = 'lost'; addLog(s, 'bad', 'Over.') })).toEqual(['lost'])
  })
  it('blows harder in a storm, and only while playing', () => {
    const s = game()
    expect(windOf(s)).toBe(0)
    s.events.push({ id: 'e', kind: 'storm', from: 0, until: 9, strength: .7, text: '' })
    expect(windOf(s)).toBe(.7)
    s.day = 9; expect(windOf(s)).toBe(0)
    s.phase = 'won'; expect(windOf(s)).toBeNull()
  })
})

describe('player', () => {
  let made = 0, opened = 0, clock = { currentTime: 0, state: 'running' }
  beforeEach(() => {
    made = 0; opened = 0; vi.resetModules()
    const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} })
    const node = () => ({ gain: param(), frequency: param(), Q: param(), connect() {}, start() { made++ }, stop() {} })
    vi.stubGlobal('document', { hidden: false })
    vi.stubGlobal('AudioContext', class {
      currentTime = 0; state = 'running'; sampleRate = 100; destination = {}
      constructor() { opened++; clock = this }
      createGain = node; createOscillator = node; createBiquadFilter = node; createBufferSource = node; createDynamicsCompressor = node
      createBuffer = () => ({ getChannelData: () => new Float32Array(4) })
      resume = async () => { this.state = 'running' }
      suspend = async () => { this.state = 'suspended' }
    })
  })
  const disk = (v: string | null, set = vi.fn()) => { vi.stubGlobal('localStorage', { getItem: () => v, setItem: set }); return set }
  it('stays shut until a tap, and never doubles an alarm', async () => {
    disk(null)
    const { play, setMuted } = await import('./sound')
    play('alarm'); expect(opened).toBe(0)
    setMuted(false); expect(opened).toBe(1)
    play('alarm'); expect(made).toBe(6)
    clock.currentTime = 1; play('alarm'); play('warn'); expect(made).toBe(6)
    clock.currentTime = 3; play('alarm'); expect(made).toBe(12)
  })
  it('remembers that it is off', async () => {
    const set = disk('off'), { play, muted, setMuted } = await import('./sound')
    expect(muted()).toBe(true); play('click'); expect(opened).toBe(0)
    setMuted(false); play('click'); expect(made).toBe(1); expect(set).toHaveBeenLastCalledWith('mars-sound', 'on')
    setMuted(true); play('landing'); expect(made).toBe(1); expect(set).toHaveBeenLastCalledWith('mars-sound', 'off')
  })
  it('works when nothing may be stored', async () => {
    const no = () => { throw new Error('blocked') }
    vi.stubGlobal('localStorage', { getItem: no, setItem: no })
    const { muted, setMuted } = await import('./sound')
    expect(muted()).toBe(false); setMuted(true); expect(muted()).toBe(true)
  })
})
