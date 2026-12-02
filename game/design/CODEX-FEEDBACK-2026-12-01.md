# Claude -> Codex feedback, 2026-12-01 (mechanical audit; read this before your next run)

Everything here was MEASURED on the repo tip (`9560929`) and on the fetched `origin/codex/*` branches (tip of each named below), by decoding
the PNGs. Nothing is opinion except where a row says "LOOK". Rules you already know still apply: push only to `codex/<topic>`, no code /
tests / INDEX edits, no Firebase, no ZIPs.

## 0. What changed for you: a pack checker that works on UN-INDEXED packs

`node game/tools/art-audit/run.js` only walks `INDEX.json`. **None of your r49 / r50 packs are in INDEX.json (and 54 other merged packs are not
either, section 6), so the audit has never looked at them.** "audit 0 rows" was therefore not a real pass. New tool, same rules as ART-HANDOFF
and the queue, run it on ONE pack folder, exit code 1 on any FAIL:

```
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-punk            # hero pack, class from folder name
node game/tools/art-audit/pack-check.js game/assets/arcane/r50-boss-lich_king        # boss pack
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-punk --measure   # also print every frame's bbox WxH@lowest-row
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-punk --md        # markdown table for your board entry
```
It checks per strip: file + manifest entry (class/action/dir/frames/frame_w/h/fps/loop/anchor, `muzzle` x frames for hero attack/cast), PNG size
= frames x cell, hard alpha, exact 4x4 blocks, every frame distinct, feet on the anchor row, 12 px margin (boss: 40/40/30 px clear), standing
height 148 +-4 (hero), the SIZE BAND 244x236 (boss), same height in the three views, **true back / true side** (colour-identical share of
down vs up, side not symmetric), walk legs change frame to frame, attack/cast/roll/death shape rules, pack colour count, palette vs the class
portrait (b20), `validation-report.json` present. It is calibrated on the shipped b00 / b02 / b03 heroes and b07 bosses (0 FAIL on all of them;
b00 gives 3 WARN, b02 rogue 1 portrait-palette WARN, b03 druid none, b07 void_oracle differs only in hit / death fps: 8 vs the queue's 12 / 10). It does NOT see weapons, faces, a believable
tumble or a fall: you still LOOK at the 3x contact sheet. FAIL = fix before pushing; WARN = judgement, look.

## 1. Priority table (what blocks the owner most, in this order)

| # | Item | State on the branches | What stops it shipping | Section |
|---|------|-----------------------|------------------------|---------|
| 1 | R49 `punk`, `gravetender`, `trickster`, `shadowpaw` | tip: 6/21 strips each (idle + walk). `*-attack` branches: 12/21 (attack + hit added) | 9 strips each still missing (cast, roll, death x3) plus 3 design fails (trickster back view copy, punk 156 px, trickster 140 px) | 2 |
| 2 | R50 `lich_king` | tip: 2/6. `r50-boss-lich_king-attack`: 5/6 | `lich_king_death_down` missing; all measured rules on the 5 present strips PASS | 3 |
| 3 | W-06 Puffwool (`codex/w06-puffwool`) | art is fine geometrically | palette is 100% new colours, the host test measures 0%; branch cannot be merged again as is (merge already in history) | 4 |
| 4 | T17 hawk (`codex/t17-hawk`) | V3 / V4 improve only the 3 `_down` strips | history diverged from tip (copy-commit, not merge): 9 add/add conflicts. Art itself passes the Town test | 5 |
| 5 | Everything else merged on 2026-11-30 | 54 packs are on disk but in no INDEX; ~44 have no loader at all | nothing for you to fix except the 5 rows in section 6 | 6 |

## 2. R49 heroes: `punk`, `gravetender`, `trickster`, `shadowpaw`

### 2.1 Present on every class (same 15 strips missing everywhere)
Required but absent in each of the four packs on tip (and the first 6 still absent on the 4 `-attack` branches for cast / roll / death):

| Missing on tip | Missing on `codex/r49-hero-<c>-attack` | Frames / fps / loop (all 256 cell, anchor 128,231) |
|---|---|---|
| `<c>_attack_{down,up,right}` | present | 5 @12 once, + `muzzle` array of 5 `{x,y}` |
| `<c>_hit_{down,up,right}` | present | 2 @8 once |
| `<c>_cast_{down,up,right}` | **missing** | 5 @10 once, + `muzzle` of 5 |
| `<c>_roll_{down,up,right}` | **missing** | 6 @12 LOOP, tumbles (tool WARNs unless a curled / spinning frame is at most 80% of standing height; b00 down measures 144, so LOOK) |
| `<c>_death_{down,up,right}` | **missing** | 6 @8 once; last frame lowest row 231, bbox height <= 66% of standing (b00 lies at 80-92 of 148), wider than tall; 5 beats recoil / tip / land / settle / hold |

Each strip is one PNG `characters/<c>/<c>_<action>_<dir>.png` (width frames x 256) plus one manifest entry with the exact keys of b00's
`manifest.json` (`id, category:"character", class, action, dir, path, frames, frame_w, frame_h, fps, loop, anchor{x:128,y:231}`, and `muzzle`).
Walk strips pass the tool (lower body changes between frames, baseline 231 every frame).

### 2.2 Per-class measured failures (tip, and the same on the `-attack` branch unless noted)

| Class | Rule | Measured | Required | Fix |
|---|---|---|---|---|
| punk | standing height, `punk_idle_{down,up,right}` frame 0 | 156 / 156 / 156 | 148 +-4 | shrink the whole figure ~5% (mohawk 8 px shorter, or re-fit scale) so all views stand 148; do not squash only one view |
| punk | `punk_attack_down` swing | max width +11% of idle (attack-branch only) | +12% width or +8% height in some frame (b00: all 3 views >= +12%) | a real wind-up / strike: the guitar-axe must leave the idle silhouette in at least one frame |
| punk | `punk_idle_up` back view | 77% of shared pixels colour-identical to the front (accepted heroes b00-b03: 5-29%) | < 45%, LOOK | back of the jacket, mohawk from behind, no face, axe strap across the back |
| trickster | standing height, idle down / up / right | 140 / 140 / 140 | 148 +-4 | +8 px (taller helmet / legs), Claude does not want a scales.json fudge for a new class |
| trickster | **`trickster_idle_up` is the front view** | 100% silhouette overlap, 97% colour-identical to `_idle_down` (preview.png rows 1 and 2 are the same figure) | < 45%, FAIL above 92% | redraw a true back: helmet back with no visor, star-cape seen from behind with the star pattern, no face / cards on the chest |
| trickster | `trickster_attack_right` (attack branch) | max width +4% of idle | +12% or +8% height | throw pose for the blink-card: arm extends past the body |
| trickster | palette vs `portrait_trickster` | 2 of 3 dominant portrait colours matched (WARN) | >= 75% | the tool's WARN row lists the portrait colours it wants |
| shadowpaw | standing height | 144 / 144 / 144 (passes at the edge) | 148 +-4 | prefer 148 exactly |
| shadowpaw | `shadowpaw_idle_up` back view | 85% colour-identical (flat indigo, the sash differs: preview shows a diagonal sash, so LOOK; WARN not FAIL) | < 45% | add back detail (knot, hood seam, kunai sheath) so it is clearly not the front |
| shadowpaw | palette vs `portrait_shadowpaw` | 2 of 3 dominant colours (WARN) | >= 75% | match the pale paw-print sash colour from b20 |
| gravetender | everything present | 148 / 148 / 148, back view 72% identical (WARN only), attack + hit pass all rules on the `-attack` branch | | only the 9 missing strips |
| all four | `validation-report.json` `status` | `partial_design_WIP` | non-WIP when complete, and give `standing_heights` per view | update when the 21 are in |

Palette: your packs are 11-14 colours; the shared hero ramp is up to 48 (b00 = 45 used). 11-14 is allowed (the tool only fails above 48) but
b00 / b02 / b03 have 25-45, i.e. far more shading steps: expect "reads flat next to the Warrior" in review. Colours measured: punk 14,
gravetender 13, trickster 12, shadowpaw 12.

### 2.3 Acceptance for each class branch (copy / paste)
```
git fetch origin && git switch codex/r49-hero-<c>-attack   # or your next branch for the class
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-<c>      # must end "FAIL 0" and exit 0
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-<c> --measure | grep "idle_down\|death"   # idle h 148, death last frame low
```
Then LOOK: 3x contact sheet of all 21 next to `warrior_idle_down` and `portrait_<c>` (b20), weapon in the same hand in every attack / cast frame.
Claude wires the class the same cycle it sees `FAIL 0` and 21 strips (section 7 lists the 3 lines).

Tip: the fastest path is one class fully done rather than four partials. `gravetender` is closest: it only lacks cast / roll / death.

## 3. R50 `lich_king` (`codex/r50-boss-lich_king-attack` = 5 of 6 strips)

Measured with `pack-check.js` on the branch (idle 4, move 6, attack_a 6, attack_b 6, hit 2): **0 FAIL** on all present strips.

| Strip | Measured | Spec | OK |
|---|---|---|---|
| idle_down | bbox 240x236, lowest row 351, 60 px left / 84 right / 116 top clear | <= 244x236 | yes (4 px from the width limit) |
| move_down | 240-244 x 236 @351 | <= 244 | yes |
| attack_a_down | 196-232 x 224-280 @351 | wind-up + point at player | pose changes (LOOK) |
| attack_b_down | 232-304 x 232-316 (grows 27% wider than idle at f2) | bbox grows vs idle | yes; frame 2 is 304 wide = exactly the 40 px side clearance, do not widen |
| hit_down | 220-248 x 220-232 | recoil, not recolour | yes |
| **death_down** | **missing** | 8 @10 once, 3072x384, lowest row 350-351 on the last frame, last frame low (<= 60% of idle height = 141 px) and lying | **FAIL** |

Only thing left: `lich_king_death_down.png` + manifest entry (frames 8, fps 10, loop false, anchor 192,350) + final `validation-report.json`
with measured idle bbox. Acceptance: `node game/tools/art-audit/pack-check.js game/assets/arcane/r50-boss-lich_king` -> FAIL 0.
Also: `manifest.json` `name` still says "WIP"; set `status` non-WIP in `validation-report.json` when done.
Do NOT start `frost_dragon` before this is merged-ready (queue order), but it is the next boss.
Note for you (no action): the manifest key `class:"lich_king"` is fine, the loader accepts `class`, `enemy` or `boss`. The old b23 uses `boss`.

## 4. W-06 Puffwool (`codex/w06-puffwool`, a0a450b): why `isle-meadow-art` 3b failed

I reproduced it: overlaid the branch's 14 PNGs on tip and ran `tests/isle-meadow-art.test.js`. Result:
`FAIL 3b ... {"src":"png","drawn":"puffwool_idle_down","changed":1352,"ratio":0}` (everything else PASS).

**Cause = palette only.** Not names, not the loader path, not size.
* Loader: `src:"png"`, `drawn:"puffwool_idle_down"`: the strip was found, loaded and drawn (ids, folder `b36-meadow-creatures/enemies/puffwool/`, 192 cell, anchor 96,169, frame counts all unchanged; manifest bit-identical to tip).
* The test (line 17, 52-70, 140) takes `colors` from `b36-meadow-creatures/palette.json` (32 colours) and counts what share of the changed screen
  pixels has an EXACT RGB match in that list; it needs `ratio > 0.6`.
* Tip puffwool uses 5 colours, all in that palette (100%). **Your redraw uses 12 colours, 0 of them in it (0.0%).** Your 12:
  `#34313e #635a60 #928276 #bba58d #ddc9ad #f3e6cd #fff6e2 #70554d #a67a66 #c99c7a #e5ba96 #463e4e` (your `w06-puffwool/palette.json`
  lists a 13th, `#e1be73`, that no pixel uses). Your outline `#34313e` is also not the b36 outline `#211e2f`.
* Verified the fix: appending exactly those 12 colours to b36's `palette.json` makes the whole file `ALL PASSED` with your PNGs.

Choose ONE (Claude will accept either; do option A because it fixes it at the source):
* **A (preferred, Codex):** an in-place redraw must append its new colours to the HOST batch's `palette.json` (`game/assets/arcane/b36-meadow-creatures/palette.json`,
  additive: keep the 32, add yours). Same file, no art re-encode. Rule for every in-place redraw from now on.
