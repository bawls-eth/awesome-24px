// Cycle 26 fix1 (beta B1, blocker): a hero made in the Realm's own hero picker must level with the Realm xp earned while playing it.
// Before: the stored hero stayed at level 1 for ever (no code raised it), so arena.heroLevel() was 1 at Realm Lv 20, the Trial of Six
// ("opens for heroes at level 20"), the 12 locked classes and the class passives never opened. The older tests seeded Lv 20 heroes directly.
//  P  Pure MMProfile: realmXp follows the Realm curve and never lowers; keepLevels (two tabs) keeps the higher level; soleHeroCatchUp lifts
//     only the only hero ever; an old hero without `rx` cleans to the same JSON (additive key).
//  A  Fresh storage, a REAL click on Thicket Ranger in the picker, xp through the arena's own _gainXp (the path every kill / pickup / boss uses)
//     to Realm Lv 20: arena.heroLevel() 20, stored hero level 20, MMEndgame.rushLadder ok, the Trial really starts, the class passives are on,
//     Riff Punk / Dusk Rogue / Saucer Trickster unlocked in the picker; still all true after a reload.
//  B  A second hero at account Lv 20 (two heroes, so nothing is lifted at load): it starts at 1 and levels on the Realm curve from its own xp.
//  C  Old saves: a two-hero profile without `rx` loads and is stored byte-identical (no xp gained); an old sole hero at Lv 1 next to an
//     account Lv 6 is lifted to 6 (the only hero the account's Realm xp can belong to), never above the account level.
//  D  Two Realm tabs on one profile: both add xp, the stored level is the sum's level and never goes down.
// Offline: blockDb + every WebSocket closed, the town stubbed; db.attempts() === 0 asserted.
// Run: BASE=http://localhost:9115/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc26-hero-level.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const P = require('../shared/mm-profile.js');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html';
const MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1', SAVE = 'pixeltown-save-v1';
const hero = (id, cls, level, extra) => Object.assign({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] }, extra || {});
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (o) => Object.assign({ shards: 0, dust: 0, bestWave: 0, kills: 0, deaths: 0, level: 1, xp: 0, items: [], nextUid: 1, eq: {} }, o || {});
// cycle 29 A3: the curve is 30 + 20 (L - 1) up to Lv 9, then round(190 x 1.25^(L - 9)) (pinned here explicitly, not read from the module)
const need = (lv) => (lv <= 9 ? 30 + 20 * (lv - 1) : Math.round(190 * Math.pow(1.25, lv - 9)));
const toLevel = (lv) => { let s = 0; for (let L = 1; L < lv; L++) s += need(L); return s; };

function pure() {
  const p0 = prof([hero('a', 'ranger', 1), hero('b', 'punk', 3)]);
  let r = P.realmXp(p0, 'a', 29); check('P realmXp: 29 xp keeps Lv 1 (need 30)', r.after === 1 && r.hero.rx === 29);
  r = P.realmXp(r.profile, 'a', 1); check('P realmXp: the 30th xp is Lv 2', r.before === 1 && r.after === 2 && r.hero.rx === 0);
  r = P.realmXp(p0, 'a', toLevel(20) + 500); check('P realmXp: capped at Lv 20, rx 0', r.after === 20 && r.hero.rx === 0);
  r = P.realmXp(p0, 'zz', 999); check('P realmXp: an unknown id changes nothing', r.hero === null && JSON.stringify(r.profile) === JSON.stringify(P.clean(p0)));
  const hi = P.realmXp(p0, 'b', toLevel(9) - toLevel(3) + 7).profile; // b to Lv 9, rx 7
  const kept = P.keepLevels(p0, hi); const kb = kept.heroes.find((h) => h.id === 'b');
  check('P keepLevels: a stale tab keeps the stored higher level and its xp', kb.level === 9 && kb.rx === 7, JSON.stringify(kb));
  const kept2 = P.keepLevels(hi, p0); check('P keepLevels: never lowers the writing tab', kept2.heroes.find((h) => h.id === 'b').level === 9);
  check('P clean: an old hero without rx cleans to the same JSON (additive)', JSON.stringify(P.clean(p0)) === JSON.stringify(P.clean(P.clean(p0))) && !('rx' in P.clean(p0).heroes[0]));
  check('P soleHeroCatchUp: two heroes are never lifted', P.soleHeroCatchUp(p0, 'a', 12, 5).changed === false);
  const one = prof([hero('a', 'ranger', 1)]);
  const cu = P.soleHeroCatchUp(one, 'a', 6, 40); check('P soleHeroCatchUp: the only hero is lifted to the account level and xp', cu.changed && cu.profile.heroes[0].level === 6 && cu.profile.heroes[0].rx === 40);
  check('P soleHeroCatchUp: never lowers a higher hero', P.soleHeroCatchUp(prof([hero('a', 'ranger', 9)]), 'a', 6, 0).changed === false);
  const hall = Object.assign(prof([hero('a', 'ranger', 1)]), { hall: [{ name: 'Old', cls: 'ranger', level: 20, fame: 3, how: 'fall' }] });
  check('P soleHeroCatchUp: not with a Hall of Heroes (the xp may be theirs)', P.soleHeroCatchUp(hall, 'a', 12, 0).changed === false);
}

