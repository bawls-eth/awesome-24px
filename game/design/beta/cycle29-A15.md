# Cycle 29 / A15: live-database safety audit

Owner rule: the Firebase RTDB is LIVE with real players. No script or test may write, delete or chat there. I never contacted it: every run used a local server on port 9315, no live-class test was run, and the one traffic probe I ran used a preload that aborted every DB host and closed every socket.

## Found

1. **Real leak, 4 tests.** `boss-art`, `enemy-art`, `enemy-death-art` and `class-abilities-arena` fetch `/game/index.html` through `page.goto(...)` inside a one-line helper (`const c = await browser.newContext(); const p = ...`). `page.goto` loads the Town page for real, so the Firebase SDK and `watchOnlineCount` ran. None blocked the DB. The static scanner (`live-safety.test.js`) did not see it, because it only follows `goto(<Town URL>)` written out literally.
2. **Probe evidence.** I ran `town-links.test.js` (live class) with a preload guard that aborts and records DB traffic. One page load made 12 DB HTTP long-poll requests and 1 WebSocket attempt to `animalcrossing-15728-default-rtdb.firebaseio.com` (all aborted by the guard). That is the SDK's read-only presence peek on the join screen. It confirms that a Town page load reaches the DB, so every test that can load the Town must block it.
3. **About 120 non-live browser tests had no DB block at all.** Examples: the angler, jam, stalk, bugs, deepdelve, world, realm, dungeon, lantern, hub and gear sub-game pages. The sub-game pages carry no SDK, but they have back-links to the Town, and the Realm/Hub exit stubs are the only thing between them and the live DB. Seven tests stubbed the Town exit (`ctx.route('**/game/index.html*')`) with no `blockDb`. `beta-r4-realm-rotate` and `beta-r4-soak` aborted DB HTTP only, and never closed the WebSocket.
4. **Contexts opened through helpers or fallbacks were unblocked.** Examples: `ctx0 || newContext` and `reuse || newContext` in `hub-gift`, `hub-calm-goals` and `deepdelve-goals`, `openIn(await browser.newContext())` in `deepdelve-wyrm`, a request-only context in `town-isles-sign`, and the second context in `realm-menu`.
5. **Missing zero-attempt assertion.** `beta-g14-one-first-move` loads the real Town join card with the SDK stubbed and blockDb on, but never asserted `attempts() === 0`.
6. **Tool gap.** `game/design/beta/tools/cyc25-hurt-bot.js` aborted DB HTTP only. It never closed the WebSocket, and `route()` alone does not stop the SDK socket.
7. **Static scanner weakness.** `live-safety.test.js` uses a greedy comment stripper. A `/*` inside a glob or regex (`'**/*.js'`) erases real code up to the next `*/`. For example, in `isles-access.test.js` the stripper erased its own `blockDb(` call, so the scanner could not see that block. A site that disappears from the scan could hide an unblocked context. The new meta-test uses a conservative stripper. I did not change `live-safety.test.js`.

### Owner flags (not changed, decisions for the owner)

- **33 live-class tests really join the live Town** as `ADMIN*` bots. Each does presence-only writes: `players` push/remove, `playerCount` transaction, `onDisconnect`. This is allowed by AGENTS.md and enforced by `live-safety` rule 6 (ADMIN names only, no chat). It is still real writes to the live DB on every full run. The tests are: aquarium, birthdays, bugoff, cave, cave-craft, cave-daynight, cave-mining, cave-physics, cave-terrain, dailies, fishlog, home, integration, mailbox, phone-overlays, phone-panel, realm, realm-2v2, realm-boss, realm-bullet-bench, realm-duel, realm-patterns, realm-playthrough, realm-progress, realm-shop-death, realm-team, saves, seasonal, site-links, soak, town-links, weeds, workbench. Most could probably run under `offlineStub` plus `joinOffline`. Converting them is a coverage trade-off, so I left it to the owner.
- **`game/tools/activity-snapshot.js`** reads the live DB on purpose: `https.get` of `playerCount.json` and `?shallow=true` on chat, players, realmInvites and tournament. It reads counts only and writes nothing. It is now pinned to GET-only by the new meta-test. It contacts the live host whenever someone runs it.
- **The DB rules.** `game/firebase-config.js` says to start in "Test mode" ("friends can read/write"). I could not check the deployed rules (no DB contact). If the live rules are still open, any client with the public web config can write. A rules draft exists in the repo. Please confirm the rules are applied.
- **`game/net.js` write API.** It can write chat, blocks, guestbook, walkie, scavenger, tournament and realm invites. I audited its callers and did not edit it.

## Product audit (all pass, now pinned by the meta-test)

- Only `game/index.html` loads the Firebase SDK and `firebase-config.js`. No sub-game page, the Hub or the site root does.
- Only `game/net.js` and `game/main.js` reference the `firebase` global.
- No product file uses `new WebSocket`, `sendBeacon`, XHR or `EventSource`. Every product `fetch()` is a relative same-origin URL.
- Only `main.js` calls the `net.*` write API. All feature modules (dust faucet, multi-select and quick salvage, hero levels, per-hero gear, the shared and realm modules) never touch `net`, chat, walkie, guestbook, scavenger or tournament. `main.js` has exactly one `sendChat`, one `sendWalkie` and one `leaveGuestbookNote` call site.
- The co-op local party and duel mocks (`game/realm-team.js`) use no firebase, socket or fetch. It is a link object. The Firebase link exists only as `Net.realmOpenLink` in `net.js`, which the Town calls.
- Secrets: no private key, token, service account, `.env`, `.pem` or credentials file is tracked. The only Google key is the public web config in `firebase-config.js`.

