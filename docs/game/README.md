# The game: keep four people alive on Mars

2 to 4 friends open one link and build one base together, live, in the browser. Accurate equipment, no login.

1. **Lobby.** Make a room, send the link, choose jobs, start.
2. **Day 0.** A Starship lands robots and cargo. Players place equipment, join it with cables, pipes and roads, and give robots work.
3. **Before day 780.** Order what the next ships bring. People may only land when the safety goals are met.
4. **Trouble.** Dust storms, breakdowns, leaks, flares and late ships.
5. **Win** on day 1560 with all four alive. **Lose** when a person dies, or when the base isn't ready for people by day 780 + 60.

A game takes about 40 minutes at speed 1.

Difficulty, measured with a scripted player over 12 games each: with repairs and an order it always wins, without repairs it lost 11 of 12, and without an order it always loses. `src/game/engine.test.ts` plays whole games.

To check two players in a browser: start `npm run dev` and the local server from [server.md](server.md), then run `node scripts/rooms.mjs` and `node scripts/game.mjs`.

## How it fits together

- `src/game/types.ts` is the contract. **Only the lead changes it.**
- The server (`cloudflare/room.ts`, a Durable Object) owns the state. It runs `apply` and `tick` from `src/game/engine.ts` and sends everybody what changed (`net/patch.ts`). Browsers only send commands.
- Playing alone uses the same engine inside the browser.
- Each file in `src/game/rules/` exports a `Rule`. A tick runs them in this order: economy, shipping, work, events, crew.
- Rules are plain TypeScript: no browser, no `Date`, no `Math.random` (use `t.random`), so the server and every test give the same result.
- Reuse the sums in `src/plan/` (supply, growth, safety, checks, links, route) instead of writing new ones.

## Who owns what

| Part | Files |
|---|---|
| Engine, app wiring, contract | lead: `types.ts`, `engine.ts`, `rules/kit.ts`, `rules/start.ts`, everything outside `src/game` |
| Facts: robots and vehicles | `specs/movers.ts`, `docs/game/accuracy-movers.md` |
| Facts: power and supplies | `specs/supplies.ts`, `docs/game/accuracy-supplies.md` |
| Facts: Starship and landing | `specs/landing.ts`, `docs/game/accuracy-landing.md` |
| Facts: buildings | `specs/buildings.ts`, `docs/game/accuracy-buildings.md` |
| Resources | `rules/economy.ts` and test |
| Work and robots | `rules/work.ts` and test |
| Trouble | `rules/events.ts` and test |
| Ships and orders | `rules/shipping.ts` and test |
| People, goals, win and lose | `rules/crew.ts` and test |
| Server | `cloudflare/room.ts`, `cloudflare/room.test.ts`, `docs/game/server.md` |
| Browser connection | `net/*` |
| Lobby and end screens | `ui/Lobby.tsx`, `ui/Ending.tsx`, `ui/lobby.css` |
| Play screen | `ui/Hud.tsx`, `ui/hud/*`, `ui/hud.css` |
| Orders and robot orders | `ui/Cargo.tsx`, `ui/Robots.tsx`, `ui/orders.css` |
| Moving things on the map | `view/*` |
| Sound, tutorial | `ui/sound.ts`, `ui/Guide.tsx`, `ui/guide.css` |

## Exports that others use

| File | Export |
|---|---|
| `specs/movers.ts` | `MOVERS: Spec[]` (robot, digger, truck, rover) |
| `specs/supplies.ts` | `SUPPLIES: Spec[]` (solar, reactor, well, fuel, tanks) |
| `specs/landing.ts` | `LANDING: Spec[]` (starship, pad) |
| `specs/buildings.ts` | `BUILDINGS: Spec[]` (habitat, greenhouse, storage, garage, antenna) |
| `rules/economy.ts` | `flowOf(s: GameState): Flow`, `economy: Rule` (commands: switch) |
| `rules/work.ts` | `work: Rule` (commands: place, move, remove, link, unlink, send, assign, first, repair, clean), `addTask(s, kind, target, hours)` |
| `rules/events.ts` | `events: Rule` |
| `rules/shipping.ts` | `shipping: Rule` (commands: order, crew), `begin(s: GameState): void` called on start, `massOf(m: Manifest): number` kg, `roomOf(s: GameState): number` kg |
| `rules/crew.ts` | `crew: Rule`, `goalsOf(s: GameState, flow: Flow): Goal[]` before people land, `winGoals(s: GameState, flow: Flow): Goal[]` |
| `engine.ts` | `apply(s, playerId, c): { state, why? }`, `tick(s, days): GameState`, `flowOf`, `join(s, id, name): { state, why? }` |
| `net/room.ts` | `useGame` (zustand: `state, you, status, points, error`), `createRoom(name, site)`, `joinRoom(code, name)`, `playAlone(name, site)`, `send(c: Command)`, `point(at)`, `leaveRoom()`, `roomLink(code)` |
| `ui/Lobby.tsx` | `Lobby({ site, onClose })` |
| `ui/Ending.tsx` | `Ending({ onClose })` |
| `ui/Hud.tsx` | `Hud({ onPick, onFly, onOpen })`: `onPick(kind)` starts placing, `onFly(spot)` moves the camera, `onOpen('cargo' or 'robots')` |
| `ui/Cargo.tsx`, `ui/Robots.tsx` | `Cargo({ onClose })`, `Robots({ onClose, onFly })` |
| `view/GameView.ts` | `class GameView { group; update(planet, eye, state, points, now); dispose() }` |
| `ui/Guide.tsx` | `Guide()`; `ui/sound.ts`: `play(name)`, `setMuted(b)`, `useSounds()` |

Server addresses: `POST /api/rooms` makes a room and gives `{ code }`. `GET /api/rooms/CODE` upgraded to a WebSocket joins it. Links look like `#play=CODE`. A code is 6 letters and digits without 0, O, 1, I or L.
