# How we built Mars Habitat Planner

*Design a city on Mars, on the real planet, in your browser.*

**Try it: [mars.neelbuilds.com](https://mars.neelbuilds.com)**

![An example base at dusk, on the real ground of Erebus Montes](images/hero.jpg)

Mars Habitat Planner is a website where you can fly over the real Mars, land a Starship, build a base around it, and find out if people could live there.

The ground is not a game level. Every hill and crater comes from spacecraft photos and measured heights.

This post covers the whole project: why we picked this problem, how it works inside, why we chose each piece of technology, what went wrong, and what it looked like along the way.

**In this post**

1. [The problem](#1-the-problem)
2. [What it does](#2-what-it-does)
3. [The rules we set for ourselves](#3-the-rules-we-set-for-ourselves)
4. [The stack, and why](#4-the-stack-and-why)
5. [The architecture](#5-the-architecture)
6. [Drawing a whole planet in a browser](#6-drawing-a-whole-planet-in-a-browser)
7. [Turning raw Mars data into a map](#7-turning-raw-mars-data-into-a-map)
8. [The 3D objects](#8-the-3d-objects)
9. [Will the base work?](#9-will-the-base-work)
10. [Is it safe to send people?](#10-is-it-safe-to-send-people)
11. [Following SpaceX's plan, and the Play button](#11-following-spacexs-plan-and-the-play-button)
12. [Exploring Mars](#12-exploring-mars)
13. [Putting it online](#13-putting-it-online)
14. [How we test it](#14-how-we-test-it)
15. [How it came together, day by day](#15-how-it-came-together-day-by-day)
16. [What went wrong](#16-what-went-wrong)
17. [What it can't do yet](#17-what-it-cant-do-yet)

---

## 1. The problem

Say you want to answer one question: **where would you put a city on Mars, and would it work?**

Most of what you need is public. It is just scattered:

- Photos of the ground are in one archive, and heights are in another.
- Maps of buried ice belong to a separate project.
- The landing places studied for Starship are in a short conference paper.
- Rover paths and pictures sit in several NASA archives.
- How much water a person needs, or how much power a habitat uses, is deep inside NASA PDFs.

Each source is good. But you can't stand on a hill at a candidate landing site, see the ice reading there, place a reactor, and ask if it is far enough from the crew.

We looked at what already existed:

| Tool | What it does well |
|---|---|
| [NASA's Mars Trek](https://trek.nasa.gov/mars/) | Exploring hundreds of map layers |
| [mars-sim](https://github.com/mars-sim/mars-sim) | Simulating how a settlement runs |
| Base building games | Making building fun |

We found nothing that joined **real terrain**, **layout checks** and **a delivery schedule**. Our search wasn't exhaustive, but that gap became the project.

### It almost became a game

The first idea was a survival simulation. We dropped it before writing any code.

A game needs made-up rules to be fun. We wanted something useful to a person who is really thinking about a Mars city, with SpaceX's goals as the starting point and robots doing most of the work. So it became a planning tool: real ground, real sizes, and numbers you can trace.

---

## 2. What it does

**Explore Mars.** Fly from the whole planet down to the ground. Follow the rovers and open their pictures. See signs of buried ice, and compare places for a base.

**Land a Starship.** It comes first, because everything has to come from somewhere. You choose where it lands, which year it leaves Earth, how many tonnes it carries and who is on board.

![A Starship that has just been placed, with its year, cargo and crew](images/ship-card.jpg)

**Build from its cargo.** Habitats, solar fields, reactors, ice wells, a fuel plant, a greenhouse, robots, rovers and more, all at real size. You join them with roads, cables and pipes that follow the ground.

![Joining an antenna to the garage with a power cable](images/cables.jpg)

**Check the plan.** Is there enough water, air, food and power? Is the slope too steep? Is it safe to send people yet?

**Press Play.** Watch Starships land, robots unload them, and a base appear.

**Keep it.** Bases are saved in your browser. If you want, save one online and share a link. There is no login.

---

## 3. The rules we set for ourselves

These decisions shaped almost everything else.

### Real ground only

We never invent terrain. No random noise, no AI sharpening, no fake rocks to hide a blurry spot. The only picture work is plain: line photos up, match their brightness, and bring out edges a little.

The price is that the ground gets soft when you stand right on it. The best camera at Mars sees dots about 25 cm wide, so a person's helmet is one dot. We show it that way.

### Every number has a source, or says it is a guess

A greenhouse needs a growing area. A person needs water. A robot needs time to set up cargo. Some of these are in NASA documents, and some aren't written down anywhere we could find.

So the app links to the source where there is one, and says "our guess" where there isn't. You can change 22 of these numbers with sliders.

### Robots first

We asked what the point of a habitat is if sending people isn't safe. The answer became a rule: **robots build the base and prove that it works. People come only after it passes a safety check,** not on a fixed date.

### One plan, not our opinion

An early version offered three timelines, including one that we called realistic. We removed them. It isn't the app's job to judge SpaceX's dates. Now there is one timeline, it follows SpaceX's own steps, and you can move any ship.

### Advise, never block

Put a landing pad on a steep slope and the app tells you why that is a bad idea. It still lets you do it.

---

## 4. The stack, and why

| Part | What we use | Why |
|---|---|---|
| Panels and buttons | React 19, TypeScript | Many panels show the same plan from different sides, and React keeps them in step |
| 3D | Three.js, with React Three Fiber | Full control over the terrain, and it runs in a normal browser |
| The plan's data | zustand | Tiny, and the 3D code can read it without going through React |
| Building the app | Vite | Fast to start and rebuild, with separate builds for the web and the phone version |
| Map data | Python with NumPy | Good at large image and height files |
| 3D objects | Blender, run from Python scripts | Every model is code, so it can be rebuilt and checked |
| Hosting | Cloudflare Workers, R2 and D1 | App, map and saved bases in one place, with no charge for downloads |
| Tests | Vitest, and scripts that drive a real browser | One checks the sums, the other checks what people see |

A few of these deserve a longer answer.

### Why a website, and not a game engine or a desktop app?

People should be able to open a link and be on Mars. No install, no account. The cost is that everything has to fit the limits of a browser: memory, download size, and a wide range of graphics cards.

### Why our own planet, and not a ready-made globe?

We looked at [Cesium's Mars](https://cesium.com/platform/cesium-ion/content/cesium-mars/). It covers the planet at about 200 m between heights, with finer data at Jezero and Gale craters. Its free plan is for personal, educational and evaluation use.

Our base is somewhere else, and there we needed 1 m heights. We also wanted to mix sources, reject bad map tiles, put real shadows on the ground and colour it by ice. So we wrote the terrain on top of Three.js. It was more work, and it gave us control of every step.

### Why no backend for the planning?

All the sums run in your browser: sunlight, supplies, building time, radiation. That makes changes instant, keeps the server cheap, and means that your plan stays with you unless you choose to save it online.

### Why no login?

You need an account to keep something private or to move it between devices. A secret link does most of that with much less to go wrong. We don't store names, emails or passwords, so there are none to lose.

---

## 5. The architecture

![Raw data goes through a pipeline on a laptop, then to Cloudflare, then to the browser](images/diagram-architecture.png)

There are three places where work happens.

**A laptop, ahead of time.** Raw files are huge. One height file for a strip of ground can be over 400 MB, and we collected about 15 GB. Python scripts cut that into about 1.9 GB of map files that a browser can load in small pieces. Blender scripts build the 3D objects.

**Cloudflare, as thinly as possible.** It hands out the app's files. One small program, a Worker, does only two jobs: it reads map files from private storage, and it saves bases for people who ask for that.

**The browser, for everything else.** It draws the planet, works out the plan, and keeps your bases.

### Two kinds of map data

We don't hold the whole planet ourselves. The 5 m photo of all of Mars alone is about 1 TB as map tiles, by our own estimate. So the map is a mix:

| Data | Where it comes from |
|---|---|
| Sharp ground at the base, the mission sites and three more landing places | Our own files |
| Planet colour, close up | Streamed from NASA's Mars Trek |
| 5 m photos and heights of the whole planet | Streamed from Esri's map server |

The app has the same idea everywhere: use the best source for this spot, and fall back to a coarser one if it fails.

### What happens when you change the plan

![Plan store, ground check, growth, supplies and safety](images/diagram-plan.png)

The plan is one list: objects, lines, ships, and the numbers you changed. Everything else is worked out from it. Nothing stores a second copy of "is there enough power", so it can't go out of date.

That makes undo simple too. A step back restores the whole list, and the rest follows.

### Where the code lives

| Folder | What is in it |
|---|---|
| `src/mars` | The planet: ground, camera, light and ice |
| `src/plan` | Buildings, roads, supplies, safety, growth and Play |
| `src/missions`, `src/explore` | Rovers, places, search and source links |
| `src/ui` | Panels, buttons and the first-visit tour |
| `pipeline` | Python that turns raw data into map files |
| `models` | Python that builds the 3D objects in Blender |
| `cloudflare` | The Worker, under 200 lines |

---

## 6. Drawing a whole planet in a browser

This was the hardest part. You start more than 8,000 km away and end up a few metres from a rover, without a loading screen.

![Six steps from moving the camera to a finished piece of ground](images/diagram-tile.png)

### A tree of squares

Mars is cut into squares. The first level has two, one for each half of the planet. Each square can split into four, again and again, up to 17 levels.

For every frame, the app walks down this tree. If a square would cover more than about 560 pixels on your screen, it is split. If not, it is drawn as it is. So the ground near you is very detailed, and the ground at the horizon is cheap.

### Your camera never moves

Mars has a radius of 3,396 km. Graphics cards usually work with 32-bit numbers, and at that distance the smallest step such a number can take is about 25 cm. Buildings would visibly shake.

So **the camera stays at zero, and Mars moves around it**. Positions are worked out with precise 64-bit numbers first, and only the small distance from the camera goes to the graphics card.

### Load the middle first

A square that you are looking at matters more than one in the corner. Missing squares wait in a queue ordered by how far they are from the middle of the view, and by how coarse they are. At most 16 load at once, and squares off to the side have to wait while the middle is missing.

When you fly to a new place, the app loads the ground at the *end* of the flight, not everything you pass over.

### No gaps between levels

Where a fine square meets a coarse one, their edges don't match exactly, and you would see black cracks. Each square has a skirt: a strip of ground hanging down from its edge. You never notice it, and it hides the cracks.

### Many squares in one file

At first glance, one file per square sounds natural. But a view can need hundreds, and a request for each is slow. So we pack many squares into one file, with a small list at the front that says where each one starts:

```python
head = json.dumps(index, separators=(",", ":")).encode()
...
f.write(struct.pack("<I", len(head)))   # how long the list is
f.write(head)                           # {"14/540/2280": [offset, length, ...]}
for b, _ in blobs.values():
    f.write(b)                          # the squares themselves
```

Most files are under 3 MB, and the largest is about 4 MB. The browser keeps recent ones in memory. There is a standard format for this, called PMTiles, and it is on our list. Ours was quick to write and does the job.

### Only draw when something changes

A planning tool sits still most of the time. The app draws a new picture only when you move, when something loads, or when the plan changes. That saves battery and keeps laptops quiet.

### Sun, dust and sky

One shader colours the ground. It mixes a sharp grey photo with the broad colour of the planet, then adds sunlight, shadows and dusty air. The sun follows its real path for the place and season.

We didn't pick the sky colours by taste. Our first guesses were off, so we measured the colours in rover pictures. A sunset on Mars is blue around the sun, and a dust storm is redder than a clear day.

![Our first guess of the sky beside the version matched to Curiosity's pictures](images/sky.jpg)

Brightness is still our own estimate, and hills don't cast shadows yet. Only buildings, cables and pipes do.

---

## 7. Turning raw Mars data into a map

### The first hour

The first planet we drew was a plain yellow ball. A few minutes later it was Mars.

![The planet on day one, a few minutes later, and on day two](images/globe-progress.jpg)

The ground took longer. Our first version was pink, with a line running across it where two maps met. The next one was too orange.

![The ground in pink, then too orange, then as it is now](images/ground-colour.jpg)

### Two maps of the same place don't agree

At the base we use a very sharp strip from HiRISE, the best camera at Mars, and a wider map around it. They were made by different teams, and they didn't line up. The wider heights sat about **540 m** away from the sharp strip.

We compared the two in four separate slices. Each slice gave the same answer to within about 20 m, so we moved the wide map 265 m east and 472 m south.

We also laid a sharper 5 m photo around the base:

![The hills around the base before and after the 5 m photo](images/ground-wide.jpg)

### Why was it still blurry?

For a while the ground looked soft from almost every height, and we didn't know why. So we stopped guessing and measured it at eight heights and nine places:

| Height | What was drawn | Size of one dot on the ground | One screen dot covers |
|---|---|---|---|
| 200 km | An old Viking map only | 232 m | 174 m |
| 20 km | The 5 m photo | 5 m | 17 m |
| 5 km | Photo and heights at the base | 1.3 m | 4 m |
| 50 m | The end of the data | 25 cm | 5 cm |

The biggest cause was simple. **The good photos started too late.** From 200 km up you only saw a map from the 1970s. Now the sharp photos are in full use from there.

We also replaced the planet's heights. There used to be one every 1.9 km. Now there is one every 163 m.

### Some map tiles show the wrong place

Then we found something odd. At Valles Marineris, the same crater showed up twice.

Some tiles on the online map server hold a photo of **another part of Mars**. Some height tiles do too. The server doesn't know, so the app has to notice.

It does that by comparing. There are two copies of the big photo online, and every tile also has a coarser tile above it. If a tile doesn't look like the same ground as a second source, it isn't used. This is the rule for heights:

```ts
/** Whether fine heights follow the same ground as coarser ones, allowing for detail that only the fine ones have. */
export function alike(fine: Float32Array, coarse: Float32Array) {
  let sum = 0, square = 0, gap = 0
  for (let i = 0; i < coarse.length; i++) { sum += coarse[i]; square += coarse[i] ** 2; gap += (fine[i] - coarse[i]) ** 2 }
  const n = coarse.length, spread = Math.sqrt(Math.max(0, square / n - (sum / n) ** 2))
  return Math.sqrt(gap / n) < 90 + 0.5 * spread
}
```

![A canyon wall with patches of the wrong ground, and the same wall after the fix](images/map-seams.jpg)

### Does it match the real planet?

The rovers give us a way to check. They recorded their own height as they drove. When we built the mission sites, our ground matched the rovers to about **4 cm** at all 1,400 Curiosity stops and all 712 Perseverance stops.

---

## 8. The 3D objects

### Three rounds

The first three objects were a Starship, a landing pad and a habitat. They were simple, and mostly grey.

![The first Starship, landing pad and habitat](images/models-first.jpg)

About half an hour later there were 14.

![The second round, with 14 objects](images/models-second.jpg)

They were good enough to plan with, but they looked like toys on a real planet. So we built every one of them again, in much more detail.

![The habitat on day one, on day three, and in the studio view](images/habitat-progress.jpg)

![The crew rover on day one and on day three](images/rover-progress.jpg)

The robots changed the most:

![The robot on day one, day two and day three](images/robot-progress.jpg)

And this is where they are now:

![All 14 objects and the Starship](images/all-objects.jpg)

### Models made from code

Nothing here was modelled by hand. Each object is a Python function that builds real parts in Blender: bolts, flanges, hoses, railings, ladders. A shared kit holds the common parts and materials.

That sounds like a detour, but it paid off:

- A better bolt or material reaches every object at the next build.
- Every change shows up in Git, like any other code.
- One script writes all the versions that the app needs.

### Three versions of everything

Close up, the habitat has about 170,000 triangles, and a single robot about 64,000. You can't draw dozens of those at once. So each object comes in three versions: full, middle and far. At most seven things are drawn in full detail at the same time, and copies of the same object are drawn together.

We also wrote our own packed format. It stores the *difference* between one point and the next, which gives small numbers that compress well. The browser unpacks it with its built-in gzip reader. All models in all three versions come to about 21 MB, and the app loads each one when it is needed.

### What is real and what is ours

| Object | Based on |
|---|---|
| Starship | Published size: about 52 m tall and 9 m wide |
| Reactor | A NASA paper about a 40 kW reactor for the Moon |
| Robots and rover | Published or reported sizes |
| Everything else | Our own designs |

SpaceX hasn't shown how a Starship will unload on Mars. The legs, the cargo door and the lift are our design, and the app says so.

---

## 9. Will the base work?

A base that looks good can still run out of air. The app works out the supplies from what you placed and how you joined it.

![The supply check, with room, oxygen, power and more](images/supplies.jpg)

**It follows the lines.** A reactor helps only the buildings that are joined to it. Two separate power networks don't help each other.

**It checks bad days.** Power is worked out for an average day, for midwinter, and for a winter dust storm. In a storm, the ice well, chargers, grow lights and fuel plants switch off, and habitats use the least that keeps people alive.

**Some things go first.** People get water before crops, and crops before the fuel plant.

**Placing things has rules too.** Each one says why, and where the limit comes from:

| Rule | Limit | Source |
|---|---|---|
| Slope under a Starship or pad | 5° over 10 m | [Golombek and others, 2021](https://www.hou.usra.edu/meetings/lpsc2021/pdf/2420.pdf) |
| Starship or pad to other buildings | At least 1 km | [NASA exploration zone paper](https://www.hou.usra.edu/meetings/explorationzone2015/program_presenter_info/Supplemental%20_Paper.pdf) |
| Reactor to a habitat | At least 1 km | [NASA 40 kW reactor paper](https://ntrs.nasa.gov/api/citations/20220004670/downloads/40%20kW%20Deployable%20FSP%20Paper_FINAL.pdf) |

![The first version of the 1 km warning. A landing can throw rocks that far](images/warning-ring.jpg)

![Moving a landing pad: the slope is half a degree too steep](images/too-steep.jpg)

### What the numbers taught us

- **Staying alive is cheap. Flying home is not.** Keeping 12 people alive takes tens of kilowatts. Filling one Starship for the trip home, within one launch window, takes about **770 kW**. That is about 19 of the 40 kW reactors.
- **Food needs huge amounts of light.** Growing all the food for 1,000 people takes about 616 reactors, mostly for grow lights in midwinter.
- **Moving soil is slow.** One digger needs over a year for a single landing pad.

These come from our own model, with its guesses. Change a slider and they change too.

---

## 10. Is it safe to send people?

This is the question the whole tool leads to.

![The safety check, with its six parts](images/safety.jpg)

People can leave Earth only when all six of these pass:

| Check | It passes when |
|---|---|
| Landing works | Cargo ships have landed here in two earlier windows |
| The base ran empty | Room, air, water and power worked for one full window with nobody there |
| The way home is ready | One ship is full of fuel before the crew leaves Earth |
| Something can break | Everyone survives the loss of the largest power source, one habitat or one ice well |
| A supply ship can be lost | There is food for two windows |
| Radiation | The whole trip stays under the limit you set |

The first five are our own rules. We couldn't find an official list.

### Radiation is the hard one

Curiosity measured about 1.8 mSv a day during its flight. Two flights of 180 days come to about 650 mSv. NASA's career limit is 600. **The flights alone are over the limit, before anyone sets foot on Mars.**

Soil on the roof helps on the ground, but it has to be deep. [A 2022 study](https://doi.org/10.1029/2021JE007157) found that 30 to 40 cm of soil can be *worse* than none, and that it takes about 1.5 m to bring the dose down to 100 mSv a year. So the app gives thin soil no credit at all:

```ts
/** Shallow soil can make it worse, so it gets no credit until that curve drops below the open-ground level. */
export const underSoil = (metres: number) => Math.min(1, (100 * 2 ** ((1.55 - metres) / 0.6)) / 250)
```

The example base passes because it counts on faster flights, of about 120 days. The app tells you that.

It also says what it can't check: years in low gravity, serious illness far from a hospital, and living in isolation.

---

## 11. Following SpaceX's plan, and the Play button

### The plan

Earth and Mars line up about every 26 months, and that is when ships can leave. In May 2025, SpaceX showed a slide with its steps: 5 ships, then 20, then 100, then 500.

No ship left in 2026. So the example base follows the same steps, each one launch window later. Moving them was our choice, not SpaceX's.

| Ships that leave in | Step | What happens in the example |
|---|---|---|
| 2028 | 5 ships | Robots and a rover look round. Nothing is built |
| 2031 | 20 ships | Power, ice wells, an antenna, a garage and a landing pad |
| 2033 | Part of 100 ships | A fuel plant, homes, and the ship for the way home |
| 2035 | Part of 500 ships | A greenhouse and more power. The base runs empty |
| 2037 | First crew | Only if the checks pass |

All 20 landing spots of the second step are on real flat ground: under 5 degrees, and at least 1 km from each other and from every building.

### The film

Play turns the plan into a short film. It isn't a recording. It works from the same data as everything else, so it plays your base too, not just the example.

![A landing, the lift, the first reactors and the whole base](images/play.jpg)

Each scene is a function of time. Give it a moment, and it answers where every ship, truck and robot is, and where the camera should be. That makes pausing easy, and it let us test that nothing ever jumps. Play is still marked as a beta.

---

## 12. Exploring Mars

Planning starts with looking around. The app holds:

| What | How many |
|---|---|
| Rovers, landers and a helicopter | 17 missions |
| Places where they stopped | 3,987 |
| Pictures, shown or linked | 7,690 |
| Studied places for a base | 7 |
| Named places | 1,779 |
| Glacier-like shapes | 1,309 |
| Buried ice | Signs at 3 depths, between 60° north and south |

![The path Curiosity has driven, with its stops](images/rover-path.jpg)

![One of Curiosity's wide pictures, opened in the app](images/rover-photo.jpg)

The ice map colours the ground by signs of ice, from [the SWIM project](https://swim.psi.edu/SWIM4MIMProducts.php). Each square is about 3 km wide, so it helps you choose an area, not a spot to drill.

![Signs of buried ice, in blue](images/ice.jpg)

Every place links to its sources:

![EM-16, a studied landing place, with its ice readings and sources](images/landing-site.jpg)

### We had hidden the best part

At first, the rovers, the ice map and the landing places were behind small buttons in three different corners. Someone new wouldn't have known they existed.

So we used our own app as a stranger would, wrote down every problem, and moved it all behind one large button: **Explore Mars**. Names on the planet became things you can press.

![Before and after: one Explore button, and names on the planet](images/explore-progress.jpg)

### Is the data right?

We didn't want to trust our own notes, so we wrote a script that asks NASA's servers again. It picked 280 random pictures across 10 missions and compared each one with its own archive record. For 271, NASA's record agreed. Four were from a nearby day or spot, which the app says. Five had no record that the script could read. **None were wrong.**

---

## 13. Putting it online

### Why Cloudflare

A map app sends a lot of data. On many hosts, that is what you pay for. By our estimate, Amazon's storage would cost about $81 for each terabyte that visitors download. Cloudflare's storage, R2, doesn't charge for downloads, and the first 10 GB of storage are free. We use about 2 GB.

It also meant one place for the app, the map and the saved bases, with a new version going online by itself whenever we merge to `main`.

### The storage is private

Nobody can open the storage directly. The Worker hands out map files, and only map files. That way we can change how they are stored without breaking anything.

### New map, old app

What if you have the app open while we upload a new map? You could get half of each.

So we never overwrite a map file. A changed file gets a new name with a fingerprint in it, such as `detail/11-68-285.1a2b3c4d5e.bin`, and the old one stays. Each version of the app asks for exactly the files it was made with. Going back to an older version brings its own map with it.

### Saving a base online

Saving gives you two secrets: a **link** that lets anyone who has it open the base, and a **key** that lets you change or delete it. The key stays in your browser. Our database holds only its fingerprint, so even we can't read it back.

| Stored | Not stored |
|---|---|
| The base's name and contents, and when it was saved | Names, emails, passwords, or your internet address |

There is a size limit and a limit on saves per minute. If the database is ever full or switched off, saving online says so, and everything else keeps working.

---

## 14. How we test it

**The sums.** 258 automatic tests cover the map maths, supplies, safety, growth, saved files and Play. For sunlight, our results are within 4% of all five worked days in a [NASA report from 1989](https://ntrs.nasa.gov/api/citations/19890018252/downloads/19890018252.pdf).

**The app.** More than 15 scripts open it in a real browser, at laptop and phone sizes. They drag the planet, place buildings, press buttons and take pictures. One checks that the ground stays under your finger when you drag. Another counts slow frames during Play.

**The data.** Separate scripts compare heights with the rovers, and pictures with NASA's records. Of 800 source links that we tried, 792 opened. Six paper sites refused the script or were down, and we left two others alone.

We haven't tested it properly on real phones yet, only at phone sizes on a computer.

---

## 15. How it came together, day by day

The project went from an empty folder to a live website in about three days, in over 500 small commits. Each feature got its own branch.

| When | What appeared |
|---|---|
| **24 December 2026** | Research: SpaceX's goals, landing sites, terrain data, and what limits a base |
| **25 December** | The planet. The first buildings. Roads, cables and pipes. Supply checks. Launch windows. The safety check. Day and night |
| **26 December** | Rover paths and pictures. Explore. Sharper ground. The models start again from zero |
| **27 December** | All models rebuilt. Online with Cloudflare. Sharp ground at more places. A source link for every place. Starship first. My bases. Play |

The order mattered. Planet first, because if real terrain didn't work in a browser, nothing else was worth building. Then one small loop: place something, check it, save it. Everything after that made the loop deeper.

---

## 16. What went wrong

**We built the wrong thing.** We wanted what Mars Trek shows for a landing site: the rover's path, dots and pictures. The first try was only sharper photos of the ground. Now we open the thing we want to match and study it before we build.

**We guessed instead of measuring.** The blurry ground had five causes. The biggest was one setting. We found it only after measuring what was drawn at each height.

**Finished work sat unused.** Sharp ground for the base was built and then forgotten for a day, because our own notes said it wasn't done. Now we look at the real files before we trust a to-do list.

**We hid good features.** If something isn't easy to find on the first screen, it may as well not exist.

**We put our opinion in.** Three timelines, one of them "realistic", made the app about us. One plan with clear sources is better.

**We found limits late.** One version of the map had to fit in 256 MB. We learned that after building it, and had to shrink the pictures and heights. Check the size limit first.

---

## 17. What it can't do yet

We would rather say this than have you find out:

- **It is a planning aid, not engineering.** It helps you think a plan through. It doesn't replace professionals.
- **Nobody has done most of this.** No Starship has landed on Mars, and nobody has made rocket fuel there. A NASA test did make 122 grams of oxygen from Mars air.
- **Ice is a clue, not a promise.** The map shows signs seen from orbit. Nobody has drilled at these places to check.
- **Some things are left out.** Spare parts and breakdowns over time, crops dying in a long storm, solar storms, and power lost in cables.
- **Some numbers are guesses.** Above all, how fast robots can work on Mars.
- **The ground is soft up close.** No orbit photo is sharper, and we won't invent the rest.

What comes next: a standard format for our map files, more of Mars Trek's layers, better robot movement in Play, and tests on real phones.

---

## Try it

**[mars.neelbuilds.com](https://mars.neelbuilds.com)** is free, with no login. Load the example base, press Play, or land your first Starship and start building.

Where would you land first?

---

### Credits

Mars data: NASA, JPL-Caltech, MSSS, USGS, the University of Arizona (HiRISE), Caltech's Murray Lab (CTX), ESA/DLR/FU Berlin (Mars Express), Esri, and the SWIM project at the Planetary Science Institute. The full list is under **Map data** in the app.

Not connected with SpaceX or NASA.

*Built by [neelbuilds.com](https://neelbuilds.com)*