async function open(browser, storage, query, ctx0) {
  const ctx = ctx0 || await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = ctx0 ? null : await blockDb(ctx);
  if (!ctx0) {
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>town' }));
  }
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (storage !== undefined) {
    await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
    await page.evaluate((st) => { localStorage.clear(); Object.keys(st || {}).forEach((k) => localStorage.setItem(k, typeof st[k] === 'string' ? st[k] : JSON.stringify(st[k]))); }, storage);
  }
  await page.goto(MAZE + (query || '?test=1&mode=world&seed=12345'));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { ctx, page, db, errors };
}
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), MM);
const gain = (page, n, step) => page.evaluate(([n, step]) => { const a = window.__mm.arena; let left = n; while (left > 0) { const v = Math.min(step, left); a._gainXp(v); left -= v; } if (window.__heroLv) window.__heroLv.flush(); return { acct: a.save.level, hero: a.heroLevel() }; }, [n, step]);

(async () => {
  pure();
  const browser = await chromium.launch();
  let total = 0;
  // A: the beta tester's blocker, end to end from the picker
  {
    const A = await open(browser, {}, '?test=1&mode=world&heropick=1&seed=12345'); const p = A.page;
    await p.waitForSelector('#realm-hero button[data-newcls="ranger"]', { state: 'visible', timeout: 30000 });
    await p.click('#realm-hero button[data-newcls="ranger"]');
    await p.waitForFunction(() => window.__mm.arena.heroClass() === 'ranger', null, { timeout: 15000 });
    const h0 = await stored(p);
    check('A the picker made a Lv 1 ranger (fresh player)', h0 && h0.heroes.length === 1 && h0.heroes[0].level === 1, JSON.stringify(h0 && h0.heroes));
    const mid = await gain(p, toLevel(5), 15);
    check('A Lv 5 in the Realm: the hero is Lv 5 too (not 1)', mid.acct === 5 && mid.hero === 5, JSON.stringify(mid));
    const end = await gain(p, toLevel(20) - toLevel(5) + 50, 25);
    const s = await stored(p);
    check('A Realm Lv 20: arena.heroLevel() is 20', end.acct === 20 && end.hero === 20, JSON.stringify(end));
    check('A Realm Lv 20: the stored hero is level 20', s.heroes[0].level === 20, JSON.stringify(s.heroes[0]));
    const t = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; a.setPaused && a.setPaused(false); const L = window.MMEndgame.rushLadder('x', a.heroLevel()); const st = w.rush.start(); const u = a._unl(); return { ok: L.ok, text: L.text, started: !!st, on: w.rush.state().on, unl: u ? Object.keys(u).length : 0 }; });
    check('A the Trial of Six opens and starts for this hero', t.ok && t.started && t.on, JSON.stringify(t));
    check('A class passives are on (unlock nodes aggregated)', t.unl > 0, JSON.stringify(t));
    await p.evaluate(() => { const w = window.__mm.world; try { w.rush.leave(); } catch (e) { /* ignore */ } window.__mm.arena.onSave(window.__mm.arena.save); });
    await p.reload(); await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 60000 }); await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ hero: window.__mm.arena.heroLevel(), acct: window.__mm.arena.save.level, ok: window.MMEndgame.rushLadder('x', window.__mm.arena.heroLevel()).ok }));
    check('A after a reload the hero is still Lv 20 and the Trial is open', r.hero === 20 && r.acct === 20 && r.ok, JSON.stringify(r));
    await p.evaluate(() => window.__mm.arena.openHeroPanel('pick')); await p.waitForTimeout(500);
    await p.evaluate(() => { const b = [...document.querySelectorAll('#realm-hero button')].find((x) => /new hero/i.test(x.textContent) && !x.disabled); if (b) b.click(); }); await p.waitForTimeout(500);
    const cards = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#realm-hero button[data-newcls]')].map((b) => [b.dataset.newcls, !b.disabled])));
    check('A the picker unlocks Riff Punk, Dusk Rogue and Saucer Trickster', cards.punk === true && cards.rogue === true && cards.trickster === true, JSON.stringify(cards));
    check('A no page errors', A.errors.length === 0, A.errors.join(' | '));
    total += A.db.attempts(); await A.ctx.close();
  }
  // B: a second hero at account Lv 20 levels on its own xp
  {
    const st = { [MM]: prof([hero('h-1', 'ranger', 20), hero('h-2', 'punk', 1)]), [ACTIVE]: JSON.stringify({ v: 1, heroId: 'h-2' }), [SAVE]: { realm: realm({ level: 20 }) } };
    const B = await open(browser, st); const p = B.page;
    const b0 = await p.evaluate(() => window.__mm.arena.heroLevel());
    check('B the second hero is not lifted at load (two heroes)', b0 === 1, String(b0));
    const g1 = await gain(p, 30, 30);
    check('B 30 xp at account Lv 20: the punk is Lv 2', g1.hero === 2 && g1.acct === 20, JSON.stringify(g1));
    const g2 = await gain(p, toLevel(20) - 30, 40); const s = await stored(p);
    check('B the second hero reaches Lv 20 on the Realm curve', g2.hero === 20 && s.heroes.find((h) => h.id === 'h-2').level === 20 && s.heroes.find((h) => h.id === 'h-1').level === 20, JSON.stringify(s.heroes.map((h) => [h.id, h.level, h.rx])));
    total += B.db.attempts(); await B.ctx.close();
  }
  // C: old saves
  {
    const old = prof([hero('h-1', 'ranger', 4), hero('h-2', 'herald', 1)]);
    const C = await open(browser, { [MM]: old, [ACTIVE]: JSON.stringify({ v: 1, heroId: 'h-2' }), [SAVE]: { realm: realm({ level: 6, xp: 10 }) } }); const p = C.page;
    const raw = await p.evaluate((k) => localStorage.getItem(k), MM);
    check('C an old two-hero profile is stored unchanged after the load', raw === JSON.stringify(old), raw);
    check('C its heroes keep their levels (none invented)', (await p.evaluate(() => window.__mm.arena.heroLevel())) === 1);
    total += C.db.attempts(); await C.ctx.close();
    const C2 = await open(browser, { [MM]: prof([hero('h-1', 'ranger', 1)]), [ACTIVE]: JSON.stringify({ v: 1, heroId: 'h-1' }), [SAVE]: { realm: realm({ level: 6, xp: 10 }) } });
    const s2 = await stored(C2.page); const hl = await C2.page.evaluate(() => window.__mm.arena.heroLevel());
    check('C an old sole hero at Lv 1 next to account Lv 6 is lifted to 6 (no higher)', s2.heroes[0].level === 6 && s2.heroes[0].rx === 10 && hl === 6, JSON.stringify(s2.heroes[0]) + ' ' + hl);
    total += C2.db.attempts(); await C2.ctx.close();
  }
  // D: two Realm tabs on one profile
  {
    const st = { [MM]: prof([hero('h-1', 'ranger', 20), hero('h-2', 'punk', 1)]), [ACTIVE]: JSON.stringify({ v: 1, heroId: 'h-2' }), [SAVE]: { realm: realm({ level: 20 }) } };
    const A = await open(browser, st); const B = await open(browser, undefined, undefined, A.ctx);
    await gain(A.page, toLevel(5), 20); // tab A: punk Lv 5
    const lvA = (await stored(A.page)).heroes.find((h) => h.id === 'h-2').level;
    await gain(B.page, toLevel(6) - toLevel(5), 20); // tab B (loaded before A's xp) adds one more level on top
    const sB = (await stored(B.page)).heroes.find((h) => h.id === 'h-2');
    check('D two tabs: A reached Lv 5, then stale tab B added its xp on top (Lv 6, never lowered)', lvA === 5 && sB.level === 6, lvA + ' ' + JSON.stringify(sB));
    await A.page.evaluate(() => { window.__mm.arena.onSave(window.__mm.arena.save); if (window.__heroLv) window.__heroLv.flush(); });
    check('D tab A writing again keeps Lv 6', (await stored(A.page)).heroes.find((h) => h.id === 'h-2').level === 6);
    total += A.db.attempts(); await A.ctx.close();
  }
  check('no database attempts (db.attempts() === 0)', total === 0, String(total));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exitCode = 1; });
