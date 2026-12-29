import type { Spec } from '../types'

const FSP = 'https://ntrs.nasa.gov/api/citations/20220004670/downloads/40%20kW%20Deployable%20FSP%20Paper_FINAL.pdf'
const WELL = 'https://ntrs.nasa.gov/api/citations/20180007948/downloads/20180007948.pdf'
const SOLAR = 'https://ntrs.nasa.gov/api/citations/20160011275/downloads/20160011275.pdf'
const DUST = 'https://eld.bl.uk/catalog/100142898685_0x000001'
const FAULTS = 'https://www.osti.gov/servlets/purl/1660804'
const MAIWALD = 'https://elib.dlr.de/204394/1/Maiwald_et_al-2024-Scientific_Reports.pdf'
const ISRU = 'https://ntrs.nasa.gov/api/citations/20170005179/downloads/20170005179.pdf'
const CELLS = 'https://ntrs.nasa.gov/api/citations/20180006335/downloads/20180006335.pdf'
const COLD = 'https://ntrs.nasa.gov/api/citations/20160004210/downloads/20160004210.pdf'
const COOLER = 'https://ntrs.nasa.gov/api/citations/20230000361/downloads/M%20Meyer%20Concept%20study%20CFM%20for%20Mars%20rev%20Unmarked%20121322.pdf'
const NIST = 'https://webbook.nist.gov/cgi/fluid.cgi?TLow=90.1&THigh=90.3&TInc=0.1&Digits=5&ID=C7782447&Action=Load&Type=SatP&TUnit=K&PUnit=MPa&DUnit=kg%2Fm3&HUnit=kJ%2Fkg&WUnit=m%2Fs&VisUnit=uPa*s&STUnit=N%2Fm&RefState=DEF'
const OURS = 'The size of our own design, the same as on the map.'