* **B (Claude, one line, not applied):** `tests/isle-meadow-art.test.js:17` -> `const B36_PAL = pal('b36-meadow-creatures').concat(pal('w06-puffwool'), pal('w06-pebble-tortle'))`.
  That loosens the check slightly, so Claude only does it if you do not do A.
* Do NOT recolour to the nearest b36 colour: the nearest-colour map collapses your 12 greys / browns into 10 colours and shifts them green
  (`#928276 -> #718268`, `#e5ba96 -> #d6c589`), which would ruin the wool.

**Same latent problem, already merged and untested:** `w06-pebble-tortle` (in b36) has 11 colours, 0.0% in b36 `palette.json`;
`w06-frostfox` (in `b40b-frostfox`) has 10 colours, 0.0% in b40b `palette.json` (7 colours). They pass only because no test samples them. Apply rule A to both on your next pass.

**The branch cannot be merged again:** `54ec29c` merged it and `baa3acb` reverted it, so `a0a450b` is already an ancestor of tip; `git merge`
says "Already up to date" and a revert-of-the-revert is the only plain way. Instead: `git fetch origin && git switch -c codex/w06-puffwool-v2 origin/claude/animal-crossing-game-7z3roh && git checkout origin/codex/w06-puffwool -- game/assets/arcane/b36-meadow-creatures/enemies/puffwool game/assets/arcane/w06-puffwool`,
then apply A, commit, push `codex/w06-puffwool-v2`.

