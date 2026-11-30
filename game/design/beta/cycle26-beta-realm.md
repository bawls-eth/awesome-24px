# Cycle 26 beta: the Realm (bag, items, forge, play to the end)

Branch `cyc26-beta`, cut from the integration tip `6d613f6` (cycle 25 merged). Tester only: no game file was changed. Everything ran OFFLINE
(`blockDb` + every WebSocket closed; the Town part under `offlineStub` with a literal `db.attempts() === 0`, ADMIN bot). Own static server on 9113,
browsers only through `/tmp/bt.sh`. Machine load during the session: 30-37 on 4 cores.

Owner request: "Run a beta tester for relm check bag and items forge and play to end of game".

## Verdict in five lines

1. **Blocker**: a hero made in the Realm's own hero picker stays at hero level 1 for ever. At Realm Lv 20 the Trial of Six still says "opens for heroes at
   level 20", all 12 locked classes stay locked and no class passive unlocks. A Realm-only player cannot reach the end of the game.
2. **Major**: one visit to the Town's "Quick arena" silently unequips a tiered class weapon and saves that. Back in the Realm the weapon slot is empty
   (damage 6.74 -> 1.6). The item itself and its forged perks survive.
3. **Major**: with site storage blocked the player is never told that nothing is saved (`saveOk` stays true, no chip, no text).
4. Bag, shop, forge and combine did what they say at 1280, 390 and 195 wide: no lost item, no lost perk, no NaN, no page error, 0 database attempts.
   The worn weapon never vanished in a combine. Two traps remain (combine eats a level-gated Epic; salvage of a heavily levelled worn weapon has no warning).
5. Balance: levelling is very fast (Lv 20 in under 14 simulated minutes), dust is the real wall (53 dust in 17 minutes against 150 for the first T12 perk),
   and enemy HP scaling grows faster than real forge damage: a Lv 38 perk build cleared slower than a Lv 10 build in my runs.

## What I covered

| # | Area | How | Script | Steps |
|---|---|---|---|---|
| 1 | First minutes, phone | fresh storage, real taps and real touch drags (CDP touch events) at 390x844 and 195x422, real time | `cyc26-beta-ftue.js` | hero tap, 2 s left stick, 2 s right stick, ability tap, 30 real seconds of stick play, per size (run twice: coach off / on) |
| 1 | First minutes, desktop | fresh storage, real click on the hero card, real `D` key, real mouse hold, real `Q` | `cyc26-beta-play.js` | then the bot below |
| 2-6 | Bag, items, shop, forge, combine | seeded saves, every player action a real Playwright click (backpack opened by a real tap at phone sizes; later actions are Playwright clicks on the touch context), 1280 / 390 / 195 | `cyc26-beta-bag.js` | about 75 real clicks per size, 3 sizes; levels 6..38 bought through the game's own `forgeLevelUp` (the call behind Confirm) as a fast-forward |
| 7 | Progression | fresh hero; an in-page bot drives the game's own stick input while the real update is stepped at 1/60 s | `cyc26-beta-play.js play` | 1016 simulated seconds (about 61 000 update steps), 325 kills |
| 7 | Bosses and the Trial of Six with four builds | seeded Lv 20 ranger | `cyc26-beta-play.js ttk low|mid|l10|l38` | 4 runs: 60 s of Godlands, 2 altar bosses, the full Trial each |
| 7 | Death card, reload, storage blocked, old-format save, two tabs, touch sticks, Esc menu, wave mode | real flows | `cyc26-beta-flows.js` | 8 sub-tests |
| 7 | Town's Realm gate | Town joined OFFLINE as `ADMINbeta`, gate menu, Quick arena, then the Realm world page with the same storage | `cyc26-beta-town.js` | 2 sizes, `db.attempts() === 0` true both times |
| - | Follow-up probes | storage blocked, altar damage by distance, altar wake, hero level, Epic + 3 Commons | `cyc26-beta-probe.js` `-probe2.js` `-probe3.js` `-probe4.js` | |
| 7 | One dungeon floor | the existing `dungeon-bot.js` (real input, real time), crypt, Lv 20, seed 7 | existing tool | 94 s, 5 rooms |

Shared helper: `cyc26-beta-lib.js`. First-look scripts: `cyc26-beta-explore.js`, `cyc26-beta-dump.js`. All in `game/design/beta/tools/`.
Run any of them with `BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/<script>`.
They are observation scripts (they print JSON lines), not pass/fail tests. 137 screenshots in `game/design/beta/img/cyc26-beta-*.jpg`.

