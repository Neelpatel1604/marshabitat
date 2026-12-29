import type { Spec } from '../types'

const BVAD = 'https://ntrs.nasa.gov/api/citations/20210024855/downloads/BVAD_2.15.22-final.pdf'
const HABS = 'https://ntrs.nasa.gov/api/citations/20180006797/downloads/20180006797.pdf'
const RUCKER = 'https://ntrs.nasa.gov/api/citations/20150000526/downloads/20150000526.pdf'
const SOLAR = 'https://ntrs.nasa.gov/api/citations/20160011275/downloads/20160011275.pdf'
const ZHANG = 'https://doi.org/10.1029/2021JE007157'
const VOLUME = 'https://ntrs.nasa.gov/api/citations/20140016951/downloads/20140016951.pdf'
const EDEN = 'https://www.dlr.de/en/latest/news/2019/03/20190823_project-eden-iss-presents-results'
const LOW = 'https://ntrs.nasa.gov/citations/20030002467'
const BOX = 'https://en.wikipedia.org/wiki/Intermodal_container'
const DISH = 'https://www.cpii.com/docs/datasheets/498/4.8%20Meter%20Cassegrain%20Antenna%2004-2023.pdf'
const MRO = 'https://spectrum.ieee.org/mars-gets-broadband-connection'
const DELAY = 'https://ntrs.nasa.gov/api/citations/20220013418/downloads/ASCEND-Communication%20Delays%2C%20Disruptions%2C%20and%20Blackouts%20for%20Crewed%20Mars%20Missions.pdf'

const size = { field: 'size', text: 'Measured from our own design. Width and depth are the levelled ground it stands on.' }
const faults = { field: 'faults', text: 'Our own estimate, for faults that stop the building. Small repairs would come far more often. NASA says such numbers stay uncertain even after years on the space station, and gives none for a Mars building.', guess: true }

