// Cycle 25 U (owner asked for a clearer Realm backpack / forge / combine / stats UI): layout rect checks on the Mad Maze Realm page at 1280x720, 390x844 and 195x422.
//  - forge: the forged-perk cards (name + "Lv 4/50", next level, cost + damage/s, Level up, Replace) sit ABOVE the add-a-perk picks, so Level up is reachable
//    without scrolling past the add list; a perk you cannot afford reads in the cost-colour; the confirm step is a marked block with a green Confirm;
//  - combine: tapping the 12 px hint (a 44 px target) highlights the survivor (KEEP) and the two consumed rows (USED UP) and shows a short before / after;
//  - stats: a huge value reads compactly (123.5K) and the Total / Base / Gear columns line up at their right edges, no overflow;
//  - every target >= 44 px, every text >= 12 px, no horizontal scroll. Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-realm-forge-ui.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, dust) => ({ shards: dust, dust, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: { weapon: 1 } });
const WAND = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037, l: 4 }, fx: [{ id: 'pierce', v: 1, l: 2 }] }];
const ROBES = [
  { n: 1, id: 'arm_robe_cursed', r: 0, t: 9, a: 11 }, { n: 2, id: 'arm_robe_cursed', r: 2, t: 9, a: 12 }, { n: 3, id: 'arm_robe_cursed', r: 1, t: 10, a: 13 }, { n: 4, id: 'heartcharm', r: 0 },
];

async function open(browser, vp, items, dust) {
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
    [MM, prof([hero('h-1', 'warlock', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(items, dust)]);
  errors.length = 0;
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); a.renderBackpack(); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function tap(page, sel) {
  await settle(page);
  await page.waitForTimeout(450);
  await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.scrollIntoView({ block: 'center' }); }, sel);
  await page.click(sel);
  await settle(page);
}
const forgeInfo = (page) => page.evaluate(() => {
  const box = document.getElementById('realm-bp-forge'); if (!box) return null;
  const R = (e) => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, h: r.height, w: r.width }; };
  const perks = Array.from(box.querySelectorAll('.rm-forge-perk')).map((e) => ({ idx: e.dataset.perkIdx, rect: R(e), head: (e.querySelector('.rm-forge-pn') || {}).textContent, lvb: (e.querySelector('.rm-forge-lvb') || {}).textContent }));
  const picks = Array.from(box.querySelectorAll('button[data-forge-pick]')).map((b) => ({ rect: R(b), dis: b.disabled, no: b.classList.contains('rm-cost-no'), id: b.dataset.forgePick, cost: b.dataset.dust !== undefined }));
  const lvBtns = Array.from(box.querySelectorAll('button[data-forge-lv]')).map((b) => ({ rect: R(b), dis: b.disabled, no: b.classList.contains('rm-cost-no'), col: getComputedStyle(b).color, fs: parseFloat(getComputedStyle(b).fontSize), t: b.textContent }));
  const dps = Array.from(box.querySelectorAll('.rm-forge-lvdps')).map((e) => ({ t: e.textContent, no: e.classList.contains('rm-cost-no'), col: getComputedStyle(e).color }));
  const btns = Array.from(box.querySelectorAll('button.fg')).filter((b) => !b.closest('.rm-gear-tip')).map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, fs: parseFloat(getComputedStyle(b).fontSize) }; });
  const fs = Array.from(box.querySelectorAll('*')).filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => parseFloat(getComputedStyle(e).fontSize));
  const yes = box.querySelector('button[data-forge-yes]'); const li = box.closest('li');
  return { box: R(box), liR: li ? li.getBoundingClientRect().right : 0, perks, picks, lvBtns, dps, btns, minFs: fs.length ? Math.min(...fs) : 0, hasQ: !!box.querySelector('.rm-forge-q'), yesBorder: yes ? getComputedStyle(yes).borderTopColor : '', docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});
