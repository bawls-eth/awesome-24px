// Cycle 27 beta1: late game for a fresh hero (fast-forwarded to Lv 20 via arena._gainXp): the hero picker (class unlocks), the Trial of Six gate text,
// the Nexus, a death + respawn at 390 and 1280, the pause menu "Hero stats". Offline (blockDb + sockets closed).
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta1-late.js [picker|trial|nexus|death|stats]
const L = require('./cyc27-beta1-lib');
const ONLY = process.argv[2] || '';
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const dialogs = (p) => p.evaluate(() => [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getClientRects().length && !e.classList.contains('hidden') && !e.hidden).map((e) => e.id + ':' + e.innerText.replace(/\s+/g, ' ').slice(0, 900)));
async function fresh(b, vp, lv, cls) {
  const A = await L.open(b, { vp, query: '?test=1&offline=1&mode=world&heropick=1&seed=12345', storage: null }); const p = A.page; await p.waitForTimeout(1500);
  await p.click('button:has-text("' + (cls || 'Thicket Ranger') + '")'); await p.waitForTimeout(900);
  if (lv > 1) { await p.evaluate((t) => { const a = window.__mm.arena; let g = 0; while (a.save.level < t && g++ < 9999) a._gainXp(20); a.flushSave && a.flushSave(); }, lv); await p.waitForTimeout(600); }
  return A;
}
(async () => {
  const b = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) { const tag = vp.width;
    if (!ONLY || ONLY === 'picker') { const A = await fresh(b, vp, 20); const p = A.page;
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.click('#realm-pause button:has-text("Pick hero")'); await p.waitForTimeout(700);
      log('picker Lv20 ' + tag, await dialogs(p)); await L.shot(p, 'picker-lv20-' + tag); log('picker Lv20 layout ' + tag, await L.layout(p, '#realm-hero'));
      log('profile ' + tag, await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('pixeltown-mm-v1')); return { heroes: r.heroes.map((h) => h.cls + ':' + h.level), hall: r.hall.length, stash: r.stash.filter(Boolean).length, fame: r.fame }; }));
      // create a 2nd hero from the picker: "+ New hero"
      const nb = await p.$('button[data-newhero]'); log('new hero button ' + tag, nb ? { dis: await nb.isDisabled(), text: await nb.textContent() } : null);
      if (nb && !(await nb.isDisabled())) { await nb.scrollIntoViewIfNeeded(); await nb.click(); await p.waitForTimeout(700); log('after new hero click ' + tag, await dialogs(p)); await L.shot(p, 'newhero-' + tag);
        const fc = await p.$('#realm-hero button:has-text("Frostcaller")'); if (fc) { await fc.click(); await p.waitForTimeout(900); log('after 2nd hero ' + tag, await p.evaluate(() => { const a = window.__mm.arena; const r = JSON.parse(localStorage.getItem('pixeltown-mm-v1')); return { cls: a.heroClass(), lv: a.save.level, hl: a.heroLevel(), heroes: r.heroes.map((h) => h.cls + ':' + h.level), items: a.save.items.length, shards: a.save.shards, eq: a.save.eq }; })); log('dialogs after 2nd hero ' + tag, await dialogs(p)); } }
      log('errors ' + tag, A.errors); log('db', A.db.attempts()); await A.ctx.close(); }
    if (!ONLY || ONLY === 'trial') { for (const lv of [10, 20]) { const A = await fresh(b, vp, lv); const p = A.page;
      const r = await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; a.setPaused(false); const nx = w.nexus && w.nexus.site; if (nx) { a.player.x = nx.x; a.player.y = nx.y + w.TILE * 2; } const ret = w.rush.start(); return { ret, on: w.rush.on, ladder: w.rush.ladder && w.rush.ladder() && w.rush.ladder().text, banner: document.getElementById('realm-banner').textContent, rushPanel: (document.getElementById('rw-rush') || {}).innerText, hl: a.heroLevel(), nx: !!nx }; });
      log('trial gate lv' + lv + ' ' + tag, r); await p.waitForTimeout(500); await L.shot(p, 'trial-gate-lv' + lv + '-' + tag); log('errors', A.errors); await A.ctx.close(); } }
    if (!ONLY || ONLY === 'nexus') { const A = await fresh(b, vp, 8); const p = A.page;
      const r = await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; const s = w.nexus.site; return { on: w.nexus.on, site: s, spawn: [a.player.x, a.player.y] }; }); log('nexus info ' + tag, r);
      const opened = await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; const s = w.nexus.site; a.player.x = s.x; a.player.y = s.y + w.TILE * 1.5; return !!(w.nexus.open && w.nexus.open()); }).catch((e) => String(e)); log('nexus open() ' + tag, opened);
      await p.waitForTimeout(800); log('nexus dialogs ' + tag, await dialogs(p)); await L.shot(p, 'nexus-' + tag); log('nexus layout ' + tag, await L.layout(p, '#rw-nexus'));
      log('errors ' + tag, A.errors); await A.ctx.close(); }
    if (!ONLY || ONLY === 'death') { const A = await fresh(b, vp, 1); const p = A.page;
      const before = await p.evaluate(() => { const a = window.__mm.arena; return { x: Math.round(a.player.x), y: Math.round(a.player.y), lv: a.save.level, shards: a.save.shards }; });
      await p.evaluate(() => { const a = window.__mm.arena; a.player.iframes = 0; a._felledBy = 'Sprout'; a._hitPlayer(99999); }); await p.waitForTimeout(3500);
      log('death fresh ' + tag, { before, dialogs: await dialogs(p) }); await L.shot(p, 'death-fresh-' + tag); log('death layout ' + tag, await L.layout(p, 'body'));
      const btn = await p.$('button[data-d="again"]'); if (btn) { await btn.click(); await p.waitForTimeout(1500); log('after Again ' + tag, await p.evaluate(() => { const a = window.__mm.arena; return { x: Math.round(a.player.x), y: Math.round(a.player.y), hp: a.player.hp, state: a.state, paused: a.paused, lv: a.save.level, coach: (document.getElementById('mm-coach') || {}).innerText }; })); }
      log('errors ' + tag, A.errors); await A.ctx.close(); }
    if (!ONLY || ONLY === 'stats') { const A = await fresh(b, vp, 12); const p = A.page;
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.click('#realm-pause button:has-text("Hero stats")'); await p.waitForTimeout(700);
      log('hero stats ' + tag, await dialogs(p)); await L.shot(p, 'hero-stats-' + tag); log('hero stats layout ' + tag, await L.layout(p, 'body')); log('errors ' + tag, A.errors); await A.ctx.close(); }
  }
  await b.close();
})();
