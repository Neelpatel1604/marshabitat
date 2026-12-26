import type { View } from './mars/camera'

export interface Place { id: string; name: string; note: string; view: View; candidate?: boolean; /** Size of the area in metres, from its middle. */ radius: number; tag?: string }

const site = (id: string, name: string, lon: number, lat: number, note: string): Place => ({
  id, name, note, candidate: true, radius: 30e3, view: { lon, lat, range: 60000, heading: 0, tilt: 45 },
})

/** Candidate sites are the 2021 shortlist in Golombek et al., LPSC abstract 2420. */
export const PLACES: Place[] = [
  {
    id: 'erebus', name: 'Erebus Montes', candidate: true, radius: 30e3, tag: 'First base',
    note: 'First base area, next to candidate site EM-16.',
    view: { lon: -167.952, lat: 39.858, range: 3400, heading: 18, tilt: 68 },
  },
  site('ap1', 'Arcadia AP-1', -157.9, 39.8, 'Shortlisted landing site. Judged the safest on its landform.'),
  site('ap9', 'Arcadia AP-9', -156.65, 40.02, 'Shortlisted landing site with the thickest ice signal in its group.'),
  site('pm1', 'Phlegra PM-1', 163.95, 35.23, 'Shortlisted landing site, the furthest south of the four.'),
  { id: 'olympus', name: 'Olympus Mons', note: 'The tallest volcano known in the solar system.', radius: 300e3, view: { lon: -133.8, lat: 17.2, range: 1.25e6, heading: 0, tilt: 42 } },
  { id: 'valles', name: 'Valles Marineris', note: 'A canyon system about 4,000 km long.', radius: 900e3, view: { lon: -70, lat: -12.5, range: 1.1e6, heading: -40, tilt: 40 } },
  { id: 'gale', name: 'Gale Crater', note: 'Landing area of the Curiosity rover.', radius: 80e3, view: { lon: 137.6, lat: -5.4, range: 230000, heading: 0, tilt: 45 } },
  { id: 'jezero', name: 'Jezero Crater', note: 'Landing area of the Perseverance rover.', radius: 30e3, view: { lon: 77.5, lat: 18.4, range: 90000, heading: 0, tilt: 45 } },
]

/** Beyond this distance the view counts as the whole planet. */
const WHOLE = 4e6

/** The place the view is centred on, 'planet' from far out, or null in between places. */
export function placeAt(v: { lon: number; lat: number; range: number }): Place | 'planet' | null {
  if (v.range > WHOLE) return 'planet'
  const rad = Math.PI / 180
  let best: Place | null = null, near = Infinity
  for (const p of PLACES) {
    const a = Math.sin(((p.view.lat - v.lat) * rad) / 2) ** 2
      + Math.cos(p.view.lat * rad) * Math.cos(v.lat * rad) * Math.sin(((p.view.lon - v.lon) * rad) / 2) ** 2
    const d = 2 * 3396190 * Math.asin(Math.min(1, Math.sqrt(a)))
    // From high up, a small drag covers many kilometres, so allow more room.
    if (d < near && d < Math.max(p.radius, v.range * 0.25)) { best = p; near = d }
  }
  return best
}

/** The whole 2021 shortlist, with ranks and heights from the same study. */
export const SITES = ([
  ['EM-16', 'Erebus Montes', -167.97, 39.89, 'First', 3.9, 'The best signs of shallow ice of the three Erebus Montes sites in the study. The first base here is planned beside it, because the ground close by is mapped in the finest detail.'],
  ['AP-1', 'Arcadia Planitia', -157.9, 39.8, 'First', 3.9, 'Judged the safest on its kind of ground.'],
  ['AP-9', 'Arcadia Planitia', -156.65, 40.02, 'First', 3.9, 'It has the thickest ice signal in its group.'],
  ['PM-1', 'Phlegra Montes', 163.95, 35.23, 'First', 3.2, 'The furthest south of the four first choices.'],
  ['EM-15', 'Erebus Montes', -164.38, 39.75, 'Second', 3.9, ''],
  ['AP-8', 'Arcadia Planitia', -158.7, 40.75, 'Second', 3.9, ''],
  ['PM-7', 'Phlegra Montes', 162.16, 36.43, 'Second', 2.3, ''],
] as const).map(([code, area, lon, lat, rank, below, note]) => ({
  id: `site-${code}`, name: `${code}, ${area}`, lon, lat, line: `${rank} choice, ${below} km below Mars datum`,
  note: `${note}${note && ' '}On a shortlist of Starship landing places from 2021, written with SpaceX. It isn’t a final choice.`,
}))

export const LABELS = [
  { name: 'EM-16', lon: -167.97, lat: 39.89, max: 9e5, site: true },
  { name: 'EM-15', lon: -164.38, lat: 39.75, max: 9e5, site: true },
  { name: 'AP-1', lon: -157.9, lat: 39.8, max: 9e5, site: true },
  { name: 'AP-8', lon: -158.7, lat: 40.75, max: 9e5, site: true },
  { name: 'AP-9', lon: -156.65, lat: 40.02, max: 9e5, site: true },
  { name: 'PM-1', lon: 163.95, lat: 35.23, max: 9e5, site: true },
  { name: 'PM-7', lon: 162.16, lat: 36.43, max: 9e5, site: true },
  { name: 'Erebus Montes', lon: -167.95, lat: 39.86, max: 3e7, min: 9e5, site: true },
  { name: 'Olympus Mons', lon: -133.8, lat: 18.65, max: 3e7, min: 3e5 },
  { name: 'Valles Marineris', lon: -65, lat: -13, max: 3e7, min: 6e5 },
  { name: 'Hellas Planitia', lon: 70, lat: -42.7, max: 3e7, min: 6e5 },
  { name: 'Gale Crater', lon: 137.8, lat: -5.4, max: 6e6, min: 6e4 },
  { name: 'Jezero Crater', lon: 77.5, lat: 18.4, max: 6e6, min: 4e4 },
]