const RED = 'rgb(255, 123, 114)';

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    // ---- forge: 2 forged perks (Swift Lv 4, Keen Lv 2) + one open slot ----
    const A = await open(browser, vp, WAND, 3000); const page = A.page;
    await tap(page, 'button.fg[data-forge-open="1"]');
    let f = await forgeInfo(page);
    check(`${tag}: two forged-perk cards with a name and "Lv n/50" badge (Swift Lv 4/50, Pierce Lv 2/50)`, f && f.perks.length === 2 && f.perks[0].head === 'Swift' && f.perks[0].lvb === 'Lv 4/50' && f.perks[1].head === 'Pierce' && f.perks[1].lvb === 'Lv 2/50', JSON.stringify(f && f.perks.map((p) => [p.head, p.lvb])));
    check(`${tag}: the forged-perk cards (Level up / Replace) come BEFORE the add-a-perk picks`, f && f.picks.length > 0 && f.perks.every((p) => p.rect.b <= f.picks[0].rect.t + 0.5) && f.lvBtns.every((b) => b.rect.b <= f.picks[0].rect.t + 0.5), JSON.stringify({ perks: f && f.perks.map((p) => p.rect.b), pick0: f && f.picks[0] && f.picks[0].rect.t }));
    check(`${tag}: forge targets >= 44 px, text >= 12 px, inside the row, no horizontal scroll`, f && f.btns.every((b) => b.h >= 43.5 && b.w >= 43.5 && b.fs >= 12) && f.minFs >= 12 && f.box.r <= f.liR + 0.5 && f.box.r <= f.vw + 0.5 && f.docW <= f.vw, JSON.stringify({ minFs: f && f.minFs, boxR: f && f.box.r, liR: f && f.liR, docW: f && f.docW, vw: f && f.vw, small: f && f.btns.filter((b) => b.h < 43.5 || b.w < 43.5 || b.fs < 12) }));
    check(`${tag}: each perk has ONE damage/s + cost line and an affordable one is not cost-coloured`, f && f.dps.length === 2 && f.dps.every((d) => /^Damage\/s [\d.]+ → [\d.]+ \(\+[\d.]+%\) · /.test(d.t) && !d.no), JSON.stringify(f && f.dps));
    if (SHOT) { await page.evaluate(() => { const e = document.getElementById('realm-bp-forge'); if (e) e.scrollIntoView({ block: 'start' }); }); await page.screenshot({ path: `${SHOT}/cyc25-forgeui-forge-${vp.width}.jpg`, quality: 70, type: 'jpeg' }); }
    await tap(page, 'button.fg[data-forge-lv="0"]');
    f = await forgeInfo(page);
    check(`${tag}: the confirm step is a marked block with a green Confirm and a Cancel`, f && f.hasQ && /rgb\(63, 185, 80\)/.test(f.yesBorder) && f.btns.length === 2 && f.btns.every((b) => b.h >= 43.5), JSON.stringify(f && { q: f.hasQ, y: f.yesBorder, n: f.btns.length }));
    if (SHOT) await page.screenshot({ path: `${SHOT}/cyc25-forgeui-confirm-${vp.width}.jpg`, quality: 70, type: 'jpeg' });
    check(`${tag}: forge: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();

    // ---- forge with an empty wallet: cost colour ----
    const P = await open(browser, vp, WAND, 0);
    await tap(P.page, 'button.fg[data-forge-open="1"]');
    f = await forgeInfo(P.page);
    check(`${tag}: broke: Level up buttons disabled and red, the damage/s line red, the picks marked`, f && f.lvBtns.length === 2 && f.lvBtns.every((b) => b.dis && b.no && b.col === RED) && f.dps.every((d) => d.no && d.col === RED) && f.picks.filter((p) => p.cost).length > 0 && f.picks.filter((p) => p.cost).every((p) => p.no), JSON.stringify(f && { lv: f.lvBtns.map((b) => [b.dis, b.no, b.col]), dps: f.dps, picks: f.picks.map((p) => p.no) }));
    check(`${tag}: broke: no DB traffic (db.attempts() === 0)`, P.db.attempts() === 0);
    errs.push(...P.errors); await P.ctx.close();

    // ---- combine: tap the hint of the weakest robe ----
    const C = await open(browser, vp, ROBES, 500); const cp = C.page;
    await cp.evaluate(() => { const l = document.querySelector('#realm-bp-list li[data-uid="1"] .rm-cb-hint'); if (l) l.scrollIntoView({ block: 'center' }); });
    const hr = await cp.evaluate(() => { const h = document.querySelector('#realm-bp-list li[data-uid="1"] .rm-cb-hint'); if (!h) return null; const r = h.getBoundingClientRect(); return { h: r.height, w: r.width, fs: parseFloat(getComputedStyle(h).fontSize), role: h.getAttribute('role'), txt: h.textContent }; });
    check(`${tag}: the Combine hint is a >= 44 px target, 12 px text, keeps its sentence`, hr && hr.h >= 43.5 && hr.fs >= 12 && hr.role === 'button' && /^Combine 3 armour pieces: keeps the best/.test(hr.txt), JSON.stringify(hr));
    await cp.click('#realm-bp-list li[data-uid="1"] .rm-cb-hint');
    const cm = await cp.evaluate(() => {
      const li = (u) => document.querySelector(`#realm-bp-list li[data-uid="${u}"]`);
      const ba = li(1).querySelector('.rm-cb-ba');
      const role = (u) => { const r = li(u).querySelector('.rm-cb-role'); return r ? { t: r.textContent, vis: getComputedStyle(r).display !== 'none', fs: parseFloat(getComputedStyle(r).fontSize) } : null; };
      return { cls: [1, 2, 3, 4].map((u) => li(u).className), r1: role(1), r2: role(2), r3: role(3), r4: role(4), ba: ba ? { t: ba.textContent, vis: getComputedStyle(ba).display !== 'none', fs: parseFloat(getComputedStyle(ba).fontSize) } : null, pressed: li(1).querySelector('.rm-cb-hint').getAttribute('aria-pressed'), over: Array.from(li(1).querySelectorAll('*')).filter((e) => e.getBoundingClientRect().right > li(1).getBoundingClientRect().right + 0.5).map((e) => e.className || e.tagName).slice(0, 5), docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
    });
    check(`${tag}: combine preview: row 2 (Rare) is KEEP, rows 1 and 3 are USED UP, the charm is untouched`, /rm-cb-keep/.test(cm.cls[1]) && /rm-cb-use/.test(cm.cls[0]) && /rm-cb-use/.test(cm.cls[2]) && !/rm-cb-(keep|use)/.test(cm.cls[3]) && /^KEEP: becomes Epic/.test(cm.r2.t) && /^USED UP/.test(cm.r1.t) && /^USED UP/.test(cm.r3.t) && cm.r2.vis && cm.r1.vis && (!cm.r4 || cm.r4.vis === false) && cm.pressed === 'true', JSON.stringify(cm));
    check(`${tag}: a short 12 px before / after names the 3 items and the Epic result; nothing in the row runs past its right border`, cm.ba && cm.ba.vis && cm.ba.fs >= 12 && /^Before 3 items: /.test(cm.ba.t) && /After 1 item: Epic T9 Cursed Robe/.test(cm.ba.t) && cm.r2.fs >= 12 && cm.docW <= cm.vw && cm.over.length === 0, JSON.stringify(cm.ba) + ' ' + cm.docW + '/' + cm.vw + ' over ' + cm.over.join(','));
    if (SHOT) { await cp.evaluate(() => { const l = document.querySelector('#realm-bp-list li[data-uid="1"]'); if (l) l.scrollIntoView({ block: 'start' }); }); await cp.screenshot({ path: `${SHOT}/cyc25-forgeui-combine-${vp.width}.jpg`, quality: 70, type: 'jpeg' }); }
    await cp.click('#realm-bp-list li[data-uid="1"] .rm-cb-hint');
    const off = await cp.evaluate(() => document.querySelectorAll('#realm-bp-list li.rm-cb-keep, #realm-bp-list li.rm-cb-use').length);
    check(`${tag}: tapping the hint again clears the preview`, off === 0);
    check(`${tag}: combine: no DB traffic (db.attempts() === 0)`, C.db.attempts() === 0);
    errs.push(...C.errors); await C.ctx.close();

    // ---- stats: compact big numbers, aligned columns ----
    const S = await open(browser, vp, ROBES, 500); const sp = S.page;
    const st = await sp.evaluate(() => {
      const a = window.__mm.arena; const orig = a._calcStats.bind(a);
      a._calcStats = (o) => { const s = orig(o); return o && o.noGear ? s : Object.assign({}, s, { maxHp: 123456, dmg: 98765.4 }); };
      a.setStatsOpen(true);
      const tbl = document.querySelector('.rm-stats-tbl'); if (!tbl) return null;
      const rows = Array.from(tbl.querySelectorAll('tbody tr')).map((tr) => ({ k: tr.dataset.stat, t: tr.querySelector('.tt').textContent, d: tr.querySelector('.gd').textContent.trim() }));
      const rights = (sel) => Array.from(tbl.querySelectorAll(sel)).map((e) => Math.round(e.getBoundingClientRect().right * 10) / 10);
      const box = document.getElementById('realm-bp-stats-box');
      const fs = Math.min(...Array.from(tbl.querySelectorAll('td, th')).map((c) => parseFloat(getComputedStyle(c).fontSize)));
      return { rows, tt: rights('td.tt'), bs: rights('td.bs'), gd: rights('td.gd'), fs, boxSW: box.scrollWidth, boxCW: box.clientWidth, tR: tbl.getBoundingClientRect().right, vw: document.documentElement.clientWidth, docW: document.documentElement.scrollWidth, align: getComputedStyle(tbl.querySelector('td.tt')).textAlign };
    });
    const uniq = (v) => new Set(v).size;
    check(`${tag}: stats: a 123 456 Max HP reads "123.5K" and 98 765 damage "98.8K" (compact), the delta too`, st && st.rows.find((r) => r.k === 'maxHp').t === '123.5K' && st.rows.find((r) => r.k === 'dmg').t === '98.8K' && /\+1\d\d(\.\d)?K/.test(st.rows.find((r) => r.k === 'maxHp').d), JSON.stringify(st && st.rows.slice(0, 2)));
    check(`${tag}: stats: Total, Base and Gear columns line up (one right edge each), right aligned, text >= 12 px, no overflow`, st && uniq(st.tt) === 1 && uniq(st.bs) === 1 && uniq(st.gd) === 1 && st.align === 'right' && st.fs >= 12 && st.boxSW <= st.boxCW && st.tR <= st.vw && st.docW <= st.vw, JSON.stringify(st && { tt: uniq(st.tt), bs: uniq(st.bs), gd: uniq(st.gd), fs: st.fs, sw: [st.boxSW, st.boxCW], docW: st.docW, vw: st.vw }));
    if (SHOT) { await sp.evaluate(() => { const e = document.getElementById('realm-bp-stats-box'); if (e) e.scrollIntoView({ block: 'start' }); }); await sp.screenshot({ path: `${SHOT}/cyc25-forgeui-stats-${vp.width}.jpg`, quality: 70, type: 'jpeg' }); }
    check(`${tag}: stats: no DB traffic (db.attempts() === 0)`, S.db.attempts() === 0);
    errs.push(...S.errors); await S.ctx.close();
  }
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
