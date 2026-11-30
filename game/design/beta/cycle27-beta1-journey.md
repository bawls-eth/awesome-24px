# Cycle 27 beta 1: a new player's whole journey in the Realm

Tester only, no game file changed. Branch `worktree-agent-a1caaa67ece7e83b5`. Everything OFFLINE (`blockDb`, every WebSocket closed, Town/hub stubbed,
`db.attempts() === 0` in every run). Own server on port 9201, browsers only through `/tmp/bt.sh`. Scripts: `game/design/beta/tools/cyc27-beta1-*.js`
(`lib`, `ftue`, `play`, `flows` are the cyc26 scripts re-pointed; `hero`, `late`, `second`, `dungeon`, `ui`, `menu` are new). Screenshots: `game/design/beta/img/cyc27-beta1-*.jpg`.

## Verdict in five lines

1. No Blocker found. The cycle 26 blocker is FIXED: a Realm-picked hero now levels with Realm xp (profile hero level 1 -> 5 -> 10 -> 20, class passives and the Trial gate follow, a second hero is allowed and levels fast). The cycle 26 "storage blocked" silence is also fixed (a "Not saved" chip shows). 0 page errors, 0 database attempts, no NaN in the save, reload keeps everything.
2. Major: switching hero (Pick hero -> second class -> back) silently UNEQUIPS the class weapon and armor, and switching back does not re-equip them (damage 4.75 -> 1.6). The items stay in the bag but nothing tells the player.
3. Minor UI on phones: the "Choose your Dash" card (and the Unlock toast) cover the whole top HUD (HP, bag, menu, Leave, goal line) while the game keeps running; the unlock toast also sits on top of the Heroes panel tabs; the Nexus help text is clipped by the action button; a locked-ability label is clipped ("Blizzar").
4. Journey was completable end to end by a bot: Lv 1 -> 20 in about 865 simulated seconds, all 4 zones, 6 altar bosses, the full Trial of Six (6/6, 3.5 min), 12 bot deaths, no softlock, and death -> "Try again" respawn works at 390 and 1280. The weak parts are what happens AFTER: no ending/next-goal text after the Trial, and dust (the upgrade currency) is about 19 for a whole 20-minute run.
5. Not covered: real (non fast-forwarded) play past Lv 5 on touch; boss fights by hand; the Town's side of the gate; the Trial entry through the real Nexus UI (I started it through `world.rush.start()`).

## What I ran (honest split between real play and fast-forward)

| Part | How | Real or fast-forward |
|---|---|---|
| First minutes, 390x844 touch | `cyc27-beta1-ftue.js 390`: fresh storage, hero picker tap, real CDP touch drags on both sticks, ability tap, 30 real seconds of stick play | REAL touch and real time |
| First minutes, 1280 | `cyc27-beta1-play.js` (real click on the hero card, real `D`, real mouse hold, real `Q`) | REAL |
| Zones 1-4, altar bosses, Trial of Six | `cyc27-beta1-play.js play`: in-page bot drives the game's own sticks, real update stepped at 1/60 s | SIMULATED TIME with the game's real update; walking between spawn groups and to altars is a teleport; hero refilled on a death (the real death card is tested separately); missing xp granted by `_gainXp` when a zone's level target was not reached in its cap |
| Hero level, class unlocks, 2nd hero, picker at Lv 20 | `cyc27-beta1-hero.js`, `-late.js`, `-second.js` | `arena._gainXp` fast-forward for levels 5/10/20; picker clicks are real |
| Trial gate, Nexus, death card + Try again, hero stats | `cyc27-beta1-late.js` | Nexus and Trial start through `world.nexus.open()` / `world.rush.start()` hooks; death by `_hitPlayer(99999)`; Try again is a real click |
| First dungeon from a world portal (390 touch) | `cyc27-beta1-dungeon.js` and the old `dungeon-bot.js warren 4 7` | portal entered via `world.enterPortal(0)`; the touch bot is simple (stands and shoots) |
| Panels audit (bag, board, menu, picker, stats, nexus, death, dungeon) | `cyc27-beta1-ui.js`, `-late.js`: text < 12 px, targets < 44 px, side overflow | REAL DOM measurement |
| Storage blocked, reload mid-run | `cyc27-beta1-flows.js blocked / reload` | real |

Key numbers from the full bot run (seed 12345, Thicket Ranger, simulated 1202 s): Lv 5 after 60 s (shore), Lv 10 at 245 s, Lv 15 at 550 s, Lv 20 at 865 s;
301 kills, 43 items picked up in total, 5032 shards, 19 dust, 12 deaths (7 in the Highlands/Godlands bands), boss time-to-kill 26-196 s (Treant Elder 196 s,
others 26-60 s), Trial 6/6 in about 200 s of fights with 156/333, 45/333, 261/333, 133/333, 258/333 HP carried between fights. Save reloads identical.

