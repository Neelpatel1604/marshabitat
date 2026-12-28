import { Audio, Video } from '@remotion/media'
import type { CSSProperties } from 'react'
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { SITE } from './tour-script'

/** Thirty seconds with words and music, and no voice. Every cut is on a beat: 24 frames. */
export const DEMO = 900
const INK = '#f8ece0', SOFT = '#d9bfa9', RUST = '#e2683f'
const hold = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const, out = Easing.bezier(0.16, 1, 0.3, 1)

interface Cut { clip: string; from: number; length: number; /** First frame used from the clip. */ start: number; rate?: number; words?: string; name?: string; app?: boolean; /** The opening words, large and in the middle. */ hook?: boolean }
const MODELS = [['robot', 'Robots'], ['digger', 'Diggers'], ['rover', 'Rovers'], ['reactor', 'Reactors'], ['well', 'Ice wells'], ['fuel', 'Fuel plants'], ['greenhouse', 'Greenhouses'], ['habitat', 'Habitats']]
export const CUTS: Cut[] = [
  { clip: 'tour-wide-dive', from: 0, length: 108, start: 84, rate: 2.2, words: 'Design a city on Mars', hook: true },
  { clip: 'tour-wide-landing', from: 108, length: 72, start: 30, words: 'Land a Starship' },
  { clip: 'tour-wide-lift', from: 180, length: 48, start: 4, words: 'Unload it' },
  ...MODELS.map(([clip, name], i) => ({ clip: `studio-${clip}`, from: 228 + i * 24, length: 24, start: 30, rate: 1.6, name })),
  { clip: 'tour-wide-power', from: 420, length: 72, start: 2, words: 'Set up power' },
  { clip: 'tour-wide-homes', from: 492, length: 72, start: 14, words: 'Build homes' },
  { clip: 'tour-wide-join', from: 564, length: 72, start: 90, words: 'Connect it all', app: true },
  { clip: 'tour-wide-check', from: 636, length: 72, start: 128, words: 'Could people live there?', app: true },
  { clip: 'tour-wide-whole', from: 708, length: 60, start: 0, words: 'Your city, on Mars' },
  { clip: 'tour-wide-dusk', from: 768, length: 132, start: 60, rate: 2.4 },
]

const Words = ({ cut }: { cut: Cut }) => {
  const frame = useCurrentFrame(), last = cut.length, show = interpolate(frame, [2, 7, last - 4, last], [0, 1, 1, 0], hold), rise = interpolate(frame, [2, 15], [30, 0], { ...hold, easing: out })
  const place: CSSProperties = cut.hook ? { left: 60, right: 60, top: 440 } : cut.app ? { left: 620, right: 150, bottom: 138 } : { left: 100, right: 100, bottom: 92 }
  return (
    <div style={{ position: 'absolute', ...place, display: 'flex', justifyContent: 'center', opacity: show, translate: `0px ${rise}px` }}>
      <div style={{ padding: cut.app ? '24px 44px 14px' : 0, borderRadius: 22, background: cut.app ? '#1a100cf2' : undefined, color: INK, fontSize: cut.hook ? 172 : cut.app ? 72 : 112, fontWeight: 800, letterSpacing: cut.app ? -2 : -3.5, lineHeight: 1.05, whiteSpace: 'nowrap', textShadow: cut.app ? undefined : '0 4px 34px #000d, 0 1px 5px #0009' }}>{cut.words}</div>
    </div>
  )
}

const Name = ({ name }: { name: string }) => {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(to top right, #000d, #0000 44%)' }}>
      <div style={{ position: 'absolute', left: 96, bottom: 76, opacity: interpolate(frame, [0, 4], [0, 1], hold), translate: `${interpolate(frame, [0, 11], [-44, 0], { ...hold, easing: out })}px 0px`, textShadow: '0 3px 26px #000' }}>
        <div style={{ width: interpolate(frame, [0, 13], [0, 110], { ...hold, easing: out }), height: 8, background: RUST, marginBottom: 22 }} />
        <div style={{ fontSize: 124, fontWeight: 800, letterSpacing: -4, lineHeight: 1, color: INK }}>{name}</div>
      </div>
    </AbsoluteFill>
  )
}

const End = () => {
  const frame = useCurrentFrame()
  const show = (at: number): CSSProperties => ({ opacity: interpolate(frame, [at, at + 10], [0, 1], hold), translate: `0px ${interpolate(frame, [at, at + 18], [30, 0], { ...hold, easing: out })}px` })
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: INK, paddingBottom: 60, background: `rgb(11 6 5 / ${interpolate(frame, [0, 16], [0, 0.6], hold)})` }}>
      <div style={{ ...show(2), fontSize: 136, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>Mars Habitat Planner</div>
      <div style={{ ...show(12), marginTop: 50, padding: '24px 50px 16px', borderRadius: 22, background: '#a9482a', fontSize: 70, fontWeight: 800, letterSpacing: -0.5 }}>{SITE}</div>
      <div style={{ ...show(22), marginTop: 32, fontSize: 38, fontStyle: 'italic' }}>Built by neelbuilds.com</div>
      <div style={{ ...show(28), position: 'absolute', left: 200, right: 200, bottom: 44, fontSize: 25, color: SOFT }}>Not connected with SpaceX or NASA. Map data: NASA, ESA, USGS, Esri and others.</div>
    </AbsoluteFill>
  )
}

export const Demo = () => {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill style={{ background: '#000', fontFamily: "'Overpass Variable', system-ui, sans-serif" }}>
      {CUTS.map((c) => (
        <Sequence key={c.clip} name={c.clip} from={c.from} durationInFrames={c.length} premountFor={20}>
          <Video src={staticFile(`shots/${c.clip}.mp4`)} muted objectFit="cover" trimBefore={c.start} playbackRate={c.rate ?? 1} style={{ width: '100%', height: '100%' }} />
          {c.words && !c.app && <AbsoluteFill style={{ background: 'linear-gradient(to top, #000a, #0000 36%)' }} />}
          {c.words && <Words cut={c} />}
          {c.name && <Name name={c.name} />}
        </Sequence>
      ))}
      <Sequence from={794}><End /></Sequence>
      <AbsoluteFill style={{ background: '#000', opacity: interpolate(frame, [DEMO - 12, DEMO - 1], [0, 1], hold) }} />
      <Audio src={staticFile('music-demo.wav')} />
    </AbsoluteFill>
  )
}
