// Cycle 25 G (original code-drawn gear UI art, game/shared/mm-ui-icons.js): pixel checks in a real browser at 1280x720 and 390x844, offline.
//  - the forge panel, the backpack affix row and the compare line show 16x16 perk icons inside a tier ring (Lv 12 = silver): drawn, 16 px, hard alpha, palette only;
//  - Epic rows / equipped slots carry the violet frame + sparkle (computed style), the floor loot icon of an Epic has the baked frame pixels and a Rare does not;
//  - the Epic twinkle blinks normally and is steady under reduce-motion (html[data-mm-ui-calm]); the tome weapon (no shipped art) shows code art, not the emoji;
//  - no horizontal scroll, no page errors, db.attempts() === 0 (blockDb + every WebSocket closed).
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-icons-pixels.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const ITEMS = [
  { n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037, l: 12 } },
  { n: 2, id: 'heartcharm', r: 3 }, { n: 3, id: 'wardring', r: 3 }, { n: 4, id: 'arm_light_scout', r: 3, t: 3 },
  { n: 5, id: 'wpn_tome_page', r: 3 }, { n: 6, id: 'luckring', r: 2 },
];
const realm = (items) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: { weapon: 1 } });

async function open(browser, vp, extra) {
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
  await page.evaluate(([k1, p, k2, a, k3, s, ex]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); if (ex) localStorage.setItem(ex[0], ex[1]); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(ITEMS), extra || null]);
  errors.length = 0;
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.waitForFunction(() => window.__mm.arena._itemArt, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});

