# Cycle 29 A12: Hearthvale Isles test and fix

Area: the isles page (game/games/isles/), 195x422, 390x844, 844x390, 1280x720, touch and keyboard, offline (blockDb).

## Found
1. 195x422 (200% zoom): a sea-chart row for a locked island ("Coral Reef needs a raft" + "Craft it") put the label in a 34 px column (one word per line: "Cor / Reef / need / a raf"), 34x95 and 34x113 px. Real layout defect.
2. 195x422: the four Pack tabs (Party, Craft, Log, Help) were 31x44 px (below the 44 px target).
3. 195x422: the shared nav compass button (z 9000) sat on top of every panel's title and close area ("Sea chart" read "A CHART").
4. isles-access networkidle stall: reproduced, root cause below. Not a game defect.

Checked and clean (no defect): 288 corrupt-save loads (8 storage keys x 12 hostile payloads x 3 isles: archipelago, tames, nodes, medals, notebook, profile, access), 0 page errors; 14 random-walk runs (7 isles x 2 seeds, 800 steps each on touch phone): no stuck hero, `verify()` ok on all; first-visit and returning-player layout at all four sizes (no target under 44 px except item 2, no text under 12 px, nothing off screen); archipelago-perf (24 creatures, 4x CPU throttle: frame work median 1.1 ms, p95 6.6 ms).

## Fixed
- isles.css, one appended block "cycle29 A12" under `@media (max-width: 260px)`: Pack tabs become a 2x2 grid (min 44 px), `.dest-row` stacks (island line, then full-width Craft it), and with the nav on the panel starts below the compass button.

## Tests
- NEW game/tests/cyc29-a12-isles-tiny-panels.test.js (registered in test-tiers.json, class browser, tier full). Fails on old CSS (3 checks: locked label 34 px, tabs 31 px, title hit-tested as mm-nav-btn), passes on new (7/7).
- Neighbours run on the new tip, all ALL PASSED: cyc5-ui-isles-compact, cyc6-ui-isles-arrival, cyc16-ui-isles-toast, beta-w18-isles-howto, isles-bugbash, isles-ftue-fixes.
- archipelago-perf: passes (numbers above). isles-first-ten: reaches mars, passes (rewrote ftue-metrics.json, reverted).
- isles-access: FAILED at "phone tundra" with the networkidle timeout (see below), same as before my change; other isles-access sections did not get to run.
- run-all-tiers.test.js: the tool call was refused twice by the sandbox classifier (transient), result not obtained; the only registry change is one added entry (JSON validated).

## networkidle stall (isles-access), root cause
Reproduced with /tmp scripts (not in repo): with 0 pending requests (every request finished, count constant at 251 for jungle), `waitForLoadState('networkidle')` still times out once about 3-6 earlier isles pages (phone, dpr 3) are still alive in the same browser. Rate: 4 of 9 pages in a 9-page run; the same pages are fine alone (5 of 5 immediate). The page fps falls 61 -> 13 as pages accumulate. Pausing the old pages (`__isles.pause(true)`) did not cure it because `frame()` still calls `render()` every frame while paused. So it is CPU starvation of the renderers by the accumulated live pages (isles-access keeps about 8 open and shares the box with 20 agents), not a hung request. Real fix options, not done (see below): close or freeze finished pages in the test, or skip `render()` while paused and nothing changed.

## Test edits
None to existing tests.

## Not fixed
- isles-access networkidle stall (above): needs either a test restructure (close earlier contexts after their sections; they are re-read at the end for error/socket checks) or a render-on-dirty change in `frame()` in isles.js, both too invasive for the time box and parallel editing.
- Craft panel rows (`rc-btn`) and the Log tab at 195 px scroll inside the panel; the shared feedback widget (`mmfb-head-1`) overlaps the Map / Attack buttons when the Log tab is open at 390x844 and 195x422 (shared module, other lane).