### The final state I reached

- **Fresh hero (Thicket Ranger), no seeded progress**: Realm Lv 20 after 819 simulated seconds, 325 kills, 3834 shards, 53 dust, 15 items, Rare T10 bow worn.
  Altar bosses killed: Sand Titan (44 s), Storm Harbinger (118 s), Clockwork Golem (92 s), Shadow Hydra (50 s), Void Maw (108 s).
  Treant Elder was NOT killed (240 s cap, 92% HP left) and the Lich King never woke: both are bot limits, see "not reached".
  **The Trial of Six could not be started with this hero** (bug B1). The save persisted after every zone and after a reload (level, items, shards, dust, dash choice).
- **Seeded Lv 20 heroes**: the Trial of Six was fought to "The Trial of Six is done: Dread Knight was the last" with all four builds. That panel
  ("Leave with your loot") is the last thing the game has: I found no ending, credits or win state after it; the Trial can be started again.

### Fast-forwards I used (nothing else was skipped)

- Walking between spawn groups and to an altar was a teleport (11 in the fresh run).
- A bot death was counted and the hero refilled on the spot: 5 deaths in the fresh run (Stone Golem x2, Fire Elemental, Void Maw, Sand Scorpion).
  The real death card was tested separately. **The "low" build finished the Trial only because of this refill (5 deaths): a real run ends at the first fall.**
- No XP was granted in the fresh run (the script would have printed an `FF level` line: there is none).
- Forge levels above the ones clicked, big wallets, gear sets and hero levels in the bag / TTK / probe scripts are seeded saves.
- The bot does not dodge and does not lead its shots. Its numbers are a floor for skill, not a human measurement. Every figure below is ONE run.

## What I could NOT reach, and why

- **The Trial of Six as a fresh player**: blocked by B1.
- **An ending**: none exists on this tip as far as I can see (checked `mm-endgame.js`, `mm-zones.js`, the Trial "done" panel, the first-session card code).
- **Perk level 50**: the wallet is cut to 9 999 999 by the save cleaner, so my 900M test wallet became 10M; I reached Lv 38-39 on three perks.
- **Hit numbers like 12.5K / 3.2M on screen**: not observed. I only saw the compact form in costs ("902.8K dust", "3.6M dust").
- **Relics**: 0 of 6 found in four Trials and five altar kills. Soulbound stash refusal, the T12 chase, boss keys / lairs and the Nexus vendor were not exercised.
- **World events**: raids and swarms were announced and a raid boss woke during a run, but I did not fight one on purpose.
- **Dungeon boss**: the existing dungeon bot visited 5 rooms and reached the run summary after 94 s (HP 204 of 252, 0 errors, 4 "stuck" notes in room 3).
  I did not confirm from its log that the floor boss died.
- **Co-op / duel**: not joined (rule). I only saw that the Town gate lists "Play with friends" and that the Realm Esc menu has no such entry.
- **"Enter the Realm" from the Town gate**: listed, not clicked (it opens the same page I tested directly).
- **Gear coach (cycle 25)**: I found no gear coach in the code of this tip and saw none in play; the coach I saw is the six-step first-run coach.
- **Sorting**: there is no sort or filter control in the bag on this tip.
- **Frame rate**: not measured (the progression is simulated time). Only: rendering a full 24-item bag takes 29 ms (1280), 46 ms (390), 57 ms (195) per render on this loaded machine.
- **Dash cooldown extras of Epic charms, class locks for classes other than ranger, wave mode past wave 9**: not re-tested.
- Treant Elder timeout and the Lich King not waking in the fresh run are bot artefacts: the bot shoots the nearest enemy (mobs keep arriving) from 250 px, and
  it stood 4 tiles south of an altar on the zone border (the game wakes an altar only for a hero in its zone or within 3 tiles). Probe: standing 2 tiles away, all three Godlands altars woke in under 0.5 s.

## Ranked bug list

### Blocker