// In-page pixel reader for an <img>: drawn size, natural size, alpha values, distinct colours, a sample pixel.
const READ = (img, at) => {
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const alphas = new Set(), cols = new Set(); let opaque = 0;
  for (let i = 0; i < d.length; i += 4) { alphas.add(d[i + 3]); if (d[i + 3]) { opaque++; cols.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); } }
  const r = img.getBoundingClientRect(); const s = at ? ((at[1] * cv.width + at[0]) * 4) : 0;
  return { nw: img.naturalWidth, nh: img.naturalHeight, w: Math.round(r.width), h: Math.round(r.height), cw: getComputedStyle(img).width, ch: getComputedStyle(img).height, alphas: [...alphas].sort(), cols: [...cols], opaque, at: at ? [d[s], d[s + 1], d[s + 2], d[s + 3]] : null };
};

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, vp); const page = A.page; let pal = null;
    pal = await page.evaluate(() => { const U = window.MMUiIcons; return U ? { ids: U.PERK_IDS, pal: Object.values(U.PAL).map((c) => c.join(',')), rings: U.TIERS.map((t) => t[1].join(',')).concat(U.TIERS.filter((t) => t[2]).flatMap((t) => t[2].map((c) => c.join(',')))), epic: '196,154,255' } : null; });
    check(`${tag}: MMUiIcons is loaded on the Mad Maze page`, !!pal && pal.ids.length === 13, JSON.stringify(pal && pal.ids));
    if (!pal) { await A.ctx.close(); continue; }
    const allowed = new Set(pal.pal.concat(pal.rings, [pal.epic, '240,246,252']));
    // backpack
    await page.evaluate(() => window.__mm.arena.renderBackpack());
    await settle(page);
    const bp = await page.evaluate(() => {
      const li = (n) => document.querySelector(`#realm-bp-list li[data-uid="${n}"]`);
      const ico = (n) => li(n) && li(n).querySelector('img.realm-ico');
      const e = ico(2); const cs = e ? getComputedStyle(e) : null;
      const slotEpic = document.querySelectorAll('.realm-bp-slot.rm-epic').length;
      return { epicRows: Array.from(document.querySelectorAll('#realm-bp-list li.rm-epic')).map((l) => l.dataset.uid), rareEpic: !!(li(6) && li(6).classList.contains('rm-epic')), shadow: cs ? cs.boxShadow : '', bg: cs ? cs.backgroundImage.slice(0, 22) : '', slotEpic, calm: document.documentElement.hasAttribute('data-mm-ui-calm'),
        after: li(2) ? getComputedStyle(li(2).querySelector('.nm'), '::after').content : '', docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
    });
    check(`${tag}: Epic rows (charm, ring, armour, tome) carry .rm-epic, the Rare ring does not`, ['2', '3', '4', '5'].every((n) => bp.epicRows.includes(n)) && !bp.rareEpic, JSON.stringify(bp.epicRows));
    check(`${tag}: an Epic icon has the violet frame ring and the corner-frame background`, /196, 154, 255/.test(bp.shadow) && /^url\("data:image\/png/.test(bp.bg), bp.shadow + ' | ' + bp.bg);
    check(`${tag}: the Epic sparkle pseudo-element exists`, bp.after === '""', bp.after);
    check(`${tag}: no horizontal scroll (backpack)`, bp.docW <= bp.vw + 1, bp.docW + ' > ' + bp.vw);
    // the tome (no shipped art): code art, 32 px, hard alpha, palette
    await page.waitForFunction(() => { const i = document.querySelector('#realm-bp-list li[data-uid="5"] img.realm-ico'); return i && i.complete; }, null, { timeout: 5000 }).catch(() => {});
    const tome = await page.evaluate((fn) => { const i = document.querySelector('#realm-bp-list li[data-uid="5"] img.realm-ico'); if (!i) return null; return Object.assign(eval('(' + fn + ')')(i), { ui: i.dataset.uiIcon }); }, READ.toString());
    check(`${tag}: the tome weapon shows code art (32x32, hard alpha, palette), not the emoji`, !!tome && tome.ui === '1' && tome.nw === 32 && tome.nh === 32 && tome.opaque > 150 && tome.alphas.join() === '0,255' && tome.cols.every((c) => allowed.has(c)), JSON.stringify(tome).slice(0, 300));
    if (SHOT) { await page.evaluate(() => { const l = document.getElementById('realm-bp-list'); if (l) l.scrollIntoView({ block: 'start' }); }); await page.screenshot({ path: `${SHOT}/cyc25-icons-backpack-${tag}.jpg`, type: 'jpeg', quality: 80 }); }
    // forge: Lv 12 forged Swift
    await page.evaluate(() => document.querySelector('#realm-bp-list li[data-uid="1"] button.fg[data-forge-open="1"]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(450);
    await page.click('#realm-bp-list li[data-uid="1"] button.fg[data-forge-open="1"]');
    await settle(page);
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#realm-bp-list img.rm-perk-ico')).length > 0 && Array.from(document.querySelectorAll('#realm-bp-list img.rm-perk-ico')).every((i) => i.complete), null, { timeout: 5000 }).catch(() => {});
    const fg = await page.evaluate((fn) => {
      const R = eval('(' + fn + ')');
      const pick = (sel) => Array.from(document.querySelectorAll(sel)).map((i) => Object.assign(R(i, [7, 0]), { perk: i.dataset.perk, ring: i.dataset.ring }));
      return { lv: pick('#realm-bp-forge .rm-forge-lv img.rm-perk-ico'), btn: pick('#realm-bp-forge button.fg img.rm-perk-ico'), row: pick('#realm-bp-list .rm-afx-i[data-forged] img.rm-perk-ico'), cmp: pick('#realm-bp-list .fgd img.rm-perk-ico'),
        lvText: (document.querySelector('#realm-bp-forge .rm-forge-lv') || {}).textContent || '' };
    }, READ.toString());
    const good = (x) => x.nw === 16 && x.nh === 16 && x.cw === '16px' && x.ch === '16px' && x.w === 16 && x.h === 16 && x.alphas.join() === '0,255' && x.cols.every((c) => allowed.has(c)) && x.opaque > 120;
    check(`${tag}: forge level line starts with the Swift icon (16x16, hard alpha, palette) in a silver ring (Lv 12)`, fg.lv.length === 1 && good(fg.lv[0]) && fg.lv[0].perk === 'swift' && fg.lv[0].ring === 'silver' && fg.lv[0].at.join() === '201,209,217,255', JSON.stringify(fg.lv));
    check(`${tag}: the level text is unchanged (Swift ... Lv 12/50)`, /Swift \+[\d.]+% fire rate · Lv 12\/50/.test(fg.lvText), fg.lvText);
    check(`${tag}: forge buttons (Level up, Replace, add perk) carry perk icons`, fg.btn.length >= 2 && fg.btn.every(good), JSON.stringify(fg.btn).slice(0, 300));
    check(`${tag}: the Level up button shows the NEXT ring tier (Lv 13 is still silver)`, fg.btn.some((x) => x.ring === 'silver'), JSON.stringify(fg.btn.map((x) => x.ring)));
    check(`${tag}: the backpack row's forged perk and the compare line use the ringed icon`, fg.row.length >= 1 && fg.row.every(good) && fg.cmp.length >= 1 && fg.cmp.every((x) => good(x.w === 0 && x.h === 0 ? Object.assign({}, x, { w: 16, h: 16 }) : x)), JSON.stringify({ row: fg.row.length, cmp: fg.cmp.length, d: fg.row.concat(fg.cmp).filter((x) => !good(x)) }));
    if (SHOT) { await page.evaluate(() => { const b = document.getElementById('realm-bp-forge'); if (b) b.scrollIntoView({ block: 'start' }); }); await page.screenshot({ path: `${SHOT}/cyc25-icons-forge-${tag}.jpg`, type: 'jpeg', quality: 80 }); }
    // floor loot: Epic bag has the baked frame, Rare has not
    const loot = await page.evaluate(async () => {
      const a = window.__mm.arena; a.setPaused(false); a.state = 'play'; a._update = () => {};
      const out = {};
      const count = (cv, rgb) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === rgb[0] && d[i + 1] === rgb[1] && d[i + 2] === rgb[2] && d[i + 3] === 255) n++; return n; };
      for (let k = 0; k < 40; k++) { if (a._lootIcon('heartcharm', 3) && a._lootIcon('heartcharm', 2)) break; await new Promise((r) => setTimeout(r, 100)); }
      const e = a._lootIcon('heartcharm', 3), r2 = a._lootIcon('heartcharm', 2);
      out.ready = !!(e && r2); if (!out.ready) return out;
      out.w = e.width; out.h = e.height; out.epic = count(e, [196, 154, 255]); out.rare = count(r2, [196, 154, 255]);
      const tome = a._lootIcon('wpn_tome_page', 3); out.tome = !!tome;
      // twinkle: the glint pixel count on a scratch canvas at t = 0.2 (on) and t = 1.0 (off), normal vs reduced
      const U = window.MMUiIcons; const cv = document.createElement('canvas'); cv.width = 20; cv.height = 20; const g = cv.getContext('2d');
      const n = (t, red) => { g.clearRect(0, 0, 20, 20); U.drawGlint(g, 10, 10, t, red); return count(cv, [196, 154, 255]) + count(cv, [240, 246, 252]); };
      out.on = n(0.2, false); out.off = n(1.0, false); out.redOn = n(0.2, true); out.redOff = n(1.0, true);
      return out;
    });
    check(`${tag}: floor loot icons ready (20x20)`, loot.ready && loot.w === 20 && loot.h === 20, JSON.stringify(loot));
    check(`${tag}: the Epic floor icon has the baked corner frame (>= 12 px), the Rare has none`, loot.epic >= 12 && loot.rare === 0, JSON.stringify(loot));
    check(`${tag}: the tome (no art) has a floor icon too`, loot.tome === true);
    check(`${tag}: the Epic twinkle blinks (on at 0.2 s, off at 1.0 s) and is steady under reduce-motion`, loot.on > 0 && loot.off === 0 && loot.redOn > 0 && loot.redOff === loot.redOn, JSON.stringify(loot));
    check(`${tag}: no page errors`, A.errors.length === 0, A.errors.join(' | '));
    check(`${tag}: db.attempts() === 0`, A.db.attempts() === 0, String(A.db.attempts()));
    await A.ctx.close();
  }
  // reduce-motion switch: the stored override turns the calm attribute on
  {
    const B = await open(browser, { width: 1280, height: 720 }, ['mm-reduce-motion', '1']);
    const calm = await B.page.evaluate(() => { const a = window.__mm.arena; a._readReduced(); return { r: a._reduced, calm: document.documentElement.hasAttribute('data-mm-ui-calm') }; });
    check('reduce-motion on: html[data-mm-ui-calm] is set (the CSS twinkle is off)', calm.r === true && calm.calm === true, JSON.stringify(calm));
    const anim = await B.page.evaluate(() => { const a = window.__mm.arena; a.renderBackpack(); const l = document.querySelector('#realm-bp-list li.rm-epic .nm'); return l ? getComputedStyle(l, '::after').animationName : 'none'; });
    check('reduce-motion on: the Epic sparkle has no animation', anim === 'none', anim);
    check('reduce-motion on: db.attempts() === 0', B.db.attempts() === 0, String(B.db.attempts()));
    await B.ctx.close();
  }
  await browser.close();
  done();
})();
