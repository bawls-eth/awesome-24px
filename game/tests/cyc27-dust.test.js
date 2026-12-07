// Cycle 27 (owner: "dust is the real wall"): the dust faucet. Dust used to come ONLY from salvaging a tiered piece. Now boss / camp chest / dungeon boss /
// dungeon chest / Trial of Six / daily quest / elite / a small mob mote pay a fixed table by zone or floor (shared/mm-gear-forge.js FAUCET), with daily
// soft caps on the two repeatable ones (Trial runs, dungeon bosses), ?dust=0 = today's behaviour, and no buy / sell / salvage / combine / vendor sequence
// ever nets positive currency. Offline: blockDb + every WebSocket closed, town / hub stubbed, no chat, no Firebase writes.
// Part A is node only (the shared modules); part B drives the real arena in a browser.
// Run: BASE=http://localhost:9263/game/index.html /tmp/bt.sh node game/tests/cyc27-dust.test.js
const path = require('path');
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const S = path.join(__dirname, '..', 'shared');
const GF = require(path.join(S, 'mm-gear-forge.js')), G = require(path.join(S, 'mm-gear.js'));
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const PAGE = ORIGIN + '/game/games/mad-maze/index.html';
const SAVE = 'pixeltown-save-v1';

// ---------------------------------------------------------------- A. the table (node)
(async () => {
  const F = GF.FAUCET;
  const j = (v) => JSON.stringify(v);
  check('A1. the table is the design table (boss / chest / elite / dungeon / Trial / quest / mote)',
    j(F.boss) === '[15,40,80,160]' && j(F.chest) === '[8,20,40,80]' && j(F.elite) === '[4,8,16,40]' && j(F.dboss) === '[30,45,65]' && j(F.dchest) === '[8,12,18]' && F.trialStep === 70 && F.trialDone === 140 && F.quest === 15 && j(F.mobP) === '[0.03,0.05,0.08,0.1]' && j(F.mobA) === '[1,2,3,5]', j(F));
  check('A2. faucetDust reads the table by zone / floor', [0, 1, 2, 3].every((z) => GF.faucetDust('boss', z) === F.boss[z] && GF.faucetDust('chest', z) === F.chest[z] && GF.faucetDust('elite', z) === F.elite[z] && GF.faucetDust('mob', z) === F.mobA[z]) && [1, 2, 3].every((f) => GF.faucetDust('dboss', f) === F.dboss[f - 1] && GF.faucetDust('dchest', f) === F.dchest[f - 1]));
  check('A3. a lair boss pays 1.5x, the Trial pays 6 x 70 + 140 = 560 a run, unknown kinds pay 0',
    GF.faucetDust('dboss', 2, { lair: true }) === Math.round(45 * 1.5) && 6 * GF.faucetDust('trialStep', 3) + GF.faucetDust('trialDone', 3) === 560 && GF.faucetDust('nonsense', 1) === 0 && GF.faucetDust('boss', NaN) === F.boss[0] && GF.faucetDust('boss', 99) === F.boss[3]);
  check('A4. daily soft cap: Trial run 2+ and dungeon boss 5+ of the day pay 25%',
    GF.faucetDust('trialStep', 3, { done: 0 }) === 70 && GF.faucetDust('trialStep', 3, { done: 1 }) === 17 && GF.faucetDust('trialDone', 3, { done: 1 }) === 35 && GF.faucetDust('dboss', 1, { done: 3 }) === 30 && GF.faucetDust('dboss', 1, { done: 4 }) === 7 && GF.faucetDust('mob', 3, { done: 99 }) === 5);
  // loop check (the same table the sim prints): every currency round trip loses. Items are valued at max(sell, salvage) in (shards + dust).
  const sd = (t, r) => 1 + t * GF.DUST_G_STACK[r];
  const val = (t, r) => Math.max(G.sellValue(r, t), sd(t, r));
  let worstBuy = -1e9, worstCombine = -1e9, worstOwned3 = -1e9, worstOwnedLow = -1e9;
  for (let t = 1; t <= 12; t++) for (let r = 0; r <= 2; r++) {
    worstBuy = Math.max(worstBuy, val(t, r) - G.sellValue(r, t) * 8); // shop price = 8 x sell
    const up = val(t, r + 1) - (val(t, r) + 2 * val(t, 0));
    if (t >= 3) worstOwned3 = Math.max(worstOwned3, up); else worstOwnedLow = Math.max(worstOwnedLow, up);
    worstCombine = Math.max(worstCombine, up - 2 * G.sellValue(0, t) * 8 + 2 * val(t, 0)); // the two Commons bought from the shop
  }
  check('A5. loop check (shop): buy then sell / salvage the same piece always loses (best case < 0)', worstBuy < 0, String(worstBuy));
  check('A6. loop check (combine): with the fodder BOUGHT it loses at every tier; combining pieces you already OWN never gains from T3 up and gains at most 5 (T1 Rare -> Epic, sell value) below, no dust is created from it',
    worstCombine < 0 && worstOwned3 < 0 && worstOwnedLow <= 5, j({ worstOwned3, worstOwnedLow, worstCombine }));
  const stock = GF.vendorStock('2031-W01'); let worstVendor = -1e9;
  stock.forEach((o) => { const sell = G.sellValue(0, o.t), back = GF.buyBack({ n: 1, id: o.id, r: 0, t: o.t }).dust; worstVendor = Math.max(worstVendor, back - o.price, sell - o.price, sd(o.t, 0) - o.price); });
  check('A7. loop check (vendor): buy with dust, then buy-back / sell / salvage returns less than the price', stock.length > 0 && worstVendor < 0, String(worstVendor));
  check('A8. the ratio of exchange: shards -> dust via combine fodder is never better than 1.25 shards per dust (documented bound, cycle27-dust.md)', [7, 9, 12].every((t) => [0, 1, 2].every((r) => { const dust = sd(t, 3) - sd(t, r); return 48 * (3 - r) / dust >= 1.25; })));

  // ---------------------------------------------------------------- B. the game
  const browser = await chromium.launch();
  const errors = [];
  const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
  const realmOf = (extra) => Object.assign({ shards: 100000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items: [], nextUid: 100, eq: {}, gc: ['combine', 'forge', 'epic'] }, extra || {});
  async function open(query, realm, ctx0) {
    const ctx = ctx0 || await browser.newContext({ viewport: { width: 1000, height: 700 } });
    if (!ctx0) {
      await blockDb(ctx); await ctx.routeWebSocket(/.*/, (ws) => ws.close());
      await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
      await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
    }
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    if (realm) {
      await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
      await page.evaluate(([k, rm]) => { if (!localStorage.getItem('seeded-' + k)) { localStorage.clear(); localStorage.setItem(k, JSON.stringify({ realm: rm })); localStorage.setItem('seeded-' + k, '1'); } }, [SAVE, realm]);
    }
    await page.goto(PAGE + '?' + query);
    await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    return { ctx, page };
  }
  const stored = (page) => page.evaluate((k) => { try { return (JSON.parse(localStorage.getItem(k)) || {}).realm || null; } catch (e) { return null; } }, SAVE);
  const W = '?'; // (unused marker)
  const WQ = 'mode=world&test=1&offline=1&seed=12345&qdate=2031-03-03';

  // B1 world: chest per zone = table, one time only; boss per zone = table; elite + mote; ?dust=0 pays nothing
  const A = await open(WQ, realmOf({ dust: 0 })); const p = A.page;
  check('B0. forge is on and the faucet is on in the Mad Maze Realm', await p.evaluate(() => window.__mm.arena.forgeOn() && window.__mm.arena.dustFaucetOn()));
  const sites = await p.evaluate(() => window.__mm.world.sites());
  const camps = sites.camps; const seenZone = {};
  const chestRows = [];
  for (const c of camps) {
    const r = await p.evaluate((i) => { const a = window.__mm.arena, w = window.__mm.world; const d0 = a.save.dust || 0; const o = w.openChest(i); const d1 = a.save.dust || 0; const o2 = w.openChest(i); return { ok: o.ok, gain: d1 - d0, again: (a.save.dust || 0) - d1, zone: +/camp_(\d)_/.exec(w.sites().camps[i].id)[1], last: a.lastDust }; }, c.i !== undefined ? c.i : camps.indexOf(c));
    chestRows.push(r); seenZone[r.zone] = 1;
  }
  check('B1. every camp chest pays exactly the zone table, once (a second open pays nothing)', chestRows.length >= 3 && chestRows.every((r) => r.ok && r.gain === F.chest[r.zone] && r.again === 0), j(chestRows));
  const bossRows = await p.evaluate(() => {
    const a = window.__mm.arena, w = window.__mm.world; const out = []; const seen = {};
    w.bossSites().forEach((s) => {
      if (seen[s.zone]) return; seen[s.zone] = 1;
      a.player.x = (s.x + 0.5) * 32; a.player.y = (s.y + 1.5) * 32; a.player.iframes = 1e9; for (let k = 0; k < 6; k++) w.bossTick();
      const e = w.bossEntity(s.i); if (!e) { out.push({ zone: s.zone, spawned: false }); return; }
      const d0 = a.save.dust || 0; e.invuln = 0; let k = 0; while (e.active && k++ < 200) a._hitEnemy(e, 1e6); const d1 = a.save.dust || 0;
      out.push({ zone: s.zone, spawned: true, gain: d1 - d0 });
    });
    return out;
  });
  check('B2. an altar boss kill pays exactly the zone table (zones 1..3)', bossRows.length >= 3 && bossRows.every((r) => r.spawned && r.gain === F.boss[r.zone]), j(bossRows));
  const mote = await p.evaluate(() => {
    const a = window.__mm.arena, w = window.__mm.world; const d0 = a.save.dust || 0;
    const el = w.dustMote({ zone: 3, group: 1 }, true); const d1 = a.save.dust || 0;
    let paid = 0, amount = 0; for (let k = 0; k < 2000; k++) { const b = a.save.dust || 0; w.dustMote({ zone: 2, group: 1 }, false, k); const g = (a.save.dust || 0) - b; if (g) { paid++; amount = g; } }
    return { elite: d1 - d0, paid, amount };
  });
  check('B3. an elite pays its row; a zone 2 mote pays 3 dust on about 8% of 2000 kills (seeded)', mote.elite === F.elite[3] && mote.amount === F.mobA[2] && mote.paid > 2000 * 0.08 * 0.7 && mote.paid < 2000 * 0.08 * 1.3, j(mote));
  const mote2 = await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; const run = () => { let s = 0; for (let k = 0; k < 300; k++) { const b = a.save.dust || 0; w.dustMote({ zone: 1, group: 4 }, false, k); s += ((a.save.dust || 0) - b) * (k + 1); } return s; }; return [run(), run()]; });
  check('B3b. the mote roll is seeded: the same kill numbers pay the same dust (no Math.random)', mote2[0] === mote2[1] && mote2[0] > 0, j(mote2));

  // B4 daily quest claim pays the table
  const q = await p.evaluate(() => {
    const a = window.__mm.arena, w = window.__mm.world; const list = w.quests.list(); const ids = list.map((x) => x.id);
    for (let z = 0; z <= 3; z++) { w.quests.event({ type: 'kill', zone: z, n: 9999 }); w.quests.event({ type: 'kill', zone: z, boss: true, n: 99 }); }
    w.quests.event({ type: 'portal', n: 99 }); w.quests.event({ type: 'open_portal', n: 99 });
    const done = w.quests.summary().filter((x) => x.done && !x.claimed); if (!done.length) return { none: true, ids, sum: w.quests.summary() };
    const d0 = a.save.dust || 0; w.quests.claim(done[0].id); return { gain: (a.save.dust || 0) - d0, id: done[0].id };
  });
  check('B4. claiming a finished daily quest pays 15 dust', q.gain === F.quest, j(q));

  // B5 daily soft cap in the real arena: dungeon bosses 1..4 full, 5th 25%; the Trial runs are counted when they START
  const cap = await p.evaluate(() => { const a = window.__mm.arena; const d = []; for (let i = 0; i < 6; i++) d.push(a.grantDust('dboss', 1)); const dd = JSON.parse(JSON.stringify(a.save.dd)); a.dustBump('trial'); return { d, dd, t: a.dustDone('trial'), g: a.dustDone('dboss'), t2: a.grantDust('trialStep', 3), t3: a.grantDust('trialStep', 3, { done: 0 }) }; });
  check('B5. dungeon boss floor 1: 30 x4 then 7 (25%), the daily counters sit in the additive `dd` key; after one Trial run counted a step pays 17, an explicit done 0 pays 70',
    j(cap.d) === '[30,30,30,30,7,7]' && cap.dd.d === '2031-03-03' && cap.g === 6 && cap.t === 1 && cap.t2 === 17 && cap.t3 === 70, j(cap));
  check('B5b. a new UTC day resets the counters (?qdate pinned under ?test=1)', await (async () => {
    const B = await open('mode=world&test=1&offline=1&seed=12345&qdate=2031-03-04', null, A.ctx);
    const r = await B.page.evaluate(() => { const a = window.__mm.arena; return { g: a.dustDone('dboss'), t: a.dustDone('trial'), first: a.grantDust('dboss', 1) }; });
    await B.page.close(); return r.g === 0 && r.t === 0 && r.first === 30;
  })());

  // B6 the Trial of Six for real: 6 steps + completion, pays 560, the run is counted at start
  const tr = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; a.save.level = 30; a.save.dust = 0; a.save.dd = { d: '2031-03-03', t: 0, g: 0 }; try { const sv = JSON.parse(localStorage.getItem('pixeltown-save-v1')); if (sv && sv.realm) { delete sv.realm.dd; localStorage.setItem('pixeltown-save-v1', JSON.stringify(sv)); } } catch (e) { /* cycle 29 A6: a counter reset must reset storage too (the faucet takes the larger of this tab and storage) */ } const r = w.rush.start(); return { r, on: w.rush.state().on, t: a.dustDone('trial') }; });
  let trialOk = tr.on === true;
  let steps = 0;
  if (trialOk) {
    for (let k = 0; k < 6; k++) {
      await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; a.player.iframes = 1e9; a.player.hp = a.stats.maxHp; });
      await p.waitForFunction(() => window.__mm.world.rush.entity(), null, { timeout: 8000 }).catch(() => {});
      const got = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; const e = w.rush.entity(); if (!e) return false; e.invuln = 0; let k = 0; while (e.active && k++ < 200) a._hitEnemy(e, 1e6); return true; });
      if (!got) break; steps++;
      await p.evaluate(() => { const w = window.__mm.world; if (w.rush.state().phase === 'rest') w.rush.next(); });
    }
  }
  const trEnd = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; return { dust: a.save.dust, t: a.dustDone('trial'), st: w.rush.state() }; });
  check('B6. the Trial of Six pays 6 x 70 + 140 = 560 on the first run of the day, and the run was counted at its start (dd.t = 1)', tr.t === 1 && steps === 6 && trEnd.dust === 560 && trEnd.t === 1, j({ tr, steps, trEnd }));

  // B7 wallet cap: the next write clips and says so
  const cap2 = await p.evaluate(() => { const a = window.__mm.arena; a.save.dust = 9999990; a.grantDust('boss', 3); a.onSave(a.save); return { dust: a.save.dust, note: a.lastWalletClip || '' }; });
  check('B7. the wallet cap still holds: 9,999,990 + 160 saves as 9,999,999 with the "did not fit" note', cap2.dust === 9999999 && /did not fit/.test(cap2.note), j(cap2));
  A.ctx.close();

  // B8 ?dust=0: no dust, no `dd`, no lastDust; the same events leave the same shards and items (the faucet draws no random numbers)
  const run = async (dustQ) => {
    const R = await open(WQ + dustQ, realmOf(), null); const pg = R.page;
    const out = await pg.evaluate(() => {
      const a = window.__mm.arena, w = window.__mm.world; const s = w.sites(); s.camps.forEach((c, i) => w.openChest(c.i !== undefined ? c.i : i));
      const wb = w.bossSites().find((x) => x.zone === 1); a.player.x = (wb.x + 0.5) * 32; a.player.y = (wb.y + 1.5) * 32; a.player.iframes = 1e9; for (let k = 0; k < 6; k++) w.bossTick();
      const e = w.bossEntity(wb.i); if (e) { e.invuln = 0; let k = 0; while (e.active && k++ < 200) a._hitEnemy(e, 1e6); }
      for (let k = 0; k < 50; k++) w.dustMote({ zone: 2, group: 1 }, false, k); w.dustMote({ zone: 3, group: 1 }, true);
      a.onSave(a.save);
      return { on: a.dustFaucetOn(), grant: a.grantDust('boss', 3), lastDust: a.lastDust === undefined, dust: a.save.dust, dd: a.save.dd, shards: a.save.shards, items: a.save.items.map((x) => [x.id, x.r, x.t || 0].join(':')) };
    });
    const st = await stored(pg); await R.ctx.close(); return { out, st };
  };
  const on = await run(''), off = await run('&dust=0');
  check('B8. ?dust=0: faucet off, nothing paid, no dust / dd key in the memory or the stored save, lastDust never set', off.out.on === false && off.out.grant === 0 && off.out.lastDust === true && off.out.dust === undefined && off.out.dd === undefined && (off.st ? off.st.dust === undefined && off.st.dd === undefined : false), j({ out: off.out, dust: off.st && off.st.dust, dd: off.st && off.st.dd }));
  check('B8b. the faucet changes only dust: shards and the drop list are identical with ?dust=0 and with the faucet on (no RNG consumed, no side effect)', on.out.dust > 0 && j(on.out.items) === j(off.out.items) && on.out.shards === off.out.shards, j({ on: on.out.shards, off: off.out.shards, n: [on.out.items.length, off.out.items.length] }));
  const noForge = await open(WQ + '&forge=0', realmOf());
  check('B8c. ?forge=0 (the old backpack rules) pays no dust either', await noForge.page.evaluate(() => { const a = window.__mm.arena; return a.dustFaucetOn() === false && a.grantDust('boss', 3) === 0 && a.save.dust === undefined; }));
  await noForge.ctx.close();

  // B9 dungeon: boss per floor (lair 1.5x) + chest per floor
  const dg = async (floor, lair) => {
    const R = await open('mode=dungeon&test=1&offline=1&biome=crypt&seed=5&floor=' + floor + (lair ? '&lair=1' : '') + '&difficulty=off&qdate=2031-03-03', realmOf());
    const out = await R.page.evaluate(() => {
      const d = window.__mm.dungeon, a = window.__mm.arena; a._hitPlayer = () => {}; a.save.dust = 0; const g = d.graph; d.state.pickKey();
      const walk = (target) => { const nb = (id) => g.doors.filter((x) => !x.cracked && (x.a === id || x.b === id)).map((x) => (x.a === id ? x.b : x.a)); const prev = { [d.room]: null }; const q = [d.room];
        while (q.length) { const u = q.shift(); nb(u).forEach((v) => { if (!(v in prev)) { prev[v] = u; q.push(v); } }); }
        const path = []; for (let u = target; u !== null && u !== undefined; u = prev[u]) path.unshift(u);
        for (let i = 1; i < path.length; i++) { if (d.state.room(d.room).enemiesAlive > 0) d.clearRoom(); d.enter(path[i]); } };
      const tr = g.rooms.find((q) => q.type === 'treasure'); let chest = null;
      if (tr) { walk(tr.id); a.player.x = 200; a.player.y = 200; const l = a.dungeon.openChest(); chest = { got: !!l, dust: a.save.dust || 0 }; a.save.dust = 0; }
      walk(g.bossRoomId); a.bags.forEach((bg) => { bg.active = false; }); const e = d.boss();
      for (let i = 0; i < 80 && !d.state.boss.dead; i++) { d.state.boss.invulnerableUntil = -1; a.dungeon.hitBoss(e, 1e6); }
      return { floor: d.api ? d.api.floor : null, chest, boss: a.save.dust || 0, dead: d.state.boss.dead };
    });
    await R.ctx.close(); return out;
  };
  const rows = [];
  for (const f of [1, 2, 3]) rows.push(Object.assign({ f, lair: false }, await dg(f, false)));
  rows.push(Object.assign({ f: 1, lair: true }, await dg(1, true)));
  check('B9. a dungeon boss pays 30 / 45 / 65 by floor (a lair boss x1.5), each exactly once',
    rows.every((r) => r.dead && r.boss === (r.lair ? Math.round(F.dboss[r.f - 1] * F.LAIR_MUL) : F.dboss[r.f - 1])), j(rows));
  check('B9b. a dungeon chest pays 8 / 12 / 18 by floor (when the floor has a treasure room)', rows.filter((r) => r.chest).length >= 1 && rows.filter((r) => r.chest).every((r) => r.chest.got && r.chest.dust === F.dchest[r.f - 1]), j(rows));

  // B10 old save: no dd, no dust key -> nothing appears; hostile dd is cleaned; a valid dd survives a reload
  const old = await open(WQ, realmOf({ dust: 77, shards: 1234 })); await old.page.evaluate(() => { const a = window.__mm.arena; a.onSave(a.save); });
  const s0 = await stored(old.page);
  check('B10. an old save (dust 77, no dd) loads and saves unchanged: no dd key appears, dust and shards intact', s0 && s0.dust === 77 && s0.shards === 1234 && s0.dd === undefined, j(s0 && { dust: s0.dust, shards: s0.shards, dd: s0.dd }));
  await old.ctx.close();
  const bad = await open(WQ, realmOf({ dust: 5, dd: { d: 'yesterday', t: 5, g: 5 } })); const sb = await bad.page.evaluate(() => window.__mm.arena.save.dd); await bad.ctx.close();
  const bad2 = await open(WQ, realmOf({ dust: 5, dd: { d: '2031-03-03', t: -9, g: 'x' } })); const sb2 = await bad2.page.evaluate(() => window.__mm.arena.save.dd); await bad2.ctx.close();
  const good = await open(WQ, realmOf({ dust: 5, dd: { d: '2031-03-03', t: 2, g: 3 } })); const sg = await good.page.evaluate(() => ({ dd: window.__mm.arena.save.dd, t: window.__mm.arena.dustDone('trial'), g: window.__mm.arena.dustDone('dboss') })); await good.ctx.close();
  check('B10b. dd cleaning: a bad date drops the key, negative / text counters read 0, a valid one is kept and read back', sb === undefined && sb2 && sb2.t === 0 && sb2.g === 0 && sg.dd.t === 2 && sg.dd.g === 3 && sg.t === 2 && sg.g === 3, j({ sb, sb2, sg }));

  // B11 the loop check through the real arena: 400 random currency operations never raise (shards + dust + items at max(sell, salvage))
  const fz = await open(WQ, realmOf({ shards: 20000, dust: 400, items: [], nextUid: 1 }));
  const fuzz = await fz.page.evaluate(() => {
    const a = window.__mm.arena; let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    a.save.items = []; a.save.eq = {}; a.save.nextUid = 1; a.save.shards = 20000; a.save.dust = 400;
    for (let i = 0; i < 14; i++) { const t = 7 + (i % 6), r = i % 3; a.save.items.push({ n: a.save.nextUid++, id: 'wpn_bow_triple', r, t, a: 1 }); }
    const sell = (it) => rmSellValue(it); const sal = (it) => { const i = a.salvageInfo(it.n); return i ? i.dust : 0; };
    const phi = () => a.save.shards + a.save.dust + a.save.items.reduce((s, it) => s + Math.max(sell(it), sal(it)), 0);
    const phi0 = phi(); let worst = -1e9, worstCum = -1e9, ops = 0; const kinds = {}; const log = [];
    const stock = () => a.shopStock().filter((o) => o.r < 3);
    for (let i = 0; i < 400; i++) {
      const k = Math.floor(rnd() * 6); const before = phi(); const it = a.save.items.length ? a.save.items[Math.floor(rnd() * a.save.items.length)] : null; let did = false;
      if (k === 0) { const st = stock(); const o = st[Math.floor(rnd() * st.length)]; if (o) did = a.buy(o.id, o.r); }
      else if (k === 1 && it && !Object.values(a.save.eq).includes(it.n)) did = a.discard(it.n);
      else if (k === 2 && it) did = !!a.salvage(it.n);
      else if (k === 3 && it) did = !!a.combine(it.n);
      else if (k === 4) { const v = a.vendorStock ? a.vendorStock() : []; const o = v[Math.floor(rnd() * v.length)]; if (o) did = !!a.vendorBuy(o.id, o.t); }
      else if (k === 5 && it) did = !!a.vendorSellBack(it.n);
      if (did) { ops++; kinds[k] = (kinds[k] || 0) + 1; const g = phi() - before; if (g > worst) { worst = g; log.push([i, k, g]); } worstCum = Math.max(worstCum, phi() - phi0); }
    }
    return { worst, worstCum, ops, kinds, log: log.slice(-3) };
  });
  check('B11. 400 random buy / sell / salvage / combine / vendor operations on the real arena: the running total (shards + dust + items at max(sell, salvage)) never rose above where it started and no single step gained more than 9 (combining owned classic pieces), every kind of operation ran', fuzz.ops > 60 && Object.keys(fuzz.kinds).length >= 5 && fuzz.worstCum <= 0 && fuzz.worst <= 9, j(fuzz));
  await fz.ctx.close();

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close(); done();
})().catch((e) => { console.error(e); process.exit(1); });