**B1. A hero made in the Realm's hero picker never gains hero levels: the Trial of Six, all class unlocks and the class passives are unreachable.**
- Steps: fresh storage, open `games/mad-maze/index.html?mode=world`, pick Thicket Ranger, play to Realm Lv 20 (probe: levels granted through the game's own `_gainXp`; fresh run: earned by kills in 819 s), reload.
- Expected: the hero is Lv 20; the Nexus offers the Trial of Six; Riff Punk / Dusk Rogue (ranger Lv 5 / 8) and Saucer Trickster (any hero Lv 10) are unlocked; passives Keen Eye (Lv 4) to Wind Archer (Lv 19) are active.
- Actual: HUD "Lv 20", `arena.save.level` 20, but `arena.heroLevel()` = 1 and the stored hero is `{"id":"hero-ranger-1","cls":"ranger","level":1,"xp":0}`.
  Picker card: "Thicket Ranger · Lv 1 · Active", every other class still locked. Hero Stats tab: "Level 1 · XP 0 · Realm level 20", "Next Lv 4 Keen Eye".
  `MMEndgame.rushLadder(seed, 1)` -> `ok: false`, "The Trial of Six opens for heroes at level 20."; `rush.start()` returns null. In the fresh progression run the Trial did not start at Realm Lv 20 either.
- Evidence: `cyc26-beta-probe4.js A`, `cyc26-beta-probe3.js B`, `cyc26-beta-play.js play` ("TRIAL start fresh {r: null}"); `img/cyc26-beta-probe-heroes-at-lv20.jpg`, `cyc26-beta-probe-hero-stats-at-lv20.jpg`.
- Likely code: `games/mad-maze/mad-maze.js:228` (`setHeroLevelSource` returns the stored `h.level`); the only write of a hero record is the creation at level 1 (`mad-maze.js:381`, `lantern.js:161`).
  I found no code that raises a stored hero level (`mm-profile.js` has none). Readers of that level: `realm-world.js:2178` (Trial), `mm-hero-stats.js:84` and `lantern.js:145` (class unlocks), `realm.js:2080` (`heroLevel`, unlock nodes).
  The existing tests seed heroes at Lv 20 directly, which hides it. The same root gives an old-format player a Lv 1 hero next to "Lv 6" on the HUD (see m2).

### Major

**M1. The Town's "Quick arena" unequips a tiered class weapon and saves it; back in the Realm the weapon slot is empty.**
- Steps: a Lv 20 ranger wears an Epic T12 Triple Shot (3 forged perks, Keen Lv 7) and a T12 jerkin. Join the Town, open the Realm gate, click "Quick arena (one room)". Let it save once (any shard gain). Open the Realm world.
- Expected: the same gear worn, or the Town arena refusing to touch what it cannot use.
- Actual: in the Town arena `eq` is `{charm, armor}` (weapon dropped at load), damage 1. Stored after the first Town write: `"eq":{"charm":3,"armor":2}`.
  (I triggered that first write myself with the arena's own save call after +1 shard; I assume a kill that pays shards does the same, I did not wait for one.)
  Back in the Realm world: weapon slot "Thicket Ranger Bolt" (the default), damage 1.6 instead of 6.74, crit 0. The bow is still in the bag with `f` / `fx` / levels intact, so nothing is destroyed, but the player sees "my weapon disappeared and my stats are gone" (the owner's earlier complaint, another path).
- Also in the Town backpack: tiered items read "Bow Triple" / "Light Dread" (raw ids) and "not usable yet"; Sell offers 30 for the T12 Epic (54 in the Realm); no Forge button; no gear total line; three identical Commons combine by the old rule.
- Evidence: `cyc26-beta-town.js` (both sizes, `db.attempts() === 0` true); `img/cyc26-beta-town-realm-1280.jpg`, `cyc26-beta-town-then-realm-1280.jpg`.
- Likely code: the Town arena has no hero (`heroClass()` null, `main.js` `enterRealm` about line 4421) so the `wpn_*` item fails the class check and the equip slot is cleaned at load in `realm.js`; the cleaned `eq` is then written by the normal save.

**M2. Storage blocked: the player is never told that nothing is saved.**
- Steps: block site storage (`throwingStorage` helper: `localStorage` throws SecurityError), open the Realm world, pick up an item, gain XP and shards, open the bag and the Esc menu.
- Expected: the persistent save-warning chip (`#realm-save-warn`, ID-65) or any line saying progress will not be kept.
- Actual: `saveOk` true and `saveFails` 0 before and after the writes; no chip in the DOM; no text containing saved / storage / blocked in the HUD, the backpack or the menu. The session plays normally and is lost on reload.
- Evidence: `cyc26-beta-probe.js A`; `img/cyc26-beta-storage-blocked-390-b.jpg`, `cyc26-beta-probe-storage-blocked-menu.jpg`.
- Likely code: the page's `onSave` swallows the throw, so `realm.js:934` (`this.saveOk = ok`) never gets `false`; `_syncSaveWarn` (`realm.js:6383`) only shows on that flag.

**M3. Combine throws away a level-gated Epic for a worse item.**
- Steps: Lv 12 ranger wears a Common T1 Scout Jerkin; the bag holds a Rare T5 Ember Cuirass (wrong class) and an Epic T12 Dread Jerkin (soulbound, wearable at Lv 20). Tap Combine on the Epic row, then Confirm.
- Expected: the Epic T12 survives (the level gate is temporary), or the combine is refused.
- Actual: the button on the Epic row reads "Combine 3->Uncommon". Result: one Uncommon T1 Scout Jerkin; the Epic T12 and the Rare T5 are gone.
  The Sure? line does name it ("uses Epic T12 Dread Jerkin (soulbound, your best tier). They are gone after it"), so it is a guarded trap, not a silent loss.
- Evidence: `cyc26-beta-bag.js` line `COMBINE-LEVEL-GATED-EPIC` at all three sizes; `img/cyc26-beta-bag-combine-gated-1280.jpg`, `-after-1280.jpg`.
- Likely code: the survivor ranking in `realm.js` `combinePerType` / `_combineWearOk` treats "locked by level" like "can never wear" (class lock).

**M4. Salvage of the worn, heavily levelled weapon asks the same one-line question as any spare.**
- Steps: worn Epic T12 bow with Keen Lv 39, Blast Lv 38, Swift Lv 38 (about 10.8M dust and 10.8M shards spent). Forge > Salvage.
- Actual: "Salvage this item for 85 dust? It leaves your backpack. Soulbound items can be salvaged." No mention that it is equipped, that it carries levelled perks, or what was spent. Replace on the same item does warn ("loses Lv 39 ... 3.6M dust + 3.6M shards spent are not refunded").
- Evidence: `cyc26-beta-bag.js` line `salvage-worn-lv50-ask`; `img/cyc26-beta-bag-salvage-worn-ask-1280.jpg`. Code: `realm.js:5227` `salvage`, the confirm text in `_forgeDom`.

**M5 (balance). Enemy HP scaling outruns the real damage of forge levels.** See the balance section: the Lv 38 build killed Godlands creatures at half the rate of the unforged Epic build and fought each Trial boss slower than the Lv 10 build. One run per build, so treat it as a strong hint.

### Minor

- **m1. Reloading mid-run heals and teleports.** HP 50 of 152 before the reload, 140 after; the hero is back at the spawn (317 px away); `pos` is not in the save. XP and items persist. A reload is a free escape and heal. (`cyc26-beta-flows.js reload`.)
- **m2. Old-format save.** A save with only `shards, bestWave, kills, deaths, level 6, xp, items, nextUid, eq` plus Town keys loads without errors in world and wave mode; `coins`, `inventory`, `name` are untouched after a Realm write; an unknown item id is dropped silently. But the picker makes the player create a hero at Lv 1 while the HUD says Lv 6 (root: B1), and nothing explains the two levels.
- **m3. Text under 12 px.** Shop rarity word `.rar` 11 px (all sizes); item perk lines `.rm-afx-i` 11 px in bag rows and under the forge ("Venom +12% status chance", "Fleet +11 speed", the forged perk lines); coach text `.mm-coach-text` 11 px at 195 wide.
- **m4. 195x422.** The HUD fills more than half of the screen and its chips sit over the hero in the middle (`img/cyc26-beta-touch-hud-195.jpg`). The death card shows "Try again" but "Leave" starts below the fold (`cyc26-beta-death-card-195.jpg`). Everything stays tappable (all targets 44 px or more, no sideways scroll), sticks 3 px apart.
- **m5. Stale second tab.** After tab A combines three charms, tab B's open backpack still lists the three consumed charms until its next action. Tapping Sell on a ghost row does nothing; no duplicate, no loss, the stored save stays right. (`cyc26-beta-flows.js tabs`, `img/cyc26-beta-tabs-stale.jpg`.)
- **m6. Trial with a full pack.** Boss drops are sold ("Backpack full: sold Warding Ring +15", "sold Smite +35") while the panel says "Every drop is already in your pack"; the float texts overlap (`img/cyc26-beta-play-trial-end-mid.jpg`).
- **m7. Levels that buy nothing are still sold.** Keen reaches 100% crit near Lv 19, yet Lv 39 -> 40 is offered for 902.8K dust + 902.8K shards with an honest but easy to miss "Damage/s 234.6 -> 234.6 (+0%)". Blast always shows +0% Damage/s. No "at cap" note.
- **m8. Wallet cap.** Dust and shards above 9 999 999 are cut silently by the save cleaner (`realm.js:487`). One perk to Lv 50 costs about 42M in total.
- **m9. Wording.** "Gear total: ... LCK +100% (affix power +572.9%, soft cap)": "soft cap" next to an uncapped system. The bag's 1280 row puts the rarity badge, the icon, the tier badge and the name on four stacked lines, and on a T12 row the "Already Epic" button runs past the right edge of the card (`img/cyc26-beta-town-then-realm-1280.jpg`). The gear total line does name the Epic charm extra ("-5% dash cooldown"), which is the only check I made of the cooldown extras.
- **m10. No sort or filter in the bag.** Rows are 130 to 270 px tall at 390 wide, so 24 items are several thousand px of scroll; it will matter more with the 60-item bag being built. Bag cap on this tip: 24 ("24 / 24 items", `RM_BACKPACK = 24`).
- **m11. Shop closes to the game.** Opened from the backpack's Shop button, the shop's close button returns to the running game (unpaused), not to the backpack.
- **m12. Coach.** The counter jumps from "2 / 6" to "4 / 6" (the bag step is skipped without a word). Step 5 ("Walk into a glowing portal") then stays for the whole first session. A `?test=1` page hides the coach unless `tutorial=1`.
- **m13. Lv 5 dash card.** In the simulated-time run it opened over another hint box during a fight (HP 53 of 145, enemies firing; real-time behaviour not checked), and a "New best tier: T4 Mage Robe" toast praised a robe the Ranger cannot wear (`img/cyc26-beta-shore-dashcard.jpg`). The card itself works: Quick -> 2.7 s, stored, kept after reload.
- **m14. Silent altar.** While a raid boss is awake (boss bar "Frost Dragon") a ready Godlands altar does not wake and says nothing; the same when standing 4 tiles away just outside its zone. (Seen with the bot; by design in `realm-world.js:1300`, but there is no feedback.)
- **m15. Event banner.** "Midlands swarm in 20 s (Midlands, see the map)" covers the middle of the screen during a fight (`img/cyc26-beta-play-final-bag.jpg`).

### Checked and fine

- Equip in all four slots with real clicks: damage 1.6 -> 2.61, HP 188 -> 213, guard 0 -> 1, speed 235 -> 237; Stats tab and "Gear total" agree; compare line "Before -> after" updates on tap.
- Class lock ("Heavy") and level gates ("Lv 20", "Lv 16") are disabled 44 px buttons with the reason on them. T12 shows the soulbound link icon.
- Sell: plain item at once; a worn item asks "Sure? Sell +3" first. Pack full at 24: a plain drop is sold with a toast (+15), a T12 upgrade stays on the ground ("make room for Leaf Volley T12").
- Shop: Common 24, Uncommon 56, Rare 96; armour rows scout / ranger / warden; bow rows; one tap buys; pin star 44x44 and stored; too poor: "You need 86 more for the Rare Lucky Ring", nothing charged; pack full: "backpack full", nothing charged.
- Forge: perks 1 / 2 / 3 cost 150 / 300 / 450 dust + shards (T12 Epic); level ups 188, 234, 293, 366; "not enough" disables the buttons; Damage/s 61.1 -> 234.6 from Lv 1 to Lv 38-39 (no cap); armour Vital Lv 1 -> 2 gives HP 398 -> 429 as shown, Lv 31 = +200% HP (1055 HP); Replace warns and Cancel keeps the level; Salvage T7 Uncommon = 15 dust, T12 Epic = 85 dust; a T1 item says "Reforge opens at T7".
- Combine: three charms with the worn one -> Sure? -> the Rare is worn; worn Common T2 bow + Rare T9 forged bow + wand -> the Epic T9 bow is worn and keeps Keen; Cancel changes nothing; "Already Epic" blocks an Epic-led trio; rings never mix with charms; one Epic + three Commons: the Commons still combine.
- Death card (1280 / 390 / 195): zone, kills, shards, a survivor's cache item, Try again and Leave (44 px), no shards lost, deaths +1, Try again puts the hero back in play.
- Real touch: left stick moves, right stick fires, four ability buttons react, at 390 and 195. Esc menu: Resume, Pick hero, Hero stats, Restart run, Leave, Sound, Reduce motion, Aim assist, More settings.
- No page error, no console error, no NaN / Infinity in any save or stat dump, `db.attempts()` 0 in every script.

## Balance read (one bot run each; the bot neither dodges nor leads shots)

**Time per zone, fresh Thicket Ranger** (simulated seconds):

| Zone | Level | Time in zone | Kills/min | Shards/min | Notes |
|---|---|---|---|---|---|
| Shore | 1 -> 5 | 60 s | 23 | 132 | Lv 2 at 5 s, Lv 5 at 57 s |
| Midlands | 5 -> 10 | 170 s | 32 | 147 | then two altar fights took it to Lv 14 |
| Highlands | 14 -> 15 | 20 s sample | 21 | 207 | altar bosses 92 s and 118 s |
| Godlands | 18 -> 20 | 50 s sample | 31 | 394 | Lv 20 at 819 s total |

Whole run: 1016 s, 325 kills, 3834 shards (226 per minute), 59 items picked up, 30 sold, 8 salvaged, **53 dust** (about 3 per minute), 5 deaths.
The level cap (20) arrives in under 14 minutes even with 4 minutes lost on one boss; the four zones are over before the gear game starts.
Dust is the wall: the first perk on a T12 Epic costs 150 dust, levels 1 -> 10 on one perk 4838, 1 -> 38 about 3.6M. At the measured rate Lv 10 on a single perk is roughly 27 hours of play; Lv 38 is out of reach. (My bot salvaged only spare tiered items; a player who salvages everything earns more, I did not measure that.)

**Boss time to kill**

| Build (Lv 20 ranger) | Enemy HP scale | Godlands kills in 60 s | Shadow Hydra | Treant Elder | Trial of Six, per boss | Trial HP left / deaths |
|---|---|---|---|---|---|---|
| low: Uncommon T8 bow + armour, no forge | 1.00 | 29 (1 death) | 54 s (990 HP) | 58 s | 36-40 s | 5 deaths: a real run fails |
| mid: Epic T12 set, no forge | 1.00 | 61 | 74 s (990 HP) | 10 s | 22-24 s | 120 of 406 HP at the end, 0 deaths |
| l10: Keen / Swift / Leech Lv 10, Vital Lv 10 | 1.57 | 43 | 38 s (1557 HP) | 6 s (375 HP) | 18-20 s | 683 of 704 HP, 0 deaths |
| l38: the same perks Lv 38, Vital Lv 30 | 2.57 | 31 | not fought (m14) | 20 s (611 HP) | 20-24 s | 1100 of 1164 HP, 0 deaths |

Fresh-run altar bosses (Common T6 bow, later Rare T10): Sand Titan 44 s, Clockwork Golem 92 s, Storm Harbinger 118 s, Shadow Hydra 50 s, Void Maw 108 s.

Reading:
- The scaling works as a mechanism (`_hsc` 1.57 and 2.57, plain creatures 148 -> 233 -> 380 HP, bosses too).
- It overshoots: the forge panel promises 61 -> 235 Damage/s (x3.8) for Lv 38, but Trial fights got slower than at Lv 10 and creature kills per minute halved against the unforged Epic set.
  Likely contributors: the threat ratio counts Keen levels past 100% crit and Leech, which add no damage. Investing 10M+ makes the world tougher without making the hero faster.
- Survival is solved long before that: from Lv 10 perks (Leech + Vital) a bot that never dodges walks through all six Trial bosses at nearly full HP.
- The low and mid Hydra times (54 s vs 74 s) show how noisy one bot run is; do not read small differences.

**Wave mode** (fresh, no hero, 7 simulated minutes): wave 9, best wave 8, one boss kill, Lv 6, 349 shards, 15 items, 5 bot deaths. No errors.

**First-minute risk on a phone**: in one of two 390-wide runs a fresh Frostcaller (83 HP) died 30 real seconds in to a Water Elemental with a naive walk-up-and-shoot touch pattern (7 kills, Lv 2). The death card and the low-HP toast ("Walk away from enemies ... you heal") both appeared as designed.
