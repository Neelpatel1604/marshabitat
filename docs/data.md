# Where the data lives

Measured on 26 December 2026. Sizes are in decimal MB and GB.

## The short answer

- **Map coordinates** of rovers, landers and stops are small text files in the code, so they are safe on GitHub.
- **Pictures, photo tiles and heights** are 1 GB of files in one folder on this laptop, `public/tiles`. They are **not on GitHub**.
- **The wide view of the planet** comes live from two outside servers, NASA Mars Trek and Esri.
- There is no database, no cloud storage and no backup yet.

## What is stored where

| Where | What | Size | On GitHub? |
|---|---|---|---|
| `src/missions/data` | Every stop, path, caption and picture link, 18 files | 4.6 MB | Yes |
| Rest of the code | App, 3D models, ice map, place names, scripts | About 18 MB | Yes |
| `public/tiles/missions` | 4,289 rover and lander pictures, in 482 files | 492 MB | **No** |
| `public/tiles/height` | Ground heights around the base and the whole planet, 348 files | 242 MB | **No** |
| `public/tiles/sites` | Sharp ground along the mission paths, 572 files | 153 MB | **No** |
| `public/tiles/detail` and `gray` | Close photos at the base, 220 files | 151 MB | **No** |
| `../mars-data` | Everything we collected: original pictures, 13 GB of height files, lists, and the scripts that fetched them | About 15 GB | **No** |
| `data` | Raw files and working files for building tiles | About 4.6 GB | **No** |
| `dist-phone` | The phone version, with its own smaller map, 303 files | 262 MB | No, it is rebuilt |
| **NASA Mars Trek** (outside) | Colour photo of the whole planet | Streamed | |
| **Esri** (outside) | Black and white photo of the whole planet, 5 m | Streamed | |
| **NASA archives** (outside) | 3,401 more pictures that the app only links to | Opens on a click | |

## How something gets to the screen

**A map tile.** The planet is cut into squares, and each zoom level halves their size. When you move, the app works out which squares it needs.

1. For heights and close photos it opens a `.bin` file from `public/tiles`. One file holds many squares, with a small list at the front that says where each one starts.
2. The browser downloads the whole file (3 MB at most), takes out the squares, and keeps recent files in memory.
3. For the wide view it asks Trek or Esri for each square. If a square fails, the coarser one stays.

**A rover picture.** The stop's text says which `.bin` file holds its pictures and which one to take. A named stop has its own file. Forty small drive stops share one.

**A coordinate.** It is part of the app. Each mission's file loads when you open that mission.

**The phone version** carries everything and never contacts another server. Its photos are smaller and its map stops at coarser levels.

## If this laptop died today

| | Lost? | Getting it back |
|---|---|---|
| Code, stops, captions, links | No | Copy from GitHub |
| `public/tiles` | **Yes** | Rebuild from the raw files, if we fetch those again |
| 13 GB of height files | **Yes** | Download again from USGS and the University of Arizona |
| Our matching lists in `../mars-data` (which picture belongs to which stop) | **Partly** | The results are in the app, but the working lists and collecting scripts are not on GitHub. They took the most work |
| Pictures from `mars.nasa.gov` | **Maybe for good** | That server now refuses our programs |

The text and scripts in `../mars-data` are only about 100 MB. **Copying `../mars-data` and `public/tiles` (16 GB) to an external drive or cloud folder is the first thing to do.**

## How big is all of Mars Trek?

Counted from Trek's own public list on 26 December 2026.

| | Count | Size |
|---|---|---|
| Map layers and data sets | 256: 243 for the main map, 7 north pole, 6 south pole | |
| Layers with ready map tiles | 179 | |
| Main map tiles (168 layers) | About 16 million | **About 1.2 TB** |
| ...of which one layer, the 5 m photo of the whole planet | About 11 million | About 1.06 TB |
| ...all the other 167 layers | About 5 million | **About 170 GB** |
| Original files to download, for the 235 layers that give a size | 235 | 365 GB |
| Place names | 1,783 | A few MB |
| Landing-site and theme bookmarks | 12 | A few MB |

The tile sizes are an estimate: we opened six random tiles at each layer's finest level and multiplied. Eight layers returned nothing in that test, so they count as zero. Polar tiles and the 3D ground are not included.

So size isn't the hard part. All of Trek except one layer would fit on a USB stick.

## Three ways to grow

| | A. Stream it from NASA | B. Copy only what we need | C. Copy everything |
|---|---|---|---|
| How | The app asks Trek's server for every tile | Our main layers in our own storage, the rest streamed | All layers in our own storage |
| Storage | 0 | About 1 GB now, up to 170 GB | About 1.2 TB, or 1.6 TB with the originals |
| Speed | Depends on NASA. Its tiles are 256 px and carry no caching instructions | Fast where it matters | Fast everywhere |
| If NASA is down or changes | Those layers go blank | Main map still works | Nothing changes |
| Work | Days | Weeks | Months, plus keeping it up to date |

