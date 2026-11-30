// Cycle 27 fix A (gear / backpack, beta 2 + beta 3 findings), each check FAILS on the code before the fix:
//  F1 multi-select salvage: a type chip that hides ticked pieces drops their ticks; the bar count and the Salvage action cover only visible pieces.
//  F2 backpack row compare uses the real damage/s proxy (forged perks, perk levels, affixes): equals the arena's own stats, sign never flips.
//  F4 a full pack keeps an untiered Rare+ charm / ring that beats the best rarity held in its slot (waits on the ground); a Common one still sells.
//  F8 the Combine Sure? line explains that the highest-stat piece survives when a higher tier is spent.
//  F5 affix / forged-perk text wraps inside the row (no clipped span) at 1280.
//  F7 / B3-06 the gear-coach tip is not drawn over an open panel (menu, pack), also at 195 wide; it returns after.
//  F3 is pinned in cyc25-coach-text (the Gear guide says armour perks level).
// Offline: blockDb + every WebSocket closed, town/hub stubbed, db.attempts() === 0, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc27-fixa-gear.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&forge=1';
const WORLD = ORIGIN + '/game/games/mad-maze/index.html?mode=world&seed=77&test=1&offline=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq, extra) => Object.assign({ shards: 100, dust: 500, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 40, xp: 0, items, nextUid: 100, eq: eq || {}, gc: ['combine', 'forge', 'epic'] }, extra || {});

async function open(browser, rm, o) {
  o = o || {};
  const ctx = await browser.newContext(o.ctx || { viewport: { width: 1280, height: 720 } });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-1', o.cls || 'ranger', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, JSON.stringify({ realm: rm })]);
  await page.goto(o.url || MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 25000 });
  if (o.world) {
    await page.waitForFunction(() => { const m = window.__mm; return !!(m && m.world && m.arena.state === 'play'); }, null, { timeout: 25000 });
    await page.waitForSelector('#realm-hero-close', { timeout: 4000 }).then(() => page.click('#realm-hero-close')).catch(() => {});
    await page.evaluate(() => { window.__quiet = setInterval(() => { const a = window.__mm.arena; if (a.eBullets) a.eBullets.forEach((b) => { b.active = false; }); if (a.enemies) a.enemies.forEach((e) => { e.active = false; }); }, 60); });
  } else await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
const awake = (page, sel) => page.waitForFunction((s) => { const b = document.querySelector(s); return b && !b.disabled; }, sel, { timeout: 3000 });
const tap = async (p, sel) => { await awake(p, sel); const c = await box(p, sel); await p.mouse.move(c.x, c.y); await p.waitForTimeout(700); const c2 = await box(p, sel); await p.mouse.click(c2.x, c2.y); await p.waitForTimeout(150); };

