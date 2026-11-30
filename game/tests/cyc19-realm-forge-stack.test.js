// Cycle 19 S (owner: "Realm forge works but doesn't stack perks. Perks should stack also combine should be per type of item"), in the real Realm page.
// A bruiser's equipped T9 Rare Spark Wand (seed 57) already has one forged perk (Swift). With gear stacking on (default):
//  - the Forge lists it under "Forged perks (1 of 3)", adds a second and a third perk through the real buttons (each confirm charges exactly the shown
//    cost: base x 2, then base x 3), the item keeps f AND gets fx, the backpack row shows every forged perk, the compare line lists them, the stats change;
//  - at 3 perks the add list is gone ("All 3 perk slots are forged"); "Replace…" swaps ONE chosen perk for the base cost and the other two stay;
//  - three DIFFERENT Uncommon T5 weapons (Spark Wand, Flurry Fists, Throwing Hammer) combine into one Rare: the tapped one survives with its own id,
//    the Combine hint says "Combine 3 Uncommon weapons → Rare: keeps …, uses …"; a reload keeps fx.
// ?stack=0: the old forge (no perk list, reforge replaces f, fx ignored in the stats) and identical-only combine (no Combine on the mixed weapons).
// Readable at 1280x720, 390x844 and 195x422: forge / combine targets >= 44 px, forge and hint text >= 12 px, no horizontal scroll.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc19-realm-forge-stack.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq });
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }, { n: 21, id: 'sparkwand', r: 1, t: 5 }, { n: 22, id: 'wpn_fist_flurry', r: 1, t: 5 }, { n: 23, id: 'wpn_hammer_throw', r: 1, t: 5 }];
const EQ = { weapon: 1 };

async function open(browser, query, viewport) {
  const vp = viewport || { width: 1280, height: 720 };
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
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
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(ITEMS, EQ)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function tap(page, sel) {
  await settle(page);
  await page.waitForTimeout(450); // RM_FORGE_ARM_MS: a forge confirm / salvage button ignores clicks for 400 ms after a re-render
  await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.scrollIntoView({ block: 'center' }); }, sel);
  await page.click(sel);
  await settle(page);
}
const forgeUi = (page) => page.evaluate(() => {
  const box = document.getElementById('realm-bp-forge');
  const bt = (b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height, w: r.width, l: r.left, r: r.right, dis: b.disabled, fs: parseFloat(getComputedStyle(b).fontSize), d: Object.assign({}, b.dataset) }; };
  const a = window.__mm.arena; const w = a.save.items.find((x) => x.n === a.save.eq.weapon);
  return { box: box ? box.textContent : '', boxFs: box ? parseFloat(getComputedStyle(box).fontSize) : 0, btns: box ? Array.from(box.querySelectorAll('button.fg')).map(bt) : [], dust: a.save.dust, shards: a.save.shards,
    w: w ? JSON.parse(JSON.stringify(w)) : null, docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});
