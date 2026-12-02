# Cycle 28 ui: the two defects cycle 27 flakes left, and the sweep window

Source: `beta/cycle27-flakesA.md` section "Not fixed". Branch: this worktree branch (not pushed).

## Found

1. **Lantern Stash slots 26x48 px at 195x422.** `lantern.css` laid `#stash` out as `repeat(4,1fr)`; at 195 px the card leaves ~130 px, so
   each slot was 26 px wide (17 px at 160x284, where the page also scrolled sideways by 17 px; with items in the stash the slots were 30x193).
   Font was 12.5 px, so only the size was wrong.
2. **The sweep's audit window.** `shown()` in `a11y-viewport-sweep.test.js` skipped every element with `top >= 4000`, so offenders low on a
   tall page were invisible (the Lantern's slots crossed that line from run to run). Replaced by `top < max(scrollHeight, body.scrollHeight) + viewport height`:
   the whole page height, same rules, allow-list untouched (it is still `{}`: nothing was added).
3. **Realm dungeon text-150 only x1.20.** hp / xp / level text already scales (the `zoom: var(--mm-hud-scale)` on #realm-hp/#realm-xp/#realm-info: 12 -> 18, 13.3 -> 19.9). What
   stayed at x1.00 were the glyph text nodes of the HUD: menu `☰` 20 px, aim `🎯` 18 px, the ability icons 22 px, the map `🗺` 20 px and the
   off-screen focus button 13.3 px. Together with the hidden `.emo` spans and the shared nav compass (not touched, shared chrome) that pulled the mean to x1.20 (x1.17 at 195x422).

## Fixed

| defect | before | after |
|---|---|---|
| Lantern Stash slot, 195x422 | 26x48 (30x193 with items) | >= 48 px wide (auto-fill `minmax(48px,1fr)`, wraps to 2 columns), height >= 56, text 12.5 px |
| Lantern at 160x284 | 17x48, 17 px sideways scroll | >= 48 wide, no sideways scroll |
| Dungeon mean text at hudScale 1.5, 390x844 | x1.20 | x1.42 (16.3 -> 23.1 px) |
| same at 195x422 / 844x390 | x1.17 / x1.20 | >= x1.35 (asserted) |

Files: `game/games/mad-maze/lantern.css` (1 line), `game/games/mad-maze/mad-maze.css` (new `body.mm-hud-big` rules for `#realm-menu-btn`, `#mm-map-btn`,
`#realm-aim-btn`, `.realm-ab .ico`, `#realm-play-focus`; the 44 px buttons and their positions do not change: a 30 px glyph sits in the 44 px circle),
cache-bust `mad-maze.css?v=20261202c28a` in `game/games/mad-maze/index.html` (`game/index.html` does not load mad-maze.css; `realm-ui.css` / `main.js` tags are untouched
so `cyc26-modes` (c26[b-z]) still holds). `lantern.html` loads `lantern.css` without a tag (unchanged).

## Sweep results (every page, every size, whole page height, EXTRA_VPS=844x390,1280x720 added)

Two extra viewports were added to `EXTRA_VIEWPORTS` (opt-in, `EXTRA_VPS=844x390,1280x720`), so the sizes the task names can be swept; the default 9 viewports are unchanged.
Run over 17 pages x 11 viewports + preference passes: **0 distinct offenders**, so no allow-list entry was added or needed and nothing newly found on the other pages
(besides the Lantern slots). Time: first run (with edits landing during it, machine shared) 361 s; final run (final CSS, 3 pages in parallel, run-all-tiers and cyc28-ui running beside it, 4-core box shared with other agents): 337 s wall, 0 offenders, all checks PASS (load factor ~2.6). The 6-min wall is the 11-viewport run; the default 9 viewports are less.

## Tests

- New `game/tests/cyc28-ui.test.js` (registered in `test-tiers.json`, tier full): Lantern slots >= 44x44 and text >= 12 px at 195x422, 160x284, 320x568, 390x844, 844x390,
  1280x720 with a full and an empty stash, no sideways scroll; dungeon HUD mean text >= x1.35 at hudScale 1.5 at 390x844 / 195x422 / 844x390, hp/xp/level >= 17 px, glyph
  buttons scaled, HUD buttons still >= 44 px, no sideways overflow; the sweep source no longer has `top < 4000`. On the old CSS it FAILS 11 checks; on the new it passes.
- Edits to existing tests (same or higher strictness): `a11y-viewport-sweep.test.js` window (stricter: it sees more), `EXTRA_VIEWPORTS` filled (opt-in); `test-tiers.json` entry.
- Neighbours all pass (0 fails): lantern-page, -polish, -fun, -fresh-player, -intro-help, -unlocks, -backup-reminder, -backup-restore, beta-r3-lantern-blocked,
  beta-r4-b11-09-lantern-name, cyc25-u-touch, cyc27-fixc-ui, realm-menu, class-unlock-ui, realm-hud-8bit, cyc26-modes, cyc22-realm-build1-chooser; `run-all-tiers` passes.

## Left

- Not un-fixable anything: the allow-list stays empty.
- The shared nav compass icon (`.mm-nav-ico`, 22 px) and the clipped `.emo` fallback spans do not scale with the setting (shared chrome / invisible); the probe still reaches x1.42.
- Standing glyphs scale but the sweep's own `text-150` threshold stays x1.2 (not raised: other pages measure x1.2-1.3); the x1.35 margin is asserted in `cyc28-ui.test.js` for the dungeon page.
