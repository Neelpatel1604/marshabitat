import { Audio, Video } from '@remotion/media'
import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Easing, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { END, SHOTS, SITE, type Line, type Shot } from './script'

const INK = '#f8ece0', SOFT = '#d9bfa9', RUST = '#e2683f', DARK = '#1a100c'
const hold = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const out = Easing.bezier(0.16, 1, 0.3, 1)
const FONT = "'Overpass Variable', system-ui, sans-serif"
const useTall = () => { const { width, height } = useVideoConfig(); return height > width }

/** Words that rise into place one after the other, and fade together. */
const Words = ({ text, length, style }: { text: string; length: number; style: CSSProperties }) => {
  const frame = useCurrentFrame()
  return (
    <div style={{ ...style, opacity: interpolate(frame, [length - 12, length], [1, 0], hold) }}>
      {text.split(' ').map((w, i) => (
        <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', opacity: interpolate(frame, [i * 3, i * 3 + 14], [0, 1], hold), translate: `0px ${interpolate(frame, [i * 3, i * 3 + 20], [34, 0], { ...hold, easing: out })}px` }}>{w} </span>
      ))}
    </div>
  )
}

const Big = ({ line }: { line: Line }) => {
  const tall = useTall(), length = line.to - line.from
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', padding: tall ? '0 80px 380px' : '0 120px 110px', background: 'linear-gradient(to top, #000b, #0000 46%)' }}>
      <Words text={line.text} length={length} style={{ fontSize: tall ? 104 : 96, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2, color: INK, maxWidth: tall ? 920 : 1250, textShadow: '0 4px 40px #000a' }} />
      {line.small && <Sequence from={14} layout="none"><Words text={line.small} length={length - 14} style={{ marginTop: 22, fontSize: tall ? 46 : 40, fontWeight: 500, lineHeight: 1.25, color: INK, textShadow: '0 2px 20px #000c' }} /></Sequence>}
    </AbsoluteFill>
  )
}

const Clip = ({ name, style }: { name: string; style?: CSSProperties }) => <Video src={staticFile(`shots/${name}.mp4`)} muted style={{ width: '100%', height: '100%', objectFit: 'cover', ...style }} />

/** A model in the studio. The tall video shows the middle of the wide picture, and its edges melt into the dark. */
const Model = ({ shot }: { shot: Shot }) => {
  const frame = useCurrentFrame(), tall = useTall(), { name, job } = shot.model!
  const fade = 'linear-gradient(to bottom, #0000, #000 16%, #000 84%, #0000)'
  const text = (
    <div style={{ opacity: interpolate(frame, [4, 14, shot.length - 7, shot.length], [0, 1, 1, 0], hold), translate: `${interpolate(frame, [4, 26], [-46, 0], { ...hold, easing: out })}px 0px` }}>
      <div style={{ width: interpolate(frame, [6, 30], [0, 96], { ...hold, easing: out }), height: 7, background: RUST, marginBottom: 22 }} />
      <div style={{ fontSize: tall ? 128 : 104, fontWeight: 800, letterSpacing: -3, lineHeight: 1, color: INK }}>{name}</div>
      <div style={{ marginTop: 14, fontSize: tall ? 54 : 44, fontWeight: 500, lineHeight: 1.2, color: SOFT }}>{job}</div>
    </div>
  )
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {tall
        ? <div style={{ position: 'absolute', left: 0, right: 0, top: 330, height: 850, overflow: 'hidden', maskImage: fade, WebkitMaskImage: fade }}><Clip name={`studio-${shot.clip}`} style={{ position: 'absolute', width: 1511, height: 850, left: (1080 - 1511) / 2, maxWidth: 'none' }} /></div>
        : <Clip name={`studio-${shot.clip}`} />}
      <AbsoluteFill style={{ justifyContent: 'flex-end', padding: tall ? '0 80px 400px' : '0 110px 92px', background: tall ? undefined : 'linear-gradient(to top right, #000c, #0000 42%)' }}>{text}</AbsoluteFill>
    </AbsoluteFill>
  )
}

