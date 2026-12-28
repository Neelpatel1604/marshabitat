# Mars Habitat Planner

Plan a Mars base in your browser, on the real planet. The ground is made from spacecraft photos and heights, with no made-up rocks or bumps unless you switch them on while walking.

**[Open the live app: mars.neelbuilds.com](https://mars.neelbuilds.com)**

![An example base at Erebus Montes](docs/images/base.jpg)

## What you can do

- **Explore Mars.** Fly from the whole planet down to the ground. Follow the rovers, open their pictures, and compare places for a base. Each place links to its source.
- **Land a Starship first,** anywhere on Mars. Choose its launch year, its crew and how many tonnes it carries.
- **Build a base** from that cargo, in any order: habitats, solar panels, ice wells, robots and more, all at real size. Drag things to move them, and join them with roads, cables and pipes.
- **Walk on the ground.** Stand at eye height, look around and walk through your base, with a small map beside you. Switch made-up sand and rocks on and off to compare them with what the data shows.
- **Find a safe route.** Pick two spots, and it looks for the shortest way on foot round steep ground and buildings. Then walk it.
- **Check that it works.** See if there is enough water, air, food and power, and whether it is safe to send people. Robots go first.
- **Watch it grow.** Send as many Starships as you like, over the next 1,000 years, and press **Play** (beta) to watch it like a film: Starships land, a lift brings robots and cargo down, trucks drive to the base, and robots build it. The example follows SpaceX's plan from May 2025, moved one launch window later.
- **Keep your bases.** Save several in your browser, open, rename or delete them, or save one online and share its link. No login. See [what is stored](docs/bases.md).

New here? A short tour starts on your first visit. You can skip it, or open it again with the **Tour** button.

| | |
|---|---|
| ![The whole planet with rovers and landing places](docs/images/planet.jpg) | ![The AP-1 landing place with its ice readings and sources](docs/images/explore.jpg) |
| The planet, with rovers, landers and places for a base | A studied landing place, with signs of ice and its sources |
| ![The path of the Curiosity rover](docs/images/rover.jpg) | ![The example base](docs/images/base.jpg) |
| Curiosity's path through Gale Crater | The example base at Erebus Montes |

![Following a safe route on foot past the robots and a habitat](docs/images/walk.jpg)

It helps you think a plan through. It does not replace professional engineering.

Want the full story? Read [how we built it](docs/blog/building-mars-habitat-planner.md).

## Run it on your computer

You need [Git](https://git-scm.com) and [Node.js](https://nodejs.org) 22.12 or newer.

```
git clone https://github.com/Neelpatel1604/marshabitat.git
cd marshabitat
npm install
```

Copy the settings file. It tells the app to read the map from the live site, so there is no map to download:

```
cp .env.example .env.local
```

Then start it and open http://localhost:5173:

```
npm run dev
```

Keep that port, because the live map only answers `localhost:5173`. Run the tests with `npm test`.

## Where the Mars data comes from

| What you see | Source |
|---|---|
| Planet colour | [Viking colour mosaic](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m), NASA/JPL/USGS |
| Closer photos, 5 m | [CTX mosaic](https://murray-lab.caltech.edu/CTX/), NASA/JPL/MSSS/Caltech Murray Lab, streamed from Esri |
| Planet heights | [MOLA and Mars Express](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m), NASA, ESA/DLR/FU Berlin, joined by USGS |
| Finer heights elsewhere | [MESA](https://registry.opendata.aws/mesa-mars-dem/) by MIT, CC BY 4.0. AI estimated them from CTX photos, matched to laser heights. Streamed |
| Sharp ground at bases | [HiRISE photos and heights](https://www.uahirise.org), NASA/JPL/University of Arizona, and [CTX heights](https://stac.astrogeology.usgs.gov/docs/data/mars/ctxdtms), USGS |
| Rover sites, paths and pictures | [NASA's Mars Trek](https://trek.nasa.gov/mars/), the Planetary Data System and USGS. Each picture shows its own credit |
| Signs of buried ice | [SWIM maps](https://swim.psi.edu/SWIM4MIMProducts.php), [Morgan and others, 2025](https://doi.org/10.3847/PSJ/ad9b24) |

**Map data** in the app has the full list, and [docs/research.md](docs/research.md) has the studies behind the numbers.

## Rebuild the map yourself

You only need this to change the map. The scripts in `pipeline/` cut the raw files into about 1.8 GB of tiles in `public/tiles`, which are too big for GitHub. It isn't a single command: some raw files have to be downloaded by hand. [docs/data.md](docs/data.md#rebuild-the-map) lists each file and script.

The 3D objects are already in the repository. To change one, see [models/README.md](models/README.md).

## Where things are

| Folder | What is in it |
|---|---|
| `src/mars` | The planet: ground, camera, light and ice |
| `src/plan` | Buildings, roads, supplies, safety, growth and the 3D objects |
| `src/missions`, `src/explore` | Rovers, places, search and source links |
| `src/walk` | Walking, the small map and safe routes |
| `src/ui` | Panels, buttons and the tour |
| `pipeline` | Python scripts that turn raw Mars data into map tiles |
| `models` | Blender scripts that make the 3D objects |
| `scripts` | Checks that try the app in a real browser |
| `docs` | Data, research and notes |
| `video` | Source of the intro video |

Built with React, Three.js, TypeScript and Vite.

## Licence

The code and our own 3D objects are under the [MIT licence](LICENSE). The path search in `src/walk/astar.ts` is adapted from [Marswalk](https://github.com/NASASpaceHacks/NASASpaceHacks2026) by Team NASASpaceHacks, under the [Apache License 2.0](src/walk/LICENSE-marswalk.txt). The Mars photos, heights and maps belong to their sources above and keep their own terms and credits.

This is an independent project. It isn't connected to NASA, SpaceX or anyone else named here.
