# Research: a "Dead Frontier"-type zombie survival game (web, mobile + desktop)

Status: RESEARCH ONLY. No code, no art, no plan to ship has been started. Written 2026-11-29.
How to read it: facts that a source supports are marked **[S]** with a link in the Sources list. Anything marked **[Idea]** is a design suggestion of mine, not something I found. Anything marked **[Unverified]** is a claim I could not confirm. The searches returned thin detail on Dead Frontier's inner mechanics, so the "what to build" parts below are mostly synthesis.

## 1. What Dead Frontier is (what the sources support)

- A free-to-play, browser-based survival-horror MMO set in a zombie-infested post-apocalyptic city. **[S: Wikipedia, mmohuts]**
- The original is a top-down, browser-based 2D game; the sequel, Dead Frontier 2, is 3D, third-person, built on Unity (not Unreal), and has mixed reviews. **[S: mmohuts, Steam, mmos.com]**
- Structure: safe **outposts** (market, bank, services) and dangerous areas around them; zombies get more plentiful and more dangerous the further you roam from the outpost. **[S: Wikipedia, mmohuts]**
- Co-op: players fight hordes together, and there is an outpost-attack co-op mode. **[S: Wikipedia, mmohuts]**
- Missions: random tasks such as delivery or extermination for cash and experience. **[S: mmohuts review]**
- Resource management is central: ammo, medical items and food run out at the worst moment. **[S: review]**
- Death is expensive (community wiki): you lose the cash you carried, most XP gained since leaving the outpost, and wake up wounded at the outpost. **[S, informal]**
- Economy: a player market existed early (a "Mega Mall" in 2008, later replaced by a new market system); inventory was reworked and private trading added in 2009. **[S: Wikipedia]**
- Gear: **implants** give permanent small boosts only while kept in a dedicated implant slot, not in the general inventory; chance-to-find bonuses on weapons and armour act as multipliers; sources include a credit shop, crafting, loot and seasonal events. **[S: Dead Frontier fandom wiki]**
- Monetisation: a Gold Membership with a credit system that lets paying players influence mechanics. **[S: Wikipedia]**
- Dead Frontier 2 reviewers praise the atmosphere and the player-driven economy, and criticise samey locations and enemies, a core loop that turns repetitive, and no real tutorial. **[S: mmohuts, mmos.com]**
- **[Unverified]** "Fortitude" (a stat name in your brief): no source I found confirms it. Fairview as the setting of the sequel came only from a low-quality page.

## 2. What makes the genre work (the loop)

**[Idea]**, based on the facts above:

1. **Hub (outpost)**: safe. Bank, market, crafting, missions, implants, party finder.
2. **Run**: leave the hub with a limited kit, scavenge, fight, complete a mission. Danger rises with distance.
3. **Risk**: what you carry is at risk; what you banked is safe. This is the tension that drives everything.
4. **Return**: extract, sell, craft, bank, upgrade. Then go further.
5. **Social layer**: co-op runs, outpost defence events, a player market.

Why it holds attention: risk-versus-reward on every trip, scarcity of ammo and healing, gear progression that pays back in survivability. Why it fails (from the DF2 reviews): repetitive locations, samey loops and no onboarding. So the design must vary runs (zone modifiers, events, bosses) and teach in the first minutes.

## 3. Gameplay systems to consider

**[Idea]**, each marked with the reason:

