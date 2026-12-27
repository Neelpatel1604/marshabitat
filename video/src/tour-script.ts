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
  /** Seconds to skip at the start of the clip. */
  skip?: number
}
export interface Scene {
  id: string
  /** Without a voice. With one, the scene is as long as the recording and a short breath. */
  seconds: number
  /** Length of video/public/voice/<id>.wav in seconds, once it is recorded. */
  voice?: number
  say: string[]
  shots: Shot[]
}

export const SCENES: Scene[] = [
  {
    id: 'question', seconds: 7.5, shots: [{ clip: 'planet', share: 1 }],
    say: ['I got curious about one question.', 'If people really go to Mars, where would you put a city?'],
  },
  {
    id: 'scattered', seconds: 17, shots: [{ clip: 'globe', share: 1 }],
    say: ['So I started looking.', 'The maps were in one place.', 'The ice was in another.', 'Landing sites, rover paths, research papers, all somewhere else.', 'So I put what I found in one place, and built this.'],
  },
  {
    id: 'real', seconds: 14, shots: [{ clip: 'dive', share: 1 }],
    say: ['This is the real Mars.', 'You can fly from space right down to the ground.', 'The hills and craters come from spacecraft photos and measured heights.', 'Nothing is made up.'],
  },
  {
    id: 'explore', seconds: 17, shots: [{ clip: 'path', share: 5, app: true }, { clip: 'photo', share: 3.6, app: true }, { clip: 'ice', share: 4.2, app: true }, { clip: 'site', share: 4.2, app: true }],
    say: ['You can explore it.', 'Follow the path Curiosity drove,', 'and open the pictures it took.', 'See where scientists think ice is buried.', 'Compare places that scientists picked for a landing.'],
  },
  {
    id: 'land', seconds: 11, shots: [{ clip: 'land', share: 4.8, app: true }, { clip: 'landing', share: 6.2 }],
    say: ['Then you plan.', 'First you land a Starship, because everything has to come from somewhere.', 'Then you build.'],
  },
  {
    id: 'parts', seconds: 21, shots: [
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
    say: ['Robots and diggers.', 'Trucks and a rover.', 'Reactors and solar for power.', 'Ice wells for water.', 'A fuel plant for the way home.', 'Habitats, a greenhouse, an antenna.'],
  },
  {
    id: 'check', seconds: 14, shots: [{ clip: 'join', share: 5.4, app: true }, { clip: 'check', share: 8.6, app: true }],
    say: ['And it tells you if your plan works.', 'Is there enough water, air, food and power?', 'Is it safe to send people yet?'],
  },
  {
    id: 'grow', seconds: 18.5, shots: [{ clip: 'fleet', share: 3.6 }, { clip: 'lift', share: 3 }, { clip: 'truck', share: 2.6 }, { clip: 'power', share: 2.9 }, { clip: 'homes', share: 3 }, { clip: 'whole', share: 3.4 }],
    say: ['Then press Play and watch it grow.', 'Ships land, robots unload them,', 'and a base appears, years before the first person arrives.', 'It follows SpaceX’s own steps, just a bit later.'],
  },
  {
    id: 'curious', seconds: 18.5, shots: [{ clip: 'dusk', share: 1 }],
    say: ['I’m not a space company.', 'I’m just curious, and I wanted to see what it would take.', 'Try it, and build your own city on Mars.'],
  },
]
export const END = { title: 'Mars Habitat Planner', line: 'Plan your base on the real Mars', by: 'Built by neelbuilds.com', small: 'A personal project, not connected with SpaceX or NASA. Play is a beta. Map data: NASA, ESA, USGS, Esri and others.' }
/** What each card in the second scene stands for. Pictures are in video/public/cards. */
export const CARDS = ['Maps', 'Ice', 'Landing sites', 'Rover paths', 'Research papers'] as const
export const PAPERS = ['Golombek and others, 2021', 'Morgan and others, 2025', 'Souness and others, 2012', 'Dundas and others, 2014']

const frames = (s: number) => Math.round(s * FPS)
export interface Line { from: number; to: number; text: string }
export interface Timed extends Scene { from: number; length: number; lines: Line[]; cuts: (Shot & { from: number; length: number })[] }
/** Works out when everything happens. Longer sentences stay longer. The last scene leaves room for the title. */
export const TIMED: Timed[] = (() => {
  let from = 0
  return SCENES.map((s, n) => {
    const last = n === SCENES.length - 1, length = frames(s.voice ? s.voice + (last ? 6 : 0.7) : s.seconds)
    const lead = n ? 6 : 20, talk = frames(s.voice ?? s.seconds - (last ? 8.5 : 0.7)) - (s.voice ? 0 : lead)
    const size = s.say.map((t) => t.length + 14), all = size.reduce((a, b) => a + b, 0), share = s.shots.reduce((a, b) => a + b.share, 0)
    let l = s.voice ? 0 : lead, c = 0
    const lines = s.say.map((text, i) => { const from = Math.round(l); l += (size[i] / all) * talk; return { from, to: Math.round(l), text } })
    const cuts = s.shots.map((x) => { const from = Math.round(c); c += (x.share / share) * length; return { ...x, from, length: Math.round(c) - from } })
    const t = { ...s, from, length, lines, cuts }
    from += length
    return t
  })
})()
export const LENGTH = TIMED.at(-1)!.from + TIMED.at(-1)!.length
