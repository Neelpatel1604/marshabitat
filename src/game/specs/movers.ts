import type { Spec } from '../types'

const RASSOR = 'https://ntrs.nasa.gov/citations/20210011366'
const DRUMS = 'https://ntrs.nasa.gov/api/citations/20210025846/downloads/ASCE%20E%26S%202022-%20ISRU%20Pilot%20Excavator%20BD%20scaling.pdf'
const IPEX = 'https://ntrs.nasa.gov/api/citations/20240008162/downloads/ASCEND24_IPEx%20TRL%205%20Design%20Overview.pdf'
const ROVER = 'https://ntrs.nasa.gov/api/citations/20210022250/downloads/MarsSurfacePowerOps_IEEE_final.pdf'
const JAXA = 'https://humans-in-space.jaxa.jp/en/biz-lab/news/item/004354/Appendix.pdf'
const SIZE = 'https://global.jaxa.jp/press/2019/03/20190312a.html'
const SEV = 'https://en.wikipedia.org/wiki/Space_Exploration_Vehicle'
const OPTIMUS = 'https://techcrunch.com/2022/09/30/teslas-robot-is-a-real-robot-now-not-just-a-guy-in-a-suit'
const LIST = 'https://humanoid.guide/product/optimus-gen-3/'
const NO_FAULTS = 'A guess. Nobody has published how often machines like this break down on Mars.'

