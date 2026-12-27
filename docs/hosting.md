# Putting the app online with Cloudflare

The app goes on a free Cloudflare address, such as `https://marshabitat.YOUR-NAME.workers.dev`. The map tiles stay in your private bucket `mars-tiles` ([r2.md](r2.md)). A small program, a "Worker", hands them out. You don't need a domain or a key.

Cloudflare's pages were read on 27 December 2026. Nothing is online until you do step 2.

## Before you start

**Esri's terms are not confirmed.** The app loads close photos and heights of the whole planet from Esri's server. We don't know if a public app may do that. Ask Esri first. [going-online.md](going-online.md) lists what else is open.

## Put it online

Run commands in a terminal, in the project folder.

**1. Choose your free address, once.** Open the [Cloudflare dashboard](https://dash.cloudflare.com), then **Workers & Pages**. Next to **Your subdomain**, choose a name. It becomes the YOUR-NAME part of the address, and everyone can see it.

**2. Send the app.** This makes it public: anyone with the address can open it.

```
npm run deploy
```

It builds the app, sends it and prints the address. A new address can take a few minutes to work.

**3. Check the map files.** Use the printed address, with `/tiles` at the end:

```
node scripts/upload-tiles.mjs --check https://marshabitat.YOUR-NAME.workers.dev/tiles
```

## Update it

- **The app changed:** `npm run deploy` again.
- **Map tiles changed:** in this order:
  1. Finish building the tiles.
  2. `node scripts/upload-tiles.mjs --go`. It sends only what changed, and the site that is online doesn't change yet.
  3. Commit `src/tile-names.json`, which step 2 wrote.
  4. Merge or deploy. The new app and the new tiles go online together.

A changed file is sent under a new name, such as `detail/11-68-285.1a2b3c4d5e.bin`, and the old one stays. So visitors never get a mix of old and new tiles, although browsers keep each tile for a day. If you forget step 3, the site keeps showing the old map.

## Undo

- **Go back to the version before:** `npx wrangler rollback`. It brings its own map tiles back too.
- **Take the site offline:** `npx wrangler delete`. The bucket and its tiles stay.

## Work on your laptop: local or cloud

One setting in `.env.local` decides where `npm run dev` reads the map. Copy `.env.example` to make that file, and restart the app after a change.

| | Reads the map from | Good for |
|---|---|---|
| `VITE_TILES=local` | `public/tiles` on the laptop | Everyday work. The fastest |
| `VITE_TILES=cloud` | The address in `VITE_TILES_URL` | Testing the real bucket. Needs step 2 first |

You need no other settings. `npm run deploy` ignores this choice: the website always reads the map from its own address.

## What is free

| | Free | Over it |
|---|---|---|
| The app's own files | [No limit](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | |
| Map tile requests | [100,000 a day](https://developers.cloudflare.com/workers/platform/limits/), for the whole account | Tiles stop loading until midnight UTC |
| Reads from the bucket | [10 million a month](https://developers.cloudflare.com/r2/pricing/) | $0.36 per million |
| Storage | 10 GB. We use 1.21 GB | $0.015 per GB a month, rising to $0.0185 in 2027 |
| Downloads | [No charge](https://developers.cloudflare.com/r2/pricing/) | |

Opening the app asked for 10 map files in our test. Moving around and zooming in loads more. A visitor's browser keeps each tile for a day.

Cloudflare says `workers.dev` addresses are for hobby projects, and [recommends your own domain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) for a serious site.

## For developers

- **Files:** `cloudflare/worker.js` and `wrangler.jsonc`. Only `/tiles/*` and `/api/*` run the Worker. `/api/*` saves bases online, see [bases.md](bases.md).
- **Try it locally:** `npm run build:hosted`, then `npx wrangler dev --local`. That uses an empty local bucket, so fill it first with `npx wrangler r2 object put mars-tiles/height.json --local --file public/tiles/height.json`, and so on for each tile you need.
- **Check without sending:** `npx wrangler deploy --dry-run`.
- **Names of changed tiles:** `src/tiles.ts` reads `src/tile-names.json` in every online build and with `VITE_TILES=cloud`. `npm run dev` with local tiles and the phone version use the plain names.
- **Build settings:** `.env.hosted` sets `VITE_TILES=local` and wins over `.env.local`.
- **Other websites** can't read the tiles from their pages. Only `localhost:5173` and `127.0.0.1:5173` get a CORS header, added after the cache.
- **Cloudflare's cache:** its [Cache API page](https://developers.cloudflare.com/workers/runtime-apis/cache/) promises a working cache on custom domains and doesn't say so for `workers.dev`. Assume every tile there is a bucket read. A cached tile still counts as a Worker request.
