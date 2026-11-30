// Cycle 27 beta 3: probes. (1) which element intercepts the backpack "Forge" click, forge panel layout; (2) the mode picker in the pause menu of the world page and the arena page;
// (3) death card in world mode; (4) reduce-motion flag; (5) keyboard Tab order in the pause menu.
// Run: BASE=http://localhost:9203/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-b3-probe.js
const L = require('./cyc27-b3-lib');
const G = require('../../../shared/mm-gear.js');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  const items = [{ n: 1, id: 'wpn_bow_triple', r: 0, t: 1, a: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 4, id: G.armorId('light', 1), r: 0, t: 1, a: 5 }];
  for (const [mode, q] of [['world', '?test=1&offline=1&mode=world&seed=12345'], ['arena', '?test=1&offline=1']]) {
    const A = await L.open(b, { vp: { width: 390, height: 844 }, touch: true, query: q, storage: L.seeded('ranger', 20, { shards: 900, dust: 400, items, nextUid: 50, eq: {}, gc: ['combine', 'forge', 'epic'] }) });
    const p = A.page; await p.waitForTimeout(1800);
    await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(true); });
    // menu
    await p.evaluate(() => { const m = document.getElementById('realm-menu-btn'); if (m) m.click(); }); await p.waitForTimeout(500);
    log(mode + ' menu-title', await p.evaluate(() => { const m = document.getElementById('realm-pause'); return m ? m.innerText.replace(/\s+/g, ' ').slice(0, 420) : null; }));
    await L.shot(p, 'probe-menu-' + mode);
    const modeBtn = await p.evaluate(() => { const b = [...document.querySelectorAll('#realm-pause button')].find((x) => /game modes/i.test(x.textContent)); if (!b) return false; b.click(); return true; });
    await p.waitForTimeout(500); log(mode + ' modes-open', modeBtn);
    if (modeBtn) { log(mode + ' modes-text', await p.evaluate(() => [...document.querySelectorAll('#realm-pause .rm-mode, #realm-pause [class*=mode]')].map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 140)).slice(0, 8))); await L.shot(p, 'probe-modes-' + mode); }
    // Tab order in the pause menu
    await p.evaluate(() => { const m = document.getElementById('realm-pause'); const f = m && m.querySelector('button'); if (f) f.focus(); });
    const order = []; for (let i = 0; i < 14; i++) { order.push(await p.evaluate(() => { const e = document.activeElement; return e ? (e.id || '') + ':' + (e.textContent || '').trim().slice(0, 14) + ':in=' + !!(e.closest && e.closest('#realm-pause')) : null; })); await p.keyboard.press('Tab'); }
    log(mode + ' tab-order', order);
    await p.evaluate(() => { const c = document.getElementById('realm-menu-close'); if (c) c.click(); });
    if (mode === 'world') {
      // forge click interception
      await p.evaluate(() => { const bp = document.getElementById('realm-bp-btn'); if (bp) bp.click(); }); await p.waitForTimeout(600);
      log(mode + ' forge-intercept', await p.evaluate(() => { const bt = [...document.querySelectorAll('#realm-backpack button.fg')].find((x) => /forge/i.test(x.textContent)); if (!bt) return 'none'; bt.scrollIntoView({ block: 'center' }); const r = bt.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { btn: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], hit: t && (t.id || t.className || t.tagName), dis: bt.disabled }; }));
      await p.evaluate(() => { const bt = [...document.querySelectorAll('#realm-backpack button.fg')].find((x) => /forge/i.test(x.textContent)); if (bt) bt.click(); }); await p.waitForTimeout(600);
      await L.shot(p, 'probe-forge-390');
      log(mode + ' forge-layout', await L.layout(p, '#realm-bp-forge'));
      // death card
      await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); const bp = document.getElementById('realm-backpack'); if (bp) bp.classList.add('hidden'); a.player.hp = 0; a._die(); }); await p.waitForTimeout(1500);
      log(mode + ' death', await p.evaluate(() => { const d = document.getElementById('realm-death'); const a = window.__mm.arena; return { shown: a._deathShown, disp: d && getComputedStyle(d).display, cls: d && d.className, text: d && d.innerText.replace(/\s+/g, ' ').slice(0, 200), state: a.state }; }));
      await L.shot(p, 'probe-death-390');
    }
    // reduce motion: shake / flash flags
    log(mode + ' reduce', await p.evaluate(() => { const a = window.__mm.arena; return { reduced: a._reduced, hitFxOff: a._hitFxOff, mq: matchMedia('(prefers-reduced-motion: reduce)').matches }; }));
    log(mode + ' errors', { e: A.errors, db: A.db.attempts() });
    await A.ctx.close();
  }
  await b.close();
})();
