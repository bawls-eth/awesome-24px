// Cycle 24 S (owner: "3 cursed robes should combine and add more stats from rare to epic" + "Also add rings and charms that do the same"): the real Combine
// button on the Mad Maze Realm page, at 1280x720, 390x844 and 195x422.
// Owner refinement (cycle 24): "Rarity shouldn't matter on combine and should always combine into highest stat even if combined on lower stat item".
// Every combine below taps the WEAKEST of three mixed-rarity items and the BEST one survives one rarity up:
//  - Cursed Robes Common T9 + Rare T9 (equipped) + Uncommon T10: tap the Common; the hint says "keeps the best (Rare T9 Cursed Robe, equipped), uses the
//    2 weakest (...) → Epic"; one tap -> one Epic T9 Cursed Robe, still equipped, and the hero's HP, guard and resist are higher than with the Rare robe;
//  - charms Common Hearty + Rare Hearty (equipped) + Uncommon Swift -> one Epic Hearty Charm, row "Epic: +0.3 HP/s regen", regen counts it;
//  - rings Rare Warding (equipped) + Common Lucky + Uncommon Scholar, tap the Lucky -> one Epic Warding Ring, row "Epic: +1 guard", guard counts it;
//  - an Epic wand + 2 Common wands: every row shows a disabled "Already Epic" button and nothing is consumed;
//  - Combine targets >= 44 px, text >= 12 px, no horizontal scroll; ?stack=0: the mixed-tier robes do not combine and Epic items keep the old numbers.
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc24-realm-combine-epic.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq) => ({ shards: 500, dust: 0, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq });
const ITEMS = [
  { n: 1, id: 'arm_robe_cursed', r: 0, t: 9, a: 11 }, { n: 2, id: 'arm_robe_cursed', r: 2, t: 9, a: 12 }, { n: 3, id: 'arm_robe_cursed', r: 1, t: 10, a: 13 },
  { n: 11, id: 'heartcharm', r: 0 }, { n: 12, id: 'heartcharm', r: 2 }, { n: 13, id: 'swiftcharm', r: 1 },
  { n: 21, id: 'wardring', r: 2 }, { n: 22, id: 'luckring', r: 0 }, { n: 23, id: 'scholarring', r: 1 },
  { n: 31, id: 'sparkwand', r: 3, t: 5 }, { n: 32, id: 'quickwand', r: 0 }, { n: 33, id: 'quickwand', r: 0 },
];
const EQ = { armor: 2, charm: 12, ring: 21, weapon: 31 };

