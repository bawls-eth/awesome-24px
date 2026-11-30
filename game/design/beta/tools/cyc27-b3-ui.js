// Cycle 27 beta 3: every Realm panel at 195x422, 390x844, 844x390 and 1280x720 (offline, seeded save). Per panel: text under 12 px, targets under 44 px,
// sideways overflow, buttons covered by another element (elementFromPoint at the centre), vertical overflow of the panel, a screenshot.
// Run: BASE=http://localhost:9203/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-b3-ui.js [195|390|844|1280] [mode=world|arena]
const L = require('./cyc27-b3-lib');
const G = require('../../../shared/mm-gear.js');
const ONLY = process.argv[2] || '';
const MODE = process.argv[3] === 'arena' ? 'arena' : 'world';
const VPS = [[195, 422], [390, 844], [844, 390], [1280, 720]].filter((v) => !ONLY || String(v[0]) === ONLY);
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const COVER = `(sel) => { const root = document.querySelector(sel); if (!root) return null; const out = [];
  for (const b of root.querySelectorAll('button,[role=button],a[href],input,select')) { const cs = getComputedStyle(b); if (cs.display === 'none' || cs.visibility === 'hidden') continue; const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) { out.push('OFFSCREEN ' + (b.id || b.className) + ' "' + (b.textContent || '').trim().slice(0, 16) + '" y=' + Math.round(r.top)); continue; }
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)); const t = document.elementFromPoint(x, y);
    if (t && t !== b && !b.contains(t) && !t.contains(b)) out.push('COVERED ' + (b.id || b.className) + ' "' + (b.textContent || '').trim().slice(0, 16) + '" by ' + (t.id || t.className || t.tagName)); }
  const rr = root.getBoundingClientRect(); return { cover: out.slice(0, 12), box: [Math.round(rr.left), Math.round(rr.top), Math.round(rr.right), Math.round(rr.bottom)], scrollH: root.scrollHeight, clientH: root.clientHeight, scrollW: root.scrollWidth, clientW: root.clientWidth }; }`;
