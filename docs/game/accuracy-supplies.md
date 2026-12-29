# Accuracy: power and supplies

Checked 29 December 2026. The numbers live in `src/game/specs/supplies.ts`. "Our sum" means we worked it out, and the working is below.

## What matters most

1. **The tanks hold less than half a Starship's fuel.** They hold about 557 t and a ship needs 1,200 t. The planner only checks that some tank is joined to the plant.
2. **The tanks need power, and the planner gives them none.** Keeping them cold takes about 13 kW. With the coolers off, about 470 kg a day boils away.
3. **Fans don't cool much on Mars.** The air is too thin, so heat has to leave through flat radiators. Three models have fan coolers.
4. **Panels lose about 0.2% a day to dust.** The 25% efficiency in `settings.ts` already includes some dust, so taking off the full loss counts a little of it twice.
5. **One fuel plant needs two ice wells and about 770 kW.** That is 20 reactors, or 33 solar fields on an average day. The planner already works this way.

## Numbers

| What | What we have | What sources say | Source | Verdict |
|---|---|---|---|---|
| Solar: area | 1,000 m² | The model is 12 tables of 14 × 6 m, or 1,008 m². The modules alone are 971 m² | `solar.py` | Good |
| Solar: efficiency | 25% | 33% for the cells alone, before losses | [Rucker 2016](https://ntrs.nasa.gov/api/citations/20160011275/downloads/20160011275.pdf) | Good |
| Solar: output at 39.8° N | 23.8 kW average, 9.7 midwinter, 2.5 in a winter storm | Same method as NASA's 1989 report | `solarPower` in `supply.ts` | Good |
| Solar: mass | 5.5 t | 1,321 kg for 452 m² of light folding arrays, or 2.9 kg per m². With 2.4 t of batteries: 5.3 t | Rucker 2016, page 17 | Good for light panels, too low for the glass and steel in the model |
| Solar: battery | 400 kWh, 60% used | 165 Wh per kg, 60% used | Rucker 2016, page 9 | Good. The size is our choice |
| Solar: dust | Not in the planner | Typically 0.2% a sol, from 0.05% to 2% | [Lorenz and others 2021, abstract](https://eld.bl.uk/catalog/100142898685_0x000001) | Use 0.2%. A sol is 1.03 days, so the difference is tiny |
| | | 0.28% a day on Pathfinder | [Jenkins and others](https://ntrs.nasa.gov/citations/20020031145) | Agrees |
| Solar: storm | Dustiness 5 for 120 days | Same | Rucker 2016, page 7 | Good |
| Reactor: power | 40 kW | 40 kW for 10 years from about 250 kW of heat | [40 kW reactor paper](https://ntrs.nasa.gov/api/citations/20220004670/downloads/40%20kW%20Deployable%20FSP%20Paper_FINAL.pdf) | Good |
| Reactor: mass | 10 t | 10,046 kg with margins, for three parts. The reactor part alone is 7,334 kg | Same, figure 6 | Good |
| Reactor: height | 17.6 m | 17.6 m, with 133.4 m² of radiator | Same | Good |
| Reactor: faults | Not in the planner | Engines fail in pairs. Each pair is about a quarter of the power | Same | A fault could cost 10 kW, not all 40 |
| Well: water | 379 kg a day | 379 kg a day with 9 kW of heat, in a model still being tested | [Hoffman and others 2018](https://ntrs.nasa.gov/api/citations/20180007948/downloads/20180007948.pdf) | Good |
| Well: mass | 4.8 t | 4,771 kg, of which 3,207 is the rover | Same, table 1 | Good for NASA's version. Ours has a tower and a 50 m³ tank, so it is probably too low |
| Fuel plant: energy | 12 kWh per kg | 12, hoping for better machines | [Maiwald and others 2024](https://elib.dlr.de/204394/1/Maiwald_et_al-2024-Scientific_Reports.pdf) | Fair |
| | | 35 to 52 kW for 29.7 t in 480 days: 14 to 20 kWh per kg (our sum). It includes baking water out of soil | [Kleinhenz and Paz 2017](https://ntrs.nasa.gov/api/citations/20170005179/downloads/20170005179.pdf) | 12 is a little hopeful |
| Fuel plant: mass | 63.5 t | 75 kg per 2 kg a day, plus 10% | Maiwald 2024 | Good |
| | | 1.7 t for 62 kg a day, or 42 t at our size. No power or radiators | Kleinhenz and Paz 2017 | Same order |
| Fuel plant: water | 0.5 kg per kg | 0.49 from the chemistry | Our sum | Good |
| Tanks: capacity | None given | 436 t of oxygen and 161 t of methane. At 3.6 to 1 that makes 557 t of fuel | Our sum, with [NIST densities](https://webbook.nist.gov/cgi/fluid.cgi?TLow=90.1&THigh=90.3&TInc=0.1&Digits=5&ID=C7782447&Action=Load&Type=SatP&TUnit=K&PUnit=MPa&DUnit=kg%2Fm3&HUnit=kJ%2Fkg&WUnit=m%2Fs&VisUnit=uPa*s&STUnit=N%2Fm&RefState=DEF) | Missing. Two sets still fall just short of one Starship: it takes 2.2 |
| Tanks: mass | 12 t (guess) | A NASA tank for 23 t of oxygen is 0.81 t with its jacket and supports. Scaled up: about 20 t | [Hauser and others 2016](https://ntrs.nasa.gov/api/citations/20160004210/downloads/20160004210.pdf), table 4 | Too low. Use 20 |
| Tanks: power | 0 | About 13 kW | Our sum, with 8 W per W from [Meyer and others](https://ntrs.nasa.gov/api/citations/20230000361/downloads/M%20Meyer%20Concept%20study%20CFM%20for%20Mars%20rev%20Unmarked%20121322.pdf) | Missing |
| Tanks: boil-off | None given | 0 with cooling. Without: 333 kg of oxygen and 139 kg of methane a day | Our sum | Missing |

## How often things fail

No failure rates for Mars equipment were found. All five numbers are guesses.

| Thing | Days between faults | Anything to go on |
|---|---|---|
| Solar field | 400 | On Earth, controllers for turning panels lasted 1.1 years on average, and one type of inverter fault came after 1.9. ([Sandia 2020](https://www.osti.gov/servlets/purl/1660804), table 3-1) These are averages of things that did fail |
| Reactor | 1,500 | Built to run 10 years. No reactor like it has flown |
| Ice well | 250 | The South Pole station is on its third well, but because the first two got too deep |
| Fuel plant | 180 | A main unit of the space station's oxygen maker failed after 5.28 years of running. Its design life was 5. ([NASA 2018](https://ntrs.nasa.gov/api/citations/20180006335/downloads/20180006335.pdf)) |
| Fuel tanks | 500 | In 2016, coolers for space moved about 20 W. We need about 1,600 |

## Working

- **Tank volume:** each shell is 5.4 m across and 11 m tall with half-height domes, so 231 m³ outside. Taking off 15 cm all round for insulation (a guess) leaves 201 m³, and 95% full is 191 m³. Oxygen is 1,141 kg per m³ and methane 422.
- **Heat into the tanks:** Hauser's vacuum-jacketed tank is 3 m wide and 3.75 m long and lets in 82 W, which is about 2 W per m². Ours have 204 m² each, so 411 W each and 1,644 W for four. Times 8 is 13 kW.
- **Boil-off:** that heat divided by 213 kJ per kg for oxygen and 511 for methane, both from NIST.
- **Tank radiators:** Hauser needs 16 m² to lose 2,250 W, about 139 W per m². We lose 1.6 + 13.1 = 14.8 kW, so about 105 m².
- **Fuel plant heat:** 769 kW goes in and about 215 kW ends up stored in the methane. The other 555 kW is waste. A face at 350 K loses very roughly 600 W per m², so it needs about 900 m² of radiator faces.
- **Splitter cells:** 167 kg of hydrogen a day needs 185,000 amps shared over all cells. At a typical 1 to 2 amps per cm² (from general knowledge, not a source) that is 9 to 19 m² of cells. The model has three stacks with up to about 250 m².
- **Row shadows:** at 39.8° N the midwinter noon sun is 25.3° up. A table rises 2.82 m, so its shadow is 5.97 m long. The gap between rows is 5.70 m.

## Model fixes for Blender

Sizes are in metres, in each file's own axes. The overall look stays the same.

### First: wrong for Mars

1. **`fuel.py`, `chillers()`: replace the 6 fan units.** Remove the `Fan box`, `fan` and small `louvre` on the two roofs. Put a `cooler` (upright radiator panels, in `works.py`) in the same place on each box: size (5.4, 1.9, 1.2), 5 panels, base at z 3.05.
2. **`fuel.py`, `fuel()`: more radiators.** The one `cooler` is 2.75 × 5.0 × 2.08 with 7 panels. They stand 0.46 apart and mostly face each other, so they lose far less than their 146 m² suggests. Raise it to 4.5 tall. Even so, a full set needs about 450 m² of two-sided panels, which doesn't fit in 34 × 24. Say so in the note, or add a separate radiator field of 10 panels, each 15 × 3.
3. **`tanks.py`, `middle()`: replace the 2 roof fans** at (-0.6, -5.2) and (-0.6, -3.6), radius 0.48, with one flat radiator 1.2 × 3.2 × 0.05 at z 3.10.
4. **`tanks.py`, `middle()`: bigger radiator.** The `cooler` is 2.5 × 2.7 × 2.1 with 6 panels. It needs about 105 m² of faces with a clear view. Make it 4.2 tall, and add a panel 2.0 × 6.0 on each tank's outer side, 0.25 off the shell, between z 3 and z 9, clear of the ladder and the signs.
5. **`well.py`, `plant()`: replace the roof cooler's 2 fans** (radius 0.46, at x 2.9 and 4.1). Keep the `Cooler` box and lay a flat radiator 2.3 × 1.3 × 0.05 on it at z 3.55. Remove its `louvre`.
6. **`solar.py`: rename `Rain hood` to `Dust hood`.** There is no rain on Mars. The shape can stay.

### Next: sizes that differ from the source

7. **`reactor.py`, `pallet()`: the carrier is too big.** Packed, NASA's is 4.61 long and 1.60 wide. Ours is 5.50 long, or about 6.3 over the feet, and 2.28 wide. Set `L` to 2.30, the half width `W` to 0.60, the side sheets' top rail to ±0.80 and the legs to x ±2.05, y ±0.60. Then move the parts from `core()` and `coolant()` inward to fit. The outrigger pads stay at ±1.62, as NASA's are 3.20 apart.
8. **`reactor.py`, `cable()`: the electronics are too close.** The cabinet is 5.1 from the middle. NASA keeps electronics at least 10 m away, and its control unit at 50 m. Change the cabinet to a plain cable joint box, 0.5 × 0.3 × 0.4.
9. **New part for the reactor: the control unit.** Packed, it is 2.78 × 1.60 × 1.23, and 6.23 tall with its radiator open (15.3 m² of radiator). It belongs 50 m from the reactor, so it needs its own object or place on the map.
10. **`solar.py`: thinner panels.** The mass only works for light panels. Make `Frame` 0.015 deep instead of 0.045, the glass a thin film on a 0.010 sheet, and the `girder` rafters 0.06 × 0.10 instead of 0.10 × 0.16. The other way is to keep the look and raise the mass.
11. **`fuel.py`, `splitter()`: smaller stacks.** Each is 3.3 long and 1.4 across with cells 0.065 apart. Make them 1.6 long and 0.9 across, with cells 0.03 apart. That is still generous.

### Last: small things

12. **Solar rows are 11 apart.** Rows shade each other a little at midwinter noon, and more in the morning and evening. 12 apart fixes noon. This is in `src/plan/catalog.ts` (`parts`, `foot` and `shadow`), not in Blender.
13. **`well.py`, `plant()`: add a UV lamp unit** after the 3 filters: a steel tube 0.15 across and 0.9 long. NASA's parts list has one, of 9 kg.
14. **`fuel.py` and `tanks.py`: no change to the vent, valves, skirts or size of the tanks.** Two tanks 5.4 across don't fit side by side in a 9 m wide Starship, so they would come in pieces and be welded there. That is worth a line in the notes.

## Changes suggested in the planner

These files belong to others, so nothing was changed.

- `growth.ts`: tanks 12 → 20 t. `settings.ts` repeats the 12 in its list of guesses.
- `supply.ts`: tanks need 13 kW all the time, in storms too.
- `supply.ts`: check that there is room for the fuel, at 557 t for each set of tanks.
- `catalog.ts`: the ice well's note could say that NASA's version is smaller.

## Not checked

- The full dust paper by Lorenz and others. Its site refuses automated reading, so we used the abstract in the British Library catalogue.
- The reactor design is for the Moon. The paper says a hotter place on the Moon needs 62% more radiator. No figure for Mars was found.
- The mass of the drill tower and big water tank in our well.