/** Masses match tonnes() in plan/growth, except storage, which is empty here. docs/game/accuracy-buildings.md says which look too low. */
export const BUILDINGS: Spec[] = [
  {
    kind: 'habitat', mass: 19.3, size: { w: 31, d: 19, h: 12 }, kw: 12.1, faults: 120,
    more: {
      people: 4, volumeM3: 668, volumePerPersonM3: 167, leastPerPersonM3: 25, pressureKPa: 56.5, stormKw: 6.5,
      leakKgPerDay: 0.08, airlockM3: 21, airlockLossKg: 1.4, coverM: 2, radiationShareUnderCover: 0.24, likelyMassT: 30,
    },
    sources: [
      { field: 'mass', text: 'NASA’s figure for a habitat for four, but that one holds 172 m³ and ours holds about 668.', link: HABS },
      { field: 'likelyMassT', text: 'Our estimate for a habitat as large as ours: NASA’s 19.3 tonnes, plus 21.1 kg for each extra m³ of fabric module.', link: BVAD, guess: true },
      size,
      { field: 'kw', text: 'NASA’s 2007 figure for four people.', link: RUCKER },
      { field: 'stormKw', text: '54% of normal power, the share that keeps people alive in NASA’s 2016 study.', link: SOLAR },
      { field: 'people', text: 'Our choice. NASA’s 19.3 tonne habitat is for four too.', link: HABS },
      { field: 'volumeM3', text: 'Worked out from our 3D model: the round core, its dome and two side modules. Furniture and machines take up part of it.' },
      { field: 'volumePerPersonM3', text: 'All the space with air, shared by four.' },
      { field: 'leastPerPersonM3', text: 'The least free space NASA’s experts recommend on a long trip. A 2021 study gives 29 for a crew of four.', link: VOLUME },
      { field: 'pressureKPa', text: 'One of three usual cabin pressures. The others are 70.3 and 101.', link: BVAD },
      { field: 'leakKgPerDay', text: 'NASA uses 0.02 kg a day for each module, and up to 0.09. We count four: the core, two side modules and the airlock.', link: BVAD },
      { field: 'airlockM3', text: 'Measured from our 3D model. NASA says two people need at least 4.25.' },
      { field: 'airlockLossKg', text: 'NASA says about 10% of the air in the airlock is lost each time. The kg are worked out for our size.', link: BVAD },
      { field: 'coverM', text: 'Our choice for the side modules. The drawing shows half a metre on the outer part and none near the core.', guess: true },
      { field: 'radiationShareUnderCover', text: 'Radiation under 2 m of soil compared with open ground, from a 2022 study.', link: ZHANG },
      faults,
    ],
  },
  {
    kind: 'greenhouse', mass: 28.9, size: { w: 31, d: 34, h: 4.2 }, kw: 66, faults: 90,
    more: {
      bedsM2: 285, feedsPeople: 2.7, foodKgPerDay: 6.4, freshKgPerDay: 21, waterKgPerDay: 1140, volumeM3: 1700, leastPressureKPa: 10,
      leakKgPerDay: 0.36, airlockM3: 21, workHoursPerDay: 10.2, testedKw: 228,
    },
    sources: [
      { field: 'mass', text: '101.5 kg of equipment for each m² of beds. The building itself is not counted, so the true figure is higher.', link: BVAD },
      size,
      { field: 'kw', text: 'All grow lights with no sunlight, from the light crops need and 1.66 µmol a joule. Sunlight lowers it. Pumps, fans and heating are not counted.', link: BVAD },
      { field: 'testedKw', text: 'A test greenhouse in Antarctica used 0.8 kW for each m². This is that figure for 285 m².', link: EDEN },
      { field: 'bedsM2', text: 'Measured from our 3D model: 12 trays of 1.12 by 21.1 m.' },
      { field: 'feedsPeople', text: 'At 107 m² for one person, scaled from a NASA menu.', link: BVAD },
      { field: 'foodKgPerDay', text: 'The packed food it replaces, at 2.39 kg a person a day.', link: BVAD },
      { field: 'freshKgPerDay', text: 'If it grew salad, cucumbers and tomatoes as well as the Antarctic test did: 268 kg from 12.5 m² in 9.5 months. Those have little energy.', link: EDEN },
      { field: 'waterKgPerDay', text: 'Water the plants give off, at 4 kg for each m² a day. Nearly all of it is recycled.', link: BVAD },
      { field: 'volumeM3', text: 'Worked out from our 3D model: three tunnels and the work room.' },
      { field: 'leastPressureKPa', text: 'A NASA study says plants probably grow at 10 kPa and below. People would need suits at that pressure.', link: LOW },
      { field: 'leakKgPerDay', text: 'NASA’s highest figure, 0.09 kg a day for one module, times four. Large clear covers may leak more.', link: BVAD, guess: true },
      { field: 'airlockM3', text: 'Measured from our 3D model.' },
      { field: 'workHoursPerDay', text: '13.1 hours for each m² a year.', link: BVAD },
      faults,
    ],
  },
  {
    kind: 'storage', mass: 5, size: { w: 27, d: 20, h: 6 }, kw: 1, faults: 1000,
    more: { boxes: 6, volumeM3: 199, packedFoodT: 15, mostFoodT: 70, steelBoxesT: 13.2 },
    sources: [
      { field: 'mass', text: 'Our own estimate, empty. It only works with light boxes.', guess: true },
      { field: 'steelBoxesT', text: 'Six ordinary steel boxes of this size at about 2.2 tonnes each.', link: BOX },
      size,
      { field: 'kw', text: 'Our own estimate, for lights and to keep medicine from freezing.', guess: true },
      { field: 'volumeM3', text: 'Six boxes the size of 20-foot shipping containers, with 33.1 m³ inside each.', link: BOX },
      { field: 'boxes', text: 'Counted in our 3D model.' },
      { field: 'packedFoodT', text: 'Our own estimate. It feeds four people for about 1,570 days.', guess: true },
      { field: 'mostFoodT', text: 'Our own estimate with all six boxes full.', guess: true },
      faults,
    ],
  },
  {
    kind: 'garage', mass: 8, size: { w: 24, d: 26, h: 6.5 }, kw: 1, faults: 400,
    more: { bays: 2, roverChargers: 4, robotStands: 6, chargerKw: 4.85, floorM2: 198, airPressure: 0 },
    sources: [
      { field: 'mass', text: 'Our own estimate. No weight was found for a cloth shelter of this size.', guess: true },
      size,
      { field: 'kw', text: 'Our own estimate for lights and tools. Charging comes on top.', guess: true },
      { field: 'chargerKw', text: 'What a crew rover takes while charging, with 1.85 kW to run it.', link: 'https://ntrs.nasa.gov/api/citations/20210022250/downloads/MarsSurfacePowerOps_IEEE_final.pdf' },
      { field: 'bays', text: 'Counted in our 3D model.' },
      { field: 'roverChargers', text: 'Counted in our 3D model.' },
      { field: 'robotStands', text: 'Counted in our 3D model.' },
      { field: 'floorM2', text: 'Measured from our 3D model: 13.2 by 15 m.' },
      { field: 'airPressure', text: 'It is an open shelter with no air to breathe, so people work there in suits.' },
      faults,
    ],
  },
  {
    kind: 'antenna', mass: 1.5, size: { w: 7, d: 7, h: 9.3 }, kw: 2, faults: 500,
    more: { dishM: 5, radioW: 100, nearMbps: 16.7, farMbps: 1.7, delayMinMinutes: 3.1, delayMaxMinutes: 22.3, silentDays: 14, silentEveryDays: 780, rangeKm: 7.6 },
    sources: [
      { field: 'mass', text: 'Our own estimate. The dish and stand of a 4.8 m antenna on Earth have a mass of 726 kg. Ours also has a mast, frame and radio cabinets.', link: DISH, guess: true },
      size,
      { field: 'kw', text: 'Our own estimate for the radio, motors and heaters.', guess: true },
      { field: 'dishM', text: 'Measured from our 3D model.' },
      { field: 'radioW', text: 'The same as NASA’s Mars Reconnaissance Orbiter. Our choice for this antenna.', link: MRO, guess: true },
      { field: 'nearMbps', text: 'The orbiter sends about 6 megabits a second with a 3 m dish when Earth is closest. A 5 m dish has 2.8 times the area.', link: MRO },
      { field: 'farMbps', text: 'The same sum with the orbiter’s 0.6 megabits a second when Earth is farthest.', link: MRO },
      { field: 'delayMinMinutes', text: 'One way at 55.7 million km, at the speed of light.', link: MRO },
      { field: 'delayMaxMinutes', text: 'One way at 401.3 million km. A NASA paper also gives 22 minutes.', link: DELAY },
      { field: 'silentDays', text: 'When the Sun is between Earth and Mars, NASA stops sending commands for about two weeks. It happens about every two years.', link: 'https://www.nasa.gov/solar-system/nasas-mars-fleet-lies-low-with-sun-between-earth-and-red-planet' },
      { field: 'silentEveryDays', text: 'Earth and Mars line up again about every 26 months, the same time as between launch windows.' },
      { field: 'rangeKm', text: 'How far the 8.6 m mast can see on flat ground, from the size of Mars. Hills shorten it.' },
      faults,
    ],
  },
]