## Fixed

- **Realm and world exit-stub tests.** `blockDb` added to `beta-r4-realm-rotate`, `beta-r4-soak`, `realm-menu` (both contexts), `world-nexus`, `world-nexus-walk`, `world-page` and `qa-fixes`.
- **Sub-game page tests with Town back-links.** `blockDb` added to `bugs-page`, `deepdelve-page`, `jam-page` (both contexts) and `stalk-page`.
- **`beta-g14-one-first-move`.** A blockDb record is kept per context, and a literal `attempts() === 0` assertion for all of them was added.
- **Town-fetching helpers.** `boss-art`, `enemy-art`, `enemy-death-art` and `class-abilities-arena`: `await blockDb(c)` after context creation.
- **Factory and fallback contexts.** `deepdelve-goals` (`if (!ctx0) blockDb`), `hub-gift` and `hub-calm-goals` (`if (!reuse) blockDb`), `deepdelve-wyrm` (the `open()` helper), `town-isles-sign` (offlineStub on its request-only context).
- **Mechanical codemod, about 110 more tests.** `await blockDb(<ctx>)` was inserted right after every `browser.newContext` / `browser.newPage` site in non-live browser tests that had no block at all. The import was added where missing. Files that already blocked were not touched.
- **`cyc25-hurt-bot.js`.** Added `ctx.routeWebSocket(DB hosts, close)`.
- **New meta-test** `game/tests/db-safety-audit.test.js`, registered in `test-tiers.json` as node, smoke. It checks the rules below. The first three were not covered before:
  1. Every non-live Playwright test blocks the DB at every context creation site. This covers assigned contexts, `x || await newContext`, inline `openIn(await newContext())` and factories whose call sites must block.
  2. Every non-live test that really loads the Town and does not stub it asserts literal zero attempts. `town-offline` is the single named exemption, and its own host block is pinned.
  3. Every tool or bot script that opens a browser blocks the DB, itself or through a lib. `activity-snapshot.js` is the only live talker and is pinned to `https.get`, shallow counts only, no write verb. No tool requires `net.js`, `firebase-config` or `TownNet`.
  4. Product rules (SDK page, firebase global, sockets, fetch origin, net write callers, feature modules, `realm-team.js`) and secret patterns.
  Seven self-tests check the detector itself.

## Tests (real results)

- `node game/tests/db-safety-audit.test.js`: ALL PASSED (the self-tests included).
- Against the HEAD copy of `game/tests` (git archive): 3 FAILED, as designed. Rule 1 listed about 120 tests, rule 2 listed `beta-g14-one-first-move`, and rule 3a listed `cyc25-hurt-bot.js`.
- `node game/tests/live-safety.test.js`: ALL PASSED.
- `node game/tests/run-all-tiers.test.js`: ALL PASSED.
- `node --check` on all modified files: OK.
- Browser re-runs of the modified tests: see the last section of this file.

## Test edits and why

All edits only add a DB block or an assertion. No assertion was weakened or removed. The only non-additive edit is `deepdelve-wyrm`'s `open()` helper, which now creates the context, blocks it, then calls `openIn`. `hub-calm-goals` and `hub-gift` gate their block on `!reuse`, so a reused context is not blocked twice. A second `blockDb` registered after a test's own counting route would pre-empt it, which is why files that already blocked were left alone.

## Not fixed

- The 33 live-class tests still join the live Town as ADMIN bots (owner policy, see above).
- `game/net.js` and `game/firebase-config.js` were not touched, as ordered.
- The full browser suite was not run: 20 agents share 4 cores, and the `/tmp/bt.sh` slots were saturated (two of my earlier probe runs timed out in the queue).
- I did not run the preload traffic probe over all 270 non-live tests for the same reason. The static rule covers every creation site, and the one probed leak (`town-links`) is a live-class test.

## Appendix: every test that opens a page

Columns: test, class, block mechanism, zero-attempt assertion (yes / partial / no). `blockDb` and `offlineStub` mean the helper from `game/tests/helpers.js` (HTTP route plus `routeWebSocket` close). "no" means the page is a sub-game page that never loads the SDK, so the block is defense in depth.

