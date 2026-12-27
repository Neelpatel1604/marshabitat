/** Numbers the planner can change. Each says where its starting value comes from. */
export interface Setting {
  name: string
  start: number
  min: number
  max: number
  step: number
  unit: string
  /** Where the starting value comes from, in plain words. */
  why: string
  link?: string
  /** True when no source was found, so it is our own guess or design. */
  guess?: boolean
}
const BVAD = 'https://ntrs.nasa.gov/api/citations/20210024855/downloads/BVAD_2.15.22-final.pdf'
const RUCKER = 'https://ntrs.nasa.gov/api/citations/20150000526/downloads/20150000526.pdf'
const SOLAR = 'https://ntrs.nasa.gov/api/citations/20160011275/downloads/20160011275.pdf'
const MAIWALD = 'https://elib.dlr.de/204394/1/Maiwald_et_al-2024-Scientific_Reports.pdf'

const ZHANG = 'https://doi.org/10.1029/2021JE007157'
const RAD = 'https://www.jpl.nasa.gov/news/data-from-nasa-rovers-voyage-to-mars-aids-planning/'

const list = {
  ships: { name: 'Ships flying home each launch window', start: 1, min: 0, max: 6, step: 1, unit: '', why: 'A 2024 study of SpaceX’s plans has two. We start with one.', guess: true },
  habitat: { name: 'Power for one habitat', start: 12.1, min: 5, max: 30, step: 0.1, unit: 'kW', why: 'NASA’s 2007 figure for four people. Later NASA models for six people work out about the same per person.', link: RUCKER },
  panels: { name: 'Sunlight turned into power', start: 25, min: 10, max: 35, step: 1, unit: '%', why: 'NASA’s 2016 study has 33% cells. We take off about a quarter for gaps, wiring and dust.', link: SOLAR },
  haze: { name: 'Dust in the air on a normal day', start: 1, min: 0.3, max: 2, step: 0.1, unit: '', why: 'NASA’s 2016 study calls 1.0 clear skies. A bad dust storm is 5.', link: SOLAR },
  battery: { name: 'Batteries in one solar field', start: 400, min: 0, max: 3000, step: 50, unit: 'kWh', why: 'Our design. It would weigh about 2.4 tonnes at the 165 Wh per kg in NASA’s 2016 study.', guess: true },
  wash: { name: 'Water used by one person', start: 4.5, min: 2.5, max: 12, step: 0.1, unit: 'kg a day', why: 'NASA’s figure for an early base: drinking, food and washing, but no laundry or dishes. A later base uses 9.1.', link: BVAD },
  recycle: { name: 'Water recycled', start: 98, min: 50, max: 99, step: 1, unit: '%', why: 'Reached on the space station in 2023. Before that it was 93 to 94%.', link: 'https://www.nasa.gov/missions/station/iss-research/nasa-achieves-water-recovery-milestone-on-international-space-station' },
  area: { name: 'Growing area to feed one person', start: 107, min: 40, max: 200, step: 1, unit: 'm²', why: 'NASA lists 65 m² for a menu with 61% of the energy a person needs, so we scaled it up. Other studies say 46 to 155.', link: BVAD },
  packed: { name: 'Packed food in each storage', start: 15, min: 0, max: 70, step: 1, unit: 'tonnes', why: 'Our guess. About 70 tonnes would fill all six boxes.', guess: true },
  energy: { name: 'Energy to make 1 kg of fuel', start: 12, min: 6, max: 20, step: 0.5, unit: 'kWh', why: 'From a 2024 study that hopes for better machines. Another estimate gives 17 for the methane step alone.', link: MAIWALD },
  payload: { name: 'Cargo on one ship', start: 100, min: 20, max: 200, step: 5, unit: 'tonnes', why: 'SpaceX’s goal. A 2024 study found it possible in every launch window with slower flights, but found no workable way to fly home.', link: MAIWALD },
  setup: { name: 'Work to unload and set up cargo', start: 20, min: 2, max: 100, step: 1, unit: 'hours a tonne', why: 'Our guess, in hours a person would take. Nobody has built a base there yet.', guess: true },
  dig: { name: 'Soil moved by one digger', start: 2.7, min: 0.5, max: 50, step: 0.1, unit: 'tonnes a day', why: 'The least NASA expects from its RASSOR 2.0 digging robot, which has a mass of 66 kg. Ours is larger, so it may do more.', link: 'https://ntrs.nasa.gov/citations/20210011366' },
  robot: { name: 'Work done by one robot', start: 4, min: 0, max: 24, step: 1, unit: 'hours a day', why: 'Our guess, counted in hours a person would take. No robot does this work yet.', guess: true },
  first: { name: 'Size of the first crew', start: 4, min: 2, max: 12, step: 1, unit: 'people', why: 'Used until you put people on a ship. NASA’s Mars studies often use 4 to 6.', guess: true },
  flight: { name: 'Flight time each way', start: 180, min: 60, max: 270, step: 5, unit: 'days', why: 'The usual figure in Mars trip sums, including a 2024 study of Starship. That study found flights of about 120 days possible in 2033 and 110 in 2035, but only to Mars, and it didn’t look at later years.', link: MAIWALD },
  stay: { name: 'Days on Mars', start: 500, min: 30, max: 900, step: 10, unit: 'days', why: 'A usual long stay, waiting for the planets to line up again.', link: 'https://arxiv.org/abs/2409.02001' },
  cover: { name: 'Soil over the habitat', start: 2, min: 0, max: 5, step: 0.1, unit: 'm', why: 'Our choice. Diggers have to move it, and less than about 0.8 m doesn’t help. The drawing doesn’t change with it.', guess: true },
  shelter: { name: 'Time spent under that soil', start: 16, min: 0, max: 24, step: 1, unit: 'hours a day', why: 'Our guess: sleep, meals and indoor work.', guess: true },
  space: { name: 'Radiation in flight', start: 1.8, min: 0.5, max: 3, step: 0.1, unit: 'mSv a day', why: 'Measured by the Curiosity rover on its way to Mars.', link: RAD },
  ground: { name: 'Radiation on open ground', start: 0.64, min: 0.2, max: 1, step: 0.01, unit: 'mSv a day', why: 'Measured by Curiosity on Mars in 2012 and 2013. It rises when the sun is quiet and falls when it is active.', link: 'https://arxiv.org/abs/2208.00892' },
  limit: { name: 'Radiation limit for one person', start: 600, min: 100, max: 1500, step: 50, unit: 'mSv', why: 'NASA’s limit for a whole career. Some other space agencies allow 1,000.', link: 'https://www.nasa.gov/wp-content/uploads/2023/03/radiation-protection-technical-brief-ochmo.pdf' },
} satisfies Record<string, Setting>

