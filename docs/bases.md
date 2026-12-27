# Saving bases online

People can save a base online and get a link that opens it on any device. There is no login. The bases are kept in a Cloudflare D1 database.

Until the database exists, "Save online" says it isn't switched on. Everything else on the website works as before.

## Switch it on

This is done for mars.neelbuilds.com. For your own copy of the website, do it once with your own database.

1. In the project folder, run this. It asks you to sign in to Cloudflare if you aren't yet. If it offers to add the database to your configuration, answer **No**.

   ```powershell
   npx wrangler d1 create mars-bases
   ```

2. It prints a `database_id`. Put it into this block in `wrangler.jsonc`, in place of the id that is there:

   ```jsonc
   "d1_databases": [{ "binding": "DB", "database_name": "mars-bases", "database_id": "PASTE-THE-ID-HERE", "migrations_dir": "cloudflare/migrations" }],
   "ratelimits": [{ "name": "LIMIT", "namespace_id": "1001", "simple": { "limit": 20, "period": 60 } }],
   ```

3. Commit that and merge it to `main`. The website makes its own table the first time someone saves.

**Don't merge the block without a real id.** Cloudflare can't publish the website with a database it doesn't know, so the old version would stay online. The id is not a secret.

## What is stored

| | |
|---|---|
| Stored | The base's name, objects, ships, numbers, and when it was saved and changed |
| Not stored | Names, emails, passwords, or the visitor's internet address |

- **The link** lets anyone who has it read the base. It can't be guessed, but it can be passed on.
- **The key** lets you change or delete the base. It stays in the browser that saved it. The database only has its SHA-256 fingerprint, so a lost key can't be recovered.
- **The visitor's address** is given to Cloudflare's rate limiter, only to count saves. We don't store it.

## Limits

| | |
|---|---|
| Size of one base | 300 KB. The example base is about 11 KB |
| Saves, changes and deletes | 20 a minute for each visitor. Cloudflare [counts them per location](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), so this is not exact |
| [Free plan](https://developers.cloudflare.com/d1/platform/pricing/) | 5 million rows read and 100,000 written a day |
| [Largest free database](https://developers.cloudflare.com/d1/platform/limits/) | 500 MB |

Over a limit, saving online says it is busy. Saving in the browser still works.

## For developers

- **Files:** `cloudflare/bases.js` is the server, `src/plan/online.ts` is what the app calls.
- **Try it locally:** run the command below beside `npm run dev`, which passes `/api` on to it. The database is a file in `data/`.

  ```powershell
  npx wrangler dev --local -c cloudflare/wrangler.test.jsonc --ip 127.0.0.1 --port 8787 --persist-to data/wrangler-test
  ```

- **Check it:** `node scripts/bases-api.mjs` while that runs. It refuses to run against the live website.
- **The table** is also in `cloudflare/migrations`, if you want to make it by hand.
- **Test copies of a branch** have no database, so saving online is off there.

| Request to `/api/bases` | Answer |
|---|---|
| `POST` with `{ plan }` | 201 `{ id, key }` |
| `GET /:id` | 200 `{ name, plan, updated }` |
| `PUT /:id` with `{ plan }` and the key | 200 |
| `DELETE /:id` with the key | 204 |

Changes send the key as `Authorization: Bearer <key>`. Refusals are `{ error }`: 400 not a plan, 403 wrong key or another website, 404 no such base, 405 wrong method, 413 too big, 429 too often, 503 switched off or the database is busy.
