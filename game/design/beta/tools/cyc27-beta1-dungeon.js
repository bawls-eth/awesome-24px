// Cycle 27 beta1: a new player's first dungeon from the world portal at 390x844 touch: enter portal (the game's own enterPortal, as the Enter key / button does),
// look at the dungeon HUD, then play ~60 s with real touch sticks and read the summary + the return into the world. Offline.
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta1-dungeon.js
const L = require('./cyc27-beta1-lib');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  const A = await L.open(b, { vp: { width: 390, height: 844 }, query: '?test=1&offline=1&mode=world&heropick=1&seed=12345', storage: null }); const p = A.page; await p.waitForTimeout(1500);
  await p.click('button:has-text("Good-Dog Herald")'); await p.waitForTimeout(800);
  await p.evaluate(() => { const a = window.__mm.arena; let g = 0; while (a.save.level < 4 && g++ < 999) a._gainXp(20); });
  const pi = await p.evaluate(() => { const w = window.__mm.world; return w.portals().slice(0, 3); }); log('portals', pi);
  const before = await p.evaluate(() => ({ lv: window.__mm.arena.save.level, hp: window.__mm.arena.player.hp }));
  await Promise.all([p.waitForNavigation({ timeout: 20000 }).catch(() => {}), p.evaluate(() => window.__mm.world.enterPortal(0))]);
  await p.waitForFunction(() => window.__mm && window.__mm.dungeon && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }).catch(() => log('dungeon not ready', p.url()));
  await p.waitForTimeout(1500); log('dungeon url', { url: p.url().replace(/^.*mad-maze\//, ''), before });
  await L.shot(p, 'dungeon-start-390'); log('dungeon layout', await L.layout(p, 'body'));
  log('dungeon hud', await p.evaluate(() => { const a = window.__mm.arena; return { lv: a.save.level, hl: a.heroLevel && a.heroLevel(), cls: a.heroClass(), hp: a.player.hp, max: a.stats.maxHp, abil: [0, 1, 2, 3].map((i) => a.abilityUnlocked(i)), text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 400) }; }));
  const cdp = await A.ctx.newCDPSession(p);
  const box = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: r.width > 0 }; }, sel);
  const mv = await box('#realm-stick-move'), am = await box('#realm-stick-aim'); log('sticks', { mv, am });
  if (mv && mv.vis) {
    const cx = mv.x + mv.w / 2, cy = mv.y + mv.h / 2, ax = am.x + am.w / 2, ay = am.y + am.h / 2; const t0 = Date.now(); let loops = 0;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }, { x: ax, y: ay, id: 2 }] });
    while (Date.now() - t0 < 60000) {
      const d = await p.evaluate(() => { const a = window.__mm.arena, pl = a.player; let b = null, bd = 1e9; for (const e of a.enemies) { if (!e.active) continue; const q = Math.hypot(e.x - pl.x, e.y - pl.y); if (q < bd) { bd = q; b = e; } } if (!b) return { mx: 0, my: 0, ax: 0, ay: 0, state: a.state }; const dx = (b.x - pl.x) / bd, dy = (b.y - pl.y) / bd; const k = bd > 220 ? 1 : (bd < 150 ? -1 : 0); return { mx: dx * k, my: dy * k, ax: dx, ay: dy, state: a.state }; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + d.mx * mv.w * 0.4, y: cy + d.my * mv.h * 0.4, id: 1 }, { x: ax + d.ax * am.w * 0.4, y: ay + d.ay * am.h * 0.4, id: 2 }] }); await p.waitForTimeout(300); loops++; if (d.state !== 'play') break;
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    log('after 60 s of touch', await p.evaluate(() => { const a = window.__mm.arena; return { state: a.state, hp: Math.round(a.player.hp), kills: a.run && a.run.kills, shards: a.save.shards, lv: a.save.level }; })); await L.shot(p, 'dungeon-60s-390');
  }
  log('errors', A.errors); log('db', A.db.attempts()); await b.close();
})();
