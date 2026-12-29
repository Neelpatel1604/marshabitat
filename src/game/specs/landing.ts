import type { Spec } from '../types'

const SHIP = 'https://en.wikipedia.org/wiki/SpaceX_Starship_(spacecraft)'
const STACK = 'https://en.wikipedia.org/wiki/SpaceX_Starship'
const V3 = 'https://spacelaunchnow.app/vehicle/spacecraft/46/'
const FLIGHTS = 'https://en.wikipedia.org/wiki/List_of_Starship_launches'
const GUIDE = 'https://www.universetoday.com/articles/want-to-buy-flights-on-starship-heres-the-new-spacex-payload-users-guide-no-prices-unfortunately'
const LUNAR = 'https://www.nextbigfuture.com/2025/10/spacex-has-faster-safer-and-simpler-plan-for-returning-astronauts-to-the-moon.html'
const MAIWALD = 'https://elib.dlr.de/204394/1/Maiwald_et_al-2024-Scientific_Reports.pdf'
const HANDBOOK = 'https://ntrs.nasa.gov/api/citations/20100037210/downloads/20100037210.pdf'
const PLUME = 'https://arxiv.org/pdf/2104.06248'
const SITES = 'https://ntrs.nasa.gov/api/citations/20160002370/downloads/20160002370.pdf'
const SLABS = 'https://ntrs.nasa.gov/api/citations/20250011152/downloads/Lunar%20Landing%20Pad_2025-12-06.pdf'

