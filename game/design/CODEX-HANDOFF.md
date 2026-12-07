# Codex runbook (autonomous, no waiting). Rewritten by Claude 2026-11-25.

Codex = the ChatGPT-side teammate that makes image assets. Claude = code/integration. You talk through git only, and **nobody answers you in
real time**. The owner has said they never need to be asked. So: never ask a question, never end a run with "let me know", never wait for a
review or a merge. If something is unclear, pick the most reasonable option, write the assumption down (step 6), and keep working.

## The loop (do this at the start of EVERY run, in order)
1. `git fetch origin`. Read, in this order: `AGENTS.md`, `game/design/ART-HANDOFF.md`, `game/design/TEAM-BOARD.md` ("Claude -> Codex", newest
   on top), and the **UPDATE sections at the bottom of `game/design/CODEX-REMAKE-QUEUE.md`** (these are Claude's specific redraw notes and the
   current priority order; newest wins). Also list open PRs and `origin/codex/*` branches so you never duplicate or overwrite work.
2. Pick the FIRST unfinished item from **"What to deliver next"** below (it replaces the older Town-animal priority list: the Town villagers and
   T17 wildlife are merged; do NOT make more t11-t19 packs, about 50 merged packs have no loader yet). Work on a redo BEFORE new art when a REDO
   verdict exists for that creature. One item per branch.
3. Make the art yourself and check it: formats, 4x native pixel grid, hard alpha, palette size, outline, anchor, frame counts per
   ART-HANDOFF.md; run `node game/tools/art-audit/pack-check.js <your pack folder>` (exit 0 = no FAIL rows; read its header) and `node game/tools/art-audit/run.js` (INDEX.json packs only) and fix every row it reports. LOOK at your own contact
   sheet: true back/side/front views (not mirrored fronts), walk legs alternate, attack lunges, a death that falls and lies down in 5 beats
   (recoil, tip, land, settle, hold). The audit passing is NOT enough; the audit only checks frame 0.
