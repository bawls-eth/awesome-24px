# Cycle 25 G (Graphics / Pixel Art): original gear UI art, branch `cyc25-icons`

All art is drawn in code (no PNG, no copied art): `game/shared/mm-ui-icons.js` (`MMUiIcons`, UMD, pure, fixed palette, hard alpha).
Loaded by `game/games/mad-maze/index.html` and `game/index.html` (the Town shares realm.js and its backpack; the file is not mm-art, so the
art-integration "Town never loads mm-art" rules are untouched). realm.js `?v=` tag is now `20261130c25g`.

## What changed
1. **Perk icon set + level badge.** 13 glyphs (the 12 MMGearAffix ids keen, blast, venom, swift, reach, leech, pierce, vital, ward, fleet, resist,
   mend, plus regen), 16x16, each inside a round tier ring: none / Lv 1 slate, Lv 2-9 bronze, Lv 10-24 silver, Lv 25-49 gold, Lv 50 prismatic
   (gold with cyan / pink beads). Used in: the forge "Forged perks" level line, the Level up button (shows the ring of the level it will reach),
   the Replace button, the add-perk buttons (single and stacked forge), the backpack row's forged perks (replaces the b29 PNG for forged perks only;
   rolled affixes keep the b29 `ui_affix_*` icon, art-integration pins that) and the compare line (`.fgd`). Text beside the icons is unchanged.
   Inline `width/height:16px` (mad-maze.css makes every `.mm-ico` 24 px, which also applies to the b29 icons).
2. **Epic.** Backpack rows and equipped slots of rarity 3 get `.rm-epic`: violet double ring + corner-bracket frame background + a 7 px sparkle
   (CSS `steps()` blink 1.6 s; off under `prefers-reduced-motion` and when the game's own reduce-motion switch is on: `html[data-mm-ui-calm]`, set from
   `_readReduced`). Floor loot / pickup text (`_lootIcon`, rarity 3): the corner frame is baked into the cached 20x20 icon and a sparkle is drawn per frame
   (blinks on a 0.5 s / 1.6 s cycle; steady, not blinking, when `this._reduced`).
3. **Base item icon audit.** Checked 7 base items, 24 armour ids (18 tier pieces + 6 boss relics) and 30 styled weapons against the item manifests and
   the PNGs on disk. 7 wanted emoji: `wpn_tome_page, wpn_tome_orbit, wpn_tome_psalm, wpn_fist_flurry, wpn_fist_shockwave, wpn_star_bounce, wpn_star_seeker`
   (families tome / fist / star have no shipped art). Fixed with original 32x32 code art (`MMUiIcons.itemUrl`) used by `_icon` (backpack / shop /
   slots) and `_lootIcon` (floor / pickup text). Everything else (all 7 base items, all 24 armour ids, the 4 splash weapons via ITEM_ICON_MAP) resolves to shipped art.
   Not fixed: the code art is one icon per family (the 2-3 styles in a family share it); the 4 splash weapons' `artWanted` ids already resolve.

## Checks actually run (all on this branch, port 9116, one at a time through /tmp/bt.sh)
- `node game/tests/cyc25-ui-icons-registry.test.js`: 16/16 PASS (13 icons x 10 levels pixel-checked in node: 16x16, alpha only 0/255, palette only, round corners, 120-200 opaque px; tier boundaries; hostile input; Epic frame / sparkle; the manifest audit above).
- `node game/tests/cyc25-icons-pixels.test.js` (browser, 1280x720 and 390x844 + a reduce-motion page): ALL PASSED; db.attempts() === 0 asserted on all three pages, no page errors.
- Before (same tests against the 3e3f6c2 tree on port 9117): registry test crashes (module missing), pixel test 3 FAIL (MMUiIcons absent x2, reduce-motion attribute absent); after: all pass.
- Regression runs: see the table at the end of this file.

Both new tests are registered in `game/tests/test-tiers.json` (registry = node/smoke, pixels = browser/full). No existing test was edited.

## Screenshots
`game/design/beta/img/cyc25-icons-forge-1280x720.jpg`, `cyc25-icons-forge-390x844.jpg`, `cyc25-icons-backpack-1280x720.jpg`, `cyc25-icons-backpack-390x844.jpg`.
In the backpack shot some rows show an empty frame: the PNG icons load lazily and were not complete at screenshot time (the Epic frame itself is the new art).

## NOT done / limits
- 195x422 was not screenshotted for the icons (the forge and backpack layouts did not change; the 16 px icons sit inside existing buttons that were already >= 44 px).
- Backpack rolled (non-forged) affixes keep the b29 PNG; only forged perks get the ringed code icon.
- Epic glint is not shown on the HUD equipped icons or the shop (the shop never sells Epic).
- The fist icon is the weakest sprite; a redraw would be welcome.

## Proposals
- Replace the b29 `ui_affix_*` PNGs with the code icons everywhere once art-integration is allowed to change its pin (one icon language).
- A level number inside the ring for Lv 10+ (needs a 3x5 pixel font) and a ring flash when a perk levels up.

## Regression runs (this branch, one at a time, machine shared by 10 agents)
live-safety 14/14, item-icons 31/31, loot-bag-icons 24/24, art-integration 42/42, enemy-art 42/42, realm-backpack-8bit 37/37, backpack-compare 13/13,
cyc24-realm-forge-levels 46/46, gear-forge-ui 39/39, gear-stats-dropdown 18/18, cyc20-ui-forge-fit 19/19, cyc19-realm-forge-stack 67/67,
cyc16-art-town-realm-item-art 16/16, cyc16-item-icons-map 2/2, a11y-viewport-sweep 156/156 (all PASS, 0 fails).
**boss-art: flaky under load, not caused by this change.** The "phase N ... -> attack_a/attack_b" checks (a timing wait for the boss animation) failed in 4 of 8
runs on this branch (different phase / viewport each time) and passed otherwise; the untouched 3e3f6c2 tree (same test, own server) also failed once
(`desktop: phase 1 aimed fan -> attack_a`) in 7 runs. Final interleaved runs here: 3 of 3 PASS. Not run: the full `run-all.js` (time box).