// Working out for the derived numbers is in docs/game/accuracy-supplies.md.
export const SUPPLIES: Spec[] = [
  {
    kind: 'solar', mass: 5.5, size: { w: 46, d: 42, h: 4 },
    // Average over a year at the first base (39.8 north), from solarPower in plan/supply. Use that function for the weather of the day.
    kw: -23.8, battery: 400, faults: 400,
    more: { panelsM2: 1000, tables: 12, midwinterKw: 9.7, stormKw: 2.5, efficiency: 0.25, dustLossPerDay: 0.002, dustLossPerDayLow: 0.0005, dustLossPerDayHigh: 0.02, batteryUse: 0.6, batteryKg: 2424 },
    sources: [
      { field: 'mass', text: 'Our own sum. Light folding panels in NASA’s 2016 study come to about 2.9 kg per m², and the batteries add 2.4 tonnes. Glass panels like those on Earth would be much heavier.', link: SOLAR, guess: true },
      { field: 'size', text: OURS, guess: true },
      { field: 'kw', text: 'Worked out from sunlight at 39.8° north through a year, with 25% of it turned into power.', link: 'https://ntrs.nasa.gov/api/citations/19890018252/downloads/19890018252.pdf' },
      { field: 'battery', text: 'Our choice of size. The mass uses 165 Wh per kg, and 60% can be used, as in NASA’s 2016 study.', link: SOLAR, guess: true },
      { field: 'dustLossPerDay', text: 'Panels on Mars typically lose 0.2% of their power each Mars day. It has ranged from 0.05% to 2%, and wind sometimes cleans them.', link: DUST },
      { field: 'faults', text: 'A guess. On Earth, motor controllers on turning panels lasted about 1.1 years on average, and one type of inverter fault came after 1.9.', link: FAULTS, guess: true },
    ],
  },
  {
    kind: 'reactor', mass: 10, size: { w: 12.6, d: 12.6, h: 17.6 }, kw: -40, faults: 1500,
    more: { heatKw: 250, radiatorM2: 133.4, engines: 8, kwLostPerEnginePair: 10, lifeDays: 3650, crewDistanceM: 1000, packedLengthM: 4.61, packedWidthM: 1.6, packedHeightM: 1.6, reactorPartTonnes: 7.3, cableVolts: 2800 },
    sources: [
      { field: 'mass', text: '10.0 tonnes with margins: the reactor, its controls and 1 km of cable. The rover that moves them is not counted.', link: FSP },
      { field: 'size', text: '17.6 m tall with its radiator open, from NASA’s design for the Moon. The width is our warning fence.', link: FSP },
      { field: 'kw', text: 'Makes 40 kW day and night, for 10 years.', link: FSP },
      { field: 'kwLostPerEnginePair', text: 'There are no spare engines. They fail in pairs, and there are four pairs, so each one lost takes about a quarter of the power.', link: FSP },
      { field: 'faults', text: 'A guess. No reactor like it has flown. It is meant to run 10 years, but its pumps and electronics can still fail.', guess: true },
    ],
  },
  {
    kind: 'well', mass: 4.8, size: { w: 20, d: 17, h: 11.5 }, kw: 9.1, faults: 250,
    more: { waterKgPerDay: 379, heatKw: 9, tankM3: 50, equipmentTonnes: 1.6, roverTonnes: 3.2 },
    sources: [
      { field: 'mass', text: 'NASA’s estimate is 4,771 kg, and 3,207 of that is the rover it is built on. Our layout has a tower and a big tank that NASA’s does not, so it could be heavier.', link: WELL },
      { field: 'size', text: OURS, guess: true },
      { field: 'kw', text: '9 kW of heat keeps up with 379 kg of water a day in a computer model. The 0.1 kW for pumps is a guess.', link: WELL },
      { field: 'waterKgPerDay', text: 'From the same computer model. With less heat, the pool runs dry.', link: WELL },
      { field: 'tankM3', text: 'Measured from our model. Full, it holds about 130 days of water.', guess: true },
      { field: 'faults', text: 'A guess. Wells like this supply the South Pole station, but none has run on Mars.', guess: true },
    ],
  },
  {
    kind: 'fuel', mass: 63.5, size: { w: 34, d: 24, h: 11 }, kw: 769, faults: 180,
    more: { fuelKgPerDay: 1538, kwhPerKg: 12, waterKgPerDay: 769, waterKgPerKg: 0.5, co2KgPerDay: 920, methaneKgPerDay: 334, oxygenKgPerDay: 1204, oxygenSpareKgPerDay: 134 },
    sources: [
      { field: 'mass', text: 'Scaled from 75 kg for every 2 kg made a day, plus 10%. Scaling a smaller NASA design instead gives about 42 tonnes.', link: MAIWALD },
      { field: 'size', text: OURS, guess: true },
      { field: 'kw', text: '12 kWh for each kg of fuel, from a 2024 study. A 2017 NASA design works out at about 14 with wet soil, or 20 with dry soil.', link: MAIWALD },
      { field: 'kwhPerKg', text: 'NASA’s design uses 35 to 52 kW to make 29.7 tonnes in 480 days.', link: ISRU },
      { field: 'fuelKgPerDay', text: 'Our choice: fills one Starship of 1,200 tonnes in 780 days.', guess: true },
      { field: 'waterKgPerDay', text: 'From the chemistry, with 3.6 kg of oxygen for each kg of methane. One plant needs two ice wells.', guess: true },
      { field: 'faults', text: 'A guess. The space station’s oxygen maker had one main unit fail after 5.3 years of running, but this plant has far more parts.', link: CELLS, guess: true },
    ],
  },
  {
    kind: 'tanks', mass: 20, size: { w: 25, d: 21, h: 13 }, kw: 13, faults: 500,
    more: { tanks: 4, tankM3: 191, oxygenTonnes: 436, methaneTonnes: 161, fuelTonnes: 557, oxygenLossKgPerDayNoCooling: 333, methaneLossKgPerDayNoCooling: 139, oxygenKelvin: 90.2, methaneKelvin: 111.7 },
    sources: [
      { field: 'mass', text: 'Our estimate for four empty tanks, scaled from a NASA design that needs 0.81 tonnes to hold 23 tonnes of oxygen.', link: COLD, guess: true },
      { field: 'size', text: OURS, guess: true },
      { field: 'kw', text: 'Our sum for the coolers that stop the fuel boiling away: about 1.6 kW of heat leaks in, and moving 1 W takes 8 W.', link: COOLER, guess: true },
      { field: 'fuelTonnes', text: 'Our sum, from the size of the model with 15 cm of insulation and 5% left empty. The oxygen runs out first. It is a bit under half of what one Starship needs.', link: NIST, guess: true },
      { field: 'oxygenLossKgPerDayNoCooling', text: 'Our sum. A well insulated tank in a NASA study lets in about 2 W per m². With the coolers on, nothing is lost.', link: COLD, guess: true },
      { field: 'faults', text: 'A guess. In 2016, coolers for space were about 80 times smaller than this needs.', guess: true },
    ],
  },
]
