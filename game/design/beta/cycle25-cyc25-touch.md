# Cycle 25 U: Realm / Mad Maze touch controls (branch cyc25-touch)

## What already existed (not duplicated)
- Fixed 100 px move stick (left) and aim stick (right), 88 px at <= 360 px; ability pad 2x2 of >= 44 px; safe-area env() offsets on every edge.
- Floating "Move from anywhere" stick (MMMoveFloat, device pref `mm-move-float`, default OFF on purpose: cyc11 / cyc13 tests assert the default, so I did not flip it), already restricted to the left half, below the top HUD, on bare canvas only, ignored at <= 300 px.
- Aim assist (`mm-aim-assist`, MMAim cone snap on a dragged aim stick), one-thumb mode (`mm-auto-fire` + `mm-aim-toggle`, Settings rows), manual aim = drag the aim stick, reduce-motion path.

## Measured before (390x844, 844x390, 195x422, real touch contexts)
- Computed `touch-action`: canvas wrap `auto`, ability buttons `manipulation`, sticks `none`.
- 195x422: ability pad top y 216 sat on the hero (canvas centre 98,211, 14 px circle).
- A touch PRESS on the aim stick centre (no drag) did not fire (needed > 0.25 drag): `_firing false`, aim error 0.785 rad to an enemy 150 px up-left, enemy hp unchanged.
- No left-handed layout.
- Everything else passed at all three sizes: all controls >= 44 px, none overlapping, none outside the screen, no horizontal scroll, safe-area edges all use env().

## Changed
1. `game/realm-ui.css` (commented block at the END): touch-action none on canvas wrap, both sticks, ability buttons; overscroll-behavior none in world mode.
2. 195x422 (`max-width 260, max-height 460, portrait`): sticks 8 px from the bottom, pad directly above them -> pad top y 226, clear of the hero.
3. `game/realm.js` (one branch, 3 lines): a press on the aim pad without a drag is a FIRE button: shoots the nearest enemy in range (`_autoFireTarget`, RM_AF_RANGE) while the press is held when aim assist is on, otherwise along the last aim. Dragging still aims manually (unchanged). Release stops.
4. Left-handed layout: device pref `mm-touch-left` = '1' (localStorage, never in pixeltown-save-v1, Backup flag key), Settings row "Left-handed layout" (touch only, Play group), `html[data-touch-left]` set by `shared/mm-move-float.js`; CSS mirrors move stick right, aim / fire pad left, ability pad left above it, for the default, landscape, <= 360 and <= 190 px layouts. The floating stick start mirrors to the RIGHT half.
5. aria-label of the aim stick now says press to fire / drag to aim. Cache-bust tags `20261130c25u` on realm-ui.css, realm.js, mm-settings.js, mm-move-float.js.

## Tests
New `game/tests/cyc25-u-touch.test.js` (full tier, offline: blockDb, WebSockets closed, 0 DB attempts asserted): 63 checks, ALL PASSED after. Real touch via CDP `Input.dispatchTouchEvent` and hasTouch / isMobile contexts, at 3 sizes x right/left-handed: touch-action none, >= 44 px, inside screen, no overlap, hero uncovered, no h-scroll, mirrored sides, safe-area audit of all 35 edge declarations (a headless browser has no notch, so this audits the CSS rather than simulating one); fire pad press / hold / release / drag / assist-off; floating start in the correct half; Settings row + Backup key; reduce-motion (no transition / animation).
Failing before (run on the pre-change CSS/JS): touch-action (all 6 runs), hero covered at 195 (2 runs), left-handed side (4 runs), fire pad (4 checks). Safe-area, size, overlap checks passed before: they are guards. The Settings / Backup checks were not run in a "before" state (the row did not exist; they fail trivially).

Regression (each run alone, port 9115): shared-mm-pad-aim, shared-mm-settings, cyc4-ui-assist-settings, cyc11-s-move-float, class-abilities-arena, cyc7-lead-aim-over-hud, cyc4-ui-realm-195, cyc13-lead-realm-160, side-access, nav-settings, realm-bugbash: PASS. cyc13-lead-move-float-topsel failed once because its fake storage answers '1' to every key (read as left-handed): fixed in code (canStart reads the `data-touch-left` attribute), test unchanged, now PASS. a11y-viewport-sweep: failed once inside the full sequential run (realm-dungeon text-150 mean x1.18 vs 1.2, a timing flake on the loaded machine), re-run alone: ALL PASSED.

## NOT done / notes
- Floating stick stays default-off (existing tests pin that); owner call whether to default it on for touch.
- No separate on-screen "FIRE" button graphic: the aim pad is the fire button (100 px, 88 px small) and now fires on a plain press; a label is not drawn.
- `.realm-ab .nm` is 10 px (pre-existing; the a11y sweep tolerates it); not changed.
- Left-handed at 195x422: the zone / Next-goal text (pointer-events none) lies under the mirrored ability pad on the left; taps pass through but it is untidy. Dungeon ability pad stays centred (not mirrored). Town / hub touch layouts are not mirrored.
- Real notch not simulated.
- Screenshots: game/design/beta/img/cyc25-touch-*.jpg (6).