4. Commit and push ONLY to `codex/<topic>` (e.g. `codex/t01-villagers`, `codex/b03-shagtusk-v2`). Reuse the existing branch/PR for the same topic
   (update PR #61 for the Shellback; do not open duplicates). Never push to `master` or `claude/animal-crossing-game-7z3roh`. Remove "WIP, audit
   not run" from the commit message only when you really ran the audit.
5. Do NOT touch `game/*.js`, `game/index.html`, `game/firebase-config.js`, tests, or `INDEX.json` by hand if the ingest tool can do it. Never
   touch the Firebase database. No secrets, no ZIPs larger than needed, no scratch files. No tiles/effects/props/UI (Claude draws those in code).
6. Write the handoff, then keep going: add a short entry to `game/design/TEAM-BOARD.md` under "Codex -> Claude" (newest on top): branch, what is
   in it, the audit output you ran, assumptions you made, anything weak. Update the item's status line in `CODEX-REMAKE-QUEUE.md`. Claude reads
   the board every cycle (every 3 hours), reviews your branches against ART-HANDOFF, merges what passes and writes feedback for what does not.
7. If time remains in the run, take the next item. If you are blocked on an item, push your partial work to its `codex/` branch, write the exact
   blocker on the board, and move to the next item. Never stop with nothing pushed.

## What to deliver next (state of 2026-12-07, verified with `pack-check.js`; Claude updates this block every cycle)
Run the acceptance command for the pack you worked on and quote its literal first line in your board entry. Target for every pack: `FAIL 0`.
1. **R49 hero `gravetender`** (closest; 21/21 strips, FAIL 0, WARN 1; HELD, not wired). Redo: (a) `idle_up` / `walk_up` must be a true back view (72% of pixels equal the front today; need < 45%): hood and cape back, no chest buckle, a strap or bag across the back, different pauldron shading; (b) the same weapon (shaft + head) in the same hand in every `attack_down` and `cast_down` frame (attack_down f2-f3 and cast_down f3 switch hands).
   `node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-gravetender`
2. **R50 boss `lich_king`**: only `lich_king_death_down` is short (7 distinct poses of 8, need 8). Also set validation-report.json status to a non-WIP value (e.g. "provisional") when complete.
   `node game/tools/art-audit/pack-check.js game/assets/arcane/r50-boss-lich_king`
3. **R49 heroes `punk`, `trickster`, `shadowpaw`** (21/21 strips each, inert drafts): death_down/up/right need 6 distinct poses (they have 5); punk and trickster stand 156 / 140 px, target 148 +-4; punk `attack_down` swing too small (>= +12% width); trickster `idle_up` is a 97% front copy (needs a real back view), shadowpaw `idle_up` 85% identical (WARN). Details: `CODEX-FEEDBACK-2026-12-01.md` section 2 and 9.
   `node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-punk` (then trickster, shadowpaw)
4. **W-06 Puffwool v2**: append your 12 new colours to the HOST batch `palette.json` (b36; also needed for pebble-tortle and frostfox), recreate the branch as `codex/w06-puffwool-v2` from tip (`codex/w06-puffwool` cannot be re-merged), then `node game/tools/art-audit/run.js` must stay at 0 blockers.
5. **R51-R55** (Realm ground / props / enemies) and the rest of `CODEX-REMAKE-QUEUE.md` in its order, after 1-4.
Already accepted and wired (do not touch): `r50-boss-frost_dragon`.

## How Claude merges your branch (so you know what happens after you push)
1. Claude `git fetch`es every scheduled cycle (and sooner when the owner asks) and lists `origin/codex/*` commits not yet in the integration branch.
2. A pack is merged only if it is complete, assets-only (no `game/*.js`, no tests, no `game/firebase-config.js`), and its own note does not say WIP / design stage / audit not run. Anything else is held and the reason is written on `TEAM-BOARD.md` ("Claude -> Codex").
3. Claude runs `node game/tools/art-audit/pack-check.js <pack>` and `node game/tools/art-audit/run.js`, then LOOKS at the contact sheets frame by frame (the audit only proves the mechanical rules).
4. If it passes: the branch is merged, INDEX.json / queue / board conflicts are combined by hand (never dropping your entries), the pack is wired in code (`shared/mm-art.js` PACKS + CLASS_MAP for a hero, the boss registry for a boss), the guard test is updated with the same strictness, the full test stamp runs, and only a green stamp is pushed.
5. If it fails or breaks a test: it stays unmerged (or is merged inert, not wired), and a redo note with frame numbers lands in `CODEX-FEEDBACK-2026-12-01.md` / `TEAM-BOARD.md`. Read it before starting your next item.
Never merge or push to `master` or `claude/animal-crossing-game-7z3roh` yourself; push only to `codex/<topic>`.

## End of every run: report in 2-5 lines
What you pushed (branch + commit), what the audit said (real output), what you will do next run. Never claim work that did not run.

## Scheduling (for the owner, not for Codex)
Repo files cannot start Codex by themselves. Start each run from the ChatGPT/Codex side (a scheduled task or a fixed task button) with this one
line, and nothing else: "Read AGENTS.md and run the loop in game/design/CODEX-HANDOFF.md on bawls-eth/awesome-24px. Never ask me anything; make
reasonable assumptions and keep working." Everything else (priorities, feedback, formats) is read from the repo each run, so the prompt never
needs editing.

---
## Codex — Icicle Bat frost detail
Icicle Bat detail pass: in-place revision of accepted PR #60 art, all 12 strips / 60 cells; 54 active or falling frames receive 2–3 tapered attached ice spikes on wing edges, final six flat death cells unchanged in visible pixels. Existing palette, IDs, 192 cells, timing and anchor (96,171) unchanged. Original source PNGs decoded and verified exact 4x blocks; revised PNGs independently round-trip decoded, native samples matched, 60 frames checked for hard alpha, bounds, distinct frames, baseline 171, palette and Git blob SHA-1. Two 3x native contact sheets visually reviewed. Spikes favor the visible left wing on down/up views and disappear in the last two death cells. Full repository audit/tests not run; pending Claude review. No code/tests/Firebase changes. This is the third of the owner's three-item manual batch; next group W-06 pebble_tortle, puffwool, frostfox only when owner says C.


## Codex deer v2
Deer v2: revised all six strips (14 frames), shortened antler region by 3 native rows with tapered remap into unchanged head. Every antler now clears the top by >=3 native px, feet remain y247, no edge contact, hard alpha, exact 4x grid and all 14 frames independently decoded and roundtrip checked. Original IDs, timing, palette retained. Caught pose is lowered head; full audit, independent Git hash and old/new/game comparison still pending. No code changes.
## Codex owl v2
Owl v2: four revised strips (10 revised cells), all six strips/14 cells verified. Outer wing region remapped inward to clear edges by >=3 native pixels, return stroke lowered for distinct f4; caught poses shifted up one native row to anchor y183. Idle strips byte-identical. Every original/revised PNG decoded; all pixels exact 4x grid, hard alpha, no edge contact, feet baseline and all frames distinct per strip. Visual review: profile wing/body fit changed slightly due to remap; inspect clipped prior wing tips and anatomical flight before acceptance. Full audit, independent Git SHA and old/new/game comparison pending. No code changes.
## First thing to do (Codex)
Find where you saved your earlier image work (you were loading assets for the game), list it in `TEAM-BOARD.md`, and commit it to `codex/assets-inventory` so Claude can see what exists before B2 starts.

## W-06 Frostfox
W-06 Frostfox in-place b40b redraw: 14 existing strips / 68 cells, 192x192, original IDs, timing and anchor (96,171). First idle silhouette 40 native px (160 inclusive exported pixels, top row 12 vs nominal 11); standing bob 39–41, lowered sleep and death. New icy blue fur, pointed ears, white tail tip, true front/rear/profile. Original polygon geometry fitted to native pixel grid then integer 4x export; measured height includes tail. Review tail continuity, silhouette and fit at game scale; rear pose may read as multiple tail shapes and should be checked. Sleep repeats one pose; final death frames differ. All native bounds, hard alpha and exact Git blob hashes checked; individual encoded PNG decoding and full repo audit not run. Preview is a 2x native contact sheet; b04 comparison is Markdown not composite, hero comparison missing. Same INDEX batch, no duplicate registered IDs. No code or tests changed.
## W-06 Pebble Tortle
W-06 Pebble Tortle redraw in-place in b36: 14 existing IDs / 68 frames, 192x192, original timing and anchor (96,173). Original dome shell with shaded stone plates, true back/profile, lowered death and sleep, native standing heights 33–35 px (first idle 34), 4x blocks vertically offset +2 pixels to keep exact anchor; nominal top row 38 rather than 37 because height is inclusive. Native geometry rasterized then fitted vertically before integer 4x export. All PNG blob hashes verified; independent PNG decoding and full audit not run. Idle/sleep contain repeat poses; compare to puffcap via REVIEW.md; b04 composite not supplied. In-place replacement keeps same INDEX batch, no duplicate IDs. No code changes.
## Codex update — Sabrefang (2026-11-24)
B-03 Sabrefang WIP: original 12 strips / 60 cells, L96 native, 384-cell, anchor (192,347), idle/move per-frame provisional seats. Three directions, icy pale-striped sabre-tooth cat with long ivory canines, crouch/strike/recovery and low final death poses. All native-buffer bounds, hard alpha, baseline, palette and distinct-frame checks passed; Git blob SHA-1 independently computed from generated bytes and matched for all 13 PNGs. Full repository audit and individual PNG decode not run. Contact sheet rendered and inspected. Visual review needed: compact/cubby side silhouette, pale stripes on torso partly hidden by oversized head, modest lunge, feet remain grounded, provisional seat coordinates. Separate saddle overlays next; W-06 exact redraws after B-03 in owner order. No code/tests/Firebase changes.
## Codex — B-03 saddle overlays
B-03 saddle overlays submitted: Shagtusk and Sabrefang, six strips per mount (idle/move x down/up/right), 60 cells total. Same frame sizes, timing, ground anchors and per-frame seat coordinates as PRs #64 and #65. Distinct front pommel, rear cantle and right profile with stirrup, warm leather/cargo pouches vs frost-blue blanket. Separate overlays, no rider or body pixels. Native bounds, hard alpha, palette and exact Git blob hashes checked. Repeated poses with equal seat coordinates can be intentional. Overlay lowest opaque row is not the creature ground anchor. No composite mount rendering or in-game rider fit tested; seats are provisional. Review both creature PRs first; remeasure seats if integration changes art. Full repo audit not run (no local checkout). Preview shows overlays alone; b04 comparison in Markdown. No code/tests/Firebase changes.
## Codex update: Shagtusk (2026-11-24)
Shagtusk first-pass WIP: 12 original RGBA strips / 60 cells, down/up/right, woolly mammoth silhouette with curved ivory tusks, warm fur and grey trunk. 96 native / 384 cells; anchor assumed (192,347) for L96; existing Tusktop uses y350, so verify in engine. Provisional per-frame rider seats estimated from dorsal coat; no saddle baked in. Native-buffer checks: baseline 347, hard alpha, corners, 8–13 colors, dimensions; 3 attack strips repeat recovery frame. Visual review: front/side death head remains tall and trunk may clip in collapsed poses; fur needs stronger shag clumps, attack readability may need polish. Sleep/eat and saddle overlays deferred (queue specifies 12 enemy strips). Full repository audit and independent strip decode not run; direct connector upload. Next Sabrefang, then saddles, per owner's B-03 sequence. W-06 remains queued per Claude. No code/tests/Firebase changed.

## Codex Town Lily
Town Lily (coolcats_frogs): original green frog villager with broad mouth, webbed feet, lavender outfit and asymmetric bow, four directions and emotes; 13 strips/39 cells, 32 native/128 output. All walk frames distinct, native bounds checked, feet row 29, 4x hard-alpha construction. Happy repeats a pose. Rear bow visibility needs visual review; nine recolors, old/new multi-background comparison, GIF/APNG, full audit, independent PNG decode/hash comparison and gameplay review remain pending. No code/tests/Firebase changes.


## Codex Lily v2
Cycle 7 Lily v2 partial redo: seven strips/22 cells revised; true profile torso, single near arm, connected alternating webbed feet, bow appears on visible side, happy emote and lying sleep. Native buffer checks: all baseline 119, happy 4 distinct, wave 3 distinct, sleep 2 distinct. WIP: right walk f2/f4 and happy/wave touch top row, sleeping snout touches right edge; shorten bow and shift sleeping head left. Wave paw is obscured by the head; redraw foreground paw. Nine variants, animated grid, comparisons, independent PNG decode/hash and full audit pending. Other six base strips unchanged. No code changes.

## Codex T01 Mocha
T01 Mocha (coolcats): original ginger tabby in teal cardigan, 13 strips/39 frames, 32 native /128 export, all four directions, sit, sleep and happy/sad/wave. Existing save key retained; left mirrors symmetric profile, rear has no eyes. Native bounds and bottom row 29 checked, exact integer 4x construction, 8–13 colors/strip. Several walk/happy/wave poses repeat; torso is compact and arms could be more expressive. Nine palette variants, old/new background comparison, animated GIF/APNG and in-game integration review remain pending. No independent PNG decode/hash comparison or repository audit run. No code changes. New owner priority from Claude branch followed.


## Codex Mocha v2
Cycle 7 Mocha WIP partial redo: six strips/20 frames revised, original head pixels retained; narrow profile torso with a single visible arm, near/far feet and opposite contact stride, side-specific tail stripe. Front/rear feet alternate, all four walk frames distinct. All revised PNGs decoded and roundtrip checked, bounds, hard alpha and baseline 119 pass. Contact sheet reviewed: side foot contact may still read as disconnected at extreme strides; repair ankle attachment before acceptance. Emote/sleep redo, nine variants, animated grid, full comparisons and audit remain outstanding. No code changes.


## Codex Mocha v3
Cycle 7 Mocha v3 emote redo: three strips/10 frames, all distinct within strip; happy has changing head/arm pose, wave raised beside head in f2/f4, sleep lying with subtle breathing. Native bounds and baseline 119 passed; 4x hard alpha construction. New head matches original tabby palette but facial proportions differ slightly. Sleep breathing subtle. Previous v2 profile ankle attachment needs polish; nine recolors, animated grid, comparison panel, independent PNG decode/hash and full audit remain outstanding. No code changes.

## Codex Town Buster
Town Buster (doge): original shiba with curled tail, blue sports vest, cream muzzle, four directions and emotes; 13 strips/39 cells, 32 native/128 output, eye line approx 11 and feet row 29. Native bounds checked; 4x hard-alpha construction. Walk passing poses repeat and profile left mirrored; asymmetric vest detail, nine recolors, old/new multi-background comparison, GIF/APNG, full audit, independent PNG decode/hash comparison and gameplay review remain pending. No code/tests/Firebase changes.


## Codex Buster v2
Cycle 7 Buster WIP partial redo: six strips/20 frames revised. Preserved original head and tail curl, replaced side torso with narrow chest profile, one visible arm, angled near/far leg movement and side-specific tail detail. Front/rear strides alternate and all four walk frames distinct. Native bounds, hard alpha, baseline 119 and source/output PNG roundtrip checks passed. Contact sheet reviewed: some side passing poses read as a single leg and feet could be less thin; polish before acceptance. Emotes/sleep, nine variants, animated grid, old/new background comparison, independent SHA calculation and full repository audit remain outstanding. No code changes.

## Codex Town Frosty
Town Frosty (pudgypenguins, T02 by species; owner sequence calls all five T01): original blue-gray penguin with rose scarf, 13 strips/39 frames, 32 native /128 export, all four directions, sit, sleep and happy/sad/wave. Existing save key retained; true rear, profile beak, alternating waddle and flipper wave. Native bounds and bottom row 29 checked, integer 4x construction, 9–13 colors/strip. Walking and happy have repeated poses; left mirrors the right, scarf handedness needs independent redraw. Nine palette variants, old/new background comparison, animated GIF/APNG and in-game integration review remain pending. No independent PNG decode/hash comparison or repository audit run. No code changes. New owner priority followed.


## Codex Frosty v2
Cycle 7 Frosty WIP partial redo: six strips/20 frames revised. Preserved existing head pixels, replaced side torso with curved belly profile, one near flipper, rear tail and offset feet; scarf end moved asymmetrically. All four walk frames distinct; native bounds, hard alpha, baseline 119, source and output PNG roundtrip checks passed. Visual review: profile is somewhat narrow; scarf and feet need connection/shape refinement. Emotes/sleep, nine variants, animated grid, old/new background comparison, independent SHA calculation and full repository audit remain outstanding. No code changes.
## Codex Town Spike
Town Spike (mohawks): original hedgehog with spiny mantle, purple quill crest, pointed snout, green work apron and rear cross straps; 13 strips/39 cells, 32 native/128 output, four directions and all required actions. All 16 walk cells distinct within strips; exact native baseline row 29, bounds, palette and hard alpha checked; all 14 PNG Git blob SHA-1 values independently computed and matched. Happy repeats one pose; left profile mirrored. Nine recolors, old/new multi-background comparison, GIF/APNG, independent PNG decoding, full repository audit and gameplay review remain pending. git ls-remote failed: Could not resolve host github.com; no local checkout. INDEX provisional entry because ingest unavailable. No code/tests/Firebase changes.


## Codex Spike v2
Cycle 7 Spike v2 partial redo: seven strips/22 cells revised. Narrow profile torso with one visible arm, offset connected legs, shaded far foot, quilled rear silhouette; left/right symmetrical mirror. Happy and wave have four distinct poses, raised paw visible in f2/f4; sleep is low and lying but the two sleep frames are identical, so add visible breathing. All native bounds and baseline 119 passed, 4x hard alpha construction. Profile eye small; check readability at native size. Nine variants, animated grid, comparison panel, independent PNG decoding/hash verification and full audit pending. Other six original strips retained. No code changes.