const rowForged = (page, uid) => page.evaluate((u) => Array.from(document.querySelectorAll(`#realm-bp-list li[data-uid="${u}"] .rm-afx-i[data-forged="1"]`)).map((e) => e.textContent), uid);

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, '', vp); const page = A.page;
    const base = await page.evaluate(() => { const o = MMGearForge.reforgeOptions({ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }); return o[0].cost; });
    const st0 = await page.evaluate(() => { const s = window.__mm.arena._calcStats(); return { splash: s.splashR, pierce: s.pierce, tot: window.__mm.arena.gearTotal() }; });
    await tap(page, 'button.fg[data-forge-open="1"]');
    let u = await forgeUi(page);
    check(`${tag}: the forge lists the old single forged perk as "Forged perks (1 of 3)" with a Replace button`, /Forged perks \(1 of 3\)/.test(u.box) && u.btns.some((b) => b.d.forgeRep === '0' && /Swift/.test(b.t)), u.box);
    const addBtn = u.btns.find((b) => b.d.forgePick === 'blast');
    check(`${tag}: adding perk 2 costs base x 2 (exact, shown before paying)`, addBtn && !addBtn.dis && Number(addBtn.d.dust) === base.dust * 2 && Number(addBtn.d.shards) === base.shards * 2 && /Reforge: add perk 2 of 3/.test(u.box), JSON.stringify({ addBtn, base }));
    check(`${tag}: the already forged Swift is listed as "forged now" (not offered)`, u.btns.some((b) => b.d.forgePick === 'swift' && b.dis && / · forged now$/.test(b.t)), JSON.stringify(u.btns.map((b) => b.t)));
    const d0 = u.dust, s0 = u.shards;
    await tap(page, 'button.fg[data-forge-pick="blast"]');
    u = await forgeUi(page);
    check(`${tag}: the confirm says the other perks stay`, /as perk 2 of 3/.test(u.box) && /Your other forged perks stay/.test(u.box), u.box);
    await tap(page, 'button.fg[data-forge-yes="reforge"]');
    u = await forgeUi(page);
    check(`${tag}: perk 2 forged: f kept (Swift), fx = [Blast], charged base x 2 exactly once`, u.w && u.w.f && u.w.f.id === 'swift' && Array.isArray(u.w.fx) && u.w.fx.length === 1 && u.w.fx[0].id === 'blast' && d0 - u.dust === base.dust * 2 && s0 - u.shards === base.shards * 2, JSON.stringify({ w: u.w, d0, d: u.dust, s0, s: u.shards }));
    const pick3 = u.btns.find((b) => b.d.forgePick === 'pierce' && !b.dis) || u.btns.find((b) => b.d.forgePick && !b.dis);
    check(`${tag}: perk 3 costs base x 3`, pick3 && Number(pick3.d.dust) === base.dust * 3 && Number(pick3.d.shards) === base.shards * 3, JSON.stringify(pick3));
    const d1 = u.dust;
    await tap(page, `button.fg[data-forge-pick="${pick3.d.forgePick}"]`);
    await tap(page, 'button.fg[data-forge-yes="reforge"]');
    u = await forgeUi(page);
    const uid3 = u.w.n;
    check(`${tag}: perk 3 forged: three distinct perks, charged base x 3`, u.w.fx && u.w.fx.length === 2 && new Set([u.w.f.id].concat(u.w.fx.map((p) => p.id))).size === 3 && d1 - u.dust === base.dust * 3, JSON.stringify(u.w));
    check(`${tag}: at the cap no add options are left ("All 3 perk slots are forged")`, /All 3 perk slots are forged/.test(u.box) && !u.btns.some((b) => b.d.forgePick) && u.btns.filter((b) => b.d.forgeRep !== undefined).length === 3, u.box);
    const fr = await rowForged(page, uid3);
    check(`${tag}: the backpack row shows all three forged perks`, fr.length === 3 && fr.every((t) => /\(forged\)$/.test(t)), JSON.stringify(fr));
    const cmp = await page.evaluate(() => { const a = window.__mm.arena; return a._cmpHtml(a.save.items.find((x) => x.n === a.save.eq.weapon), true); });
    check(`${tag}: the compare line lists every forged perk`, /data-forged-n="3"/.test(cmp), cmp);
    const st1 = await page.evaluate(() => { const s = window.__mm.arena._calcStats(); return { splash: s.splashR, pierce: s.pierce, tot: window.__mm.arena.gearTotal() }; });
    check(`${tag}: the stacked perks count in the stats (splash from forged Blast)`, st1.splash > st0.splash, JSON.stringify({ st0, st1 }));
    // the forge at 3 perks: readable, tappable, no horizontal scroll
    check(`${tag}: forge buttons >= 44 px, text >= 12 px, inside the screen`, u.btns.length >= 4 && u.btns.every((b) => b.h >= 44 && b.w >= 44 && b.fs >= 12 && b.l >= -0.5 && b.r <= u.vw + 0.5) && u.boxFs >= 12 && u.docW <= u.vw, JSON.stringify({ b: u.btns.map((b) => [b.t.slice(0, 20), b.h, b.w, b.fs, b.l, b.r]), docW: u.docW, vw: u.vw }));
    if (SHOT) { await page.evaluate(() => { const b = document.getElementById('realm-bp-forge'); if (b) b.scrollIntoView({ block: 'start' }); }); await page.screenshot({ path: `${SHOT}/cyc19-systems-forge-${vp.width}.jpg`, quality: 70 }); }
    // replace ONE chosen perk (the 2nd: Blast); the other two stay; base cost
    const keep0 = u.w.f.id, keep2 = u.w.fx[1].id, d2 = u.dust;
    await tap(page, 'button.fg[data-forge-rep="1"]');
    u = await forgeUi(page);
    const rp = u.btns.find((b) => b.d.forgeRepPick && !b.dis);
    check(`${tag}: Replace lists the other legal affixes at the base cost`, rp && /Replace the forged Blast/.test(u.box) && /base|dust/.test(rp.t) && rp.t.indexOf(`${base.dust} dust + ${base.shards}`) >= 0, JSON.stringify(u.btns.map((b) => b.t)));
    await tap(page, `button.fg[data-forge-rep-pick="${rp.d.forgeRepPick}"]`);
    await tap(page, 'button.fg[data-forge-yes="reforge"]');
    u = await forgeUi(page);
    check(`${tag}: replace swaps only perk 2; perks 1 and 3 stay; charged the base once`, u.w.f.id === keep0 && u.w.fx[0].id === rp.d.forgeRepPick && u.w.fx[1].id === keep2 && d2 - u.dust === base.dust, JSON.stringify({ w: u.w, d2, d: u.dust }));
    // combine three DIFFERENT Uncommon T5 weapons
    await page.evaluate(() => { const b = document.querySelector('button.fg[data-forge-open]'); const a = window.__mm.arena; a._forgeUid = 0; a._forgeAsk = null; a.renderBackpack(); });
    await settle(page);
    const cb = await page.evaluate(() => { const li = document.querySelector('#realm-bp-list li[data-uid="22"]'); const b = li && li.querySelector('button[data-combine]'); const h = li && li.querySelector('.rm-cb-hint'); const r = b ? b.getBoundingClientRect() : null; const hr = h ? h.getBoundingClientRect() : null;
      return { b: !!b, bh: r ? r.height : 0, bw: r ? r.width : 0, aria: b ? b.getAttribute('aria-label') : '', hint: h ? h.textContent : '', hfs: h ? parseFloat(getComputedStyle(h).fontSize) : 0, hl: hr ? hr.left : -1, hr: hr ? hr.right : 9e9, vw: document.documentElement.clientWidth, docW: document.documentElement.scrollWidth }; });
    // cycle 24 owner rule ("should always combine into highest stat even if combined on lower stat item"): the best of the three survives, not the tapped
    // one. Here all three are Uncommon T5 with equal stats, so the tie-break decides: one the bruiser can wear, then the lowest uid = the T5 Spark Wand.
    check(`${tag}: the mixed weapons row offers Combine and says what happens (3 weapons -> Rare, which one survives)`, cb.b && cb.hint === 'Combine 3 weapons: keeps the best (Uncommon T5 Spark Wand), uses the 2 weakest (Uncommon T5 Flurry + Uncommon T5 Hammer Throw) → Rare' && cb.aria === cb.hint, JSON.stringify(cb));
    check(`${tag}: Combine button >= 44 px, hint text >= 12 px inside the screen, no horizontal scroll`, cb.bh >= 44 && cb.bw >= 44 && cb.hfs >= 12 && cb.hl >= -0.5 && cb.hr <= cb.vw + 0.5 && cb.docW <= cb.vw, JSON.stringify(cb));
    if (SHOT) { await page.evaluate(() => { const li = document.querySelector('#realm-bp-list li[data-uid="22"]'); if (li) li.scrollIntoView({ block: 'center' }); }); await page.screenshot({ path: `${SHOT}/cyc19-systems-combine-${vp.width}.jpg`, quality: 70 }); }
    await tap(page, '#realm-bp-list li[data-uid="22"] button[data-combine]');
    const after = await page.evaluate(() => { const a = window.__mm.arena; return { items: a.save.items.map((x) => `${x.id}:${x.r}:${x.t || 0}`), eq: a.save.eq.weapon, w: a.save.items.find((x) => x.n === a.save.eq.weapon) }; });
    check(`${tag}: three different weapons -> one Rare T5 Spark Wand (the best by the cycle 24 rank keeps its id), the other two are spent, the equipped wand is untouched`, after.items.filter((x) => /:5$/.test(x)).join(',') === 'sparkwand:2:5' && after.w && after.w.fx && after.w.fx.length === 2, JSON.stringify(after));
    // reload: fx persists
    await page.evaluate(() => window.__mm.arena.onSave(window.__mm.arena.save));
    const st = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).realm.items.find((x) => x.id === 'sparkwand' && x.t === 9), SAVE);
    check(`${tag}: the save holds f + fx`, st && st.f && Array.isArray(st.fx) && st.fx.length === 2, JSON.stringify(st));
    await page.reload();
    await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
    const rl = await page.evaluate(() => { const w = window.__mm.arena.save.items.find((x) => x.id === 'sparkwand' && x.t === 9); return w ? JSON.parse(JSON.stringify(w)) : null; });
    check(`${tag}: after a reload the item still has its three perks`, rl && rl.fx && rl.fx.length === 2 && JSON.stringify(rl.fx) === JSON.stringify(st.fx), JSON.stringify(rl));
    check(`${tag}: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
    if (vp.width !== 1280) continue;

    // ---- ?stack=0: the old forge and identical-only combine ----
    const B = await open(browser, '&stack=0', vp); const pb = B.page;
    await pb.evaluate(() => { const a = window.__mm.arena; const w = a.save.items.find((x) => x.n === 1); w.fx = [{ id: 'blast', v: 8 }]; a._calcStats(); a.renderBackpack(); });
    const off = await pb.evaluate(() => { const a = window.__mm.arena; const s = a._calcStats(); return { splash: s.splashR, perks: a.forgePerks(1), add: a.forgeAddOptions(1), comb: !!a.combinable(22), cbBtn: !!document.querySelector('#realm-bp-list li[data-uid="22"] button[data-combine]'), hint: !!document.querySelector('.rm-cb-hint') }; });
    check('?stack=0: no stacked forge API (forgePerks / forgeAddOptions null), fx ignored in the stats (no forged Blast splash)', off.perks === null && off.add === null && off.splash === st0.splash, JSON.stringify(off));
    check('?stack=0: three different weapons do not combine (identical items only), no Combine hint', !off.comb && !off.cbBtn && !off.hint, JSON.stringify(off));
    await tap(pb, 'button.fg[data-forge-open="1"]');
    let ub = await forgeUi(pb);
    check('?stack=0: the old forge list (no "Forged perks" list, Swift reads "forged now")', !/Forged perks/.test(ub.box) && /Reforge: add one forged affix/.test(ub.box) && ub.btns.some((b) => b.d.forgePick === 'swift' && / · forged now$/.test(b.t)), ub.box);
    await tap(pb, 'button.fg[data-forge-pick="pierce"]');
    ub = await forgeUi(pb);
    // the old confirm: "Forge X onto this item for C?" (+ "It replaces the forged ..." only when the old per-item trim leaves the forged affix > 0;
    // on this wand the old trim leaves Swift at 0, so the old page says nothing about it, cycle 17 report) and never "perk n of 3"
    check('?stack=0: the old confirm text (no perk count, no "other perks stay")', /Forge Pierce \+1 onto this item for \d+ dust \+ \d+ 💎\?/.test(ub.box) && !/perk \d of 3|other forged perks/.test(ub.box), ub.box);
    await tap(pb, 'button.fg[data-forge-yes="reforge"]');
    ub = await forgeUi(pb);
    check('?stack=0: reforge replaces f (Swift -> Pierce) at the base cost and never drops the saved fx', ub.w.f.id === 'pierce' && ub.w.fx && ub.w.fx.length === 1 && ub.w.fx[0].id === 'blast' && 3000 - ub.dust === base.dust, JSON.stringify(ub.w));
    check('?stack=0: no DB traffic', B.db.attempts() === 0);
    errs.push(...B.errors); await B.ctx.close();
  }
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
