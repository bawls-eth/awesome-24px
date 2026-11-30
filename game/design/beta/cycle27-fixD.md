# Cycle 27 fix D: Realm hero art wiring (B3-03)

Result: NOTHING WIRED. All four r49 packs and the r50 lich_king pack are partial work-in-progress ("DESIGN STAGE ONLY ... DO NOT WIRE OR MERGE" in each CODEX-TO-CLAUDE.md), not in INDEX.json, no validation-report pass. Wiring a class needs the full 21 strips (idle, walk, attack, cast, roll, hit, death x down/up/right; the Realm draws attack/cast/roll/hit/death), otherwise the hero would freeze or vanish in combat, which is worse than the orb.

## What exists (game/assets/arcane/)
| pack | present | missing |
|---|---|---|
| r49-hero-punk | idle + walk x down/up/right (6 strips; idle 4f, walk 6f; 256 cell, anchor 128,231) | attack, cast, roll, hit, death x 3 dirs = 15 strips. Idle height 156 px (target ~148). |
| r49-hero-gravetender | same 6 | same 15. Height 148. |
| r49-hero-trickster | same 6 | same 15. Height 140 (short vs 148). |
| r49-hero-shadowpaw | same 6 | same 15. Height 144. |
| r50-boss-lich_king | idle_down, move_down (384 cell, anchor 192,350) | attack_a, attack_b, hit, death. b23 lich_king stays live (BOSS_EXTRA already has the id). |

Names Codex must deliver per class `<c>` in {punk, gravetender, trickster, shadowpaw}: `<c>_{attack,cast,roll,hit,death}_{down,up,right}.png` with frames attack 5 @12, cast 5 @10, roll 6 @12 loop, hit 2 @8, death 6 @8, 256x256 cell, anchor (128,231); plus manifest entries, validation-report.json (measured heights), palette matched to b20 portraits, INDEX.json ingest. lich_king: `lich_king_{attack_a,attack_b,hit,death}_down.png` 6/6/2/8 frames, 384 cell, anchor (192,350).

## When complete: wiring is 3 lines
mm-art.js: add `{ id: 'r49-hero-<c>', classes: ['<c>'] }` to PACKS and CLASS_MAP `punk:'punk', graveTender:'gravetender', trickster:'trickster', shadowPaw:'shadowpaw'`; bump the mm-art.js cache-bust in game/index.html and games/mad-maze/index.html. The hero picker / Heroes panel read artClassFor, so they follow.

## Owner decision (interim alias): NOT done
Options: (a) keep the orb until delivery (current, honest); (b) alias per the queue: punk -> berserker, graveTender -> necromancer, trickster -> rogue, shadowPaw -> rogue (different class would look identical to another player's hero; rogue twice is poor, consider warlock for trickster). Not applied: no silent aliasing.

## Other merged arcane packs the Realm could use
r01-realm-terrain, r02-isles-ground, r03-nature-props, r04-jungle-terrain, r05-tundra-ground, r07-enemies-wave-2, r09-jungle-core (terrain/props/enemies, pipeline already ingests via INDEX.json if listed); b28 world-map icons, b29 gear tiers, b31-b40 jungle/reef/frost creatures (Isles/Town side), w06-frostfox / w06-pebble-tortle (WIP, held back), m01-m08, t01-t19 (Town fauna, not Realm). Recommendation: nothing further to wire for the Realm until R49/R50 complete.

## Tests
- Added game/tests/cyc27-art-heroes.test.js (node-only, registered smoke in test-tiers.json): per class, if the r49 pack has all 21 strips then CLASS_MAP must map it to its own id and INDEX.json must list it; if incomplete, it must not be wired or aliased. Passes now (13/13); becomes a hard wiring requirement the day Codex completes a pack. No existing test edited.
- The requested distinct down/up/left/right, crispness, anchor/scale at 3 viewports tests cannot exist yet (no wired art); add them with the wiring commit.
