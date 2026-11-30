// Cycle 26 fix1 (beta M1): the Town's "Quick arena" must never take off Realm gear it does not understand.
// Before: the Town arena (old rules, no hero, no tiered class weapons) cleaned a worn `wpn_` T12 bow out of eq at load and its first save wrote
// that, so back in the Realm the weapon slot showed the default bolt (damage 6.74 -> 1.6). The owner keeps the Town's old rules; the fix only
// makes the Town read-only for slots holding such gear.
//  1. Town joined OFFLINE (offlineStub, ADMIN bot), the gate menu, a REAL click on "Quick arena (one room)": a save write (a shard, the arena's
//     own onSave) keeps the stored eq.weapon / eq.armor / eq.charm, and the forged perks of the bow are untouched.
//  2. A real click on Equip for a Spark Wand in the Town backpack is refused while the Realm bow is worn (stored eq.weapon still the bow);
//     a charm the Town understands still equips by the old rule (eq.charm changes, nothing else).
//  3. The Realm world page with the same storage: the bow is still worn and the damage is the bow's, not the bare bolt's.
// db.attempts() === 0 asserted. Run: BASE=http://localhost:9115/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc26-town-keep-eq.test.js
const { chromium } = require('playwright');
const { check, done, offlineStub, exposeGame, joinOffline } = require('./helpers');
const G = require('../shared/mm-gear.js');
const BASE = process.env.BASE || 'http://localhost:8440/game/index.html';
const ORIGIN = BASE.replace(/\/game\/index\.html.*$/, '');
const BOW = { n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3, f: { id: 'keen', v: 0.081, l: 7 }, fx: [{ id: 'swift', v: 0.054, l: 4 }, { id: 'leech', v: 0.032 }] };
const realm = { shards: 400, dust: 300, bestWave: 6, kills: 10, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, nextUid: 40,
  items: [BOW, { n: 2, id: G.armorId('light', 12), r: 3, t: 12, a: 7, f: { id: 'vital', v: 0.108, l: 5 } }, { n: 3, id: 'swiftcharm', r: 3 }, { n: 4, id: 'heartcharm', r: 0 }, { n: 7, id: 'sparkwand', r: 0 }],
  eq: { weapon: 1, armor: 2, charm: 3 } };
