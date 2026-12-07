// Cycle 29 A6: the dust faucet must not be farmable. Offline: blockDb + every WebSocket closed, town / hub stubbed, no chat, no Firebase writes.
//  1. altar bosses: the first 12 of a UTC day pay full, then 25% (the boss timers live in the arena clock, so a re-entry used to pay 160 dust a boss forever)
//  2. a clock set BACK keeps the later day's counters (it used to open a fresh day: a Trial / dungeon boss paid in full again)
//  3. two tabs: a Trial run counted in one tab is counted in the other; a camp chest opened in one tab pays nothing in a stale tab; a daily quest claimed
//     in one tab pays nothing in a stale tab
//  4. the daily counters survive a reload, ?dust=0 / ?forge=0 / ?gear=0 pay nothing
// Run: BASE=http://localhost:9306/game/index.html /tmp/bt.sh node game/tests/cyc29-a6-dust-farm.test.js
const path = require('path');
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const GF = require(path.join(__dirname, '..', 'shared', 'mm-gear-forge.js'));
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const PAGE = ORIGIN + '/game/games/mad-maze/index.html';
const SAVE = 'pixeltown-save-v1';
const j = (v) => JSON.stringify(v);

(async () => {
  const F = GF.FAUCET;
  check('A1. the table: boss is a daily-capped kind (12 full, then 25%)', F.FULL_DAILY.boss === 12 && GF.faucetDust('boss', 3, { done: 11 }) === 160 && GF.faucetDust('boss', 3, { done: 12 }) === 40 && GF.faucetDust('boss', 0, { done: 99 }) === 3 && GF.faucetDust('boss', 3) === 160);
  const browser = await chromium.launch();
  const errors = [];
  const realmOf = (extra) => Object.assign({ shards: 1000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items: [], nextUid: 100, eq: {}, gc: ['combine', 'forge', 'epic'], dust: 0 }, extra || {});
  async function newCtx() {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await blockDb(ctx); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
    await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
    return ctx;
  }
  async function open(ctx, query, realm) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    if (realm) {
      await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
      await page.evaluate(([k, rm]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify({ realm: rm })); }, [SAVE, realm]);
    }
    await page.goto(PAGE + '?' + query);
    await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 });
    await page.waitForTimeout(300);
    return page;
  }
  const WQ = 'mode=world&test=1&offline=1&seed=12345&qdate=2031-03-03';
  const persist = (p) => p.evaluate(() => { const a = window.__mm.arena; return a._persist(a.save); });

  // 1: altar boss cap, survives a reload
  { const ctx = await newCtx(); const p = await open(ctx, WQ, realmOf());
    const r1 = await p.evaluate(() => { const a = window.__mm.arena; const d = []; for (let i = 0; i < 12; i++) d.push(a.grantDust('boss', 3)); return d; });
    check('1. the first 12 altar bosses of a day pay the zone 3 row (160)', r1.every((n) => n === 160), j(r1));
    await persist(p); await p.reload(); await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 });
    const r2 = await p.evaluate(() => { const a = window.__mm.arena; return { n: [a.grantDust('boss', 3), a.grantDust('boss', 3)], dd: a.save.dd }; });
    check('1b. after a reload the 13th and 14th altar boss pay 25% (40): the counter is saved (dd.b)', j(r2.n) === '[40,40]' && r2.dd && r2.dd.b === 14 && r2.dd.d === '2031-03-03', j(r2));
    await ctx.close(); }

  // 2: clock set back (storage holds a LATER day than the page's clock): the counters stay
  { const ctx = await newCtx(); const p = await open(ctx, WQ, realmOf({ dd: { d: '2031-03-05', t: 1, g: 4, b: 12 } }));
    const r = await p.evaluate(() => { const a = window.__mm.arena; return { t: a.dustDone('trial'), g: a.dustDone('dboss'), b: a.dustDone('boss'), dboss: a.grantDust('dboss', 1), boss: a.grantDust('boss', 3), step: a.grantDust('trialStep', 3), dd: a.save.dd }; });
    check('2. a clock set back does not reset the day: Trial 1 / boss 4 / altar 12 already paid, so a dungeon boss pays 7, an altar boss 40, a Trial step 17', r.t === 1 && r.g === 4 && r.b === 12 && r.dboss === 7 && r.boss === 40 && r.step === 17 && r.dd.d === '2031-03-05', j(r));
    await ctx.close(); }

  // 3a: two tabs, the Trial run counter
  { const ctx = await newCtx(); const A = await open(ctx, WQ, realmOf()); const B = await open(ctx, WQ);
    await A.evaluate(() => { window.__mm.arena.dustBump('trial'); }); await persist(A);
    const t = await B.evaluate(() => { const a = window.__mm.arena; return { t: a.dustDone('trial'), step: a.grantDust('trialStep', 3, { done: a.dustDone('trial') }) }; });
    check('3a. a Trial run started in tab A is counted in the stale tab B (its run pays 25%, not the first-of-the-day 70)', t.t === 1 && t.step === 17, j(t));
    await ctx.close(); }

  // 3b: two tabs, one camp chest
  { const ctx = await newCtx(); const A = await open(ctx, WQ, realmOf()); const B = await open(ctx, WQ);
    const ci = await A.evaluate(() => window.__mm.world.sites().camps.length ? window.__mm.world.sites().camps[0].i : -1);
    const ra = await A.evaluate((i) => { const a = window.__mm.arena; const d0 = a.save.dust || 0; const o = window.__mm.world.openChest(i); return { ok: o.ok, gain: (a.save.dust || 0) - d0 }; }, ci);
    const rb = await B.evaluate((i) => { const a = window.__mm.arena; const d0 = a.save.dust || 0, s0 = a.save.shards; const o = window.__mm.world.openChest(i); return { ok: o.ok, gain: (a.save.dust || 0) - d0, shards: a.save.shards - s0 }; }, ci);
    check('3b. a camp chest opened in tab A pays nothing in the stale tab B (no dust, no loot)', ci >= 0 && ra.ok && ra.gain > 0 && rb.ok === false && rb.gain === 0 && rb.shards === 0, j({ ra, rb }));
    await ctx.close(); }

  // 3c: two tabs, one daily quest
  { const ctx = await newCtx(); const A = await open(ctx, WQ, realmOf()); const B = await open(ctx, WQ);
    const finish = (p) => p.evaluate(() => {
      const w = window.__mm.world;
      for (let z = 0; z <= 3; z++) { w.quests.event({ type: 'kill', zone: z, n: 9999 }); w.quests.event({ type: 'kill', zone: z, boss: true, n: 99 }); }
      w.quests.event({ type: 'portal', n: 99 }); w.quests.event({ type: 'open_portal', n: 99 });
      const dn = w.quests.summary().filter((x) => x.done && !x.claimed); return dn.length ? { id: dn[0].id } : { none: true };
    });
    const ca = await finish(A), cb = await finish(B);
    check('3c. both tabs see the same finished quest', !ca.none && ca.id === cb.id, j({ ca, cb }));
    const ga = await A.evaluate((id) => { const a = window.__mm.arena; const d0 = a.save.dust || 0; window.__mm.world.quests.claim(id); return (a.save.dust || 0) - d0; }, ca.id);
    const gb = await B.evaluate((id) => { const a = window.__mm.arena; const d0 = a.save.dust || 0, s0 = a.save.shards; window.__mm.world.quests.claim(id); return { dust: (a.save.dust || 0) - d0, shards: a.save.shards - s0 }; }, cb.id);
    check('3c. a quest claimed in tab A pays 15 once; the stale tab B pays no dust and no shards', ga === F.quest && gb.dust === 0 && gb.shards === 0, j({ ga, gb }));
    await ctx.close(); }

  // 4: switches pay nothing
  for (const q of ['dust=0', 'forge=0', 'gear=0']) {
    const ctx = await newCtx(); const p = await open(ctx, WQ + '&' + q, realmOf());
    const r = await p.evaluate(() => { const a = window.__mm.arena; return { n: [a.grantDust('boss', 3), a.grantDust('dboss', 1), a.grantDust('quest', 0), a.grantDust('chest', 3)], dust: a.save.dust || 0 }; });
    check('4. ?' + q + ' pays no dust from any source', j(r.n) === '[0,0,0,0]' && r.dust === 0, j(r));
    await ctx.close();
  }
  check('Z. no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
