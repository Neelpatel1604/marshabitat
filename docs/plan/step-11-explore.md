# Step 11: Explore

Status: built, last checks pending.

**Pending**

- Run `node scripts/explore.mjs <url> small` again. The last run failed one check, the ice key. A later change to the scrolling should fix it, but that isn't confirmed.
- Run `controls`, `missions`, `lines`, `light`, `supply`, `plans`, `growth`, `safety`, `plan` and `drag` in `scripts/`. They were edited for the new buttons but haven't been run since.
- Run `scripts/places.mjs` again: the small picture for EM-15 shows edges between photo patches.
- Try the phone app build with Explore.

Makes everything we collected about Mars easy to find. Before this, the rovers, pictures, ice map and landing places were behind small buttons in three different corners.

## What a first-time visitor met before

| Problem | Now |
|---|---|
| No button said that there was anything to explore. "Rovers and landers" was one of nine buttons in a row that ran off the screen | One large **Explore Mars** button, top left, away from everything else |
| The planet showed three names that could not be pressed | Markers with names on the planet, all of which open something |
| Ice and sunlight were two short words in a column of eight small buttons | Both are switches in **Map layers**, with a sentence each |
| No search | Search by name, or type a latitude and longitude |
| The bottom bar took a quarter of a laptop screen and about a third of a phone | One row |
| On a phone, the ice card and the rover card covered each other and the planet | One panel at a time. On a phone it is a sheet below the map, and the map shrinks to stay whole |

## Phases

- [x] **Look and list.** Use the app as a stranger, and list all the data we hold.
- [x] **Pack the places.** Names, landing areas, icy craters and glacier-like shapes, from files we already had.
- [x] **Explore.** Lists, filters, pictures, search, and a page for each place.
- [x] **Markers.** Tappable, named, and joined into one with a number where they would overlap.
- [x] **Layers.** Switches that also serve as the key.
- [ ] **Checks.** `scripts/explore.mjs` at 1360 × 820, 390 × 844 and 360 × 640.

## What Explore holds

| What | How many | Where it comes from |
|---|---|---|
| Rovers and landers | 17, with 7,690 pictures and 467 named stops | Step 9 |
| Places for a base | 7 | 2021 Starship shortlist, Golombek and others |
| NASA's 2015 ideas | 48 | Exploration zone workshop, listed by Mars Trek |
| Named places | 1,779 | Names adopted by the International Astronomical Union, listed by Mars Trek |
| Parts of Jezero's old lake | 7, six with a picture | Mars Trek's own dots for Perseverance |
| Planned landing areas | 2: Perseverance and InSight | Mars Trek. Marked as plans, listed under the rovers, never as a place where a craft stood |
| Icy craters | 22 | Dundas and others, 2014, listed by Mars Trek |
| Glacier-like shapes | 1,309 | A 2012 list on Mars Trek |
| Buried ice map | 3 depths | Step 3 |
| Sharpest ground | 10 areas | Steps 1 and 9 |

## Things to know

- **NASA's file seems to swap two names.** The area at 39° N, 168° W is called Acheron Fossae and the one at 40° N, 139.5° W is called Erebus Montes. We keep NASA's names, and the app says so on both pages. "Erberus" and "Vallis Marineris" are spelled right in the app.
- Three of the 51 entries in the 2015 list have no position, so they are left out.
- Four names in the list were never adopted officially, so they are left out. Names with accents use the plain letters from NASA's own file, because the accents in it are damaged.
- A light or dark area is only a patch of dust, so those names can be searched but aren't written on the map.
- Mars Trek gives Jezero's northern inflow channel the page, text and picture of the western one, by mistake. We link it to the northern delta's page and show no picture.
- The parts of Jezero get markers only when you are near, so they don't crowd the planet.
- Jezero Crater itself keeps the position from the list of official names.
- The small pictures of places are taken from this map. The mission pictures are the rovers' own, with credit on the mission's page.

## Where every fact comes from

Every box links to its sources. `src/explore/cite.ts` holds the shared ones, and `pipeline/build_links.py` adds NASA's own record of each place and the sources of each rover stop. Checked on 27 December 2026:

- The seven places for a base match the 2021 study.
- The ice values match the original files, within rounding.
- Main rover and lander claims were compared with their pages. The text of each of the 3,987 stops was not compared again one by one.
- Of 800 addresses, 792 opened. Six paper sites refused the script or were down, and two on mars.nasa.gov were not tried.
- The official site for place names had an expired certificate, so names link to NASA's record instead.

## Collected, but not shown yet

- The 381 points of interest inside the 2015 areas.
- New craters without ice, gullies and slope streaks (486 points).
- The rock map near Erebus Montes, and the night heat picture of it.
- Coarse whole-planet maps of dust, brightness and heat.
- About 250 more map layers that Mars Trek lists but we haven't downloaded.

## Build it again

```
python pipeline/build_places.py
python pipeline/build_links.py
node scripts/places.mjs http://localhost:5173 src/explore/views
```
