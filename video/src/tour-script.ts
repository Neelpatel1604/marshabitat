import { VOICE } from './voice.ts'

/** Everything the longer video says and shows, in order. Change words and times here. */
export const FPS = 30, SITE = 'mars.neelbuilds.com'

export interface Shot {
  clip: string
  /** How much of its scene it takes, next to the other shots. */
  share: number
  /** A model in the dark studio, with its name and what it does. */
  model?: [name: string, job: string]
  /** The app's own buttons are in the picture, so the words keep clear of them. */
  app?: boolean
  /** The sentence it begins with. Without this, the shots between share the time. */
  at?: number
}
export interface Scene {
  id: string
  /** With a voice, a scene can be a little shorter, or as long as the voice needs. */
  seconds: number
  say: string[]
  shots: Shot[]
}

export const SCENES: Scene[] = [
  {
    id: 'intro', seconds: 8, shots: [{ clip: 'planet', share: 1 }],
    say: ['This is Mars Habitat Planner.', 'Design a city on Mars, on the real planet, in your browser.'],
  },
  {
    id: 'scattered', seconds: 17, shots: [{ clip: 'globe', share: 1 }],
    say: ['What we know about Mars is scattered.', 'Maps are in one place.', 'Ice is in another.', 'Landing sites, rover paths and research papers are somewhere else.', 'Here, it’s all in one place.'],
  },
  {
    id: 'real', seconds: 14, shots: [{ clip: 'dive', share: 1 }],
    say: ['This is the real Mars.', 'Fly from space right down to the ground.', 'The hills and craters come from spacecraft photos and measured heights.', 'Nothing is made up.'],
  },
  {
    id: 'explore', seconds: 17, shots: [{ clip: 'path', share: 5, app: true }, { clip: 'photo', share: 3.6, app: true, at: 2 }, { clip: 'ice', share: 4.2, app: true, at: 3 }, { clip: 'site', share: 4.2, app: true, at: 4 }],
    say: ['Explore it.', 'Follow the path Curiosity drove,', 'and open the pictures it took.', 'See where scientists think ice is buried.', 'Compare places that scientists picked for a landing.'],
  },
  {
    id: 'land', seconds: 11, shots: [{ clip: 'land', share: 5.4, app: true }, { clip: 'landing', share: 4.8 }],
    say: ['Then plan your base.', 'Land a Starship first. It brings everything you build with.', 'Choose where, when, and how much it carries.'],
  },
  {
    id: 'parts', seconds: 14 * 3, shots: [
      { clip: 'robot', share: 1, model: ['Robot team', 'Builds before anyone arrives'] },
      { clip: 'digger', share: 1, model: ['Digger', 'Moves the soil'] },
      { clip: 'truck', share: 1, model: ['Cargo truck', 'Carries things to the base'] },
      { clip: 'rover', share: 1, model: ['Crew rover', 'Takes people further out'] },
      { clip: 'reactor', share: 1, model: ['Reactor', 'Power, day and night'] },
      { clip: 'solar', share: 1, model: ['Solar field', 'Power from the sun'] },
      { clip: 'well', share: 1, model: ['Ice well', 'Turns buried ice into water'] },
      { clip: 'fuel', share: 1, model: ['Fuel plant', 'Makes fuel for the way home'] },
      { clip: 'tanks', share: 1, model: ['Fuel tanks', 'Keep the fuel cold'] },
      { clip: 'habitat', share: 1, model: ['Habitat', 'A home for four people'] },
      { clip: 'greenhouse', share: 1, model: ['Greenhouse', 'Grows fresh food'] },
      { clip: 'antenna', share: 1, model: ['Antenna', 'Talks to Earth'] },
      { clip: 'garage', share: 1, model: ['Garage', 'Shelter and charging'] },
      { clip: 'storage', share: 1, model: ['Storage', 'Food, tools and parts'] },
    ],
    say: [],
  },
  {
    id: 'check', seconds: 13.8, shots: [{ clip: 'join', share: 5.4, app: true }, { clip: 'check', share: 8.6, app: true, at: 1 }],
    say: ['Join it all with roads, cables and pipes.', 'Then check your plan. Is there enough water, air, food and power?', 'And is it safe to send people yet?'],
  },
  {
    id: 'grow', seconds: 20, shots: [{ clip: 'fleet', share: 3.6 }, { clip: 'lift', share: 3, at: 1 }, { clip: 'truck', share: 2.6 }, { clip: 'power', share: 3.2, at: 2 }, { clip: 'homes', share: 3.2 }, { clip: 'whole', share: 3.8 }],
    say: ['Press Play, and watch it grow.', 'Starships land, and robots unload them.', 'A base appears, years before the first person arrives.', 'It follows SpaceX’s plan from May 2025, one launch window later.'],
  },
  {
    id: 'end', seconds: 15.5, shots: [{ clip: 'dusk', share: 1 }],
    say: ['All of it is free, in your browser.', 'Build your own city on Mars.'],
  },
]
export const END = { title: 'Mars Habitat Planner', line: 'Design a city on the real Mars', by: 'Built by neelbuilds.com', small: 'Not connected with SpaceX or NASA. Play is a beta. Map data: NASA, ESA, USGS, Esri and others.' }
/** What each card in the second scene stands for. Pictures are in video/public/cards. */
export const CARDS = ['Maps', 'Ice', 'Landing sites', 'Rover paths', 'Research papers'] as const
export const PAPERS = ['Golombek and others, 2021', 'Morgan and others, 2025', 'Souness and others, 2012', 'Dundas and others, 2014']

