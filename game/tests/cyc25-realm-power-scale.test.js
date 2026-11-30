// Cycle 25 L (late-game difficulty for uncapped DPS): on the real Mad Maze Realm page, enemy / boss HP grows with the power forge LEVELS add, and only
// that; the player's stats are untouched and rewards stay tied to the unscaled enemy.
//  - uninvested (a T9 Rare Spark Wand with a level-1 forged Swift): threat ratio 1, enemyHpScale 1, a wave-5 boss and a wave mob have EXACTLY the
//    ?scale=0 and the ?stack=0 HP (today's numbers);
//  - a Lv 50 build (T12 Epic Spark Wand, Swift / Keen / Pierce at level 50): the hero's stats are byte-identical with ?scale=0 (power untouched); the boss
//    and mobs get HP x hpScale(ratio) (> 1); the boss time-to-kill (HP / damage/s) stays in a window: slower than without the scale, still faster than
//    the same build at level 1 (investing pays), and at least 0.6x the level-1 time (the boss is not trivialised);
//  - a scaled mob killed through the real _hitEnemy pays exactly the shards of an unscaled kill;
//  - ?scale=0 with the Lv 50 build: HP exactly today's.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-realm-power-scale.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: eq || { weapon: 1 } });
const LOW = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }];
const HI = [{ n: 1, id: 'sparkwand', r: 3, t: 12, a: 4, sig: 'venom', f: { id: 'swift', v: 0.054, l: 50 }, fx: [{ id: 'keen', v: 0.081, l: 50 }, { id: 'pierce', v: 1, l: 50 }] }];