export type SettingKey = keyof typeof list
export type Settings = Record<SettingKey, number>
export const SETTINGS: Record<SettingKey, Setting> = list
export const SETTING_KEYS = Object.keys(list) as SettingKey[]
export const START = Object.fromEntries(SETTING_KEYS.map((k) => [k, SETTINGS[k].start])) as Settings

/** Fixed numbers, shown with their sources but not adjustable. */
export const FACTS: { text: string; link?: string; guess?: boolean }[] = [
  { text: 'A person breathes 0.895 kg of oxygen a day, and eats 2.39 kg of packed food a day, counting the packaging.', link: BVAD },
  { text: 'An ice well gives 379 kg of water a day for 9 kW of heat. This comes from a computer model that is still being tested.', link: 'https://ntrs.nasa.gov/api/citations/20180007948/downloads/20180007948.pdf' },
  { text: 'A reactor makes 40 kW, day and night.', link: 'https://ntrs.nasa.gov/api/citations/20220004670/downloads/40%20kW%20Deployable%20FSP%20Paper_FINAL.pdf' },
  { text: 'Sunlight is worked out for each solar field’s latitude, through the seasons.', link: 'https://ntrs.nasa.gov/api/citations/19890018252/downloads/19890018252.pdf' },
  { text: 'A dust storm has a dustiness of 5 for up to 120 days. We test it in midwinter, the hardest time.', link: SOLAR },
  { text: 'In a storm a habitat drops to 54% of its power, as in NASA’s 2016 study. We also switch off the well, fuel plant, grow lights and chargers.', link: SOLAR },
  { text: 'Crops need about 33 mol of light per m² a day, and give off 4 kg of water per m² a day, which is recycled. Grow lights give 1.66 µmol per joule. Newer ones do better.', link: BVAD },
  { text: 'The greenhouse cover lets in 70% of sunlight. The light in 1 kWh of sunlight is an Earth value.', guess: true },
  { text: 'Tending crops takes 13.1 hours per m² a year.', link: BVAD },
  { text: 'A full Starship needs 1,200 tonnes of fuel, meaning methane and oxygen together.', link: MAIWALD },
  { text: 'Making 1 kg of fuel needs about half a kilogram of water. We worked this out from the chemistry.', guess: true },
  { text: 'One fuel plant can fill one Starship per launch window, about 780 days. That size is our choice.', guess: true },
  { text: 'A crew rover charges at 4.85 kW, including 1.85 kW to run it.', link: 'https://ntrs.nasa.gov/api/citations/20210022250/downloads/MarsSurfacePowerOps_IEEE_final.pdf' },
  { text: 'Launch dates are the lowest-energy ones in NASA’s handbook. The sums use 780 days between windows. Real gaps between landings vary by a few months.', link: 'https://ntrs.nasa.gov/api/citations/20100037210/downloads/20100037210.pdf' },
  { text: 'A habitat for four has a mass of 19.3 tonnes, from a NASA comparison of Mars habitats.', link: 'https://ntrs.nasa.gov/api/citations/20180006797/downloads/20180006797.pdf' },
  { text: 'A 40 kW reactor has a mass of 10 tonnes in NASA’s study, without the rover that carries it. NASA’s goal is 6.', link: 'https://ntrs.nasa.gov/api/citations/20220004670/downloads/40%20kW%20Deployable%20FSP%20Paper_FINAL.pdf' },
  { text: 'An ice well has a mass of 4.8 tonnes. Two thirds of that is the rover it is built on.', link: 'https://ntrs.nasa.gov/api/citations/20180007948/downloads/20180007948.pdf' },
  { text: 'Greenhouse equipment has a mass of 101.5 kg per m² of beds, or 29 tonnes. The building itself is not counted.', link: BVAD },
  { text: 'A fuel plant has a mass of 63 tonnes, scaled from 75 kg for every 2 kg made a day, plus 10%.', link: MAIWALD },
  { text: 'A crew rover has a mass of 5.2 tonnes.', link: 'https://ntrs.nasa.gov/api/citations/20210022250/downloads/MarsSurfacePowerOps_IEEE_final.pdf' },
  { text: 'Other masses in tonnes: solar field 5.5, tanks 12, garage 8, empty storage 5, cargo truck 3, antenna 1.5, digger 0.5, robot team 0.3. Cables and pipes are not counted.', guess: true },
  { text: 'Sites are levelled by moving a layer of soil 0.3 m deep. Covering a habitat takes 225 tonnes more for each metre of depth. Roads take 1.2 tonnes a metre. Pads are made from local soil.', guess: true },
  { text: 'With a quiet sun, it takes about 1.5 m of soil to bring radiation down to 100 mSv a year, and 2.1 m for 50. At 30 to 40 cm it can be worse than with no soil. We count no benefit until about 0.8 m.', link: ZHANG },
  { text: 'Each person does 4 hours of building work a day. Cables and pipes take 6 minutes a metre.', guess: true },
  { text: 'Storage, the garage, and each robot team or digger use 1 kW each.', guess: true },
]

/** Reads saved settings, dropping anything unknown and keeping values in range. */
export function parseSettings(d: unknown): Partial<Settings> {
  const out: Partial<Settings> = {}
  if (d && typeof d === 'object') for (const k of SETTING_KEYS) {
    const v = (d as Record<string, unknown>)[k]
    if (typeof v === 'number' && Number.isFinite(v) && v !== START[k]) out[k] = Math.min(SETTINGS[k].max, Math.max(SETTINGS[k].min, v))
  }
  return out
}
