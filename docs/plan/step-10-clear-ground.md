# Step 10: clear ground

Status: done for the base and the rover sites on 27 December 2026. Three other landing places are left; see Pending.

Makes the ground sharp from every height, using only what spacecraft measured. Nothing is drawn, guessed or sharpened by AI. The only picture work is plain: line up, match brightness, bring out edges a little.

## Phases

- [x] **Find out why it was blurry.** Measured at eight heights and nine places. See below.
- [x] **Use the sharp photos much earlier.** They are now in full use from 200 km up. Before, they only started below about 150 km.
- [x] **Finer heights for the whole planet.** A height every 163 m instead of every 1.9 km.
- [x] **Drop wrong tiles.** Some photo and height tiles on the map server show another part of Mars. The app now spots and skips them.
- [x] **More sharp photos round the base**, and no visible edge round the sharp strip.
- [x] **No steps at the edges of the nine rover sites.** They were up to 123 m, now 0.
- [ ] **Sharp photos and heights at the other places for a base.**
- [ ] **Real colour** where the orbiter took it.
- [ ] **Checks.** Speed, memory, phone, rover heights.

## Pending

1. Finish `python pipeline/build_close.py ap1 ap9 pm1`, then `join`, `build_start.py` and `node scripts/upload-tiles.mjs --go`. Commit `src/tile-names.json` after the upload.
2. Small faults: a few soft patches round the base where a sharp photo did not line up well enough, and slight brightness steps between some 5 m photos.

After any new heights, `data/check_h.py` compares them with the rover heights. Last time the usual difference was 4 cm.

## Why it looked blurry

| Height | What was drawn | Real size of a dot | One screen dot covers |
|---|---|---|---|
| 200 km | Only the old Viking planet map | 232 m, with the light baked in | 174 m |
| 20 km | The 5 m photo, an older and paler copy | 5 m | 17 m |
| 5 km | Photo and heights at the base | 1.3 m | 4 m |
| 50 m | The end of the data | 25 cm | 5 cm |

1. **The good photos started too late.** From 200 km you only saw a map from the 1970s. This was the biggest cause.
2. **Heights were coarse** everywhere outside the base and rover sites, so hills looked smooth.
3. **Wrong tiles.** The newer copy of the 5 m photo has tiles that repeat another place. At Valles Marineris the same crater showed twice. Two copies of the photo now check each other.
4. **Enlarged photos were smeared** by the graphics card's simple blending. They are now enlarged with a sharper standard curve (Catmull-Rom) and a mild edge boost.
5. The number of tiles, the screen resolution and the JPEG quality were already fine.

## The sharpest view there can be

The best camera at Mars, HiRISE, sees dots about 25 cm wide. A person's helmet is one dot. From 200 m up that looks sharp. Standing on the ground it can't: a dot at your feet is more than a hundred screen dots across. No orbit photo of Mars does better, so close to the ground at the base the view stays soft. The app does not hide this with made-up stones.

### Could rover pictures show the real ground up close?

Yes, but only within about 10 m of where a rover stopped.

- NASA's archive has Curiosity's black and white pictures already laid flat as seen from above, 5 mm per dot, 24 m across, with north up. We downloaded one (Mars day 327) and it is real and very sharp near the rover.
- They have limits, judging by that one: stones smear outwards because the picture is laid on a flat plane, the rover itself is in the picture, grid lines are printed on it, and only half the circle was photographed.
- For a proper 3D patch, the same archive's stereo pictures would have to be turned into heights and joined.
- This is possible at rover sites only. No rover has been to Erebus Montes, so the base can never have it.

It is not in the app yet.

## Where the data comes from

| Data | Source | May we use it? |
|---|---|---|
| Sharp photos and colour (HiRISE) | USGS analysis-ready copies | Public domain (CC0). Can also be streamed |
| 1 m heights and photo at PM-1 | University of Arizona HiRISE | No copyright. They ask for credit: NASA/JPL/University of Arizona |
| 20 m heights (CTX stereo) | USGS analysis-ready copies | Public domain (CC0) |
| 5 m photo of the planet (CTX) | Caltech Murray Lab, through Esri's map server | Credit needed. Still to ask Esri if a public app may stream it |
| 163 m planet heights (Mars Express and MOLA) | Esri's map server, same as the USGS file | USGS file is public domain. Same question for Esri's server |

Mars Trek shows the same 5 m photo from the same Esri server, so there is nothing sharper to get there.
