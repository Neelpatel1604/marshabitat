# Step 6: Robots first

**Status:** built on `feat/robots-first`, waiting to be merged.

**Goal:** answer the question "What must be working before it is safe to send people?"

## Decided

- Robots go first. People land only after the base passes a safety check, not on a fixed date.

## Suggested, and used in the build

- Every crew has a way home.
- The first crew is 4 to 6 people, growing to 12.
- The first users are students and contest teams who want realistic plans.

## The safety check

People can leave Earth only when all of these are true:

| Check | Passes when | Where the rule comes from |
|---|---|---|
| Landing works | Cargo ships have landed here in two earlier windows | Our choice |
| The base ran empty | Room, air, water and power all worked for one full window with nobody there | Our choice |
| The way home is ready | One ship is full of fuel before the crew leaves Earth | Our choice |
| Something can break | The base still keeps everyone alive without its largest power source, one habitat or one ice well | Our choice |
| A supply ship can be lost | There is food for two windows, not one | Our choice |
| Radiation | The whole trip stays under a limit the planner sets | NASA's career limit is 600 mSv |

Some things cannot be checked, and the app should say so: years in low gravity, serious illness far from a hospital, and living in isolation.

### Radiation is the hard one

Curiosity measured about 1.8 mSv a day in flight and 0.64 on the ground. Our own sums from those:

- Two 180-day flights give about 650 mSv, over NASA's limit before counting any time on Mars. No amount of soil fixes that.
- With 500 days on Mars, 2 m of soil and 16 hours a day under it, the time on Mars adds about 157 mSv. Flights then have to take about 120 days or less each way.
- A 2024 study found flights of about 120 days to Mars possible in 2033 and 110 in 2035. It didn't look at later years or at flights home that fast.

**Soil has to be deep.** [Zhang and others, 2022](https://doi.org/10.1029/2021JE007157) found that about 1.5 m of soil brings radiation down to 100 mSv a year when the sun is quiet, and 2.1 m to 50. At 30 to 40 cm it can be worse than with no soil. We count no benefit until about 0.8 m. This replaces our earlier guess that soil halves the dose.

So the check needs numbers the planner can change: flight days, days on Mars, soil cover and the limit.

## One timeline

There is one timeline, and its first cargo leaves in the window of late 2028. An earlier version offered three to choose from. They were removed, because the app should show SpaceX's plan and not its own view of it.

What SpaceX has said, checked on 26 December 2026:

- Cargo flights to Mars start no earlier than 2028. ([SpaceX](https://www.spacex.com/humanspaceflight/mars))
- Starship will probably land on Mars within five or six years, without people at first. That is Elon Musk on 7 December 2026. ([Teslarati](https://www.teslarati.com/elon-musk-predicts-spacex-will-land-moon-mars/))
- We found no current SpaceX date for people on Mars.

The example base follows the steps on SpaceX's slide of May 2025, each moved one launch window later, because no ship left in 2026. See [research.md](../research.md). The planner can move any ship.

| Step in the example base | Ships that leave in |
|---|---|
| 5 ships: robots and a rover look round, and nothing is built | 2028 |
| 20 ships: power, ice wells, an antenna, a garage, storage and a landing pad | 2031 |
| Part of 100 ships: a fuel plant, homes and the ship for the way home | 2033 |
| Part of 500 ships: a greenhouse and more power. The base then runs empty | 2035 |
| First crew, if the checks pass | 2037 |

A crew date is the earliest possible one. It moves later by itself if a check fails.

## Phases

- [x] **Safety check:** the six checks, with what is missing and how to fix it
- [x] **Radiation:** the dose for the whole trip, with numbers that can be changed
- [x] **Timeline:** one, with the first cargo in 2028
- [x] **Earliest crew date:** worked out from the plan
- [x] **Crew size and trip home:** a small first crew with a return ship
- [x] **What we don't know:** shown clearly beside the result

## How it works

- The six checks, the earliest crew date and the start year are under "Safe to send people?" on the plan card.
- The earliest date is worked out again after every change. Ships only move when the planner taps the button.
- Radiation is kept apart from the date, because waiting doesn't change it.
- A Starship can only be filled on a pad that was finished before it landed.
- Fuel is counted only up to the day the crew leaves Earth, not the day it lands.
- New plans start in 2028 with nobody on board. Saved plans keep their dates and people, including plans the old timelines moved to 2028 or 2035.
- An empty plan can load an example base. It counts on flights of 120 days, and then passes all six checks. With the usual 180 days it fails radiation. The safety check says so.

## Left out

- People flying home. They stay in the count, and one full ship is counted for everyone.
- Fuel that boils away while it is stored.
- The extra fuel and lighter cargo that a faster flight needs. It also often means a longer wait on Mars. If the whole trip still took 860 days, flights would have to be about 110 days, not 120.
- Radiation from solar storms.
- The habitat drawing shows less soil than the 2 m in the sums.
