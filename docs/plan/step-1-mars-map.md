# Step 1: Mars map

**Status:** done, merged from `feat/mars-globe`

**Goal:** explore all of Mars in 3D, and zoom to real ground at the first base site.

## Phases

- [x] **Map data:** turn raw spacecraft heights and photos into small tiles
- [x] **Globe:** draw the whole planet, loading more detail as you zoom
- [x] **Detailed site:** 1 m heights and 25 cm photos at Erebus Montes, blended into the wider map
- [x] **Moving around:** drag, zoom, turn and tilt, by mouse or touch
- [x] **Places:** buttons for four candidate landing sites and four landmarks. The place you are in stays lit
- [x] **Honest readout:** height, slope, and how good the data is where you are looking
- [x] **Phone version:** a smaller map that needs no other server

## Left for later

- [x] Planet heights every 163 m instead of 1.9 km, streamed as you move ([step 10](step-10-clear-ground.md))
- [ ] Detailed ground at the other candidate sites
- [ ] Speed check on a real phone
- [ ] Check Esri's terms for the 5 m photos before any public launch