## Findings

### 1. Major: changing hero unequips the class weapon and armor and never restores them
Repro (`cyc27-beta1-second.js`): seeded Lv 20 Thicket Ranger with a T8 bow, T8 armor, charm and ring equipped (`eq = {weapon, armor, charm, ring}`).
Menu -> Pick hero -> "＋ New hero" -> Frostcaller. Then Menu -> Pick hero -> Thicket Ranger.
Expected: the Ranger comes back with the gear it had, or the player is told what was unequipped and why.
Actual: after creating the Frostcaller `eq` is `{charm, ring}`; after switching back it is still `{charm, ring}` and damage is 1.6 instead of 4.75 (`save.eq` is shared by the whole account and the class gate just clears the slots). `heroLevel()` and the items are fine, no text is shown. A player will think the game ate their gear (the same family as the cycle 26 "Quick arena unequips" finding, now through the hero picker).
Evidence: script output lines "after Frostcaller created" and "switched back to ranger"; `cyc27-beta1-second-hero-panel.jpg`.
Fix: remember the per-hero `eq` (additive key, e.g. `save.eqByHero[heroId]`) and restore it on switch, or at minimum show a toast "Bow and armor stay in your bag: they need a Thicket Ranger". Likely `arena.refreshHeroLevel` / the `_gearOk` unequip path in `game/games/mad-maze/mad-maze.js` (around the hero switch handler) and `realm.js` `equip`.

### 2. Minor (phone): the "Choose your Dash" card covers the whole top HUD and the game keeps running
Repro: 390x844, fresh Thicket Ranger, reach Lv 3+ and play about 5 s (`cyc27-beta1-menu.js`).
Expected: a card that asks a question either pauses the game or leaves HP and the menu button reachable.
Actual: `#rw-build1` is drawn over y 6-160, covering the HP bar, bag, board, menu and Leave buttons; `elementFromPoint` on the menu button returns the card's "Decide later" button, so a Playwright/real tap on the menu does nothing until the card is answered. `arena.paused` stays false, so enemies still hit the player while HP is hidden. The Unlock toast is stacked under it ("enemies 15% of the time" shows behind the card). There is a "Decide later" button, so it is not a blocker.
Evidence: `cyc27-beta1-menu-overlap-390.jpg`.
Fix: dock the card to the bottom above the ability buttons on touch, or pause while it is open. `game/games/mad-maze/realm-world.js` (`rw-build1` card, `b1` state; CSS in the same file).

### 3. Minor: Unlock toast sits above the Heroes panel and the goal line on a phone
Repro: 390x844, open Menu -> Pick hero / Stats after a level-up that unlocked a passive (`cyc27-beta1-picker-lv20-390.jpg`, `cyc27-beta1-hero-stats-390.jpg`, `cyc27-beta1-trial-gate-lv10-390.jpg`).
Actual: the toast "Unlocked: Keen Eye - Bolts fly 15% farther. ✖" is fixed at the top, over the "Pick hero / Stats" tabs (tabs hidden behind it) and, in play, over the "Next goal: ..." line, so the goal is unreadable while it shows. It also appears after the passive was already unlocked at hero creation (the stats panel lists it as unlocked), and it persists until dismissed.
Fix: hide `#mm-unlock-toast` while a dialog (`#realm-hero`, `#realm-pause`) is open, or auto-dismiss after about 4 s; put it below the goal line. `game/games/mad-maze/mad-maze.js` around line 684 (`toastEl`).

### 4. Minor: Nexus help text is clipped by the action button on 390 wide
Repro: Menu is not needed; open the Nexus (portal next to the spawn) at 390x844 (`cyc27-beta1-nexus-390.jpg`).
Actual: "Walk up to a portal or a person, then tap the butt..." is cut off by the round action button drawn over the text box (`.nx-talk`). On 1280 it is fine.
Fix: add `padding-bottom` / `margin-bottom` equal to the button size to `.nx-talk` for `body.touch-device`, `realm-world.js` Nexus CSS (`#rw-nexus .nx-talk`, `body.touch-device.nx-walking`).

### 5. Minor: locked ability label is clipped on phones
Repro: fresh Frostcaller at 390x844: the F slot reads "Lv7 Blizzar" (`cyc27-beta1-ftue-start-390.jpg`); Ranger's "Volley" is also tight. Same buttons are 44 px wide, label wider than the button.
Fix: shorter label (`Lv7`) or a two-line label with smaller font (but at least 12 px: the `tiny` audit passes today, so keep it above 12 px), `realm.js` ability-button render.