async function open(browser, query, items, cls) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
    [MM, prof([hero('h-1', cls || 'rogue', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, Array.isArray(items) ? realm(items) : realm(items.items, items.eq)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a.markStatsDirty(); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
// measure(page) -> the hero stats, the threat ratio / HP scale, a wave-5 boss and a wave-1 aimed mob's HP, and the shards of one real kill
const measure = (page) => page.evaluate(() => {
  const a = window.__mm.arena; const s = a._calcStats();
  const clear = () => a.enemies.forEach((e) => { e.active = false; });
  clear(); a.run.wave = 5; const b = a._spawnBoss(); const boss = { maxHp: b.maxHp, hp: b.hp, hp0: b._hp0, f: b._hsc }; clear();
  a.run.wave = 1; const m = a.spawnEnemy('aimed', 200, 200); const mob = { maxHp: m.maxHp, hp0: m._hp0 };
  const sh0 = a.save.shards, k0 = a.save.kills, xp0 = a.save.xp + a.save.level * 1e6; m.invuln = 0; a._hitEnemy(m, m.hp + 1, false, true);
  const kill = { shards: a.save.shards - sh0, kills: a.save.kills - k0, dead: !m.active, xp: a.save.xp + a.save.level * 1e6 - xp0 }; clear();
  const st = JSON.parse(JSON.stringify(s));
  return { B: MMGearStack.THREAT_B, st, dps: a._gearDps(s), r: a._threatR, ctx: a._critCtx ? a._critCtx() : null, style: a.weapon ? a.weapon.id || a.weapon.style || 'wpn' : null, f: a.enemyHpScale(), boss, mob, kill, bossFormula: Math.ceil(RM_BOSS_HP + RM_BOSS_HP_TIER * 0), scaleOn: typeof RM_SCALE_ON !== 'undefined' && RM_SCALE_ON };
});

(async () => {
  const browser = await chromium.launch();
  const errs = [], dbs = [];
  const run = async (q, items, cls) => { const P = await open(browser, q, items, cls); const m = await measure(P.page); errs.push(...P.errors); dbs.push(P.db); await P.ctx.close(); return m; };
  const low = await run('', LOW), lowOff = await run('&scale=0', LOW), lowStk = await run('&stack=0', LOW);
  const hi = await run('', HI), hiOff = await run('&scale=0', HI);
  // the same Lv 50 wand with every perk at level 1 (what the build was before levelling)
  const HI1 = JSON.parse(JSON.stringify(HI)); delete HI1[0].f.l; HI1[0].fx.forEach((p) => { delete p.l; });
  const hi1 = await run('', HI1);

  // cycle 26 fix3: the beta tester's three Lv 20 ranger builds (cyc26-beta-play.js `ttk`): T12 Epic Triple Shot bow + T12 light armour + Epic charm / ring;
  // mid = no forge, l10 / l38 = Keen / Swift / Leech at level 10 / 38 (Vital Lv 10 / 30 on the armour); l1 = the same perks at level 1.
  const perk = (l) => (l > 1 ? { f: { id: 'keen', v: 0.081, l }, fx: [{ id: 'swift', v: 0.054, l }, { id: 'leech', v: 0.032, l }] } : { f: { id: 'keen', v: 0.081 }, fx: [{ id: 'swift', v: 0.054 }, { id: 'leech', v: 0.032 }] });
  const beta = (l, vl) => ({ items: [Object.assign({ n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 }, l ? perk(l) : {}), Object.assign({ n: 2, id: 'arm_light_dread', r: 3, t: 12, a: 7 }, vl ? { f: vl > 1 ? { id: 'vital', v: 0.108, l: vl } : { id: 'vital', v: 0.108 } } : {}), { n: 3, id: 'heartcharm', r: 3 }, { n: 4, id: 'wardring', r: 3 }], eq: { weapon: 1, armor: 2, charm: 3, ring: 4 } });
  const bMid = await run('', beta(0, 0), 'ranger'), bL1 = await run('', beta(1, 1), 'ranger'), bL10 = await run('', beta(10, 10), 'ranger'), bL38 = await run('', beta(38, 30), 'ranger'), bL38Off = await run('&scale=0', beta(38, 30), 'ranger');
  const bt = (m) => m.boss.maxHp / m.dps;
  check('beta ranger: the Triple Shot style is the fire path (crit cap 50% incl. its own 5%)', [bMid, bL10, bL38].every((m) => m.style && m.ctx && m.ctx.critCap === 0.5 && m.ctx.crit0 === 0.05), JSON.stringify([bMid.style, bMid.ctx]));
  check('beta ranger, no forge and level-1 perks: ratio 1, boss / mob HP exactly the formula (today)', bMid.r === 1 && bMid.f === 1 && bL1.r === 1 && bL1.f === 1 && bMid.boss.maxHp === bMid.bossFormula && bL1.boss.maxHp === bMid.bossFormula && bMid.mob.maxHp === low.mob.maxHp);
  check('beta ranger: the threat ratio IS the forge panel damage/s gain over the same perks at level 1 (Lv 10 and Lv 38)', [bL10, bL38].every((m) => m.r > 1 && Math.abs(m.r - m.dps / bL1.dps) < 1e-9), JSON.stringify({ r10: bL10.r, g10: bL10.dps / bL1.dps, r38: bL38.r, g38: bL38.dps / bL1.dps }));
  check('beta ranger: boss time-to-kill strictly falls no forge > Lv 1 > Lv 10 > Lv 38 (the cycle 25 ratio had Lv 38 slower than Lv 10)', bt(bMid) > bt(bL1) && bt(bL1) > bt(bL10) && bt(bL10) > bt(bL38), [bMid, bL1, bL10, bL38].map(bt).map((x) => x.toFixed(3)).join(' > '));
  check('beta ranger Lv 38: ?scale=0 stats byte-identical, HP today; scaled HP = ceil(today x hpScale(ratio))', JSON.stringify(bL38.st) === JSON.stringify(bL38Off.st) && bL38Off.f === 1 && bL38Off.boss.maxHp === bMid.bossFormula && bL38.boss.maxHp === Math.ceil(bL38Off.boss.maxHp * bL38.f) && Math.abs(bL38.f - Math.exp(bL38.B * Math.log(bL38.r))) < 1e-9);
  console.log('beta', JSON.stringify([['mid', bMid], ['l1', bL1], ['l10', bL10], ['l38', bL38]].map(([k, m]) => ({ k, r: +m.r.toFixed(4), f: +m.f.toFixed(4), dps: +m.dps.toFixed(3), bossHp: m.boss.maxHp, mobHp: m.mob.maxHp, ttk: +bt(m).toFixed(3) }))));
  check('uninvested: threat ratio 1, enemyHpScale 1, scaling on by default', low.r === 1 && low.f === 1 && low.scaleOn === true, JSON.stringify({ r: low.r, f: low.f }));
  check('uninvested: boss and mob HP exactly the ?scale=0 and the ?stack=0 numbers (today), boss = the classic formula', low.boss.maxHp === lowOff.boss.maxHp && low.boss.maxHp === lowStk.boss.maxHp && low.mob.maxHp === lowOff.mob.maxHp && low.mob.maxHp === lowStk.mob.maxHp && low.boss.maxHp === low.bossFormula,
    JSON.stringify({ low: [low.boss, low.mob], off: [lowOff.boss, lowOff.mob], stk: [lowStk.boss, lowStk.mob] }));
  check('uninvested: hero stats identical with ?scale=0', JSON.stringify(low.st) === JSON.stringify(lowOff.st));
  check('level-1 perks (no levels): ratio 1, boss HP unchanged', hi1.r === 1 && hi1.f === 1 && hi1.boss.maxHp === hi1.bossFormula);
  check('Lv 50: hero stats byte-identical with ?scale=0 (the player\'s power is never touched)', JSON.stringify(hi.st) === JSON.stringify(hiOff.st) && hi.dps === hiOff.dps);
  check('Lv 50: threat ratio > 1, enemyHpScale = MMGearStack.hpScale(ratio) > 1', hi.r > 1 && hi.f > 1 && Math.abs(hi.f - Math.exp(hi.B * Math.log(hi.r))) < 1e-9 && hi.B > 0 && hi.B < 1, JSON.stringify({ r: hi.r, f: hi.f }));
  check('Lv 50: boss and mob HP = ceil(unscaled x scale), unscaled = ?scale=0 HP', hi.boss.hp0 === hiOff.boss.maxHp && hi.boss.maxHp === Math.ceil(hiOff.boss.maxHp * hi.f) && hi.boss.hp === hi.boss.maxHp && hi.mob.maxHp === Math.ceil(hiOff.mob.maxHp * hi.f) && hiOff.boss.maxHp === hiOff.bossFormula,
    JSON.stringify({ hi: [hi.boss, hi.mob], off: [hiOff.boss, hiOff.mob] }));
  const ttk = (m) => m.boss.maxHp / m.dps, t1 = ttk(hi1), tOff = ttk(hiOff), tOn = ttk(hi);
  check('Lv 50 boss TTK window: slower than unscaled, faster than the same build at level 1, >= 0.6x the level-1 time', tOn > tOff * 1.3 && tOn < t1 && tOn >= 0.6 * t1, JSON.stringify({ t1, tOff, tOn, dps1: hi1.dps, dps: hi.dps }));
  check('rewards: a scaled mob killed through _hitEnemy pays exactly the shards / XP of an unscaled kill', hi.kill.dead && hi.kill.kills === 1 && hi.kill.shards === hiOff.kill.shards && hi.kill.xp === hiOff.kill.xp && hi.kill.shards > 0, JSON.stringify({ on: hi.kill, off: hiOff.kill }));
  check('?scale=0 with the Lv 50 build: ratio ignored, HP exactly today\'s', hiOff.f === 1 && hiOff.boss.maxHp === low.bossFormula && hiOff.mob.maxHp === low.mob.maxHp);
  check('no DB traffic (db.attempts() === 0) in every page', dbs.every((d) => d.attempts() === 0));
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  console.log('numbers', JSON.stringify({ ratio: hi.r, scale: hi.f, bossHp: [hiOff.boss.maxHp, hi.boss.maxHp], ttk: { lv1: t1, lv50: tOff, lv50scaled: tOn } }));
  await browser.close();
  done();
})();