async function panel(page, name, sel, tag) {
  const lay = await L.layout(page, sel).catch((e) => ({ err: String(e) }));
  const cov = await page.evaluate(`(${COVER})(${JSON.stringify(sel)})`).catch((e) => ({ err: String(e) }));
  await L.shot(page, 'ui-' + name + '-' + tag);
  log(tag + ' ' + name, { tiny: lay && lay.tiny && lay.tiny.slice(0, 6), nTiny: lay && lay.tiny && lay.tiny.length, small: lay && lay.small && lay.small.slice(0, 8).map((s) => s.n + ' ' + s.w + 'x' + s.h), nSmall: lay && lay.small && lay.small.length, docW: lay && lay.docW, vw: lay && lay.vw, cover: cov && cov.cover, box: cov && cov.box, scrollH: cov && cov.scrollH, clientH: cov && cov.clientH, scrollW: cov && cov.scrollW, clientW: cov && cov.clientW });
}
(async () => {
  const b = await L.chromium.launch();
  const items = [{ n: 1, id: 'wpn_bow_triple', r: 0, t: 1, a: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'luckring', r: 1 }, { n: 4, id: G.armorId('light', 1), r: 0, t: 1, a: 5 }, { n: 5, id: 'wpn_bow_longshot', r: 2, t: 9, a: 9 }, { n: 6, id: 'sparkwand', r: 0 }];
  for (const [w, h] of VPS) {
    const tag = (MODE === 'arena' ? 'arena-' : '') + w; const touch = w < 500;
    const q = MODE === 'arena' ? '?test=1&offline=1' : '?test=1&offline=1&mode=world&seed=12345';
    const A = await L.open(b, { vp: { width: w, height: h }, touch, query: q, storage: L.seeded('ranger', 20, { shards: 900, dust: 400, items, nextUid: 50, eq: { weapon: 1 }, kb: { spiral: 3, aimed: 2, ring: 1, drifter: 0, boss: 1 }, kills: 7 }) });
    const p = A.page; await p.waitForTimeout(1800);
    await panel(p, 'hud', 'body', tag);
    const press = (k) => p.keyboard.press(k);
    log(tag + ' gear-coach', await p.evaluate(() => { const c = document.querySelector('.rw-gear-coach'); if (!c) return null; const r = c.getBoundingClientRect(); const z = getComputedStyle(c).zIndex; return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], z, text: c.textContent.trim().slice(0, 60) }; }));
    await p.evaluate(() => { const b = document.querySelector('.rw-gear-coach button'); if (b) b.click(); }); await p.waitForTimeout(300);
    const dismiss = () => p.evaluate(() => { [...document.querySelectorAll('button')].filter((b) => /^Got it$|^Skip tips$/.test(b.textContent.trim()) && b.getBoundingClientRect().height > 0).slice(0, 1).forEach((b) => b.click()); });
    const tap = async (sel, keepCoach) => { try { if (!keepCoach) await dismiss(); await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); if (touch) await p.tap(sel, { timeout: 2500 }); else await p.click(sel, { timeout: 2500 }); await p.waitForTimeout(500); return true; } catch (e) { log(tag + ' tap-fail ' + sel, String(e.message).split('\n')[0]); return false; } };
    // Menu
    if (await tap('#realm-menu-btn', true)) { await panel(p, 'menu', '#realm-pause', tag); log(tag + ' menu-buttons', await p.evaluate(() => [...document.querySelectorAll('#realm-pause button')].filter((b) => b.getBoundingClientRect().height > 0).map((b) => b.textContent.trim().slice(0, 30)))); if (await tap('#mm-settings-open')) { await panel(p, 'settings', '#mm-settings', tag); await tap('#mm-settings-x'); } await p.evaluate(() => { const c = document.getElementById('realm-menu-close'); if (c) c.click(); }); await p.waitForTimeout(300); }
    // Backpack
    if (await tap('#realm-bp-btn')) {
      await panel(p, 'bag', '#realm-backpack', tag);
      log(tag + ' bag-tabs', await p.evaluate(() => [...document.querySelectorAll('#realm-backpack [role=tab], #realm-backpack .realm-bp-tab, #realm-backpack nav button')].map((b) => (b.id || b.className) + ':' + b.textContent.trim().slice(0, 12))));
      for (const [nm, re] of [['stats', /stats/i], ['relics', /relic/i]]) {
        const sel = await p.evaluate((src) => { const r = new RegExp(src, 'i'); const b = [...document.querySelectorAll('#realm-backpack button')].find((x) => r.test(x.textContent) && x.getBoundingClientRect().height > 0); if (!b) return null; b.setAttribute('data-b3', '1'); return '[data-b3="1"]'; }, re.source);
        if (sel && await tap(sel)) { await panel(p, 'bag-' + nm, '#realm-backpack', tag); await p.evaluate(() => document.querySelectorAll('[data-b3]').forEach((x) => x.removeAttribute('data-b3'))); }
      }
      // gear tab back + forge on the first forgeable row + shop
      const forge = await p.evaluate(() => { const b = [...document.querySelectorAll('#realm-backpack button.fg')].find((x) => /forge/i.test(x.textContent) && !x.rm_qsalv); if (!b) return null; b.setAttribute('data-b3f', '1'); return '[data-b3f="1"]'; });
      if (forge && await tap(forge)) await panel(p, 'forge', '#realm-backpack', tag); else log(tag + ' forge', 'no forge button found');
      const shop = await p.evaluate(() => { const b = [...document.querySelectorAll('#realm-backpack button, #realm-bp-top button')].find((x) => /shop/i.test(x.textContent) && x.getBoundingClientRect().height > 0); if (!b) return null; b.setAttribute('data-b3s', '1'); return '[data-b3s="1"]'; });
      await p.evaluate(() => window.__mm.arena.setShop(true)); await p.waitForTimeout(500); await panel(p, 'shop', '#realm-shop', tag); await p.evaluate(() => window.__mm.arena.setShop(false));
      await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); const bp = document.getElementById('realm-backpack'); if (bp) bp.classList.add('hidden'); });
    }
    // Hero panel (stats / pick)
    if (MODE === 'world') { await p.evaluate(() => window.__heroUi && window.__heroUi.open('stats')); await p.waitForTimeout(500); await panel(p, 'hero-stats', '#realm-hero', tag); await p.evaluate(() => window.__heroUi && window.__heroUi.open('pick')); await p.waitForTimeout(500); await panel(p, 'hero-pick', '#realm-hero', tag); await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); }); }
    // Settings
    // Kill board
    await p.keyboard.press('k').catch(() => {}); await p.waitForTimeout(500); await panel(p, 'board', '#realm-board', tag); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    // Death card
    await p.evaluate(() => { const a = window.__mm.arena; if (a.paused) a.setPaused(false); a.player.hp = 0; a._die(); });
    await p.waitForTimeout(1800); await panel(p, 'death', '#realm-death', tag);
    log(tag + ' errors', { errors: A.errors, db: A.db.attempts() });
    await A.ctx.close();
  }
  await b.close();
})();
