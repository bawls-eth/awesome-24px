# Cycle 25 U (branch cyc25-forgeui): Realm backpack / forge / combine / stats polish

Files: `game/realm.js` (small focused edits), `game/realm-ui.css` (one commented block at the END, "cycle 25 U"), new test `game/tests/cyc25-realm-forge-ui.test.js` (registered in test-tiers.json, class browser, tier full). No save-format change, no cache-bust bump, no firebase files touched.

## What changed
1. Forge order and scanability. With gear stacking on, the forged-perk cards now come first, the add-a-perk picks after, then "All slots forged", then Salvage. Each forged perk is a card: bold name + a `Lv 4/50` badge (`Lv n/50 max` at the cap), the existing next-level line, one damage/s + cost line, Level up, Replace. Existing texts are unchanged (the cycle 20 / 24 tests pin them). A perk or pick you cannot afford is cost-coloured red (`.rm-cost-no`: Level up button, damage/s line, add picks). The confirm step: the question is a bordered yellow block, Confirm is a green-bordered button, Cancel dashed.
2. Combine. The 12 px hint is now a >= 44 px tap target (role=button, aria-pressed, same sentence). Tapping it (or keyboard focus on Combine, :focus-visible only) pins a preview: the survivor row gets a green outline + "KEEP: becomes Epic", the two consumed rows a red dashed outline + "USED UP: leaves your backpack", and the tapped row a "Before 3 items: ... / After 1 item: Epic T9 ... (keeps its perks)" box (12 px). Tap again clears; it survives re-renders; it clears when the item is gone. Mouse / touch focus does NOT preview (a first version did and shifted the layout between press and release so the Combine click missed; cyc24-realm-combine-epic caught it).
3. Stats / compare: the Stats table values and gear deltas go through `rmCompact` (123456 -> `123.5K`), Total / Base / Gear are right aligned with tabular figures and no wrapping inside a number (at <= 260 px a delta may wrap and the arrow glyph is hidden, the aria-label still carries it). The weapon compare line already compacted percentages; it now has tabular figures and no-wrap chips.
4. Found while checking 195 px: at <= 260 px every backpack row's grid had an auto column sized by the nowrap affix text, so the row (Equip / Combine / hint / affixes) ran about 100 px past the card's right border (the existing tests only checked documentElement.scrollWidth). Fixed in the CSS block: two shrinkable columns, text spans both, Equip | Sell share a row, Combine / Forge full width.

## Checks actually run (BASE = my server on 9114, one at a time)
- `cyc25-realm-forge-ui` (new, 3 viewports, offline, `db.attempts() === 0` asserted in every context): ALL PASSED after the changes.
- `cyc20-ui-forge-fit`, `cyc20-ui-forge-cap`, `cyc24-realm-forge-levels`, `realm-backpack-8bit`, `cyc24-realm-combine-epic`: ALL PASSED (combine-epic after the :focus-visible fix; it failed 3 times, one per viewport, before it).
- `a11y-viewport-sweep`: see the result line at the bottom of this file.
- Before / after for the new test: see the bottom (the test was run against the unmodified realm.js / realm-ui.css).
- Screenshots: `game/design/beta/img/cyc25-forgeui-{forge,confirm,combine,stats}-{1280,390,195}.jpg`.

Test edits to old tests: none.

## Not done / proposals
- The hint is only a preview toggle; there is no extra confirm before Combine itself (unchanged behaviour). A "Combine now" in the before / after box would be a natural next step.
- "Nothing covering the hero or HUD buttons" was not given its own rect assertion; the backpack is the existing paused overlay and I only checked horizontal fit and no scroll. 
- Forge perk-card header uses the first word of the perk text as the name ("Blast", "Reach", "Leech"); a perk whose text starts with a number would show that, add an explicit name field in MMGearAffix if one appears.

## Results appended
- a11y-viewport-sweep (BASE on 9114): NOT GREEN. The first run was killed by a timeout; a complete run (all 17 page views audited) ended with 2 FAILED, both one finding: [isles] #toast contrast 1.01:1 at 390x844 (a fading toast, "Coral Reef opens with a ..."). The isles page does not load realm.js or realm-ui.css (only game/index.html and mad-maze/index.html do), so I believe it is a timing flake of a transient toast, but I did NOT re-run it or confirm that against the base branch. All Realm views passed.
- New test BEFORE (3e3f6c2 realm.js + realm-ui.css restored, new test unchanged): 24 FAIL lines printed (perk cards / order / cost colours / confirm / combine preview / stats compact+alignment), it then stopped; AFTER: ALL PASSED at 1280x720, 390x844, 195x422.