async function open(browser, query, vp) {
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
    [MM, prof([hero('h-1', 'warlock', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(ITEMS, EQ)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); a.renderBackpack(); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function tap(page, sel) {
  await settle(page); await page.waitForTimeout(350);
  await page.evaluate((s) => { const b = document.querySelector(s); if (b) b.scrollIntoView({ block: 'center' }); }, sel);
  await page.click(sel); await settle(page);
}
const state = (page) => page.evaluate(() => {
  const a = window.__mm.arena; a.markStatsDirty(); const s = a._calcStats();
  const row = (uid) => { const li = document.querySelector(`#realm-bp-list li[data-uid="${uid}"]`); return li ? li.textContent : null; };
  const cb = Array.from(document.querySelectorAll('#realm-bp-list button[data-combine]')).map((b) => { const r = b.getBoundingClientRect(); const hint = document.querySelector(`#realm-bp-list [data-cb-hint="${b.dataset.combine}"]`); return { uid: b.closest('li').dataset.uid, h: r.height, w: r.width, fs: parseFloat(getComputedStyle(b).fontSize), aria: b.getAttribute('aria-label') || '', t: b.textContent, dis: b.disabled, hint: hint ? hint.textContent : '', hintFs: hint ? parseFloat(getComputedStyle(hint).fontSize) : 0 }; });
  return { items: JSON.parse(JSON.stringify(a.save.items)), eq: Object.assign({}, a.save.eq), hp: s.maxHp, guard: s.guard, resist: s.resist, resMap: s.resMap ? Object.assign({}, s.resMap) : null, regen: s.regen,
    rows: a.save.items.reduce((o, it) => { o[it.n] = row(it.n); return o; }, {}), cb, docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, '', vp); const page = A.page;
    await settle(page); await page.waitForTimeout(400); // RM_ARM_MS: rows wake after a render
    let s0 = await state(page);
    const robeBtn = s0.cb.find((b) => b.uid === '1');
    check(`${tag}: the WEAKEST robe (Common T9) has a Combine button whose 12 px hint says the best (Rare T9, equipped) survives -> Epic`, robeBtn && !robeBtn.dis && robeBtn.t === 'Combine 3→Epic' &&
      robeBtn.hint === 'Combine 3 armour pieces: keeps the best (Rare T9 Cursed Robe, equipped), uses the 2 weakest (Common T9 Cursed Robe + Uncommon T10 Cursed Robe) → Epic' && robeBtn.hintFs >= 12 && robeBtn.aria === robeBtn.hint, JSON.stringify(robeBtn));
    check(`${tag}: every row of a type with >= 3 items offers it (robes 1-3, charms, rings)`, ['1', '2', '3', '11', '12', '13', '21', '22', '23'].every((u) => s0.cb.some((b) => b.uid === u && !b.dis)), JSON.stringify(s0.cb.map((b) => b.uid)));
    const wb = s0.cb.filter((b) => ['31', '32', '33'].indexOf(b.uid) >= 0);
    check(`${tag}: Epic wand + 2 Common wands: every row says "Already Epic" (disabled) and why`, wb.length === 3 && wb.every((b) => b.dis && b.t === 'Already Epic' && /^Already Epic: nothing to upgrade/.test(b.hint)), JSON.stringify(wb));
    check(`${tag}: Combine targets >= 44 px, text >= 12 px, no horizontal scroll`, s0.cb.length >= 9 && s0.cb.every((b) => b.h >= 44 && b.w >= 44 && b.fs >= 12 && b.hintFs >= 12) && s0.docW <= s0.vw, JSON.stringify({ cb: s0.cb.map((b) => [b.h, b.w, b.fs, b.hintFs]), docW: s0.docW, vw: s0.vw }));
    await tap(page, '#realm-bp-list li[data-uid="1"] button[data-combine]');
    // cycle 25 (D econ P2, intentional): the trio spends the T10 robe (the best tier owned, the survivor keeps T9), so the first tap asks "Sure?" first
    const sure = await page.evaluate(() => { const l = document.querySelector('#realm-bp-list [data-cb-sure="1"]'); return { t: l ? l.textContent : '', n: window.__mm.arena.save.items.filter((x) => x.id === 'arm_robe_cursed').length }; });
    check(`${tag}: the first tap asks "Sure?" naming the Uncommon T10 robe (your best tier) and consumes nothing`, /^Sure\? This combine uses Uncommon T10 Cursed Robe \(your best tier\)/.test(sure.t) && sure.n === 3, JSON.stringify(sure));
    await tap(page, '#realm-bp-list li[data-uid="1"] button[data-combine-yes]');
    let s1 = await state(page);
    const robes = s1.items.filter((x) => x.id === 'arm_robe_cursed');
    check(`${tag}: tapping the weakest -> one Epic Cursed Robe of tier 9 (the best one, moved up), still equipped`, robes.length === 1 && robes[0].r === 3 && robes[0].t === 9 && robes[0].a === 12 && s1.eq.armor === robes[0].n, JSON.stringify(robes) + JSON.stringify(s1.eq));
    check(`${tag}: the hero's HP, guard and resist are higher than with the Rare robe`, s1.hp > s0.hp && s1.guard > s0.guard && s1.resist > s0.resist, JSON.stringify({ hp: [s0.hp, s1.hp], guard: [s0.guard, s1.guard], resist: [s0.resist, s1.resist] }));
    const ep = await page.evaluate(() => MMGear.armorStats('arm_robe_cursed', 9, 3, { epic: true }));
    check(`${tag}: the Epic robe row shows the Epic numbers (HP, guard, resist)`, new RegExp(`\\+${ep.hp} HP · \\+${ep.guard} guard · ${Math.round(ep.res * 100)}% resist`).test(s1.rows[robes[0].n]), s1.rows[robes[0].n]);
    await tap(page, '#realm-bp-list li[data-uid="11"] button[data-combine]');
    let s2 = await state(page);
    const ch = s2.items.filter((x) => x.id === 'heartcharm' || x.id === 'swiftcharm');
    check(`${tag}: charms (tap the Common): one Epic Hearty Charm (the Rare moved up, equipped), its row shows "Epic: +0.3 HP/s regen", regen counts it`, ch.length === 1 && ch[0].id === 'heartcharm' && ch[0].r === 3 && s2.eq.charm === ch[0].n && /Epic: \+0\.3 HP\/s regen/.test(s2.rows[ch[0].n]) && s2.regen >= s1.regen + 0.3 - 1e-9 && s2.hp > s1.hp,
      JSON.stringify({ ch, row: s2.rows[ch[0] && ch[0].n], regen: [s1.regen, s2.regen], hp: [s1.hp, s2.hp] }));
    await tap(page, '#realm-bp-list li[data-uid="22"] button[data-combine]');
    let s3 = await state(page);
    const rg = s3.items.filter((x) => /ring$/.test(x.id));
    check(`${tag}: rings (tap the Common Lucky): one Epic Warding Ring (equipped), its row shows "Epic: +1 guard", the guard counts it`, rg.length === 1 && rg[0].id === 'wardring' && rg[0].r === 3 && s3.eq.ring === rg[0].n && /Epic: \+1 guard/.test(s3.rows[rg[0].n]) && s3.guard > s2.guard,
      JSON.stringify({ rg, row: s3.rows[rg[0] && rg[0].n], guard: [s2.guard, s3.guard] }));
    check(`${tag}: the Epic-led wands were never consumed`, ['31', '32', '33'].every((u) => s3.items.some((x) => String(x.n) === u)));
    check(`${tag}: no horizontal scroll after the combines`, s3.docW <= s3.vw);
    if (SHOT) { await page.evaluate(() => { const li = document.querySelector('#realm-bp-list li'); if (li) li.scrollIntoView({ block: 'start' }); }); await page.screenshot({ path: `${SHOT}/cyc24-systems-combine-epic-${vp.width}.jpg`, quality: 70, type: 'jpeg' }); }
    check(`${tag}: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }
  // ---- ?stack=0: the old rules and numbers ----
  const B = await open(browser, '&stack=0', { width: 1280, height: 720 });
  const off = await B.page.evaluate(() => { const a = window.__mm.arena; const it = { n: 1, id: 'heartcharm', r: 3 }; return { robe: !!a.combinable(1), robeBtn: !!document.querySelector('#realm-bp-list li[data-uid="1"] button[data-combine]'), text: a._itemText(it), arm: a._itemText({ n: 1, id: 'arm_robe_cursed', r: 3, t: 10 }), old: MMGear.armorStats('arm_robe_cursed', 10, 3) }; });
  check('?stack=0: mixed-rarity robes do not combine (old identical rule), no Epic extra text, Epic armour shows the old numbers', !off.robe && !off.robeBtn && !/Epic:/.test(off.text) && new RegExp(`\\+${off.old.hp} HP · \\+${off.old.guard} guard`).test(off.arm), JSON.stringify(off));
  check('?stack=0: no DB traffic', B.db.attempts() === 0);
  errs.push(...B.errors); await B.ctx.close();
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