(async () => {
  const browser = await chromium.launch();
  const errs = [];

  // ---------- F1: the chip hides ticked pieces -> they are unticked, never salvaged ----------
  {
    const IT = [{ n: 11, id: 'sparkwand', r: 0, t: 8, a: 111 }, { n: 12, id: 'sparkwand', r: 1, t: 8, a: 112 }, { n: 13, id: 'sparkwand', r: 2, t: 7, a: 113 }, { n: 14, id: 'heartcharm', r: 0 }, { n: 15, id: 'heartcharm', r: 1 }, { n: 16, id: 'arm_light_scout', r: 0, t: 8, a: 116 }];
    const A = await open(browser, realm(IT.map((x) => Object.assign({}, x)), {})); const p = A.page;
    const st = () => p.evaluate(() => { const a = window.__mm.arena; return { n: a.save.items.length, dust: a.save.dust, sel: Array.from(a._msSel || []).sort((x, y) => x - y), count: (document.querySelector('.rm-ms-count') || {}).textContent || '', go: (document.querySelector('#realm-bp-ms button[data-ms-go]') || {}).textContent || '', vis: Array.from(document.querySelectorAll('#realm-bp-list li:not([hidden])')).map((l) => Number(l.dataset.uid)), ticked: Array.from(document.querySelectorAll('#realm-bp-list li.rm-ms-on')).map((l) => Number(l.dataset.uid)) }; });
    await tap(p, '#realm-bp-ms button[data-ms-toggle]');
    await tap(p, '.rm-bp26-chip[data-bp-type="weapon"]');
    await tap(p, '#realm-bp-ms button[data-ms-all]');
    let s = await st();
    check('F1 setup: with the Weapon chip, Tick all unworn ticks only the visible weapons', s.sel.length >= 2 && s.sel.every((u) => s.vis.indexOf(u) >= 0) && s.sel.indexOf(14) < 0 && s.sel.indexOf(16) < 0, JSON.stringify(s));
    await tap(p, '.rm-bp26-chip[data-bp-type="charm"]');
    s = await st();
    check('F1: switching to the Charm chip unticks the hidden weapons: nothing ticked, bar says 0 selected, no Salvage button', s.sel.length === 0 && /^0 selected/.test(s.count) && s.go === '' && s.ticked.length === 0, JSON.stringify(s));
    await tap(p, '.rm-bp26-chip[data-bp-type="weapon"]');
    s = await st();
    check('F1: coming back to Weapon does not resurrect the hidden ticks', s.sel.length === 0 && /^0 selected/.test(s.count), JSON.stringify(s));
    // a stale selection of hidden pieces (set directly) is never counted or salvaged
    const r = await p.evaluate(() => { const a = window.__mm.arena; a._bpType = 'armor'; a._msOn = true; a._msSel = new Set([11, 12, 16]); const t = a._msTotals(); return { n: t.n, sel: Array.from(a._msSel) }; });
    check('F1: _msTotals / _msPrune count only the visible ticked piece (the armour 16), not the hidden weapons', r.n === 1 && r.sel.join() === '16', JSON.stringify(r));
    await p.evaluate(() => { const a = window.__mm.arena; a._bpType = 'weapon'; a._msSel = new Set([11, 12, 16]); a._msAsk = false; a.renderBackpack(); });
    await tap(p, '#realm-bp-ms button[data-ms-go]');
    await p.waitForSelector('#realm-bp-ms button[data-ms-yes]'); await p.waitForTimeout(1200);
    s = await st();
    check('F1: on the Weapon view the bar counts exactly the 2 visible ticked weapons', /^2 selected/.test(s.count) && s.sel.join() === '11,12', JSON.stringify(s));
    await tap(p, '#realm-bp-ms button[data-ms-yes]');
    const left = await p.evaluate(() => window.__mm.arena.save.items.map((x) => x.n).sort((x, y) => x - y));
    check('F1: Confirm takes exactly the visible ticked weapons (11, 12); the hidden armour 16, charms and the T7 wand stay', left.join() === '13,14,15,16', JSON.stringify(left));
    check('F1: no DB traffic (db.attempts() === 0)', A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }

  // ---------- F2: compare line = real DPS; F5: affix text wraps ----------
  {
    const base = { id: 'wpn_bow_triple', r: 2, t: 9, a: 11 };
    const IT = [Object.assign({ n: 1 }, base), Object.assign({ n: 2 }, base, { f: { id: 'keen', v: 0.2, l: 20 }, fx: [{ id: 'venom', v: 0.2, l: 20 }, { id: 'reach', v: 0.2, l: 10 }] }),
      { n: 3, id: 'wpn_bow_triple', r: 3, t: 12, a: 33 }, { n: 4, id: 'wpn_bow_longshot', r: 2, t: 9, a: 44 }, { n: 5, id: 'wpn_wand_chain', r: 2, t: 9, a: 55 }];
    const A = await open(browser, realm(IT.map((x) => JSON.parse(JSON.stringify(x))), { weapon: 1 })); const p = A.page;
    const res = await p.evaluate(() => {
      const a = window.__mm.arena; const out = [];
      const real = (uid) => { const was = a.save.eq.weapon; a.save.eq.weapon = uid; const st = a._calcStats(); const d = a._gearDps(st); a.save.eq.weapon = was; a._calcStats(); return d; };
      const cur = real(1);
      [2, 3, 4, 5].forEach((u) => { const c = a.weaponCompare(u); const pct = Math.round((real(u) / cur - 1) * 100); const d = (c.deltas.find((x) => /damage\/s/.test(x.text)) || {}).text || ''; const m = d.match(/^([+-]?\d+)%/); out.push({ u, locked: c.locked, shown: m ? Number(m[1].replace('+', '')) : 0, txt: d, pct }); });
      return out;
    });
    res.filter((x) => !x.locked).forEach((x) => check(`F2: weapon ${x.u}: the compare line (${x.txt || 'none'}) equals the real stats change (${x.pct >= 0 ? '+' : ''}${x.pct}%)`, Math.abs(x.shown - x.pct) <= 1 && (x.pct === 0 || Math.sign(x.shown) === Math.sign(x.pct)), JSON.stringify(x)));
    const forged = res.find((x) => x.u === 2);
    check('F2: the forged weapon (Keen Lv 20 + Venom Lv 20 + Reach Lv 10) is a big upgrade, not "same as equipped"', forged && forged.shown >= 30, JSON.stringify(forged));
    const same = await p.evaluate(() => window.__mm.arena.weaponCompare(1));
    check('F2: the equipped weapon itself still reads equipped', same.equipped === true && same.deltas.length === 0);
    const clip = await p.evaluate(() => {
      const li = document.querySelector('#realm-bp-list li[data-uid="2"]'); if (!li) return null; li.scrollIntoView({ block: 'center' });
      const lr = li.getBoundingClientRect();
      const sp = Array.from(li.querySelectorAll('.rm-afx-i')).map((s) => { const r = s.getBoundingClientRect(); return { t: s.textContent.slice(0, 20), right: Math.round(r.right), ws: getComputedStyle(s).whiteSpace }; });
      return { liRight: Math.round(lr.right), sp, sw: li.scrollWidth, cw: li.clientWidth };
    });
    check('F5: affix / forged-perk spans wrap (white-space normal) and end inside the row (no clipped text) at 1280', clip && clip.sp.length >= 3 && clip.sp.every((s) => s.ws === 'normal' && s.right <= clip.liRight + 1) && clip.sw <= clip.cw + 1, JSON.stringify(clip));
    check('F2/F5: no DB traffic (db.attempts() === 0)', A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }

  // ---------- F8: worn forged T9 + plain T12 + common: the lower tier survives; the Sure? line says why ----------
  {
    const IT = [{ n: 1, id: 'wpn_bow_longshot', r: 2, t: 9, a: 1, f: { id: 'keen', v: 0.2, l: 9 } }, { n: 2, id: 'wpn_bow_triple', r: 2, t: 12, a: 2 }, { n: 3, id: 'wpn_bow_leaf', r: 0, t: 1, a: 3 }];
    const A = await open(browser, realm(IT, { weapon: 1 })); const p = A.page;
    const r = await p.evaluate(() => { const a = window.__mm.arena; const c = a.combinable(1); return { keep: c && c.keep.n, spend: c && c.spend.map((x) => x.n), sure: a.combineSureText(1) }; });
    check('F8: the forged worn T9 is the survivor and the Sure? line explains that the highest-stat piece survives', r.keep === 1 && /most stat/.test(r.sure) && /forged perk levels/.test(r.sure) && !/unequip/i.test(r.sure), JSON.stringify(r));
    const r2 = await p.evaluate(() => { const a = window.__mm.arena; delete a.save.eq.weapon; const c = a.combinable(1); return { keep: c.keep.n }; });
    check('F8: unequipping first does NOT change the survivor (so an "unequip first" hint would be wrong)', r2.keep === 1, JSON.stringify(r2));
    errs.push(...A.errors); await A.ctx.close();
  }

  // ---------- F4: a full pack keeps a better untiered Rare+ charm; a Common one still sells ----------
  {
    const items = []; for (let i = 0; i < 60; i++) items.push(i === 0 ? { n: 1, id: 'heartcharm', r: 0 } : { n: i + 1, id: 'sparkwand', r: 0, t: 1 });
    const A = await open(browser, realm(items, { charm: 1 }, { nextUid: 200 })); const p = A.page;
    const r = await p.evaluate(() => {
      const a = window.__mm.arena; const n0 = a.save.items.length, sh0 = a.save.shards;
      const epic = a.collectItem('heartcharm', 3); const kept = { took: epic, n: a.save.items.length, shards: a.save.shards - sh0, sale: a.lastFullSale || null, toast: a.lastFullToast };
      a.lastFullSale = undefined; const com = a.collectItem('heartcharm', 0); const sold = { took: com, shards: a.save.shards - sh0, sale: a.lastFullSale || null };
      a.lastFullSale = undefined; a.save.items[0].r = 3; const eq = a.collectItem('heartcharm', 3); const same = { took: eq, sale: a.lastFullSale || null };
      return { n0, kept, sold, same };
    });
    check('F4: a full pack does NOT sell an Epic charm that beats the worn Common one: it waits (collectItem false, nothing paid, no sale)', r.n0 === 60 && r.kept.took === false && r.kept.n === 60 && r.kept.shards === 0 && !r.kept.sale && /make room/.test(r.kept.toast || ''), JSON.stringify(r));
    check('F4: a Common charm in a full pack still sells for shards', r.sold.took === true && r.sold.sale && r.sold.sale.shards > 0, JSON.stringify(r.sold));
    check('F4: an Epic charm that is no better than the Epic one held sells', r.same.took === true && !!r.same.sale, JSON.stringify(r.same));
    check('F4: no DB traffic (db.attempts() === 0)', A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }

  // ---------- F7 / B3-06: the coach tip never covers an open panel ----------
  for (const [tag, vp] of [['1280x720', { viewport: { width: 1280, height: 720 } }], ['195x422', { viewport: { width: 195, height: 422 }, hasTouch: true, isMobile: true }]]) {
    const W = (n, r) => ({ n, id: 'sparkwand', r, t: 5 });
    const A = await open(browser, realm([W(1, 1), W(2, 1), W(3, 1)], {}, { gc: [] }), { world: true, url: WORLD, ctx: vp }); const p = A.page;
    const shown = await p.waitForFunction(() => { const g = window.__mm.world.gearCoach; return !g.el.hidden && g.el.getBoundingClientRect().height > 0; }, null, { timeout: 12000 }).then(() => true).catch(() => false);
    check(`${tag} F7: the combine tip shows at a quiet moment (setup)`, shown);
    const vis = () => p.evaluate(() => { const el = document.getElementById('rw-gear-coach'); return { shown: el.getBoundingClientRect().height > 0 && getComputedStyle(el).display !== 'none', open: window.__mm.world.gearCoach.state().open }; });
    await p.evaluate(() => window.__mm.arena._panel('menu')); await p.waitForTimeout(250);
    let v = await vis();
    const menu = await p.evaluate(() => { const b = document.getElementById('realm-menu-close'); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: e === b || b.contains(e), top: e && (e.id || e.className) }; });
    check(`${tag} B3-06: with the pause menu open the tip is not drawn and the close button is on top`, !v.shown && menu.ok, JSON.stringify({ v, menu }));
    await p.evaluate(() => window.__mm.arena._panel('bp')); await p.waitForTimeout(250);
    v = await vis();
    check(`${tag} F7: with the pack open the tip does not cover it`, !v.shown, JSON.stringify(v));
    await p.evaluate(() => window.__mm.arena._panel(null)); await p.waitForTimeout(300);
    v = await vis();
    check(`${tag} F7: the tip is still pending (not lost) and is drawn again once every panel is closed`, v.shown && v.open, JSON.stringify(v));
    const btn = await p.evaluate(() => Array.from(document.querySelectorAll('#rw-gear-coach button')).map((b) => ({ h: Math.round(b.getBoundingClientRect().height), fs: parseFloat(getComputedStyle(b).fontSize) })));
    check(`${tag} F7: the tip stays readable: 12px+ text and 44px buttons`, btn.length === 2 && btn.every((b) => b.h >= 43 && b.fs >= 12), JSON.stringify(btn));
    check(`${tag} F7: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }

  check('no page errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
