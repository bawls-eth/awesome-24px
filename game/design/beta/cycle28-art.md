# Cycle 28 art intake (Claude art-integration)

Merged into this worktree: `origin/codex/r49-hero-gravetender-attack` (9544413), `origin/codex/r50-boss-frost_dragon` (19a4740), and the newer WIP of `r49-hero-punk-attack`, `-shadowpaw-attack`, `-trickster-attack` (inert, assets only). QUEUE / BOARD conflicts were unioned by hand (both sides kept). No art was edited. Contact sheets (every frame, 2x, JPEG q70): `game/design/beta/img/cyc28-art-grave-idle-walk.jpg`, `-grave-attack-cast.jpg`, `-grave-roll-hit.jpg`, `-grave-death.jpg`, `cyc28-art-frost-dragon.jpg`.

## Verdicts

| pack | tool result | verdict |
|---|---|---|
| r50-boss-frost_dragon | pack-check: 6/6 strips, FAIL 0, WARN 0 | **WIRED** |
| r49-hero-gravetender | pack-check: 21/21, FAIL 0, WARN 1 (idle_up 72 % identical) | **HELD** (2 defects found by eye) |
| r49-hero-punk | FAIL 7, WARN 2 | draft, not wired |
| r49-hero-trickster | FAIL 8, WARN 2 | draft, not wired |
| r49-hero-shadowpaw | FAIL 3, WARN 3 | draft, not wired |
| r50-boss-lich_king | FAIL 1 (death 7 of 8 distinct) | not wired (was never wired) |

`node game/tools/art-audit/run.js`: 87 batches, 3089 assets, blocker 0, needs-redo 2 (b12r prop_rock_big / prop_boulder_cluster, pre-existing), the new batch adds no rows.

### frost_dragon (measured)
Idle 240 x 224-232 (limit 244 x 236), feet row 351 in every strip (350-351), 384 cell, anchor (192,350). Frames idle 4 @6 loop, move 6 @10 loop, attack_a 6 @12, attack_b 6 @12, hit 2 @12, death 8 @10, all down only. attack_b bbox grows from 240 x 224 to 304 x 232 (frames 2-4, wings spread: clear read), attack_a has the cyan breath maw (f2-f4), death is 8 distinct beats ending flat (220 x 112). Contact sheet: wings/legs read, no clipping.
Wiring:
- `INDEX.json`: batch `r50-boss-frost_dragon` appended AFTER `b23-bosses-extra`. `MMArt.packIds` loads in INDEX order and `ArtSet.merge` is last-wins per strip id, so only frost_dragon is overridden; lich_king etc. still come from b23. All six strip ids the renderer asks for exist in the new pack (the old b23 had the same six), so old and new strips are never mixed.
- `game/realm.js` `RM_HIT_R.frost_dragon` 72 -> 52. Measured with the real draw path (cyc27 harness): new body 8,705 drawn px (old 14,121); with R 72 0 % outside (circle far too generous); sweep of outside share: R44 31.4 %, R48 20.7 %, R52 10.9 %, R56 4.4 %, R60 1.4 %. 52 meets the <= 13 % rule and stays above the generic 47. The 0.4636 arena boss scale is unchanged (uniform for all bosses; the dragon just reads smaller than before).
- Cache-bust `realm.js?v=20261202c28a` in `game/index.html` and `game/games/mad-maze/index.html`.

### gravetender (why held)
Passed: 21 strips, frames/fps/loop, 256 cell, anchor (128,231), stand 148/148/148 (idle bob 144-152), palette 3/3, hard alpha, hit/roll/death. Walk legs alternate (frames 1 / 4 lift opposite feet). Roll is a 6-frame tumble (bbox 92-136 high). Death: stagger, fall, flop, slide, flat (5 beats, 136 -> 64 high down, 40 high right).
Failed on the contact sheet:
1. `idle_up` is 66 % pixel-identical to `idle_down` per cell (checker 72 % of shared pixels, required < 45 %, accepted heroes 5-29 %); `walk_up` 64 %. Hood back differs but pauldrons, belt, yellow buckle dot, lantern and shovel are the same pixels as the front (items just swapped sides): a front with the face filled, not a true back.
2. Weapon hand/shape: `attack_down` f0,f1,f4 shovel-flail in the viewer-left hand; f2 a ring head low-left with no shaft; f3 a ring on the viewer-right hand. `cast_down` f3 likewise. Up/right keep one side.
Not wired: no PACKS / CLASS_MAP / INDEX change, art-integration.test.js 'punk is artless' lines left as they are (all four classes remain orbs).

## Tests and edits
- NEW `game/tests/cyc28-art-frost-dragon.test.js` (registered in `test-tiers.json`, tier full): INDEX order, pack spec, same strip ids as old b23, hit radius band, in-page `MMArt.loadBosses` shows all six strips come from r50 (frames 4/6/6/6/2/8, anchor 192,350) and lich_king still from b23. Fails on the old code (no INDEX batch, strips from b23).
- EDIT `game/tests/cyc27-art-heroes.test.js` (strictness kept, one documented exception): it only counted files, so the three merged WIP drafts (21 files each, validation WIP) flipped it to "must be wired". Added a HELD map: a held class must be unwired, un-aliased, not in INDEX.json, AND CODEX-FEEDBACK-2026-12-01.md "Cycle 28 intake" must name its pack. Delete a class from HELD to restore the old "complete -> wired + listed" requirement. Partial packs and aliases still fail as before.
- `cyc27-hitbox-coverage.test.js` unchanged and passes (worst 14.2 % archer, frost_dragon 10.9 %).
- Neighbours run (own server 9271, offline): art-integration, art-six-heroes, enemy-art, boss-art, class-unlock-ui, class-unlocks-arena, realm-wire, shared-mm-classes-six, cyc27-hitbox-coverage, cyc11-art-town-fauna, isle-meadow-art, realm-boss, world-ttk, cyc26-modes: all pass. cyc27-art-heroes: see result in the final report.
- Hero draws in picker/Realm at 195x422 / 390x844 / 1280x720: not added, because no hero was wired (a test that asserts non-orb art for gravetender would fail by design).

## Codex still owes
- gravetender: true back view for idle/walk (and check up strips of attack/cast/hit), one weapon in one hand in attack_down f2-f3 and cast_down f3.
- punk: height 148, death 6 distinct frames, attack_down swing >= +12 %, back view. trickster: true back (97 % copy), height 148, death 6 distinct, attack_right swing, palette. shadowpaw: death 6 distinct, back detail, palette. lich_king: death_down 8 distinct poses.
- Native-pixel audit of the frost_dragon (the pack says "native audit not run"); status stays provisional.