/** The app as it is, with a caption on a tab that slides in. */
const App = ({ shot, children }: { shot: Shot; children: ReactNode }) => {
  const frame = useCurrentFrame(), tall = useTall()
  return (
    <AbsoluteFill>
      {children}
      <div style={{ position: 'absolute', left: tall ? 30 : '50%', right: tall ? 190 : undefined, top: tall ? 275 : 54, translate: `${tall ? '0px' : '-50%'} ${interpolate(frame, [5, 24], [-60, 0], { ...hold, easing: out })}px`, opacity: interpolate(frame, [5, 14, shot.length - 8, shot.length], [0, 1, 1, 0], hold), padding: tall ? '26px 34px 20px' : '22px 44px 16px', borderRadius: 22, background: INK, color: DARK, fontSize: tall ? 56 : 56, fontWeight: 800, letterSpacing: -1, lineHeight: 1.1, whiteSpace: tall ? 'normal' : 'nowrap', textAlign: 'center', boxShadow: '0 12px 50px #0009' }}>{shot.app}</div>
    </AbsoluteFill>
  )
}

const TheEnd = () => {
  const frame = useCurrentFrame(), tall = useTall()
  const show = (at: number): CSSProperties => ({ opacity: interpolate(frame, [at, at + 16], [0, 1], hold), translate: `0px ${interpolate(frame, [at, at + 26], [30, 0], { ...hold, easing: out })}px` })
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: INK, padding: tall ? '0 70px 160px' : '0 120px 40px', background: `rgba(8,4,3,${interpolate(frame, [30, 80], [0, 0.66], hold)})` }}>
      <div style={{ ...show(44), fontSize: tall ? 136 : 138, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>{END.title}</div>
      <div style={{ ...show(62), marginTop: 28, fontSize: tall ? 58 : 56, fontWeight: 500, color: SOFT }}>{END.line}</div>
      <div style={{ ...show(84), marginTop: 64, padding: tall ? '26px 34px 20px' : '24px 44px 18px', borderRadius: 22, background: RUST, color: '#fff', fontSize: tall ? 42 : 46, fontWeight: 700 }}>{SITE}</div>
      <div style={{ ...show(96), marginTop: 22, fontSize: tall ? 44 : 38, fontWeight: 600 }}>{END.where}</div>
      <div style={{ ...show(108), position: 'absolute', left: tall ? 80 : 200, right: tall ? 80 : 200, bottom: tall ? 330 : 44, fontSize: tall ? 30 : 24, lineHeight: 1.35, color: SOFT }}>{END.small}</div>
    </AbsoluteFill>
  )
}

/** A short flash of light on the big cuts. */
const Flash = ({ at }: { at: number }) => <AbsoluteFill style={{ background: '#ffd9bd', opacity: interpolate(useCurrentFrame(), [at - 1, at, at + 9], [0, 0.42, 0], hold) }} />

export const Intro = () => {
  const frame = useCurrentFrame(), kind = useTall() ? 'tall' : 'wide'
  return (
    <AbsoluteFill style={{ background: '#000', fontFamily: FONT }}>
      {SHOTS.map((s) => (
        <Sequence key={s.clip} name={s.clip} from={s.from} durationInFrames={s.length} premountFor={30}>
          {s.model ? <Model shot={s} /> : s.app ? <App shot={s}><Clip name={`${kind}-${s.clip}`} /></App> : <Clip name={`${kind}-${s.clip}`} />}
          {s.lines?.map((l) => <Sequence key={l.from} from={l.from} durationInFrames={l.to - l.from}><Big line={l} /></Sequence>)}
        </Sequence>
      ))}
      <Sequence name="end" from={END.from}><TheEnd /></Sequence>
      <Flash at={450} /><Flash at={930} />
      <AbsoluteFill style={{ background: '#000', opacity: interpolate(frame, [0, 26, 1776, 1799], [1, 0, 0, 1], hold) }} />
      <Audio src={staticFile('music.wav')} />
    </AbsoluteFill>
  )
}