### 6. Minor: "Active" tag in the hero picker is 11 px
Repro: Menu -> Pick hero with a hero active (any viewport). `L.layout` reports `hp-tag 11px "Active"`. Everything else on the picker, bag, board, menu, stats, Nexus, death card and dungeon HUD measured >= 12 px text and >= 44 px targets (Leave 90x44, gear 44x44) at 390 and 1280.
Fix: `.hp-tag { font-size: 12px }` in `game/games/mad-maze/realm-ui.css` (or the picker's CSS).

### 7. Minor: picker and stats wording
(a) Every locked class card repeats its own name twice ("Jungle Bruiser / Jungle Bruiser") and an owned hero card reads "Thicket Ranger / Thicket Ranger · Lv 20" (class line is the class name again; the ability name shown on the create screen would be better). (b) Stats panel passives read "Keen Eye [x] Bolts fly 15% farther": the literal `[x]` is shown to the player (`game/shared/mm-hero-stats.js` line 234). (c) "Level 12" / "XP 0" and "Realm level 12 (10 xp)" are two near-identical rows, which is confusing since the two numbers are the same thing now.
Evidence: `cyc27-beta1-picker-lv20-1280.jpg`, `cyc27-beta1-hero-stats-390.jpg`.

### 8. Minor: no "what now" after the Trial of Six and Lv 20; dust income is the real wall
Repro: bot run to the end (`cyc27-beta1-play.js play`, `cyc27-beta1-play-trial-end-fresh.jpg`).
Actual: after the last fight the only text is "The Trial of Six is done... Leave with your loot". There is no ending line, no next goal (the goal line is not shown on the Trial card), no pointer to class unlocks (the picker does unlock 3 base-class chains at Lv 5/10/20, which is the real next goal) or to dust. In the same 20 simulated minutes the player earned 5032 shards but only 19 dust (cycle 26 measured 53 dust in 17 min for the first T12 perk at 150), so forge upgrades are out of reach for a new player.
Fix: show a "Next: make a second hero (class unlocks)" goal after the Trial, and raise dust drops from altar bosses / the Trial (the Trial dropped 10 items but dust stayed 19 after it). `realm-world.js` rush end card and the goal-line builder.

### 9. Note (balance, not a bug): levelling is fast, the early game is not
Lv 1 -> 5 in 60 s and Lv 20 in about 14 minutes, so the "first 10 minutes" are a rush. Lv 1-3 on a phone is rough: after 30 real seconds of naive stick play the Frostcaller was at 31/97 HP; the bot died 12 times (first at 52 s on the shore to a Sprout; most in Highlands/Godlands at Lv 15-17 to Fire Elemental / Shadow Cultist / Frost Dragon). Trial fights took 32-36 s each regardless of the boss (hp x99-x109, dmg x4): the Trial is fair at Lv 20 with a T8 bow. The first dungeon floor (warren, Lv 4, 8 rooms) was trivial (min HP 100 of 124, 10 kills, 54 s). No action requested; recorded for the balance owner.

## Checked and fine
- Hero picker (fresh, 390 and 1280): 3 starter classes open, locked classes show their rule; picking starts play at once, no dead end.
- Coach steps 1/6 -> portal 5/6 advance on real input (stick, aim stick, ability tap) on touch and desktop; sticks do not overlap (overlap 0 px); no text < 12 px or target < 44 px on first screen.
- Hero level: profile hero level follows the Realm (checked at 1280 and 390): 1, 5, 10, 20, `rx` carry; passives unlock at the right level; Trial gate: Lv 10 refuses (`start() = null`), Lv 20 starts ("Trial of Six · Step 1 of 6: Inferno Wyrm").
- Class unlocks: a Lv 20 Ranger opens the Riff Punk create card; 2nd hero (Frostcaller) levels 1 -> 20 in about 4800 xp.
- Death at Lv 1 and at 195/390/1280: card shows Zone, Kills, Shards, cache text, "Try again" respawns at the spawn with full HP, nothing lost.
- Storage blocked: chip "Not saved" visible. Reload mid-run: xp, items, shards, eq identical.
- Nexus opens and is walkable at both sizes; the dungeon (warren) loads from a world portal and its HUD fits 390 wide (`cyc27-beta1-dungeon-start-390.jpg`).
- 0 page errors and 0 database attempts in every run.

## Could not test / limits
- I did not play by hand past about 30 real seconds on touch; levels, zones, bosses and the Trial are bot-driven with simulated time (walks are teleports). The bot "never woke" two altar bosses (Clockwork Golem, Lich King): this is a bot-position limit, same as cycle 26, not a game finding.
- The Trial entry through the real Nexus/altar UI was not exercised (hooks only), so I cannot say what text a Lv 10 player sees when refused.
- Dungeon: one floor of one biome, a standing bot; no boss lair, no Town. 195 px wide was only measured on first screen in cycle 26, not repeated here.
- Multiplayer (realm team, duels) deliberately not opened (live database rule).