- **Zones by distance** from the hub, with enemy tiers and loot tiers that scale (the DF idea that danger grows with distance).
- **Weapons and ammo**: a few weapon families (pistol, SMG, shotgun, rifle, melee), ammo as a consumed resource, jams or reloads for tension.
- **Healing and hunger**: keep it light (DF2 reviewers say survival needs felt like inventory chores). Prefer one or two pressures over five.
- **Inventory grid with weight or slots**: the "what do I carry" decision is the core of risk.
- **Bank vs carried cash**: lose a share of carried cash and unbanked loot on death; never lose gear you equipped or banked (a softer version of DF's harsh penalty, which suits a younger audience).
- **Implants-style permanent boosts** that only work when slotted: a cheap way to give long-term progression without adding more stats.
- **Missions**: delivery, extermination, escort, rescue, timed; short, stackable.
- **Outpost defence events**: scheduled hordes where everyone online helps; good for community and for a shared goal.
- **Crafting and repair**: a sink that also makes loot feel useful.
- **Classes or builds**: optional; the DF-style approach is gear-driven, not class-driven.

## 4. UI (screens and HUD)

**[Idea]**:

Hub screens: Outpost map (buildings as buttons), Inventory/Equipment, Market (search + price history), Bank, Crafting, Missions board, Party/Social, Settings.

Run HUD (kept minimal): health, ammo/weapon, a small minimap or compass, mission tracker, quick-use slots (heal, food), extract/leave button, a danger indicator for the current zone.

UI principles that suit this genre:
- Show **what is at risk** at all times (carried cash and loot counter).
- One-glance **inventory compare** (before/after) when picking up or equipping.
- A short, interactive **first-run tutorial** (the DF2 reviewers' main complaint was the lack of one).
- Market with **price history** (sources on MMO economies recommend showing historical prices so players can judge value).

## 5. One game for mobile and desktop

Findings from the control and UI sources, then **[Idea]** applications.

**Controls (sources):**
- Browsers: stop default touch behaviour on the game area (`touch-action: none`, `preventDefault()`), otherwise the canvas scrolls or drags the page. **[S: MDN, Phaser guide]**
- A **floating** virtual stick (appears where the thumb first lands, restricted to the left side) avoids conflicts with buttons. **[S: Phaser joystick article]**
- Virtual sticks hide part of the screen and have no tactile feedback; dual-stick layouts are the worst for this. **[S: 2017 study, Game Developer]**
- **Auto-aim** lets a player play with one hand and lowers the barrier; advanced players still want a second stick, and sticky aim alone was not enough in one postmortem. **[S: reviews, postmortem]**
- Make the fire button large and near the aiming thumb. **[S: Game Developer]**
- Map touch, keyboard, mouse and gamepad to the **same intents**; one gesture should be one predictable action. **[S: input-pattern guides]**
- Offer **layout options**: in one study each of four layouts was used by about 25% of players. **[S: accessibility guideline]**

**Applying it:**
- **Input layer**: define intents (move, aim, fire, reload, use item, interact, open inventory) and map them from keyboard + mouse (desktop), gamepad, and touch. Keep the game logic input-agnostic.
- **Mobile default**: floating left stick to move; right side a large fire button with **auto-aim assist** (aim at the nearest threat in a cone), and an optional right stick for manual aim. Quick-use slots near the right thumb, inventory behind a button.
- **Desktop default**: WASD + mouse aim and click to fire; number keys for quick-use; tooltips and hover compare in inventory.
- **Responsive layout**: one design with breakpoints (phone portrait, phone landscape, tablet, desktop). The inventory is a grid on desktop and a full-screen panel on phone. Test at tiny sizes (this repo already tests at 195x422, 390x844 and 1280x720).
- **Performance**: cap on-screen sprites and enemy counts, pool bullets and effects, measure per-frame work (this repo's Town cull work shows how fast object counts become the bottleneck on weak phones).
- **PWA / installable**: a web app that can be added to the home screen gives a near-native feel on mobile without an app store.
- **Accessibility**: remappable keys, one-handed mode, adjustable text size (min 12 px), reduce-motion switch.

## 6. Economy (sources: MMO economy articles)

- Every **faucet** (monster drops, mission rewards, vendor sales) needs a matching **sink**, or inflation follows. Soft sinks (player-to-player transfers) do not remove value; true sinks do (listing fees and a cut of each sale on the market, repair costs, crafting fees, risk of loss on death). **[S]**
- Survival-genre sinks: make wealth **perishable through risk** (carried loot can be lost). **[S]**
- Do not over-tax: harsh sinks from day one drive players away. **[S]**
- Show price history; let players adapt crafting to demand to avoid monopolies. **[S]**
- Ultima Online's economy suffered from hoarding and duping; EVE is the model of a player-priced economy. **[S]**
- **[Idea]** Start with a **closed, single-player-first economy** (fixed vendor prices) and add the player market later, once duplication and cheating protections exist.

## 7. Risks and constraints

- **IP**: do not copy Dead Frontier's names, art, maps or item lists. Use original setting, names and art (this repo's rule is original art only).
- **Monetisation**: Dead Frontier sells influence over mechanics through credits; pay-to-win drives players away. A cosmetics-only model is safer.
- **Audience and safety**: a zombie theme with a younger audience means a PG tone (no gore close-ups), no open chat by default, and no real-money trading.
- **Live backend rules of this project**: any multiplayer part must not write to the live Firebase from scripts or tests; a separate database, or an offline-first mode, would be needed for experiments.
- **Scope**: a persistent online economy plus real-time co-op is a large build; the sequel's mixed reception shows that polish and onboarding matter more than feature count.
- **Cheating**: any trade or currency system needs server-side validation; a browser client can be modified.

## 8. Suggested next steps (if you want to go further)

1. Decide the pitch: single-player run-based game first, or online co-op/market from day one.
2. Prototype the core loop only: hub, one zone, one weapon family, extract-or-die risk, inventory grid. No networking.
3. Build the input layer for touch and desktop at the same time, and test it on small screens.
4. Add missions, crafting and a vendor economy.
5. Only then add online features (party co-op, market) behind a server-side-validated backend.
6. A research gap to close first: hands-on play of Dead Frontier 2D and DF2, and the Dead Frontier wiki's inventory, crafting and merchant pages (the searches did not return them).

## Sources

- [Dead Frontier (Wikipedia)](https://en.wikipedia.org/wiki/Dead_Frontier)
- [Dead Frontier (mmohuts)](https://mmohuts.com/game/dead-frontier) and [Dead Frontier review (mmohuts)](https://mmohuts.com/?p=34314)
- [Dead Frontier 2 (Steam)](https://store.steampowered.com/app/744900/Dead_Frontier_2/)
- [Dead Frontier 2 review (mmohuts)](https://mmohuts.com/news/dead-frontier-2-review) and [Dead Frontier 2 review (mmos.com)](https://mmos.com/review/dead-frontier-2)
- [Dead Frontier fandom wiki, implants page](https://deadfrontier.fandom.com/wiki/File:Calamity_Implant.png)
- [Dead Frontier 2D installation guide](https://files.deadfrontier.com/deadfrontier/deadfrontierclassic.html)
- [Mobile touch controls (MDN)](https://developer.mozilla.org/en-US/docs/Games/Techniques/Control_mechanisms/Mobile_touch)
- [A virtual joystick for Phaser (Phaser)](https://phaser.io/news/2025/12/i-built-the-best-virtual-joystick-for-phaserjs)
- [Touch controls: input patterns and feedback](https://cursa.app/en/page/touch-controls-for-mobile-games-input-patterns-and-feedback)
- [Virtual dual-stick controls usability (Game Developer)](https://gamedeveloper.com/design/virtual-dual-stick-controls-usability)
- [Everything I learned about dual-stick shooter controls (Game Developer)](https://gamedeveloper.com/design/everything-i-learned-about-dual-stick-shooter-controls)
- [Usability best practices for iOS twin-stick shooters (Game Developer)](https://gamedeveloper.com/design/usability-expert-offers-best-practices-for-ios-twin-stick-shooters)
- [Touchscreen game-control study (York University, 2017)](https://www.yorku.ca/mack/ec2017.html)
- [Game accessibility guidelines](https://gameaccessibilityguidelines.com/?p=1119)
- [Designing game economies: inflation, resource management, balance](https://medium.com/@msahinn21/designing-game-economies-inflation-resource-management-and-balance-fa1e6c894670)
- [Economy design in MMORPGs: inflation and player trade](https://dev.to/raiden_studio/economy-design-in-mmorpgs-how-to-manage-inflation-and-player-trade-mfp)
- [How virtual economies handle inflation in sandbox MMOs (Ten Ton Hammer)](https://www.tentonhammer.com/articles/how-virtual-economies-handle-inflation-in-modern-sandbox-mmos)
- [The F-words of MMOs: faucets (Game Developer)](https://gamedeveloper.com/design/the-f-words-of-mmos-faucets)