// Working out for the derived numbers is in docs/game/accuracy-landing.md. Checked on 29 December 2026.
export const LANDING: Spec[] = [
  {
    // It flies itself, so its mass is never part of a cargo order: use tonnes() in plan/growth for that.
    kind: 'starship', mass: 100, size: { w: 16.9, d: 15, h: 54.3 }, kw: 0, faults: 780,
    more: {
      shipHeightM: 52.1, diameterM: 9, propellantTonnes: 1600, payloadTonnes: 100, engines: 6,
      bayDiameterM: 8, bayM3: 614, doorWidthM: 5.5, doorHeightM: 4.2, doorFloorM: 31.3, liftWidthM: 5.2, liftDepthM: 6.3, legs: 6,
      lunarCabinM3: 600, lunarAirlocks: 2, lunarAirlockM3: 13,
      flightDays: 180, shortestFlightDays2028: 177, lowestEnergyFlightDays2028: 318,
      blastRadiusM: 1000, farthestGritM: 700, gritSpeedMs: 43, thrownRockCm: 7, craterDepthM: 2, craterWidthM: 11.6, maxSlopeDeg: 5, maxRockM: 0.3,
    },
    sources: [
      { field: 'mass', text: 'Empty mass. Musk said about 100 tonnes in 2021. Nothing is published for today’s version 3, and a 2024 study worked out about 210 tonnes for a ship with people on board.', link: SHIP },
      { field: 'size', text: 'The size of our model on its legs, flaps included.', guess: true },
      { field: 'kw', text: 'Our choice: a parked ship looks after itself and takes nothing from the base.', guess: true },
      { field: 'faults', text: 'A guess. No Starship has stood on Mars.', guess: true },
      { field: 'shipHeightM', text: 'Version 3, which first flew in May 2026. One Wikipedia table says 61 m, but that doesn’t fit its own 124.4 m total with a 72.3 m booster.', link: V3 },
      { field: 'diameterM', text: 'The same for every version.', link: V3 },
      { field: 'propellantTonnes', text: 'Version 3 when full. Version 2 held 1,500 tonnes.', link: STACK },
      { field: 'payloadTonnes', text: 'SpaceX’s goal: more than 100 tonnes to Mars.', link: GUIDE },
      { field: 'payloadTonnes', text: 'For comparison, flights in 2026 carried about 34 to 44 tonnes. Some of those masses are estimates.', link: FLIGHTS },
      { field: 'engines', text: 'Three for thick air and three for space.', link: STACK },
      { field: 'bayDiameterM', text: 'From a report on SpaceX’s 2020 guide, seen only in a search summary. The ship is 9 m wide outside.', guess: true },
      { field: 'bayM3', text: 'Listed for the ship without saying which version.', link: SHIP },
      ...['doorWidthM', 'doorHeightM', 'doorFloorM', 'liftWidthM', 'liftDepthM', 'legs'].map((field) => ({ field, text: 'Our own design. We found no published size for a Mars cargo door, lift or legs.', guess: true })),
      ...['lunarCabinM3', 'lunarAirlocks', 'lunarAirlockM3'].map((field) => ({ field, text: 'For the Moon lander: over 600 m³ of cabin and two airlocks of about 13 m³ each. No Mars cabin has been shown.', link: LUNAR })),
      { field: 'flightDays', text: 'The longest flight the 2024 study allowed when it looked for the easiest trips.', link: MAIWALD },
      { field: 'shortestFlightDays2028', text: 'The fastest trip the 2024 study found in this window, leaving on 27 January 2029.', link: MAIWALD },
      { field: 'lowestEnergyFlightDays2028', text: 'Leaving on 2 December 2028 and arriving on 16 October 2029, from table 3 in NASA’s handbook.', link: HANDBOOK },
      { field: 'blastRadiusM', text: 'NASA keeps 1 km clear round each landing spot. The study behind it says to add some margin.', link: SITES },
      ...['farthestGritM', 'gritSpeedMs', 'thrownRockCm'].map((field) => ({ field, text: 'Calculated for a 40-tonne lander on bare ground. Grains of 3 mm fly farthest, and rocks up to about 7 cm are thrown less far. A Starship is much heavier.', link: PLUME })),
      ...['craterDepthM', 'craterWidthM'].map((field) => ({ field, text: 'A rough sum for a 40-tonne lander with four engines on bare ground. The authors expect the hole to be deeper.', link: PLUME })),
      ...['maxSlopeDeg', 'maxRockM'].map((field) => ({ field, text: 'NASA’s landing systems are made to avoid slopes over 5° and hazards over 30 cm.', link: SITES })),
    ],
  },
  {
    // Nothing is delivered: it is made from Mars soil.
    kind: 'pad', mass: 0, size: { w: 60, d: 60, h: 3 }, kw: 0, faults: 1560,
    more: { slabWidthM: 44, slabThicknessM: 0.36, bankHeightM: 2.6, landingSpotM: 100, blastRadiusM: 1000, sinterLowC: 1000, sinterHighC: 1200, slabM3: 547, slabMwh: 335 },
    sources: [
      { field: 'mass', text: 'Our design uses only Mars soil. The machines that melt it are not counted.', guess: true },
      { field: 'size', text: 'The size of our own design, the same as on the map.', guess: true },
      { field: 'kw', text: 'Our choice. The lamps take very little.', guess: true },
      { field: 'faults', text: 'A guess. Nobody has built a pad like this.', guess: true },
      ...['slabWidthM', 'bankHeightM'].map((field) => ({ field, text: 'Our own design.', guess: true })),
      { field: 'slabThicknessM', text: 'Worked out for a 50-tonne lander on the Moon, landing on one foot first. A Starship would probably need more.', link: SLABS },
      { field: 'landingSpotM', text: 'NASA’s landing spot is 100 m across, because a ship may miss the middle. Our pad needs a more exact landing.', link: SITES },
      { field: 'blastRadiusM', text: 'We keep NASA’s 1 km even with a pad, as no source says how much less is safe.', link: SITES },
      ...['sinterLowC', 'sinterHighC'].map((field) => ({ field, text: 'Heat that makes pressed soil stick together as one hard piece. Tested with Moon soil, not Mars soil.', link: SLABS })),
      { field: 'slabM3', text: 'Our own sum: a disc 44 m wide and 0.36 m thick.', guess: true },
      { field: 'slabMwh', text: 'Our own sum, for heat alone with no losses: about a year of one 40 kW reactor.', guess: true },
    ],
  },
]