/** What the voice reads in a scene. For the objects, their names and what they do. */
export const read = (s: Scene) => (s.shots[0].model ? s.shots.map((x) => `${x.model![0]}. ${x.model![1]}.`) : s.say)

const frames = (s: number) => Math.round(s * FPS), sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
export interface Line { from: number; to: number; text: string }
export interface Timed extends Scene { from: number; length: number; lines: Line[]; cuts: (Shot & { from: number; length: number })[] }
/** Works out when everything happens. Each sentence takes as long as the voice, or as its letters. The last scene leaves room for the title. */
export const TIMED: Timed[] = (() => {
  let from = 0
  return SCENES.map((s, n) => {
    const last = n === SCENES.length - 1, texts = read(s), voice = VOICE[s.id]?.length === texts.length ? VOICE[s.id] : null
    let lines: Line[], length: number, cuts: Timed['cuts']
    if (s.shots[0].model) {
      // An object stays for three seconds, or longer if the voice needs it.
      const each = texts.map((_, i) => frames(Math.max(s.seconds / texts.length, voice ? voice[i] + 0.7 : 0)))
      cuts = s.shots.map((x, i) => ({ ...x, from: sum(each.slice(0, i)), length: each[i] }))
      lines = cuts.map((c, i) => ({ from: c.from + 8, to: c.from + c.length, text: texts[i] })); length = sum(each)
    } else {
      const lead = n ? 0.3 : 0.8, tail = last ? 6.8 : 0.45, size = texts.map((t) => t.length + 14), room = s.seconds * (voice ? 0.81 : 1) - lead - tail
      const talk = voice ?? size.map((x) => (x / sum(size)) * room), gap = voice ? Math.max(0.28, (room - sum(voice)) / texts.length) : 0
      let l = lead
      lines = texts.map((text, i) => { const from = frames(l); l += talk[i] + gap; return { from, to: frames(l), text } }); length = frames(l + tail)
      // A shot begins with its sentence. The ones between share the time.
      const start = s.shots.map((x, i) => (i ? x.at === undefined ? null : lines[x.at].from - 4 : 0))
      cuts = s.shots.map((x) => ({ ...x, from: 0, length: 0 }))
      for (let i = 0; i < cuts.length;) {
        let j = i + 1; while (j < cuts.length && start[j] === null) j++
        const end = j < cuts.length ? start[j]! : length, all = sum(s.shots.slice(i, j).map((x) => x.share)), begin = start[i]!; let c = begin
        for (; i < j; i++) { const next = i === j - 1 ? end : c + Math.round((s.shots[i].share / all) * (end - begin)); cuts[i].from = c; cuts[i].length = next - c; c = next }
      }
    }
    const t = { ...s, from, length, lines, cuts }
    from += length
    return t
  })
})()
/** X takes at most 140 seconds from a free account. */
export const LENGTH = TIMED.at(-1)!.from + TIMED.at(-1)!.length
