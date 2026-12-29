# The game server

Friends who play together share one room. Each room is a [Durable Object](https://developers.cloudflare.com/durable-objects/): a small program on Cloudflare with its own storage, that all players of the room are connected to. The code is `cloudflare/room.ts`. Playing alone doesn't use it.

## How it works

1. `POST /api/rooms` with `{ "site": { "lon": 0, "lat": 0 } }` makes a room and answers `{ "code": "ABCDEF" }`.
2. `GET /api/rooms/ABCDEF`, upgraded to a WebSocket, joins it. The first message has to be `hello` with a random key of 16 to 200 characters, within 15 seconds.
3. The room checks each command, runs the engine, and sends the whole state to everybody.
4. While the game runs, somebody is connected and the speed isn't 0, it ticks twice a second. Otherwise it has no timer, so Cloudflare can put it to sleep without closing the connections.

| | |
|---|---|
| Who is who | The player id is made from the key and the room code with SHA-256. The key itself is never stored or sent to others |
| Saved | At once on joining, starting, the end, and when the last player leaves. Every 5 seconds while playing, and within a second when paused or in the lobby. A crash can lose those last seconds |
| Away | A player is away once their last tab closes. If that was the host, somebody who is there becomes host |
| Coming back | The same browser gets its seat back for as long as the room exists |
| Deleted | 24 hours after the last player left. An alarm does this |
| The seed | Sent as 0, because it would tell what goes wrong next |

### What it refuses

- Requests from other websites, WebSockets included.
- Messages over 16 KB, broken JSON, binary data and unknown fields. These are ignored without an answer. A command with wrong values gets a `no`.
- More than 10 commands a second (30 at once) from one connection get a `no`. Pointing has the same rate and is dropped quietly. Over 30 messages a second of any kind, for more than about 10 seconds, closes the connection with `busy`.
- More than 16 connections to a room, or 3 for one player. The extra one of that player is closed.
- More than 20 rooms a minute from one visitor, and separately 20 joins, with the `LIMIT` that saving bases uses. Cloudflare counts per location, so this isn't exact.

## Switch it on

Add this to `wrangler.jsonc`, and to `cloudflare/wrangler.test.jsonc` for trying it locally:

```jsonc
// Rooms for playing together. See docs/game/server.md.
"durable_objects": { "bindings": [{ "name": "ROOMS", "class_name": "Room" }] },
"migrations": [{ "tag": "v1", "new_sqlite_classes": ["Room"] }],
```

In `cloudflare/worker.js`, export the class, and send rooms on before the line for `/api/`:

```js
import { Room, rooms } from './room.ts'
export { Room }
// first in fetch():
const { pathname } = new URL(request.url)
if (pathname === '/api/rooms' || pathname.startsWith('/api/rooms/')) return rooms(request, env)
```

- Without the binding, `/api/rooms` answers 503 `off`, and the app says that playing together isn't available.
- Test copies of a branch don't get the binding from the main settings. To play there, also add the `durable_objects` line inside `previews`. The migration [stays at the top level](https://developers.cloudflare.com/workers/previews/configuration/), and each test copy gets its own rooms.
- Cloudflare also has a newer `exports` setting that replaces `migrations`. [They can't be mixed, and there is no way back](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/), so we use `migrations`.

## Try it locally

```powershell
npx wrangler dev --local -c cloudflare/wrangler.test.jsonc --ip 127.0.0.1 --port 8787 --persist-to data/wrangler-test
```

Run `npm run dev` beside it. Its proxy in `vite.config.ts` has to pass on WebSockets too. Add `ws: true` to `API`, and this inside `configure`:

```ts
proxy.on('proxyReqWs', (out, req) => { if (req.headers.origin === `http://${req.headers.host}`) out.setHeader('origin', 'http://127.0.0.1:8787') })
```

Open the link in a second browser or a private window to be a second player. Restart `wrangler dev` after changing the code, because [alarms may fail after a reload](https://developers.cloudflare.com/durable-objects/platform/known-issues/).

The tests use stand-ins for Cloudflare and need nothing running: `npx vitest run cloudflare/room.test.ts`.

## Limits and cost

Read from Cloudflare's pages on 29 December 2026: [Durable Objects prices](https://developers.cloudflare.com/durable-objects/platform/pricing/), [limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [Workers prices](https://developers.cloudflare.com/workers/platform/pricing/).

| | Free, each day | Paid, $5 a month |
|---|---|---|
| Requests | 100,000 | 1 million a month, then $0.15 a million |
| Time awake | 13,000 GB-s | 400,000 GB-s a month, then $12.50 a million |
| Rows written | 100,000 | 50 million a month, then $1 a million |
| Rows read | 5 million | 25 billion a month, then $0.001 a million |
| Stored | 5 GB in total | 5 GB, then $0.20 a GB each month |

Messages sent out are free, and Workers has no charge for data sent. For billing, 20 messages coming in count as one request.

### One game: 40 minutes, 4 players

Commands and pointing are our guess: 200 commands each, and a quarter of the time spent pointing. The rest follows from the code.

| | Count | How |
|---|---|---|
| States sent for ticks | 19,200 | 2,400 s × 2 × 4 players |
| States sent for commands | 3,200 | 800 commands × 4 players |
| Pointing and pongs sent | about 58,600 | 19,200 points × 3 others, and 960 pongs |
| **Messages out** | **about 81,000** | free |
| Pings in | 960 | one every 10 s from each player |
| Commands in | 800 | guess |
| Pointing in | 19,200 | guess: 8 a second, a quarter of the time |
| **Messages in** | **about 21,000** | billed as about 1,050 requests |
| Time awake | 307 GB-s | 2,400 s × 128 MB, as Cloudflare counts it |
| Rows written | about 500 | one save every 5 s |

- **Free plan:** time awake allows about 42 games a day (13,000 ÷ 307).
- **Not certain:** Cloudflare's page doesn't say if 20 messages also count as one for the free daily limit. If each counts in full, it is only about 4 games a day, nearly all of it from pointing. Look at the usage page in the Cloudflare dashboard after the first real games. Pointing less often is the easy fix.
- **Over a free limit:** rooms may stop working until 00:00 UTC. Nothing is charged. Saved bases and tiles share the Workers limit of 100,000 requests a day, but a game only adds a handful of those.
- **Paid plan:** the $5 includes about 1,300 games a month by time awake. After that a game costs about $0.004.

### Size

The whole state goes out every time, as the contract has no message for changes only. Numbers are rounded to 7 decimals (6 mm on the ground) to save space. We expect 20 to 40 KB for a big base, which is an estimate and not measured. That would be 100 to 190 MB for each player in a 40 minute game, before any compression. If that is too much on phones, sending only what changed is the next step.