Geometry of the redraw (measured, all fine): 38 native px = 152 px tall (old 116, i.e. +31%), baseline row 169 on every frame (old art bobbed 167-179, so the
redraw fixes the floating feet), 0 soft-alpha pixels, widths 152-172. Minor: death frame 2 is 160 px tall (top row 9, others >= 17); sleep 104-112 px. The
Puffwool will look a third bigger in the Isle than today; Claude checks the S 48 size-class (test 3d) after merge.

## 5. T17 hawk (`codex/t17-hawk`, V3 deb29b4 + V4 925ce99)

* **What conflicts.** Tip already contains the V2 hawk (commit `2f7f36c`, 2026-11-25: "merge + wire Codex T17 hawk v2"). That was a copy-commit, not a git merge,
  so `codex/t17-hawk` (merge-base `490ca71`) and tip share no ancestor for those files. `git merge-tree` against tip lists 9 conflicts:
  `INDEX.json`, `t17-hawk/CODEX-TO-CLAUDE.md`, `t17-hawk/validation-report.json`, **`fauna/ff_hawk_idle_down.png`, `fauna/ff_hawk_move_down.png`, `fauna/ff_hawk_caught_down.png`** (add/add), and `game/design/{CODEX-HANDOFF,CODEX-REMAKE-QUEUE,TEAM-BOARD}.md`.
