# Cycle 25 G (Graphics / Pixel Art), branch cyc25-fauna

## What changed
Four more SVG Town land animals are now original code pixel art in `game/shared/mm-town-fauna.js` (SPECS + CODE, same pattern as the
salamander / tarantula, default-on, `?ffstrips=0` keeps the SVG, not staged so `?ffstaged=0` does not touch them):

| species | cell | profile (faces right, left = flipX) | front view (walked toward the camera) | frames |
|---|---|---|---|---|
| leafcutter_ant | 16 | rust ant carrying a green leaf blade over its back, 3 legs a side, antennae; leaf bobs in idle | from above, head at the bottom, leaf over the gaster, 6 legs splayed | idle 2, move 2 (legs step) |
| poison_dart_frog | 16 | red body, blue legs, cream throat, gold eye; hop frame lifts the body, legs extended | sitting up facing the camera, two eyes, throat pulse, blue legs | idle 2 (throat), move 2 (hop) |
| scorpion | 18 | straw body, thin tail arched over the back to the stinger, pincers forward | from above, pincers at the bottom, tail up | idle 2 (tail sway), move 2 |
| desert_tortoise | 20 | domed scute shell, head bobs / blinks in idle, legs step | from above, head at the bottom, four legs out | idle 2, move 2 |

Art was made with a layout script (shaded ellipses + automatic outline pass, thin legs on top), pasted as literals.
Species still SVG after this (from the same Town `ffSpecimens` probe the Museum test uses, Image-typed animals only): roadrunner, snowy_owl,
arctic_fox, caribou, mountain_goat, toucan, howler_monkey, heron, otter, beaver (all too large or water / bank species, not done here), and
the ocean set: jellyfish, shark, sea_turtle, clownfish, octopus, starfish, seahorse, nudibranch, giant_clam, lobster, shrimp, barnacle,
sea_urchin, sand_dollar, copepod, amoeba, paramecium (swimmers / sessile, not walked, not done). Plants stay SVG by design.

## Checks actually run (all green unless stated)
- New test `game/tests/cyc25-art-town-fauna-g.test.js` (registered in test-tiers.json as browser / full). FAILED before the art (run first:
  ids not baked, specimens were Image), PASSES after: 9 checks: baked at 16/16/18/20; 5 Sprites each on `fft_<id>`; body box (min h x w
  per species), >= 6 colours, hard alpha on profile + front; idle and move frames (both directions) all differ, front is not the profile;
  Museum scorpion thumbnail = caught pose PNG (54 px, 3x); `?ffstrips=0` keeps the four as SVG Images; `?ffstaged=0` leaves them baked;
  `db.attempts() === 0`, no page errors.
- Ran green: cyc10-art-town-insects-museum, cyc16-art-tarantula, cyc15-art-forest-floor, art-integration, cyc13 / cyc14 / cyc16 /
  cyc23 cull tests, plus cyc10-lead-town-cull-sprites, cyc9-lead-town-cull-pin, beta-s07-town-cull, cyc4-town-cull-alloc.
  cyc11-art-town-fauna and cyc9-art-town-fauna-strips each failed once on "bake < 400 ms" (403 and 515 ms) under load factor ~4-6
  (10 agents on the machine) and passed on re-run alone (twice each). Not weakened; the bake now handles 4 more species so it is a little
  slower, worth watching.
- I did NOT run `node game/tests/run-all.js` (time box; machine saturated), only the listed tests.

## Cull budget (probe scratchpad cull.js: standing still, Date shifted to the UTC time, 175 passes, offlineStub, 0 DB attempts)
| clock (UTC) | build | objects | sprites | mean measured per pass | max | line (20.5%) |
|---|---|---|---|---|---|---|
| 03:00 | before (3e3f6c2) | 978 | 197 | 93.9 | 105 | 200.5 |
| 14:30 | before | 978 | 197 | 93.7 | 110 | 200.5 |
| 03:00 | after | 978 | 217 | 96.2 | 108 | 200.5 |
| 14:30 | after | 978 | 217 | 96.3 | 112 | 200.5 |
Cost of the 20 new Sprites: about +2.5 per pass; 104 objects of headroom remain under the line.

## Museum ledger (cyc10-art-town-insects-museum.test.js), edits listed
1. Thumbnail count 26 -> 30 and locked 24 -> 28 (4 new species, none logged in that test), assertion text updated, one history comment line
   added (cycle 25). The heron-keeps-SVG assertion is unchanged. No other test edited.

## Screenshots
`game/design/beta/img/cyc25-cyc25-fauna-town-1280x720.jpg`, `...-390x844.jpg`: the four animals gathered in the Town (camera zoomed 4x,
specimens placed by script next to the hero for the picture only; the sparkles / hearts are the game's own hello effect). 195x422 not
taken (no UI changed).

## Not done / proposals
- Left-over land SVGs (roadrunner, arctic fox, snowy owl, caribou, goat, toucan, howler monkey) are 22-31 px animals that deserve proper
  sprites at 22-32 px cells; next cycle's pick (about 5 sessions each, +5 Sprites per species, headroom is ~100 objects).
- Art is 16-20 px hand-scripted; an owner / Codex review pass of the ant leaf and the scorpion tail at 1x is welcome.
- No caught-pose artwork distinct from idle (same as every code species).
