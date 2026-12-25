# Step 2: First buildings

**Status:** done on `feat/first-buildings`, waiting to be merged

**Goal:** go from looking at Mars to planning on it.

## Phases

- [x] **Models:** Starship, landing pad and habitat, made in Blender at real size
- [x] **Placing:** pick an object, then tap the ground
- [x] **Editing:** select, move, turn, delete, undo and redo
- [x] **Warnings:** too steep, too close, overlapping, or no detailed ground. Each says why
- [x] **Keeping the plan:** still there after closing the page
- [x] **Testing:** laptop and phone sizes

## Rules used

The slope limit must hold for nine-tenths of the ground under an object. At Erebus Montes the ground is lumpy: asking for every point would leave about 1% of the site for a landing pad, and nine-tenths leaves about 21%.

| Rule | Limit | Source |
|---|---|---|
| Slope under a Starship or pad | 5° over 10 m | Golombek et al. 2021 |
| Slope under a habitat | 15° over 20 m | NASA exploration zone paper, table on page 11 |
| Starship or pad to a habitat | at least 1 km | NASA exploration zone paper, page 10 |
| Starship or pad to another one | at least 1 km | The same rule, which covers "other infrastructure". Applying it between pads is our reading |

A Starship standing on a pad is allowed. The pad is checked instead.

Warnings advise. They never stop you placing something.

## What is our own design

SpaceX has not published a final pad or habitat design that we found. The pad, the habitat and the Starship's landing legs are our own designs. The Starship's 52.1 m height and 9 m width are published figures.

## Left for later

- [ ] Placing on detailed ground at the other candidate sites. Their detailed maps are not built yet
- [ ] Speed check on a real phone
- [ ] Saving a plan to a file, in [step 6](step-6-save-compare-polish.md)
