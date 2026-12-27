// Fetch the planet's joined 200 m heights round every place that has its own ground, as the app itself reads them.
// Run with Node 23.6 or newer: node pipeline/get_planet_heights.mjs
import fs from 'node:fs'
import { decodeLerc } from '../src/mars/lerc.ts'

const OUT = new URL('../../mars-data/close/planet/', import.meta.url)
const TILES = 'https://astro.arcgis.com/arcgis/rest/services/OnMars/MDEM200M/ImageServer/tile'
fs.mkdirSync(OUT, { recursive: true })
const { zones } = JSON.parse(fs.readFileSync(new URL('../public/tiles/sites.json', import.meta.url)))
const round = ([lon, lat]) => [lon - 0.25, lat - 0.25, lon + 0.25, lat + 0.25]
const boxes = [...[[-167.94, 39.85], [-157.9, 39.8], [-156.65, 40.02], [163.95, 35.23]].map(round), ...zones.map((z) => z.box)]
// Every tile a place touches, and one more on each side.
const w = 180 / 2 ** 7, want = new Set(), at = (v) => Math.floor(v / w)
for (const [west, south, east, north] of boxes) for (let x = at(west + 180) - 1; x <= at(east + 180) + 1; x++) for (let y = at(90 - north) - 1; y <= at(90 - south) + 1; y++) want.add(`${(x + 256) % 256}-${y}`)
for (const k of want) {
  let [x, y] = k.split('-').map(Number)
  // Some files on the server are damaged or hold another place, so the two coarser ones above are kept as well.
  for (let z = 7; z >= 5; z--, x >>= 1, y >>= 1) {
    const f = new URL(`${z}-${x}-${y}.f32`, OUT)
    if (fs.existsSync(f)) continue
    const r = await fetch(`${TILES}/${z}/${y}/${x}`)
    if (!r.ok) throw new Error(`${z}-${k}: ${r.status}`)
    try {
      const t = decodeLerc(await r.arrayBuffer())
      if (t.width !== 513 || t.height !== 513) throw new Error(`${t.width} by ${t.height}`)
      fs.writeFileSync(f, Buffer.from(t.data.buffer))
    } catch (e) { console.log(`${z}-${x}-${y}`, e.message) }
  }
}
console.log('height sheets', want.size)
