// save integrity: two tabs (same context/storage), uid reuse, stale tab, reload mid-action, blocked storage, newer-build items/keys. API driven, offline.
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
const items = () => [{ n: 1, id: 'wpn_bow_longshot', r: 2, t: 9, a: 1 }, { n: 2, id: 'wpn_bow_triple', r: 2, t: 9, a: 2 }, { n: 3, id: G.armorId('light', 9), r: 2, t: 9, a: 3 }, { n: 4, id: 'heartcharm', r: 1 }, { n: 5, id: 'heartcharm', r: 1 }, { n: 6, id: 'heartcharm', r: 1 }];
const snap = (p) => p.evaluate(() => { const a = window.__mm.arena; let st = null; try { const s = JSON.parse(localStorage.getItem('pixeltown-save-v1')); st = s && s.realm ? { n: s.realm.items.length, uids: s.realm.items.map((x) => x.n), dust: s.realm.dust, shards: s.realm.shards, nextUid: s.realm.nextUid } : null; } catch (e) { st = 'ERR'; } return { mem: { n: a.save.items.length, uids: a.save.items.map((x) => x.n), dust: a.save.dust, shards: a.save.shards, nextUid: a.save.nextUid }, stored: st }; });
(async () => {
  const browser = await L.chromium.launch();
  // two tabs
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 20, { shards: 1000, dust: 300, items: items(), nextUid: 10, eq: {} });
  const B = await L.open(browser, { ctx: A.ctx, vp: { width: 1280, height: 720 }, query: '?test=1&offline=1&mode=world&seed=12345' });
  await A.page.waitForTimeout(1500); await B.page.waitForTimeout(1500);
  L.log('tabs start', { A: await snap(A.page), B: await snap(B.page) });
  // T1: both sell uid 4
  const sa = await A.page.evaluate(() => { const a = window.__mm.arena; const s0 = a.save.shards; a.discard(4); return a.save.shards - s0; });
  const sb = await B.page.evaluate(() => { const a = window.__mm.arena; const s0 = a.save.shards; a.discard(4); return a.save.shards - s0; });
  await A.page.waitForTimeout(300); await B.page.waitForTimeout(300);
  L.log('T1 both sell uid4', { gainA: sa, gainB: sb, A: await snap(A.page), B: await snap(B.page) });
  // T2: dust race. Forge-add in A (240ish dust) then B forge-adds on another item with its stale 300 dust
  const ra = await A.page.evaluate(() => { const a = window.__mm.arena; const o = a.forgeAddOptions(1); const x = o.opts[0]; const d0 = a.save.dust; const r = a.forgeAdd(1, x.id); return { ok: r, cost: x.cost, spent: d0 - a.save.dust, dust: a.save.dust }; });
  const rb = await B.page.evaluate(() => { const a = window.__mm.arena; const o = a.forgeAddOptions(2); const x = o.opts[0]; const d0 = a.save.dust; const r = a.forgeAdd(2, x.id); return { ok: r, cost: x.cost, spent: d0 - a.save.dust, dust: a.save.dust, shownAfford: x.afford }; });
  await A.page.waitForTimeout(300);
  L.log('T2 dust race (300 dust, two spends)', { ra, rb, A: await snap(A.page), B: await snap(B.page) });
  // T3: A salvages item 3, B (stale) forges / equips it
  const sa3 = await A.page.evaluate(() => { const a = window.__mm.arena; return a.salvage(3); });
  const rb3 = await B.page.evaluate(() => { const a = window.__mm.arena; const had = a.save.items.some((x) => x.n === 3); const e = a.equip(3); return { staleHad: had, equip: e, eq: a.save.eq, items: a.save.items.map((x) => x.n) }; });
  await A.page.waitForTimeout(300); await B.page.waitForTimeout(300);
  L.log('T3 salvage in A, equip stale in B', { sa3, rb3, A: await snap(A.page), B: await snap(B.page) });
  // T4: both tabs combine the three charms differently / or item loot in both
  const c4 = await Promise.all([A.page, B.page].map((p) => p.evaluate(() => { const a = window.__mm.arena; return { ok: a.combine(a.save.items.find((x) => x.id === 'heartcharm') ? a.save.items.find((x) => x.id === 'heartcharm').n : 0), n: a.save.items.length }; })));
  await A.page.waitForTimeout(300);
  L.log('T4 both tabs combine', { c4, A: await snap(A.page), B: await snap(B.page), itemsA: await A.page.evaluate(() => window.__mm.arena.save.items.map((x) => x.n + ':' + x.id + ' r' + x.r)) });
  // T5: reload both and compare
  await A.page.reload(); await B.page.reload();
  await A.page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await B.page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  await A.page.waitForTimeout(800);
  L.log('T5 after reload', { A: await snap(A.page), B: await snap(B.page), errA: A.errors, errB: B.errors });
  await A.ctx.close();

  // blocked storage: setItem throws after load
  const C = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 20, { shards: 1000, dust: 300, items: items(), nextUid: 10, eq: {} });
  await C.page.waitForTimeout(1500);
  const bl = await C.page.evaluate(() => { const a = window.__mm.arena; Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; const out = {}; out.sold = a.discard(4); out.combine = a.combine(5); const o = a.forgeAddOptions(1); out.forge = a.forgeAdd(1, o.opts[0].id); out.dust = a.save.dust; out.items = a.save.items.length; out.saveOk = a.saveOk; out.notice = (document.getElementById('realm-banner') || {}).textContent; return out; });
  L.log('blocked storage (setItem throws)', bl);
  await C.page.waitForTimeout(500);
  L.log('blocked storage chip/text', await C.page.evaluate(() => [...document.querySelectorAll('[id*=save],[class*=save],#realm-notice,.realm-notice')].map((e) => e.id + ':' + e.textContent.trim().slice(0, 80)).slice(0, 6)));
  L.log('blocked errs', C.errors);
  await C.ctx.close();

  // newer-build items / keys survive a save
  const D = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 20, { shards: 1000, dust: 300, items: items().concat([{ n: 20, id: 'wpn_future_blade', r: 2, t: 9, a: 1 }, { n: 21, id: 'arm_future', r: 1, t: 3, a: 1 }]), nextUid: 30, eq: {}, futureKey: { x: 1 } });
  await D.page.waitForTimeout(1500);
  const fu = await D.page.evaluate(() => { const a = window.__mm.arena; a.discard(4); const s = JSON.parse(localStorage.getItem('pixeltown-save-v1')).realm; return { ids: s.items.map((x) => x.n + ':' + x.id), future: s.futureKey, keys: Object.keys(s) }; });
  L.log('future items/keys', fu); L.log('D errs', D.errors);
  await D.ctx.close();
  await browser.close();
})();
