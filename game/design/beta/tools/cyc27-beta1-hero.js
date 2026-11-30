// Cycle 27 beta1: hero level / class unlocks / Trial gate for a FRESH Realm-only player. Fast-forward = arena._gainXp (the game's own xp path). Offline.
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta1-hero.js
const L = require('./cyc27-beta1-lib');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const prof = (p) => p.evaluate(() => { const r = JSON.parse(localStorage.getItem('pixeltown-mm-v1') || 'null'); return r && r.heroes ? r.heroes.map((h) => ({ cls: h.cls, level: h.level, xp: h.xp, rx: h.rx })) : r; });
const st = (p) => p.evaluate(() => { const a = window.__mm.arena; return { lv: a.save.level, hl: a.heroLevel && a.heroLevel(), cls: a.heroClass(), shards: a.save.shards, dust: a.save.dust, abil: [0, 1, 2, 3].map((i) => a.abilityUnlocked(i)) }; });
const dialogs = (p) => p.evaluate(() => [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getClientRects().length && !e.classList.contains('hidden') && !e.hidden).map((e) => e.id + ':' + e.innerText.replace(/\s+/g, ' ').slice(0, 260)));
(async () => {
  const b = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) { const tag = 'H' + vp.width;
    const A = await L.open(b, { vp, query: '?test=1&offline=1&mode=world&heropick=1&seed=12345', storage: null }); const p = A.page; await p.waitForTimeout(1500);
    log(tag + ' picker', { dialogs: await dialogs(p) }); await L.shot(p, 'hero-picker-' + vp.width);
    await p.click('button:has-text("Thicket Ranger")'); await p.waitForTimeout(900);
    log(tag + ' start', { st: await st(p), prof: await prof(p), dialogs: await dialogs(p) });
    for (const target of [5, 10, 20]) {
      await p.evaluate((t) => { const a = window.__mm.arena; let g = 0; while (a.save.level < t && g++ < 9999) a._gainXp(20); }, target); await p.waitForTimeout(700);
      await p.evaluate(() => window.__mm.arena.flushSave && window.__mm.arena.flushSave());
      const banner = await p.evaluate(() => (document.getElementById('realm-banner') || {}).textContent);
      log(tag + ' at realm lv ' + target, { st: await st(p), prof: await prof(p), banner, dialogs: await dialogs(p) });
    }
    await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(500);
    log(tag + ' dialogs after esc', await dialogs(p)); await L.shot(p, 'esc-menu-lv20-' + vp.width);
    log(tag + ' esc layout', await L.layout(p, 'body'));
    const btns = await p.evaluate(() => [...document.querySelectorAll('button')].filter((q) => q.getClientRects().length).map((q) => (q.id || '') + '|' + q.textContent.trim().slice(0, 30)));
    log(tag + ' visible buttons', btns);
    log(tag + ' errors', A.errors); log(tag + ' db', A.db.attempts()); await A.ctx.close();
  }
  await b.close();
})();
