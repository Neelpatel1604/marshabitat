/** Everything the video says and shows, in order. Change words and times here. Times are in frames, 30 to a second. */
export const FPS = 30, LENGTH = 1800
export const SITE = 'marshabitat.neel-patel2004.workers.dev'

export interface Line { from: number; to: number; text: string; small?: string }
export interface Shot {
  clip: string; from: number; length: number
  /** A model in the dark studio, with its name and what it does. */
  model?: { name: string; job: string }
  /** The app itself is on screen, so words go on a bar and cover nothing. */
  app?: string
  lines?: Line[]
}

export const SHOTS: Shot[] = [
  { clip: 'planet', from: 0, length: 165, lines: [{ from: 18, to: 150, text: 'What would it take to build a city on Mars?' }] },
  { clip: 'dive', from: 165, length: 285, lines: [{ from: 22, to: 112, text: 'Start with the real Mars.' }, { from: 128, to: 268, text: 'Every hill is real.', small: 'Heights and photos measured from orbit' }] },
  { clip: 'starship', from: 450, length: 84, model: { name: 'Starship', job: 'Brings the cargo' } },
  { clip: 'robot', from: 534, length: 72, model: { name: 'Robots', job: 'Build before anyone arrives' } },
  { clip: 'digger', from: 606, length: 60, model: { name: 'Digger', job: 'Moves the soil' } },
  { clip: 'rover', from: 666, length: 60, model: { name: 'Crew rover', job: 'Explores further out' } },
  { clip: 'well', from: 726, length: 60, model: { name: 'Ice well', job: 'Turns buried ice into water' } },
  { clip: 'habitat', from: 786, length: 72, model: { name: 'Habitat', job: 'A home for four people' } },
  { clip: 'greenhouse', from: 858, length: 72, model: { name: 'Greenhouse', job: 'Grows fresh food' } },
  { clip: 'place', from: 930, length: 135, app: 'Place it on real ground' },
  { clip: 'years', from: 1065, length: 165, app: 'Watch it grow, year by year' },
  { clip: 'safe', from: 1230, length: 150, app: 'Check supplies and safety' },
  { clip: 'base', from: 1380, length: 210, lines: [{ from: 16, to: 98, text: 'Robots go first.' }, { from: 108, to: 196, text: 'People follow when it’s safe.' }] },
  { clip: 'dusk', from: 1590, length: 210 },
]
export const END = { from: 1590, title: 'Mars Habitat Planner', line: 'Plan your base on the real Mars', where: 'Free, in your browser', small: 'An independent project, not connected with SpaceX, Tesla or NASA. Map data: NASA, ESA, USGS, Esri and others.' }
