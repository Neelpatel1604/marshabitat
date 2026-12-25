# Step 6: Robots first

**Status:** plan written, waiting for a go-ahead. Nothing is built yet.

**Goal:** answer the question "What must be working before it is safe to send people?"

## Decided

- Robots go first. People land only after the base passes a safety check, not on a fixed date.

## Suggested, not decided yet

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

- Two 180-day flights give about 650 mSv, over NASA's limit before counting any time on Mars.
- With 500 days on Mars and no soil cover, each flight would have to take 78 days or less.
- If soil cover halves the dose on Mars, each flight could take about 122 days. The halving is a guess that needs a source.

So the check needs numbers the planner can change: flight days, days on Mars, soil cover and the limit.

## Three timelines

These dates are our own estimates. They assume no major failure.

| | Hopeful | Realistic (default) | Cautious |
|---|---|---|---|
| First cargo landing attempts | 2028 | 2031 | 2035 |
| Robots, power and an ice well | 2031 | 2033 | 2037 |
| Habitat and fuel plant built | 2033 | 2035 | 2039 |
| Base runs empty, fuel gets made | 2035 | 2037 | 2041 |
| Earliest first crew | 2037 | 2039 | 2043 |

A crew date is the earliest possible one. It moves later by itself if a check fails.

## Phases

- [ ] **Safety check:** the six checks, with what is missing and how to fix it
- [ ] **Radiation:** the dose for the whole trip, with numbers that can be changed
- [ ] **Timelines:** hopeful, realistic and cautious
- [ ] **Earliest crew date:** worked out from the plan
- [ ] **Crew size and trip home:** a small first crew with a return ship
- [ ] **What we don't know:** shown clearly beside the result

Plans that are already saved keep their dates. The app offers the new timeline and does not change them by itself.
