# Cycle 29 A8: art as drawn in the Realm (code side)

Branch: worktree of `claude/animal-crossing-game-7z3roh` tip e7e8421. Port 9308. Offline only (blockDb, WebSockets closed, town / hub stubbed).

## Method
Loaded every hero class pack (10 classes, 210 strips), every boss id (16, 96 strips) and every world creature (38, 418 strips) in a real page and measured every
frame: bottom opaque row vs manifest anchor (feet), bottom jitter across looping frames, frames / fps / loop per direction, per-view display scale, death-ghost
extents vs the 256 px dissolve scratch. Contact sheets (JPEG q70): `img/cyc29-A8-heroes.jpg` (10 classes x idle / walk x down / up / right, feet line + shadow),
`img/cyc29-A8-bosses.jpg` (16 bosses at the real 0.4636 scale with the real bolt circle), `img/cyc29-A8-creatures.jpg` (38 creatures at the real 2.8 x er scale with circle).

## Found
1. **Animation restart on every facing flip (hero + creature).** The animation key was action + direction, so a flip across the 45-degree line (diagonal key press,
   joystick edge, a creature turning while it walks) reset `t0` and restarted the looping idle / walk / move at frame 0: legs freeze while the facing jitters.
   Measured: all directions of an action share frames / fps / loop (318 pack sets), so keeping the phase is exact.
2. **Roll and cast hero strips never played.** All 10 classes ship `roll_*` (6 @ 12 loop) and `cast_*` (5 @ 10) in down / up / right; `_drawHero` only knew idle / walk /
   attack / hit / death. A Dash showed no tumble, an ability no cast pose.
3. **Hero-picker canvas.hp-art had no `image-rendering`**: a 64 px canvas shown at 64 CSS px, upscaled with a blur on a 2x screen or zoom (computed value `auto`).
4. Not defects (measured, clean): feet anchors (every strip within 25 px of its anchor; wind_sprite flies 0..20, boss extras `move` bobs 16 px = intended walk bob),
   shadow vs feet (hero ellipse and feet both at y + 14), death-ghost / dissolve extents (max up 73 px of 200, side 42 of 128), Frost Dragon (strips from r50, R 52, 8.7k px,
   <= 15 % outside), nearest-neighbour in every canvas draw path (mm-art draw sets smoothing false; `_draw` resets it every frame), DOM icons (`pixelated` inline or by CSS).

## Fixed (game/realm.js, game/realm-ui.css)
1. `_drawHero` / `_drawEnemyArt`: `t0` restarts only on an action change or a non-looping strip; a looping idle / walk / move keeps its phase when only the facing changes
   (hero state `act`, creature `_ka`, declared in the pool template and the hero state literal).
2. `RM_HERO_FX_T` 0.4 s window: `cast()` stamps `_heroFxAt` / `_heroFxKind` ('roll' for the Dash, 'cast' for every other ability, declared in the constructor); `_drawHero` plays the roll /
   cast strip facing the dash heading / the aim, restarting per use. Death and hit win, reduced motion keeps the idle pose, a class without the strip falls through to today's behaviour.
3. `.hp-art { image-rendering: pixelated }` in realm-ui.css.

## Tests (real results, port 9308)
- NEW `cyc29-a8-anim-phase.test.js` (19 checks): ALL PASSED. Against the old realm.js: 6 FAILED (walk down->right and right->up phase, roll, cast, cast() stamps, creature turn phase).
- NEW `cyc29-a8-pixel-css.test.js` (6 checks, deviceScaleFactor 2): ALL PASSED. Against the old realm-ui.css: FAIL hp-art `auto`.
- Both registered in `test-tiers.json` (browser / full). `node game/tests/run-all-tiers.test.js`: ALL PASSED.
- Neighbours, all ALL PASSED after the change: cyc27-hitbox-coverage (54 measured, worst archer 14.2 %), cyc28-art-frost-dragon, cyc27-art-heroes, art-six-heroes, enemy-art,
  enemy-death-art, boss-art, cyc3-art-death-dissolve, cyc6-art-realm-hit-cue.

## Test edits
None to existing tests. The hit coverage test needed no extension: it already measures all 38 world creatures + 16 boss ids, and every art id in dungeon biome skins / extras is among the 38.

## Not fixed / notes
- Frost Dragon draws about half as wide as the other extra bosses at the shared boss scale (see sheet). Needs art (or a per-boss display scale, a design call) -> Codex entry C29-A8-1 in CODEX-REMAKE-QUEUE.md.
- Effect strips are 64 px cells drawn at 48 / 72 / 80 / 112 / 160 px (non-integer scale, nearest neighbour): uneven pixel widths by design of the call sites; left alone.
- Hero animation time uses wall clock (`performance.now`), not game time, so it keeps playing under pause; left alone (not visible as a defect).
- A standing creature does not turn to the player until it moves or attacks (`_dir` only updates then): existing behaviour, left alone.
- The wall-clock-sensitive browser runs were slow (load average ~20); no flakes seen.