// Working out for the derived numbers is in docs/game/accuracy-movers.md.
// kw is what one object draws while it works, from its own battery. It draws less when it stands still.
export const MOVERS: Spec[] = [
  {
    // Every number is for the whole team of four, unless its name says "Each".
    kind: 'robot', mass: 0.25, size: { w: 3.1, d: 3.1, h: 1.73 }, kw: 1.2, speed: 0.85, battery: 9.2, faults: 90,
    more: { robots: 4, massKgEach: 63, batteryKwhEach: 2.3, carryKgEach: 9, workHoursPerDayEach: 4, runHours: 8 },
    sources: [
      { field: 'mass', text: 'Tesla said 73 kg for its 2022 robot, and 10 kg less for the next one. Four of those make about 0.25 tonnes. The newest robot has no published mass.', link: OPTIMUS },
      { field: 'size', text: 'Each robot is 1.73 m tall, the height Tesla planned in 2021. The width and depth are the space our team stands in.', link: 'https://en.wikipedia.org/wiki/Optimus_(robot)' },
      { field: 'battery', text: '2.3 kWh in each robot, as shown in 2022.', link: OPTIMUS },
      { field: 'carryKgEach', text: 'Tesla’s goal in 2022 was a 20-pound bag, or 9 kg.', link: OPTIMUS },
      { field: 'kw', text: 'Our sum: four batteries used up in an 8-hour day. Tesla only said “about a full day’s worth of work”.', link: OPTIMUS, guess: true },
      { field: 'speed', text: 'Our estimate. A robot website lists 5 km/h without a source. An easy walk is about 0.6 times as fast in Mars gravity.', link: LIST, guess: true },
      { field: 'workHoursPerDayEach', text: 'Our guess, counted in hours a person would take. No robot does this work yet.', guess: true },
      { field: 'faults', text: NO_FAULTS, guess: true },
    ],
  },
  {
    // kw and digTonnesDay belong together: the least NASA expects. The "Scaled" pair is what a digger of this size might do.
    kind: 'digger', mass: 0.5, size: { w: 2.2, d: 5, h: 2.3 }, kw: 1, speed: 0.3, battery: 16, faults: 100,
    more: { digTonnesDay: 2.7, digHoursPerDay: 15.5, digKwhPerTonne: 4, loadKg: 700, digTonnesDayScaled: 20, digKwScaled: 5.3, slopeDeg: 15 },
    sources: [
      { field: 'digTonnesDay', text: 'The least NASA expects from its RASSOR 2.0 digging robot, which has a mass of 66 kg.', link: RASSOR },
      { field: 'digKwhPerTonne', text: 'RASSOR 2.0 uses 4 W for each kg it digs in an hour.', link: RASSOR },
      { field: 'digHoursPerDay', text: 'Worked out from NASA’s numbers: a 66 kg robot digs about 174 kg an hour, so 2.7 tonnes takes 15.5 hours.', link: RASSOR },
      { field: 'speed', text: '30 cm a second, the driving speed of NASA’s newer digging robot, IPEx.', link: IPEX },
      { field: 'slopeDeg', text: 'IPEx is designed for slopes up to 15 degrees.', link: IPEX },
      { field: 'mass', text: 'Our estimate. Scaling NASA’s robot by the size of our drums gives 470 to 770 kg.', link: DRUMS, guess: true },
      { field: 'loadKg', text: 'Our estimate, scaled from the 25 kg that each RASSOR 2.0 drum holds.', link: DRUMS, guess: true },
      { field: 'kw', text: 'Our sum: 0.7 kW to dig at NASA’s rate, and the rest to drive and run the computer.', link: RASSOR, guess: true },
      { field: 'digTonnesDayScaled', text: 'Our estimate, if digging grows with mass as NASA’s ratio suggests. It needs about 5.3 kW. Nobody has tested one this large.', link: RASSOR, guess: true },
      { field: 'digKwScaled', text: 'Our estimate, for the faster digging rate.', link: RASSOR, guess: true },
      { field: 'battery', text: 'Our choice: enough for one day’s digging.', guess: true },
      { field: 'size', text: 'The size of our own design, the same as on the map.', guess: true },
      { field: 'faults', text: `${NO_FAULTS} NASA’s IPEx is planned for 11 days of work on the Moon.`, link: IPEX, guess: true },
    ],
  },
  {
    kind: 'truck', mass: 3, size: { w: 3.6, d: 6.2, h: 3.1 }, kw: 6, speed: 1.4, battery: 60, faults: 200,
    more: { payloadKg: 4000, boxM3: 26, rangeKm: 50 },
    sources: [
      { field: 'payloadKg', text: 'Our estimate. NASA’s moon truck chassis has a mass of 1 tonne and carries 3, but things weigh 2.3 times as much on Mars as on the Moon.', link: SEV, guess: true },
      { field: 'mass', text: 'Our guess for a truck of this size.', guess: true },
      { field: 'speed', text: 'Our choice: 5 km/h, half the speed of NASA’s test rover, as it drives itself with a load.', link: SEV, guess: true },
      { field: 'kw', text: 'Our sum for driving fully loaded on flat ground, with the soil drag NASA uses for a Mars rover.', link: ROVER, guess: true },
      { field: 'battery', text: 'Our choice, the same as the smallest battery in NASA’s crew rover study.', link: ROVER, guess: true },
      { field: 'rangeKm', text: 'Worked out from the battery, power and speed.', guess: true },
      { field: 'size', text: 'The size of our own design. The box is 2.6 by 4.2 by 2.4 m.', guess: true },
      { field: 'faults', text: NO_FAULTS, guess: true },
    ],
  },
  {
    kind: 'rover', mass: 15, size: { w: 5.2, d: 6, h: 3.8 }, kw: 20, speed: 2.2, battery: 200, faults: 200,
    more: { crew: 2, crewEmergency: 4, cabinM3: 13, cargoKg: 3000, topSpeed: 4.2, standKw: 1.85, chargeKw: 4.85, rangeKm: 80, kmPerDay: 26, slopeDeg: 20, bumpCm: 30 },
    sources: [
      { field: 'size', text: '6.0 m long, 5.2 m wide and 3.8 m tall, as Toyota and JAXA planned for the Moon in 2019.', link: SIZE },
      { field: 'crew', text: 'Two people, or four in an emergency, with 13 m³ to live in.', link: SIZE },
      { field: 'mass', text: 'Worked out from JAXA’s limit of 18 tonnes with 3 tonnes of cargo. It is a plan and may change.', link: JAXA },
      { field: 'topSpeed', text: '15 km/h at most, about 26 km a day, slopes up to 20 degrees and bumps up to 30 cm.', link: JAXA },
      { field: 'speed', text: '8 km/h, the average in NASA’s study of driving on Mars.', link: ROVER },
      { field: 'battery', text: 'The larger battery in NASA’s study, for a lighter rover. The smaller one is 60 kWh.', link: ROVER },
      { field: 'chargeKw', text: 'It charges at 4.85 kW, including 1.85 kW to run it. A full charge takes nearly three days.', link: ROVER },
      { field: 'kw', text: 'Our sum for driving on flat ground, with NASA’s method and our mass, plus 1.85 kW to run it.', link: ROVER, guess: true },
      { field: 'rangeKm', text: 'Worked out from the battery, power and speed.', guess: true },
      { field: 'faults', text: NO_FAULTS, guess: true },
    ],
  },
]