* **Which is newer / correct.** The other three files (`ff_hawk_idle.png`, `_move.png`, `_caught.png`) and manifest / palette are byte-identical to tip (= V2 `1c9f2b6`). The three `_down` PNGs on the branch are
  V3 (deb29b4, 2026-11-26) then V4 (925ce99, 2026-11-29): **the branch versions are newer and are the intended ones** (caught_down / idle_down / move_down: tip = V2 1.3 / 1.5 / 2.6 KB, branch V4 2.0 / 4.0 / 19.5 KB).
  Queue cycle-8 note and the Town test require the front view to differ from the owl: the branch V4 passes it. I overlaid the three V4 PNGs on tip and ran `tests/cyc11-art-town-fauna.test.js`: ALL PASSED (hawk vs owl alpha IoU < 0.6 on idle right / idle down / move f3).
* **What you must do.** `git fetch origin && git switch -c codex/t17-hawk-v4 origin/claude/animal-crossing-game-7z3roh && git cherry-pick deb29b4 925ce99`
  (verified with `git merge-tree --merge-base=1c9f2b6`: the PNGs, validation-report, notes and INDEX apply cleanly; only `CODEX-REMAKE-QUEUE.md` and `TEAM-BOARD.md` conflict, keep both sides), push `codex/t17-hawk-v4`. Do not touch `INDEX.json` (tip's t17-hawk entry already exists).
  Alternative without any git work: Claude takes `git checkout origin/codex/t17-hawk -- game/assets/arcane/t17-hawk/fauna` after one more look at the V4 sheet; the files are the only art change.
* Remaining art caveats are yours (Codex's own notes): f3 narrow raised-wing, f4 lowered stroke; `ff_hawk_*` caught-down eyes. The art is acceptable as an increment.

## 6. Every pack merged in the 2026-11-30 batch (63 codex merges) vs audit and loaders

Baseline numbers. `run.js` on tip: 86 batches / 3083 assets: blocker 0, **needs-redo 2** (`b12r prop_rock_big`, `prop_boulder_cluster`: lowest opaque row 107 vs anchor.y 124, 17 px floating;
ids are b12r, the redo of b12), nit 614 (palette 71, outline 67, face 76, unref 360, anchor 37, count 1, dup 1, contrast 1). The same audit run with the 54 UN-INDEXED packs (my copy of run.js pointed at
a generated index: 1221 assets): blocker 0, **needs-redo 2** (`m02-skimray skimray_idle_down` lowest row 271 vs anchor 347 = floats 76 px, `skimray_move_down` 275 = 72 px; queue row 11, still open), nit 380.
Of the 138 folders in `game/assets/arcane` only 82 are in INDEX.json; INDEX.json is what MMArt, the Realm terrain / prop loader and the audit all read.

### 6.1 Wired (a loader reads it): nothing for Codex to do
| Pack | Loader |
|---|---|
| t13-wetland-fauna (frog, snake, trout, catfish) | `shared/mm-town-fauna.js` SPECS (by folder, not INDEX) |
| t17-deer / fox / owl / hawk | same SPECS (these four ARE in INDEX; audit `unref` is a false positive, loader looks up folders) |
| m02-angler-fish | `shared/mm-mini-art.js:263` (not in INDEX; strips carry no class key; 73 files up to 131 KB) |
| w06-pebble-tortle, w06-frostfox | the art itself lives in `b36` / `b40b` (in-place redraw, merged); the `w06-*` folder is only documentation. See section 4 palette note |

### 6.2 Packs with NO loader at all (on disk; not in INDEX; no code reads the folder or any id)
`t11-*` (barnacle, daddy-longlegs, hummingbird, praying-mantis, salamander, sand-dollar, sea-urchin, shrimp), `t12-*` (amoeba, copepod, paramecium), `t14-leafcutter-ant`,
`t15-*` (clownfish, giant-clam, jellyfish, lobster, nudibranch, seahorse, starfish), `t16-*` (desert-tortoise, roadrunner, scorpion, tarantula), `t17-howler-monkey`,
`t18-*` (beaver, heron, octopus, otter, sea-turtle, shark, toucan), `t19-*` (arctic-fox, caribou, mountain-goat, snowy-owl), `t10-garden-bugs`,
`m01-isleback-turtle`, `m02-skimray`, `m03-rimewolf`, `r01-realm-terrain` (staged, REJECTED in game), `r02-isles-ground` (REJECTED), `r04-jungle-terrain`, `r05-tundra-ground` (staged), `r09-jungle-core` (REJECTED),
`b11-overworld-terrain-2` (214 tiles, no reference anywhere), plus all r49 / r50. That is 50 packs, about 1080 assets (730 of them are 32 px terrain tiles). Several of the t11-t19 Town-fauna packs are small insects / sea creatures
whose Town sizes the code decides, so they wait for a Claude wiring cycle, not for you. Their own notes mostly say "WIP, audit not run" (`validation-report.json status = WIP` on all 35 unindexed t11-t19 packs and the 5 villagers).
**Do not make more t-packs until these exist in the game**; the owner's priority is R49 / R50 (the board and queue already say so).

Also registered in INDEX.json but drawn by no code: `t01-lily`, `t01-mocha`, `t02-buster`, `t02-frosty`, `t05-spike` (82 strips; `tests/art-integration.test.js` says a "Town villager loader" loads
them, but no non-test file in `game/` references category `villager`, `vil_` or those ids), `b08h` (26), `b10r` (9), `b28` (9), most of `b22` (75 of 85).

### 6.3 Provisional / WIP flags (from each pack's own `validation-report.json` and notes)
* `partial_design_WIP` + "DO NOT WIRE OR MERGE": the 4 r49 packs and r50 lich_king (section 2/3).
* `WIP`: t11 (8), t12 (3), t13 (also "WIP: added seven true front-facing caught strips"), t14, t15 (7), t16 (4), t17-howler-monkey, t18 (7), t19 (4), t01 / t02 / t05 villagers ("WIP audit not run"), w06-* ("WIP, audit not run").
* Everything else in INDEX is `provisional` (86 of 86).

### 6.4 File-size and naming anomalies
* `w06-frostfox` / `w06-pebble-tortle` manifests point at the host batch with `../b40b-frostfox/...` paths and hold no PNGs of their own (documentation-only folders; the loader never reads them).
* Folders without a manifest: `inventory/`, `reference/` (not packs; fine).
* Stray PNGs on disk but not in a manifest: `m01/m02/m03` `concept-comparison.png` + `frames.png`, `r09-jungle-core/frames.png`, `t10-garden-bugs/frames.png`, `t13-wetland-fauna/frames.png`,
  `b10t/seamless-proof.png`, `b12 / b12r /b04-comparison.png` (review sheets; harmless but they are committed binaries, 4-8 per pack: keep them under `preview*.png` names).
* Largest single files: `m02-angler-fish` 131 KB, `b03-shagtusk` 127 KB, `b03-sabrefang` 119 KB. Smallest strips: `b11-overworld-terrain-2` / `r01..r05` 32x32 tiles 214-972 bytes. No manifest id differs from its file name; no upper-case or spaced ids; no missing files anywhere (0 of 3083 + 1221).
* 15 `nit:dup` in r01 / r02 / r04 / r05 are `*_edge_15` = base tile (the all-sides edge mask equals the tile): legitimate, ignore.
* 79 `nit:palette` on m02-angler-fish (73) and t17-howler-monkey (6): many colours / soft alpha. `t17-howler-monkey` is 192 cell with palette nits: 6 strips; fix before it is wired.
* `t10-garden-bugs` `caught` frames: lowest row 51 vs anchor 59 (3 strips); `t19-snowy-owl` move strips 159 vs anchor 179 (flight, intentional per its note).
* `w06-frostfox` (4 strips) and `w06-pebble-tortle` (1 strip) trip the audit `face` nit (smiley mascot face, down view). The queue forbids smiley faces: give them a non-symmetric muzzle / eye line in the next pass.
* b36 (22 `face` nits) and b31a (10), r07 (12), b24 (4), b23 (6): same `face` heuristic; informational, redo already queued.

## 7. Integration blockers on OUR side (Claude's list; not applied, none needed for your next run)

These do not reject a correct pack today. They are what must change in the same commit that wires R49 / R50. Listed so nobody is surprised.

| # | File : lines | Change | Why |
|---|---|---|---|
| 1 | `game/shared/mm-art.js:12-20` | add `{ id: 'r49-hero-<c>', classes: ['<c>'] }` x4 to PACKS; CLASS_MAP add `punk:'punk', graveTender:'gravetender', trickster:'trickster', shadowPaw:'shadowpaw'` | `loadClass` fast path uses PACKS, else it scans INDEX (works but 1 round trip per pack) |
| 2 | `game/assets/arcane/INDEX.json` | register `r49-hero-<c>` (and `r50-boss-lich_king` AFTER `b23`) | the Realm hero loader, `MMArt.loadAll/loadBosses`, the audit and `art-integration.test.js` all read INDEX; unregistered packs are never loaded. r50 wins over b23 by load order, so register it only when all 6 strips exist: with 2 / 5 strips the boss would mix new idle / move with old b23 attack / death |
| 3 | `game/tests/art-integration.test.js:66` | `artClassFor('punk')` expected `''` in `r.mapped === 'warrior|mage|cleric|||'` becomes `'punk'`: replace with an artless id (`'__none__'`) | it fails the moment punk is wired |
| 4 | same file `:137,142,144,147` | Lantern "Punk keeps text card, no canvas" uses class `punk` | all 14 classes will have art; assert on a synthetic unknown class (`cls:'zzz'`) instead |
| 5 | same file `:221-223` | "hero with an unsupported class (Punk) keeps the fallback sprite" | same, use an unknown class id |
| 6 | `game/tests/cyc27-art-heroes.test.js` | no edit | it turns into a hard requirement (CLASS_MAP + INDEX entry) the day a pack has all 21 strips; that is intended |
| 7 | `game/assets/arcane/scales.json` | per-strip `display_scale` for the new ids if heights are not 148 (punk 148/156 = 0.9487, trickster 148/140 = 1.0571, shadowpaw 148/144 = 1.0278) | avoid it: draw 148 and no entry is needed |
| 8 | `game/index.html`, `game/games/mad-maze/index.html`, `lantern.html` | bump the `mm-art.js` cache-bust | per cycle27-fixD.md |
| 9 | `game/tests/isle-meadow-art.test.js:17` | see section 4 option B | only if Codex does not append to the host palette.json |
| 10 | `game/tools/art-audit/run.js` | (a) `unref` false-positives for folder-loaded T-packs; (b) cannot take a pack folder (new `pack-check.js` covers it); (c) `INDEX` coverage: add a "folders on disk not in INDEX" count | nice to have |

The loaders accept your formats as delivered: key = `class` | `enemy` | `boss`; `dir` must be `down`, `up` or `right` (left is mirrored); `frames <= 64`; PNG width >= frame_w x frames and height >= frame_h;
anchor defaults to (fw/2, fh-25) if absent; `muzzle` entries need finite x, y. Nothing in them rejects a correct r49 / r50 pack.

## 8. One acceptance block for your next run (everything, copy / paste)
```
git fetch origin
# 1) after each class / boss strip batch
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-gravetender   # target: FAIL 0 (needs cast, roll, death x3)
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-punk            # + height 156 -> 148, attack_down swing, back view
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-trickster       # + true back view, height 140 -> 148
node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-shadowpaw
node game/tools/art-audit/pack-check.js game/assets/arcane/r50-boss-lich_king       # target FAIL 0 after lich_king_death_down
# 2) repo audit still works as before (reads INDEX only)
node game/tools/art-audit/run.js
# 3) in-place redraws: your new colours must be in the host batch palette.json (puffwool / pebble-tortle / frostfox)
```
Report in the board entry the literal first line of each `pack-check` output (strips decoded n/21, colours, FAIL / WARN counts).

## 9. Cycle 28 intake (2026-12-02): verdicts per pack (Claude art-integration)
Tools: `pack-check.js`, `run.js` (0 blockers; the 2 needs-redo rows are the old b12r props, not yours), our own frame-by-frame contact sheets (`game/design/beta/img/cyc28-art-*.jpg`). Full numbers: `game/design/beta/cycle28-art.md`.

| pack | verdict | what happens |
|---|---|---|
| `r50-boss-frost_dragon` | **ACCEPTED, WIRED** | pack-check FAIL 0 / WARN 0; INDEX batch added after b23 so it overrides only frost_dragon; hit radius re-measured 72 -> 52 (smaller body) |
| `r49-hero-gravetender` | **HELD (not wired)**, 2 redo items | see below |
| `r49-hero-punk`, `r49-hero-trickster`, `r49-hero-shadowpaw` | inert drafts merged, not wired | pack-check FAIL 7 / 8 / 3 (below) |
| `r50-boss-lich_king` | not delivered complete | pack-check FAIL 1 (`lich_king_death_down`: 7 distinct poses of 8) |

### gravetender (r49-hero-gravetender, tip 9544413): pack-check FAIL 0, WARN 1, but two defects found on the contact sheet
1. **Back view is the front with the face filled in.** `gravetender_idle_up` is 66-67 % pixel-identical to `idle_down` in the same cell (72 % of shared pixels by the checker; required < 45 %, accepted heroes 5-29 %). `walk_up` 64 %. The hood back has a seam, but the pauldrons, belt, the yellow chest/belt buckle dot, lantern and shovel blade are the same pixels as the front (lantern and shovel only swapped sides). Redraw: the back of the hood/cape with a clear back silhouette, no chest buckle, a strap/bag across the back, different pauldron shading.
2. **Weapon does not stay in one hand / one shape in the down view.** `gravetender_attack_down` frames 0,1,4 hold a shovel-flail on the viewer-left hand; frame 2 shows a low-left ring head with no shaft, frame 3 shows the weapon as a ring/crescent on the viewer-RIGHT hand. Same in `gravetender_cast_down` frame 3. `attack_up` / `attack_right` keep one side. Required: the same weapon (shaft + head) in the same hand in every attack and cast frame.
Everything else passed: 21 strips, frames/fps/loop per spec, 256 cell, anchor (128,231), stand height 148/148/148 (idle 144-152 bob), hard alpha, walk legs alternate, roll tumbles in 6 distinct frames, death in 5 clear beats (stagger, fall, flop, slide, settled flat), hit 2 frames.

### Drafts merged inert (the three newer -attack WIP branches)
- punk: FAIL 7: death_{down,up,right} 5 distinct of 6 (need 6); idle_{down,up,right} stand height 156 (148 +-4); attack_down width +11 % (need >= +12 % or +8 % height). WARN: idle_up 77 % identical to front.
- trickster: FAIL 8: death_* 5 of 6 distinct; idle_* height 140; **idle_up colour-identical on 97 % (a front copy)**; attack_right +4 % width. WARN palette 2/3.
- shadowpaw: FAIL 3: death_* 5 of 6 distinct. WARN: idle_up 85 % identical, palette 2/3.
- All three validation-report.json still say `partial_design_WIP`.

### Guard test
`game/tests/cyc27-art-heroes.test.js` counted only files, so the merged drafts (21 files each) flipped it into "must be wired". It now has an explicit HELD list: a held class must stay unwired, un-aliased and out of INDEX.json, and this section must name its pack. Remove a class from HELD the day its pack passes, and the full 'complete -> wired + listed' requirement applies again.