const prof = { v: 1, heroes: [{ id: 'h-1', name: 'ranger', cls: 'ranger', level: 20, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] }], stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null };
const stored = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('pixeltown-save-v1') || '{}').realm) || {});

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const db = await offlineStub(ctx);
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await exposeGame(page);
  await page.addInitScript(([v, p2]) => { if (!sessionStorage.c26f) { sessionStorage.c26f = '1'; localStorage.setItem('pixeltown-save-v1', v); localStorage.setItem('pixeltown-mm-v1', p2); localStorage.setItem('pixeltown-mm-active-v1', JSON.stringify({ v: 1, heroId: 'h-1' })); } }, [JSON.stringify({ realm }), JSON.stringify(prof)]);
  await page.goto(BASE); await joinOffline(page, 'ADMINfix'); await page.waitForTimeout(1200);
  await page.evaluate(() => window.__g.scene.getScene('Town').openRealmGateMenu()); await page.waitForTimeout(600);
  await page.click('#realm-menu-solo'); await page.waitForFunction(() => { const a = window.__g.scene.getScene('Town').realm; return a && a.active; }, null, { timeout: 30000 }); await page.waitForTimeout(800);
  const town = await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.setPaused(true); a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((b) => { b.active = false; }); a.save.shards += 1; a.onSave(a.save); if (a.flushSave) a.flushSave(); return { eq: Object.assign({}, a.save.eq), cls: a.heroClass() }; });
  const s1 = await stored(page);
  check('1 the Town arena keeps its old rules (no hero, the bow is not worn here)', town.cls === null && !town.eq.weapon, JSON.stringify(town));
  check('1 a Town save write keeps the Realm bow, armour and charm worn in storage', s1.eq && s1.eq.weapon === 1 && s1.eq.armor === 2 && s1.eq.charm === 3 && s1.shards === 401, JSON.stringify(s1.eq) + ' ' + s1.shards);
  const bow1 = (s1.items || []).find((x) => x.n === 1);
  check('1 the bow keeps its tier, perk and stacked perks', bow1 && bow1.t === 12 && bow1.f && bow1.f.l === 7 && Array.isArray(bow1.fx) && bow1.fx.length === 2, JSON.stringify(bow1));
  // 2: real clicks in the Town backpack
  if (await page.evaluate(() => document.getElementById('realm-backpack').classList.contains('hidden'))) { await page.click('#realm-bp-btn').catch(() => page.keyboard.press('b')); await page.waitForTimeout(600); }
  const click = async (sel) => { await page.evaluate((q) => { const b = document.querySelector(q); if (b) b.scrollIntoView({ block: 'center' }); }, sel); return page.click(sel, { timeout: 6000 }).then(() => true).catch(() => false); };
  await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; window.__calls = []; const e0 = a.equip; a.equip = function (u) { const r = e0.apply(this, arguments); window.__calls.push([u, r]); return r; }; });
  const calls = () => page.evaluate(() => window.__calls.slice());
  const c = await click('#realm-bp-list button[data-act="equip"][data-uid="4"]'); await page.waitForTimeout(500);
  await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.onSave(a.save); if (a.flushSave) a.flushSave(); });
  const s3 = await stored(page); const k3 = await calls();
  check('2 a charm the Town understands still equips by the old rule (real click)', c && k3.length === 1 && k3[0][0] === 4 && k3[0][1] === true && s3.eq.charm === 4 && s3.eq.weapon === 1 && s3.eq.armor === 2, JSON.stringify({ c, k3, eq: s3.eq }));
  if (await page.evaluate(() => document.getElementById('realm-backpack').classList.contains('hidden'))) { await page.click('#realm-bp-btn').catch(() => page.keyboard.press('b')); await page.waitForTimeout(600); }
  const w = await click('#realm-bp-list button[data-act="equip"][data-uid="7"]'); await page.waitForTimeout(500);
  await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.onSave(a.save); });
  const s2 = await stored(page); const t2 = await page.evaluate(() => Object.assign({}, window.__g.scene.getScene('Town').realm.save.eq)); const k2 = await calls();
  check('2 a real Equip click on a Spark Wand is refused while the Realm bow is worn', w && k2.length === 2 && k2[1][0] === 7 && k2[1][1] === false && s2.eq.weapon === 1 && !t2.weapon, JSON.stringify({ w, k2, stored: s2.eq, town: t2 }));
  await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.equip(3); a.onSave(a.save); }); // put the swift charm back for part 3
  // 3: back in the Realm world
  const rp = await ctx.newPage(); rp.on('pageerror', (e) => errors.push('realm: ' + e.message));
  await rp.goto(ORIGIN + '/game/games/mad-maze/index.html?test=1&mode=world&seed=12345');
  await rp.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 60000 }); await rp.waitForTimeout(1000);
  const r = await rp.evaluate(() => { const a = window.__mm.arena; const c1 = a._calcStats(); const bare = a._calcStats({ noGear: true }); return { cls: a.heroClass(), eq: Object.assign({}, a.save.eq), dmg: c1.dmg, bare: bare.dmg }; });
  check('3 back in the Realm the T12 bow is still worn and adds its damage', r.cls === 'ranger' && r.eq.weapon === 1 && r.eq.armor === 2 && r.dmg > r.bare * 2, JSON.stringify(r));
  check('no page errors', errors.length === 0, errors.join(' | '));
  check('no database attempts (db.attempts() === 0)', db.attempts() === 0, String(db.attempts()));
  await ctx.close(); await browser.close();
  done();
})().catch((e) => { console.error(e); process.exitCode = 1; });
