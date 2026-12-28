import { Audio, Video } from '@remotion/media'
import type { CSSProperties } from 'react'
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { VOICE } from './voice'
import { CARDS, END, LENGTH, PAPERS, SITE, TIMED, type Line, type Timed } from './tour-script'

const INK = '#f8ece0', SOFT = '#d9bfa9', RUST = '#e2683f', SKY = '#9fd0ec'
const hold = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const out = Easing.bezier(0.16, 1, 0.3, 1), inOut = Easing.bezier(0.65, 0, 0.25, 1)
const useTall = () => { const { width, height } = useVideoConfig(); return height > width }
const Clip = ({ name, style }: { name: string; style?: CSSProperties }) => <Video src={staticFile(`shots/${name}.mp4`)} muted objectFit="cover" style={{ width: '100%', height: '100%', ...style }} />

/** What is said, at the bottom. Over the app it sits on a plate, beside the app's own panel. */
const Say = ({ line, app, high }: { line: Line; app?: boolean; high?: boolean }) => {
  const frame = useCurrentFrame(), tall = useTall(), length = line.to - line.from
  const show = interpolate(frame, [0, 7, length - 5, length], [0, 1, 1, 0], hold), rise = interpolate(frame, [0, 14], [16, 0], { ...hold, easing: out })
  const place: CSSProperties = tall ? { left: 60, right: 60, top: app ? 330 : undefined, bottom: app ? undefined : 360 } : app ? { left: 660, right: 140, bottom: high ? 318 : 142 } : { left: 200, right: 200, bottom: 84 }
  return (
    <div style={{ position: 'absolute', ...place, display: 'flex', justifyContent: 'center', opacity: show, translate: `0px ${rise}px` }}>
      <div style={{ padding: app ? '18px 34px 12px' : 0, borderRadius: 18, background: app ? '#1a100cf0' : undefined, color: INK, fontSize: tall ? 60 : app ? 46 : 56, fontWeight: 700, lineHeight: 1.18, letterSpacing: -0.8, textAlign: 'center', textWrap: 'balance', textShadow: app ? undefined : '0 3px 22px #000d, 0 1px 4px #000a' }}>{line.text}</div>
    </div>
  )
}

/** A model in the studio. The tall video shows the middle of the wide picture, and its edges melt into the dark. */
const Model = ({ clip, model: [name, job], length }: { clip: string; model: [string, string]; length: number }) => {
  const frame = useCurrentFrame(), tall = useTall(), fade = 'linear-gradient(to bottom, #0000, #000 16%, #000 84%, #0000)'
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {tall
        ? <div style={{ position: 'absolute', left: 0, right: 0, top: 400, height: 850, overflow: 'hidden', maskImage: fade, WebkitMaskImage: fade }}><Clip name={`studio-${clip}`} style={{ position: 'absolute', width: 1511, height: 850, left: (1080 - 1511) / 2, maxWidth: 'none' }} /></div>
        : <Clip name={`studio-${clip}`} />}
      <AbsoluteFill style={{ background: 'linear-gradient(to top right, #000d, #0000 44%)' }} />
      <div style={{ position: 'absolute', left: tall ? 80 : 96, bottom: tall ? 440 : 84, textShadow: '0 3px 26px #000', opacity: interpolate(frame, [2, 9, length - 4, length], [0, 1, 1, 0], hold), translate: `${interpolate(frame, [2, 18], [-34, 0], { ...hold, easing: out })}px 0px` }}>
        <div style={{ width: interpolate(frame, [3, 20], [0, 84], { ...hold, easing: out }), height: 6, background: RUST, marginBottom: 18 }} />
        <div style={{ fontSize: tall ? 104 : 88, fontWeight: 800, letterSpacing: -2.5, lineHeight: 1, color: INK }}>{name}</div>
        <div style={{ marginTop: 10, fontSize: tall ? 46 : 38, fontWeight: 500, color: SOFT }}>{job}</div>
      </div>
    </AbsoluteFill>
  )
}