| test | class | block | asserts 0 |
|---|---|---|---|
| a11y-viewport-sweep | browser | offlineStub + blockDb | yes |
| ability-icons | browser | blockDb | no |
| angler-aquarium | browser | blockDb | no |
| angler-boss | browser | blockDb | no |
| angler-bugbash | browser | blockDb | no |
| angler-conditions | browser | blockDb | yes |
| angler-depth2 | browser | blockDb | yes |
| angler-economy | browser | blockDb | no |
| angler-fun | browser | blockDb | yes |
| angler-page | browser | blockDb | no |
| angler-polish | browser | blockDb | no |
| angler-tournament-midnight | browser | blockDb | no |
| angler-tournament | browser | blockDb | no |
| aquarium | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| archipelago-home-travel | browser | blockDb | yes |
| archipelago-page | browser | blockDb | yes |
| archipelago-perf | browser | blockDb | yes |
| archipelago-travel | browser | blockDb | yes |
| arena-p2-hotpath | browser | blockDb | partial |
| arena-world-hooks | browser | blockDb | yes |
| art-integration | browser | blockDb | no |
| art-six-heroes | browser | blockDb | no |
| backpack-compare | browser | blockDb | no |
| beta-g01-gift | browser | offlineStub | yes |
| beta-g02-combine | browser | own route+ws | no |
| beta-g03-sell-guard | browser | blockDb | no |
| beta-g04-full-pack | browser | blockDb | no |
| beta-g05-rekindle | browser | blockDb | partial |
| beta-g06-quest-zones | browser | blockDb | no |
| beta-g07-altar-zone | browser | blockDb | no |
| beta-g08-provoke | browser | blockDb | no |
| beta-g09-survivor-cache | browser | blockDb | no |
| beta-g10-placed-blocks | browser | blockDb | no |
| beta-g11-stalk-clock | browser | blockDb | no |
| beta-g12-esc-close | browser | offlineStub + blockDb | yes |
| beta-g13-beach-first | browser | offlineStub | yes |
| beta-g14-one-first-move | browser | blockDb | yes |
| beta-g15-tutorial-first-minute | browser | blockDb | no |
| beta-g16-reel-lost | browser | blockDb | no |
| beta-g17-result-guard | browser | blockDb | no |
| beta-g18-small-logic | browser | blockDb | no |
| beta-g20-isles-stable | browser | blockDb | partial |
| beta-g22-tame-safe | browser | blockDb | no |
| beta-g23-trial-enter | browser | blockDb | no |
| beta-g24-dungeon-doors | browser | blockDb | no |
| beta-g25-floor-gate | browser | blockDb | no |
| beta-g26-isles-economy | browser | blockDb | no |
| beta-g27-trial-polish | browser | blockDb | no |
| beta-r3-blacksmith-godgate | browser | blockDb | no |
| beta-r3-boss-bar-fall | browser | blockDb | yes |
| beta-r3-lantern-blocked | browser | blockDb | no |
| beta-r4-arcane-soon | browser | blockDb | yes |
| beta-r4-b02-08-stats-delta | browser | blockDb | partial |
| beta-r4-b08-10-home-footer | browser | blockDb | yes |
| beta-r4-b08-passive-2min | browser | blockDb | partial |
| beta-r4-b08-shore-survival | browser | blockDb | no |
| beta-r4-b08-touch-words | browser | offlineStub | yes |
| beta-r4-b09-12-pop-hud-fit | browser | blockDb | no |
| beta-r4-b10-15-tour-card | browser | blockDb | no |
| beta-r4-b11-09-lantern-name | browser | blockDb | no |
| beta-r4-b11-12-creative-goals | browser | blockDb | no |
| beta-r4-d4-a11y | browser | offlineStub | no |
| beta-r4-d4-arcade | browser | offlineStub | no |
| beta-r4-d4-mobile | browser | offlineStub | yes |
| beta-r4-d4-town | browser | offlineStub | yes |
| beta-r4-deepdelve-prewarm | browser | blockDb | no |
| beta-r4-deepdelve-touch-lock | browser | blockDb | no |
| beta-r4-doors | browser | offlineStub | yes |
| beta-r4-dungeon-pad | browser | blockDb | no |
| beta-r4-o04-town-hub-backup | browser | offlineStub | yes |
| beta-r4-realm-density | browser | blockDb | yes |
| beta-r4-realm-rotate | browser | blockDb | no |
| beta-r4-replay-backup-cross | browser | blockDb | yes |
| beta-r4-replay-doors | browser | offlineStub | yes |
| beta-r4-replay-realm | browser | blockDb | yes |
| beta-r4-replay-saves | browser | blockDb | yes |
| beta-r4-replay-town | browser | offlineStub | yes |
| beta-r4-soak | browser | blockDb | no |
| beta-r4-weed-reach | browser | offlineStub | yes |
| beta-retest-b02 | browser | blockDb | yes |
| beta-retest-b08 | browser | blockDb | yes |
| beta-retest-b14 | browser | offlineStub | yes |
| beta-retest-b15 | browser | blockDb | yes |
| beta-s01-town-restore | browser | offlineStub | yes |
| beta-s02-town-two-tabs | browser | offlineStub | yes |
| beta-s04-coop-save | browser | blockDb | yes |
| beta-s05-deepdelve-storage | browser | blockDb | no |
| beta-s06-art-cache | browser | blockDb | no |
| beta-s07-town-cull | browser | offlineStub | yes |
| beta-s08-town-three-lazy | browser | offlineStub | yes |
| beta-s10-storage-throws | browser | offlineStub | yes |
| beta-s11-deepdelve-rotate | browser | blockDb | no |
| beta-w01-hero-popin | browser | blockDb | no |
| beta-w02-boss-popin | browser | blockDb | no |
| beta-w03-terrain | browser | blockDb | no |
| beta-w04-nexus | browser | blockDb | no |
| beta-w05-realm-hud | browser | blockDb | no |
| beta-w05r3-hud-narrow | browser | blockDb | no |
| beta-w06-town-board | browser | offlineStub | yes |
| beta-w07-town-hud | browser | offlineStub | yes |
| beta-w08-angler-layout | browser | blockDb | no |
| beta-w09-arcade-layout | browser | blockDb | no |
| beta-w10-echo-labels | browser | blockDb | no |
| beta-w11-bug-clarity | browser | blockDb | no |
| beta-w12-isles-hero | browser | blockDb | no |
| beta-w13-joystick | browser | blockDb | no |
| beta-w14-loot-bags | browser | blockDb | no |
| beta-w15-stalk-compass | browser | blockDb | no |
| beta-w16-dungeon-hud | browser | blockDb | no |
| beta-w18-isles-howto | browser | blockDb | no |
| birthdays | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| bolt-art | browser | blockDb | no |
| boss-art | browser | blockDb | no |
| bugoff | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| bugs-bb | browser | blockDb | no |
| bugs-depth | browser | blockDb | yes |
| bugs-fun | browser | blockDb | yes |
| bugs-page | browser | blockDb | no |
| bugs-polish | browser | blockDb | no |
| bugs-variety | browser | blockDb | yes |
| cave-craft | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| cave-daynight | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| cave-frame-alloc | browser | offlineStub | yes |
| cave-mining | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| cave-physics | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| cave-terrain | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| cave | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| class-abilities-arena | browser | blockDb | no |
| class-fire | browser | blockDb | no |
| class-stats-arena | browser | blockDb | no |
| class-status-arena | browser | blockDb | no |
| class-unlock-ui | browser | blockDb | no |
| class-unlocks-arena | browser | blockDb | no |
| class-weapon-engine | browser | blockDb | no |
| class-weapon-playtest | browser | blockDb | no |
| class-weapon-wire | browser | blockDb | no |
| cyc0-art-black-sand | browser | blockDb | partial |
| cyc0-art-creature-finish | browser | blockDb | yes |
| cyc0-art-hub-icons | browser | blockDb | yes |
| cyc0-art-isle-detail | browser | blockDb | partial |
| cyc0-isles-leash | browser | blockDb | yes |
| cyc0-town-interact-shadow | browser | offlineStub | yes |
| cyc1-art-isles-hitflash | browser | blockDb | partial |
| cyc1-art-realm-fields | browser | blockDb | partial |
| cyc1-art-town-buildings | browser | offlineStub | yes |
| cyc1-danger-meter | browser | blockDb | yes |
| cyc1-isles-wall-slide | browser | blockDb | yes |
| cyc1-ui-arena-cards | browser | blockDb | no |
| cyc1-ui-realm-hud | browser | blockDb | no |
| cyc1-ui-town-hud | browser | offlineStub | yes |
| cyc10-art-town-insects-museum | browser | offlineStub | yes |
| cyc10-design-midlands-rest | browser | blockDb | partial |
| cyc10-lead-arena-shape-rare | browser | blockDb | yes |
| cyc10-lead-town-cull-sprites | browser | offlineStub | yes |
| cyc10-lead-town-shop-reliability | browser | offlineStub | yes |
| cyc10-s-first-end | browser | blockDb | yes |
| cyc10-s-jit-hint | browser | blockDb | yes |
| cyc10-ui | browser | blockDb | yes |
| cyc11-art-realm-fonts | browser | blockDb | partial |
| cyc11-art-town-fauna | browser | offlineStub | yes |
| cyc11-d-first-end | browser | blockDb | yes |
| cyc11-lead-town-stars | browser | offlineStub | yes |
| cyc11-s-move-float | browser | offlineStub + blockDb | yes |
| cyc11-ui | browser | offlineStub + blockDb | yes |
| cyc12-art-town-wetland | browser | offlineStub | yes |
| cyc12-design-town-shops | browser | offlineStub | yes |
| cyc12-lead-museum-panel | browser | offlineStub | yes |
| cyc12-lead-realm-listeners | browser | blockDb | yes |
| cyc12-lead-town-still-statues | browser | offlineStub | yes |
| cyc12-s-shop-pin | browser | blockDb | yes |
| cyc12-s-welcome-back | browser | offlineStub | yes |
| cyc12-ui | browser | offlineStub + blockDb | yes |
| cyc13-art-heart-fauna | browser | offlineStub | yes |
| cyc13-design-refused-saves | browser | offlineStub | yes |
| cyc13-lead-best-stats | browser | offlineStub | yes |
| cyc13-lead-realm-160 | browser | blockDb | yes |
| cyc13-lead-town-compass-z | browser | offlineStub | yes |
| cyc13-lead-town-cull-far | browser | offlineStub | yes |
| cyc13-s-animal-hello | browser | offlineStub | yes |
| cyc13-ui | browser | offlineStub + blockDb | yes |
| cyc14-art-forest-insects | browser | offlineStub | yes |
| cyc14-design-polyroll-stake | browser | offlineStub | yes |
| cyc14-design-refused-claims | browser | offlineStub | yes |
| cyc14-lead-animal-hello-hold | browser | offlineStub | yes |
| cyc14-lead-small-screens | browser | offlineStub + blockDb | yes |
| cyc14-lead-town-cull-rooted | browser | offlineStub | yes |
| cyc14-s-systems | browser | offlineStub + blockDb | yes |
| cyc14-ui | browser | offlineStub + blockDb | yes |
| cyc15-art-forest-floor | browser | offlineStub | yes |
| cyc15-design-coach-keys | browser | blockDb | yes |
| cyc15-lead-refused-payonce | browser | offlineStub | yes |
| cyc15-s-systems | browser | blockDb | yes |
| cyc15-ui | browser | offlineStub + blockDb | yes |
| cyc16-art-tarantula | browser | offlineStub | yes |
| cyc16-art-town-realm-item-art | browser | offlineStub | yes |
| cyc16-lead-town-cull-bugs | browser | offlineStub | yes |
| cyc16-s-claim-merge-tabs | browser | offlineStub | yes |
| cyc16-ui-coach-card | browser | blockDb | no |
| cyc16-ui-isles-toast | browser | blockDb | yes |
| cyc17-realm-gear-stack | browser | blockDb | yes |
| cyc19-realm-forge-stack | browser | blockDb | yes |
| cyc2-art-isles-field | browser | blockDb | partial |
| cyc2-art-town-label-icons | browser | offlineStub | yes |
| cyc2-dd-path-replay | browser | blockDb | yes |
| cyc2-isles-wander-slide | browser | blockDb | yes |
| cyc2-notebook | browser | blockDb | yes |
| cyc2-shore-fade | browser | blockDb | yes |
| cyc2-ui-copy | browser | blockDb | yes |
| cyc2-ui-town-narrow | browser | offlineStub | yes |
| cyc20-ui-forge-cap | browser | blockDb | yes |
| cyc20-ui-forge-fit | browser | blockDb | yes |
| cyc21-realm-dash-build | browser | blockDb | yes |
| cyc21-realm-fx-stale-tab | browser | blockDb | yes |
| cyc22-realm-build1-chooser | browser | blockDb | yes |
| cyc23-lead-town-cull-rest | browser | offlineStub | yes |
| cyc24-realm-combine-epic | browser | blockDb | yes |
| cyc24-realm-forge-levels | browser | blockDb | yes |
| cyc24-realm-lv-stale-tab | browser | blockDb | yes |
| cyc25-art-town-fauna-g | browser | offlineStub | yes |
| cyc25-coach-gear | browser | blockDb | yes |
| cyc25-hitbox | browser | blockDb | yes |
| cyc25-icons-pixels | browser | blockDb | yes |
| cyc25-realm-forge-ui | browser | blockDb | yes |
| cyc25-realm-gear | browser | blockDb | yes |
| cyc25-realm-power-scale | browser | blockDb | yes |
| cyc25-u-touch | browser | blockDb | yes |
| cyc26-fix2-realm | browser | blockDb | yes |
| cyc26-hero-level | browser | blockDb | yes |
| cyc26-modes | browser | offlineStub + blockDb | yes |
| cyc26-realm-bag | browser | blockDb | yes |
| cyc26-town-keep-eq | browser | offlineStub | yes |
| cyc27-blast-realm | browser | blockDb | yes |
| cyc27-dust | browser | blockDb | no |
| cyc27-fixa-gear | browser | blockDb | yes |
| cyc27-fixc-hero-gear | browser | blockDb | yes |
| cyc27-fixc-ui | browser | blockDb | yes |
| cyc27-hitbox-coverage | browser | blockDb | no |
| cyc27-multi-salvage | browser | blockDb | no |
| cyc27-quick-salvage | browser | blockDb | no |
| cyc28-art-frost-dragon | browser | blockDb | no |
| cyc28-ui | browser | blockDb | yes |
| cyc3-art-death-dissolve | browser | blockDb | no |
| cyc3-art-isles-dissolve | browser | blockDb | partial |
| cyc3-art-nexus-life | browser | blockDb | no |
| cyc3-art-realm-icorner | browser | blockDb | no |
| cyc3-art-town-label-icons | browser | offlineStub | yes |
| cyc3-bond-hearts | browser | blockDb | yes |
| cyc3-errands-wired | browser | offlineStub | yes |
| cyc3-first-kill-zk | browser | blockDb | yes |
| cyc3-gameday-streak | browser | blockDb | no |
| cyc3-hit-pause | browser | blockDb | yes |
| cyc3-isles-day-roll | browser | blockDb | no |
| cyc3-notebook-blocked | browser | blockDb | yes |
| cyc3-realm-frame-alloc | browser | blockDb | yes |
| cyc3-ui-landscape-audit | browser | offlineStub + blockDb | yes |
| cyc3-ui-notebook | browser | blockDb | yes |
| cyc3-ui-town-first-visit | browser | offlineStub | yes |
| cyc3-ui-town-labels | browser | offlineStub | yes |
| cyc4-art-isles-biome-ground | browser | blockDb | partial |
| cyc4-art-town-finish2 | browser | offlineStub | yes |
| cyc4-assist-realm | browser | blockDb | yes |
| cyc4-daily-bonus | browser | offlineStub | yes |
| cyc4-forge-hint | browser | blockDb | yes |
| cyc4-town-cull-alloc | browser | offlineStub | yes |
| cyc4-ui-assist-settings | browser | blockDb | yes |
| cyc4-ui-notebook-focus | browser | blockDb | yes |
| cyc4-ui-realm-195 | browser | blockDb | yes |
| cyc4-ui-town-zoom-goal | browser | offlineStub | yes |
| cyc4-ui-turnip-contrast | browser | offlineStub | yes |
| cyc4-zk-stale-tab | browser | blockDb | yes |
| cyc5-art-dungeon-ceiling | browser | blockDb | yes |
| cyc5-art-hero-pick-firstpaint | browser | blockDb | partial |
| cyc5-d-stalk-paid-line | browser | blockDb | no |
| cyc5-deepdelve-surface | browser | blockDb | no |
| cyc5-hit-pause-play | browser | blockDb | partial |
| cyc5-lead-angler-midnight | browser | blockDb | yes |
| cyc5-lead-back | browser | offlineStub | yes |
| cyc5-lead-backup-key | browser | offlineStub | yes |
| cyc5-lead-notices | browser | blockDb | yes |
| cyc5-trial-layers-live | browser | blockDb | yes |
| cyc5-ui-195-jam-deepdelve | browser | blockDb | yes |
| cyc5-ui-isles-compact | browser | blockDb | no |
| cyc5-ui-nexus-board-phone | browser | blockDb | no |
| cyc5-ui-town-map | browser | offlineStub | yes |
| cyc6-art-isles-ice-hole | browser | blockDb | yes |
| cyc6-art-realm-hit-cue | browser | blockDb | no |
| cyc6-dungeon-first-clear | browser | blockDb | yes |
| cyc6-lead-back | browser | offlineStub | yes |
| cyc6-lead-nav-scan | browser | blockDb | yes |
| cyc6-lead-passive-landscape | browser | blockDb | partial |
| cyc6-shop | browser | blockDb | yes |
| cyc6-ui-195-results | browser | blockDb | no |
| cyc6-ui-isles-arrival | browser | blockDb | no |
| cyc6-ui-town-ac | browser | offlineStub | yes |
| cyc7-art-icicle-bat | browser | blockDb | partial |
| cyc7-art-isles-tundra-road | browser | blockDb | yes |
| cyc7-art-realm-aimed-hue | browser | blockDb | no |
| cyc7-idle-rest | browser | blockDb | yes |
| cyc7-lead-aim-over-hud | browser | blockDb | yes |
| cyc7-lead-felled-by | browser | blockDb | yes |
| cyc7-lead-hash-alloc | browser | blockDb | yes |
| cyc7-s-town-bounties | browser | offlineStub | yes |
| cyc7-ui-hud | browser | offlineStub + blockDb | yes |
| cyc8-art-glacier-shellback | browser | blockDb | partial |
| cyc8-art-town-path | browser | offlineStub | yes |
| cyc8-design-inland-passive | browser | blockDb | partial |
| cyc8-lead-pool-shapes | browser | blockDb | yes |
| cyc8-s-rest-chip | browser | blockDb | yes |
| cyc8-s-town-days | browser | offlineStub | yes |
| cyc8-ui | browser | offlineStub + blockDb | yes |
| cyc9-art-town-fauna-strips | browser | offlineStub | yes |
| cyc9-design-shop-flow | browser | offlineStub + blockDb | yes |
| cyc9-design-town-bounty-deviations | browser | offlineStub | yes |
| cyc9-lead-pool-shapes | browser | offlineStub + blockDb | yes |
| cyc9-lead-pop-fmt | browser | blockDb | yes |
| cyc9-lead-town-cull-pin | browser | offlineStub | yes |
| cyc9-shop-reliability | browser | blockDb | yes |
| cyc9-ui | browser | offlineStub + blockDb | yes |
| dailies | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| daily-seed | browser | blockDb | no |
| dash-bugbash | browser | blockDb | no |
| dash-page | browser | blockDb | yes |
| db-safety-audit | node | offlineStub + blockDb | no |
| deepdelve-bugbash | browser | blockDb | no |
| deepdelve-crafting | browser | blockDb | no |
| deepdelve-daynight | browser | blockDb | no |
| deepdelve-depth2 | browser | blockDb | yes |
| deepdelve-dive | browser | blockDb | yes |
| deepdelve-fps | browser | blockDb | no |
| deepdelve-frame-alloc | browser | blockDb | no |
| deepdelve-ghost | browser | blockDb | yes |
| deepdelve-goals | browser | blockDb | no |
| deepdelve-mobs | browser | blockDb | no |
| deepdelve-page | browser | blockDb | no |
| deepdelve-perf | browser | blockDb | no |
| deepdelve-polish | browser | blockDb | no |
| deepdelve-spawn | browser | blockDb | no |
| deepdelve-wyrm | browser | blockDb | no |
| difficulty-curve | browser | blockDb | no |
| difficulty-waves | browser | blockDb | no |
| drop-recap | browser | blockDb | no |
| dungeon-biome-bosses | browser | blockDb | no |
| dungeon-biomes | browser | blockDb | no |
| dungeon-lair | browser | blockDb | no |
| dungeon-mutators | browser | blockDb | partial |
| dungeon-narrow | browser | blockDb | no |
| dungeon-pickups | browser | blockDb | no |
| dungeon-polish | browser | blockDb | no |
| dungeon-tiles | browser | blockDb | no |
| echo-bugbash | browser | blockDb | yes |
| echo-page | browser | blockDb | yes |
| enemy-art | browser | blockDb | no |
| enemy-death-art | browser | blockDb | no |
| feedback-box | browser | blockDb | yes |
| first-ten-minutes | browser | blockDb | partial |
| fishlog | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| focus-arena | browser | blockDb | no |
| ftue-ft2 | browser | blockDb | partial |
| fx-art | browser | blockDb | no |
| gear-boss-splash | browser | blockDb | no |
| gear-default-on | browser | offlineStub + blockDb | yes |
| gear-dungeon-drops | browser | blockDb | no |
| gear-dust-txn | browser | blockDb | yes |
| gear-forge-ui | browser | blockDb | yes |
| gear-hero-stats | browser | blockDb | no |
| gear-save-fixes-2 | browser | blockDb | yes |
| gear-save-fixes | browser | offlineStub + blockDb | yes |
| gear-save-tolerance | browser | blockDb | no |
| gear-sets-wired | browser | blockDb | yes |
| gear-signature-drops | browser | blockDb | no |
| gear-soulbound | browser | blockDb | yes |
| gear-splash-player | browser | blockDb | partial |
| gear-stats-dropdown | browser | blockDb | yes |
| gear-stats-pipeline | browser | blockDb | no |
| gear-world-drops | browser | blockDb | no |
| helpers-blockdb | browser | blockDb | partial |
| hero-all-classes | browser | blockDb | no |
| hero-pick | browser | blockDb | no |
| home | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| hub-calm-goals | browser | blockDb | no |
| hub-collections | browser | blockDb | yes |
| hub-gift | browser | blockDb | no |
| hub-home | browser | blockDb | yes |
| hub-medals | browser | blockDb | no |
| hub-page | browser | blockDb | no |
| hub-progress | browser | blockDb | yes |
| integration | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| isle-art-bake | browser | blockDb | yes |
| isle-creature-art | browser | blockDb | yes |
| isle-meadow-art | browser | blockDb | yes |
| isle-reachability | browser | blockDb | yes |
| isle-reef-art | browser | blockDb | yes |
| isles-access | browser | blockDb | yes |
| isles-biomes | browser | blockDb | yes |
| isles-boss-depth | browser | blockDb | yes |
| isles-boss-hitbox | browser | blockDb | yes |
| isles-boss | browser | blockDb | yes |
| isles-bugbash | browser | blockDb | yes |
| isles-craft | browser | blockDb | yes |
| isles-env | browser | blockDb | yes |
| isles-first-ten | browser | blockDb | partial |
| isles-frame-some | browser | blockDb | no |
| isles-ftue-fixes | browser | blockDb | yes |
| isles-homestead | browser | blockDb | yes |
| isles-mount-ability | browser | blockDb | yes |
| isles-taming | browser | blockDb | yes |
| isles-tundra-mars | browser | blockDb | yes |
| item-icons | browser | blockDb | no |
| jam-bugbash | browser | blockDb | no |
| jam-concert | browser | blockDb | no |
| jam-first-visit | browser | blockDb | no |
| jam-fun | browser | blockDb | yes |
| jam-menu-first-tap | browser | blockDb | yes |
| jam-page | browser | blockDb | no |
| jam-practice | browser | blockDb | no |
| jam-relax | browser | blockDb | yes |
| jam-results | browser | blockDb | no |
| lantern-backup-reminder | browser | blockDb | no |
| lantern-backup-restore | browser | blockDb | yes |
| lantern-fresh-player | browser | blockDb | yes |
| lantern-fun | browser | blockDb | yes |
| lantern-intro-help | browser | blockDb | no |
| lantern-page | browser | blockDb | partial |
| lantern-polish | browser | blockDb | partial |
| lantern-unlocks | browser | blockDb | partial |
| loot-bag-icons | browser | blockDb | no |
| mad-maze-dungeon-variety | browser | blockDb | no |
| mad-maze-dungeon | browser | blockDb | no |
| mad-maze-shell | browser | blockDb | no |
| mailbox | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| minigame-lowgfx | browser | blockDb | yes |
| minigame-quality-gate | browser | blockDb | yes |
| nav-consistency | browser | blockDb | yes |
| nav-hub-isles | browser | blockDb | yes |
| nav-realm | browser | blockDb | yes |
| nav-settings | browser | blockDb | yes |
| nav-sheet | browser | blockDb | yes |
| nav-town-p2 | browser | offlineStub | yes |
| nav-town | browser | offlineStub | yes |
| net-hostile-presence | browser | offlineStub | yes |
| nexus-vendor | browser | blockDb | partial |
| party-bc | browser | blockDb | no |
| phone-overlays | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| phone-panel | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| pixelize-page | browser | blockDb | yes |
| pop-page | browser | blockDb | yes |
| qa-fixes | browser | blockDb | no |
| r4-d2-art | browser | blockDb | partial |
| r4-d2-isles | browser | blockDb | no |
| r4-d2-statue | browser | offlineStub | yes |
| realm-2v2 | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-access2 | browser | blockDb | partial |
| realm-aoe-hitbox | browser | blockDb | yes |
| realm-audio | browser | blockDb | no |
| realm-backpack-8bit | browser | blockDb | no |
| realm-boss | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-bugbash | browser | blockDb | partial |
| realm-bullet-bench | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-chase-ui | browser | blockDb | yes |
| realm-core | browser | blockDb | no |
| realm-cues-access | browser | blockDb | yes |
| realm-destroy-listeners | browser | blockDb | yes |
| realm-duel | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-frame-lookups | browser | blockDb | yes |
| realm-hud-8bit | browser | blockDb | no |
| realm-lowgfx | browser | blockDb | no |
| realm-menu | browser | blockDb | no |
| realm-patterns | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-phone-layout | browser | blockDb | no |
| realm-playthrough | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | partial |
| realm-polish | browser | blockDb | no |
| realm-polish3 | browser | blockDb | partial |
| realm-progress | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-settings | browser | blockDb | no |
| realm-shard-tick-hud | browser | blockDb | yes |
| realm-shop-death | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-team | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| realm-tutorial | browser | blockDb | no |
| realm-universal-controls | browser | blockDb | no |
| realm-wire | browser | blockDb | no |
| realm | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| run-all-tiers | node | offlineStub | yes |
| save-compat-pages | browser | offlineStub | yes |
| save-race-tabs | browser | blockDb | yes |
| saves | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| seasonal | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| shared-bugbash-browser | browser | blockDb | no |
| shared-mm-settings | browser | blockDb | yes |
| shared-rng-store | browser | blockDb | no |
| shot-readability | browser | blockDb | no |
| side-access | browser | blockDb | no |
| site-links | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | partial |
| smoke-journey | browser | offlineStub | yes |
| soak | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| stack-page | browser | blockDb | yes |
| stalk-bugbash | browser | blockDb | yes |
| stalk-closed | browser | blockDb | no |
| stalk-goals | browser | blockDb | no |
| stalk-moods | browser | blockDb | yes |
| stalk-neighbours | browser | blockDb | no |
| stalk-notes | browser | blockDb | yes |
| stalk-page | browser | blockDb | no |
| stalk-practice | browser | blockDb | yes |
| telegraph-arena | browser | blockDb | no |
| town-8bit-menu | browser | offlineStub | yes |
| town-bugbash | browser | offlineStub | yes |
| town-concert-once | browser | offlineStub | yes |
| town-cooldown-clock | browser | offlineStub | yes |
| town-first-ten | browser | blockDb | yes |
| town-front-door | browser | offlineStub | yes |
| town-heroes | browser | offlineStub | yes |
| town-hint-lookups | browser | offlineStub | yes |
| town-hour-windows | browser | offlineStub | yes |
| town-isles-sign | browser | offlineStub | yes |
| town-links | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | partial |
| town-offline | browser | own route+ws | partial |
| town-perf | browser | offlineStub | yes |
| town-polish | browser | offlineStub | yes |
| town-postcards | browser | offlineStub | yes |
| town-streak-clock | browser | offlineStub | yes |
| weeds | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| workbench | live | LIVE (ADMIN bot, presence only, owner-sanctioned) | no |
| world-art | browser | blockDb | no |
| world-boss-rush | browser | blockDb | partial |
| world-bosses-extra | browser | blockDb | no |
| world-bosskey | browser | blockDb | yes |
| world-camera | browser | blockDb | no |
| world-easy-start | browser | blockDb | no |
| world-events | browser | blockDb | no |
| world-firebudget | browser | blockDb | no |
| world-fog | browser | blockDb | no |
| world-gradient | browser | blockDb | no |
| world-nexus-walk | browser | blockDb | partial |
| world-nexus | browser | blockDb | partial |
| world-page | browser | blockDb | no |
| world-party | browser | blockDb | yes |
| world-perf | browser | blockDb | yes |
| world-phone-hud | browser | blockDb | no |
| world-pickups | browser | blockDb | no |
| world-props-b26 | browser | blockDb | no |
| world-props-godlands | browser | blockDb | no |
| world-rewards | browser | blockDb | yes |
| world-roster | browser | blockDb | no |
| world-safereturn | browser | blockDb | no |
| world-sites | browser | blockDb | no |
| world-stash | browser | blockDb | no |
| world-status | browser | blockDb | no |
| world-team | browser | blockDb | yes |
| world-ttk | browser | blockDb | no |
| world-wording | browser | blockDb | no |

## Browser re-runs

Not completed. I queued 28 of the modified tests through `/tmp/bt.sh` on port 9315. With a load average near 18 on the shared 4 cores, no run finished before the time box, so I stopped the queue. The edits are single `await blockDb(ctx)` lines plus imports, checked with `node --check` and the static meta-tests. Please run the full suite on a quiet box before merging.