**We recommend B.** List every Trek layer in the app and stream it. Copy a layer only when people use it, or when it must never fail: the base area, the mission sites, colour, heights and the mission pictures.

Don't copy tiles off Trek's server one by one. At a polite speed 16 million tiles would take well over a week and load a public server. Get the original files from USGS and Caltech and cut our own tiles.

## How B works

- **Storage: Cloudflare R2.** It holds files like a hard drive on the internet, and doesn't charge for downloads. Cloudflare's network (a CDN) keeps copies near visitors.
- **Photos and heights: one big file per layer**, in a format called PMTiles. The browser asks for only the bytes of the squares it needs (a "range request"). It is the same idea as our `.bin` files, but standard, and it doesn't fetch a whole 3 MB file for one square. Two things to test first: our map starts with two squares where PMTiles expects one, so our levels have to shift by one, and Cloudflare's free cache only takes files up to 512 MB, so big layers need splitting.
- **Originals: Cloud Optimized GeoTIFF (COG).** This is the archive copy we cut tiles from. It can also be read in parts. USGS already offers some, such as the 1.03 GB colour photo of Curiosity's area.
- **Coordinates: keep plain files for now.** 3,987 stops and 1,783 names are tiny. Past about 100,000 points, such as all craters, cut them into vector tiles, also in PMTiles.
- **A database (PostGIS) only when people save things**: accounts, shared plans, comments, or questions like "all ice within 50 km that is flatter than 5 degrees".
- **Search.** A small list of layers and names inside the app is enough for a few thousand entries. Use the database's own search after that.
- **A layer list.** One file with each layer's name, area, zoom levels, source, credit, licence and date. This turns "add a layer" into adding a line, not writing code.

## What it costs a month

| | Storage | Cost |
|---|---|---|
| Today's tiles, on R2 | 1 GB | $0, the first 10 GB are free |
| Main Trek layers, on R2 | 170 GB | **About $3** |
| Everything, on R2 | 1.23 TB | About $23 |
| Everything, on Backblaze B2 | 1.23 TB | About $9, downloads through Cloudflare are free |
| Everything, on Amazon S3 | 1.23 TB | About $28, **plus about $81 for each 1 TB visitors download** |
| Database, only when needed | 8 GB | From $25, Supabase Pro |

R2 also counts requests. The first 10 million reads a month are free, then $0.36 per million. If a visit needs about 500 reads, that is some 20,000 visits a month at no cost.

Prices: [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/), page dated 15 December 2026, $0.0185 per GB. [Backblaze B2](https://www.backblaze.com/cloud-storage/pricing), $6.95 per TB. [Supabase](https://supabase.com/pricing). All read on 26 December 2026. Amazon's page didn't show its prices to us, so $0.023 per GB stored and $0.09 per GB downloaded come from [Upstash's 2026 guide](https://upstash.com/blog/aws-s3-pricing-explained-2026). Tax isn't included.

## Who allows what

- **NASA pictures** are generally free to use, also on websites, with credit. We may not suggest that NASA backs us, and its logos are protected. [NASA's rules](https://www.nasa.gov/nasa-brand-center/images-and-media/)
- **Some pictures on Trek are not NASA's.** Its layers include European (ESA/DLR) data, and some pop-ups show work by private people. Check each layer before copying it.
- **The 5 m photo of the planet:** Caltech allows free use with credit. [Esri's copy](https://astro.arcgis.com/arcgis/rest/services/OnMars/CTX1/MapServer?f=pjson) says exporting tiles is switched off, so get it from Caltech, not from Esri.
- **Esri's server:** we still don't know if a public app may stream from it. Ask first.
- **Mars Trek itself:** we found no terms of use. Ask the Trek team before sending many visitors to its server.
- [going-online.md](going-online.md) has the full list for the data we use today.

This is what the pages say, not legal advice.

## What to do, in order

1. **Back up** `../mars-data` and `public/tiles`, today. Half an hour of your time.
2. **Put the collecting lists and scripts under version control**, in their own private repository, without the pictures.
3. **Write the layer list**, with licence and credit for each of the 256 layers.
4. **Move `public/tiles` to R2** and point the app at it. You make the account.
5. **Add a layer menu** that streams Trek's other layers, after asking Trek and Esri.
6. **Switch from `.bin` files to PMTiles**, one layer first, and measure it.
7. **Replace Esri's photo** with our own copy of Caltech's, once visitors depend on it.
8. **Add a database** when people need accounts or shared plans.

Steps 1 to 3 cost nothing and don't change the app.