/** Five cards lie apart. Then they all go into one planet. */
const Gather = ({ scene, kind }: { scene: Timed; kind: string }) => {
  const frame = useCurrentFrame(), tall = useTall(), { width, height } = useVideoConfig(), l = scene.lines, go = l[4].from - 4
  // Maps, ice, and then three things in one sentence.
  const third = (l[3].to - l[3].from) / 4.4, comes = [l[1].from + 4, l[2].from + 4, l[3].from + 2, l[3].from + 2 + third, l[3].from + 2 + third * 2]
  const spots = tall ? [[0.29, 0.2, -5], [0.71, 0.27, 4], [0.29, 0.4, 3], [0.71, 0.48, -4], [0.36, 0.62, 5]] : [[0.19, 0.27, -5], [0.5, 0.22, 2], [0.81, 0.28, 5], [0.31, 0.61, 4], [0.69, 0.62, -4]]
  const w = tall ? 430 : 500, h = tall ? 300 : 330
  return (
    <AbsoluteFill style={{ background: '#0b0605' }}>
      <Sequence from={go} layout="none">
        <AbsoluteFill style={{ opacity: interpolate(frame, [go + 6, go + 26], [0, 1], hold), scale: `${interpolate(frame, [go + 6, go + 46], [0.82, 1], { ...hold, easing: out })}` }}><Clip name={`${kind}-globe`} /></AbsoluteFill>
      </Sequence>
      {CARDS.map((name, i) => {
        const start = go + i * 3, k = interpolate(frame, [start, start + 26], [0, 1], { ...hold, easing: inOut }), pop = interpolate(frame, [comes[i], comes[i] + 18], [0, 1], { ...hold, easing: out })
        const [x, y, turn] = spots[i], drift = Math.sin(frame / 40 + i * 2) * 7
        return (
          <div key={name} style={{ position: 'absolute', left: -w / 2, top: -h / 2, width: w, height: h, opacity: pop * interpolate(k, [0.75, 1], [1, 0], hold), transform: `translate(${interpolate(k, [0, 1], [x * width, width / 2])}px, ${interpolate(k, [0, 1], [y * height + drift, height / 2])}px) rotate(${turn * (1 - k)}deg) scale(${(0.86 + pop * 0.14) * (1 - k * 0.86)})`, borderRadius: 18, overflow: 'hidden', background: '#1d120e', boxShadow: '0 18px 60px #000c, 0 0 0 2px #ffffff2e' }}>
            {name === 'Research papers'
              ? <div style={{ padding: '26px 28px', display: 'grid', gap: 14 }}>{PAPERS.map((p) => <div key={p} style={{ display: 'flex', gap: 14, alignItems: 'center', color: INK, fontSize: tall ? 25 : 28, fontWeight: 600 }}><div style={{ width: 28, height: 36, flex: 'none', borderRadius: 3, background: `repeating-linear-gradient(${INK} 0 3px, #a89484 3px 5px)` }} />{p}</div>)}</div>
              : <Img src={staticFile(`cards/${name.toLowerCase().replace(' ', '-')}.jpg`)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '13px 22px 8px', background: '#1a100cf2', color: SKY, fontSize: 32, fontWeight: 800 }}>{name}</div>
          </div>
        )
      })}
    </AbsoluteFill>
  )
}

const TheEnd = () => {
  const frame = useCurrentFrame(), tall = useTall()
  const show = (at: number): CSSProperties => ({ opacity: interpolate(frame, [at, at + 16], [0, 1], hold), translate: `0px ${interpolate(frame, [at, at + 24], [30, 0], { ...hold, easing: out })}px` })
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: INK, padding: tall ? '0 70px 200px' : '0 120px 60px', background: `rgb(11 6 5 / ${interpolate(frame, [0, 26], [0, 0.62], hold)})` }}>
      <div style={{ ...show(6), fontSize: tall ? 126 : 128, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>{END.title}</div>
      <div style={{ ...show(20), marginTop: 26, fontSize: tall ? 52 : 46, fontWeight: 500, color: SOFT }}>{END.line}</div>
      <div style={{ ...show(34), marginTop: 56, padding: tall ? '26px 40px 18px' : '22px 46px 15px', borderRadius: 20, background: '#a9482a', fontSize: tall ? 58 : 60, fontWeight: 800, letterSpacing: -0.5 }}>{SITE}</div>
      <div style={{ ...show(48), marginTop: 30, fontSize: tall ? 40 : 34, fontStyle: 'italic', color: INK }}>{END.by}</div>
      <div style={{ ...show(60), position: 'absolute', left: tall ? 80 : 200, right: tall ? 80 : 200, bottom: tall ? 330 : 44, fontSize: tall ? 30 : 24, lineHeight: 1.35, color: SOFT }}>{END.small}</div>
    </AbsoluteFill>
  )
}

/** One scene after another. A scene with a voice plays it, and the music steps back. */
export const Tour = () => {
  const frame = useCurrentFrame(), kind = useTall() ? 'tall' : 'wide', last = TIMED.at(-1)!, title = last.lines.at(-1)!.to + 8
  return (
    <AbsoluteFill style={{ background: '#000', fontFamily: "'Overpass Variable', system-ui, sans-serif" }}>
      {TIMED.map((s) => (
        <Sequence key={s.id} name={s.id} from={s.from} durationInFrames={s.length} premountFor={30}>
          {s.id === 'scattered' ? <Gather scene={s} kind={`tour-${kind}`} /> : s.cuts.map((c) => (
            <Sequence key={c.clip} name={c.clip} from={c.from} durationInFrames={c.length} premountFor={30}>
              {c.model ? <Model clip={c.clip} model={c.model} length={c.length} /> : <Clip name={`tour-${kind}-${c.clip}`} />}
            </Sequence>
          ))}
          {!s.cuts[0].app && !s.cuts[0].model && <AbsoluteFill style={{ background: 'linear-gradient(to top, #0009, #0000 34%)' }} />}
          {/* The names of the objects already say it. */}
          {!s.cuts[0].model && s.lines.map((l) => <Sequence key={l.from} name={l.text} from={l.from} durationInFrames={l.to - l.from}><Say line={l} app={s.cuts.filter((c) => c.from <= l.from + 4).at(-1)?.app} high={s.cuts.some((c) => c.clip === 'photo' && c.from < l.to - 8 && c.from + c.length > l.from)} /></Sequence>)}
          {s === last && <Sequence from={title}><TheEnd /></Sequence>}
          {VOICE[s.id]?.length === s.lines.length && s.lines.map((l, i) => <Sequence key={i} from={l.from} layout="none"><Audio src={staticFile(`voice/${s.id}-${i}.wav`)} /></Sequence>)}
        </Sequence>
      ))}
      <AbsoluteFill style={{ background: '#000', opacity: interpolate(frame, [0, 24, LENGTH - 22, LENGTH - 1], [1, 0, 0, 1], hold) }} />
      <Audio src={staticFile('music-tour.wav')} volume={Object.keys(VOICE).length ? 0.2 : 0.6} />
    </AbsoluteFill>
  )
}
