// Cycle 26 beta, probe 2: do all eight altar bosses wake when a Lv 20 hero stands at / walks onto the altar? (The progression bot saw the Lich King never wake.)
// For each site: put the hero 6 tiles south (nearest free tile), step 5 s, then walk north onto the site for up to 20 s; log distance, solid tiles, wake.
// Run: BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc26-beta-probe2.js
const L = require('./cyc26-beta-lib');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 20, { items: [{ n: 1, id: 'wpn_bow_triple', r: 0, t: 6, a: 3 }], nextUid: 5, eq: { weapon: 1 } }) }); const p = A.page; await p.waitForTimeout(1200);
  const out = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world, pl = a.player, T = w.TILE; cancelAnimationFrame(a._raf); a._loop = () => {}; a._die = () => { pl.hp = a.stats.maxHp; }; const res = [];
    for (const s of w.bossSites()) { a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((x) => { x.active = false; });
      const f = w.nearestFree(s.x, s.y + 6, 8); const siteSolid = w.solidAt((s.x + 0.5) * T, (s.y + 0.5) * T); let solidRing = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (w.solidAt((s.x + dx + 0.5) * T, (s.y + dy + 0.5) * T)) solidRing++;
      if (!f) { res.push({ i: s.i, name: s.name, zone: s.zone, noFreeTileNear: true, siteSolid, solidRing }); continue; }
      pl.x = (f.x + 0.5) * T; pl.y = (f.y + 0.5) * T; pl.hp = a.stats.maxHp; let woke = -1, minD = 1e9; const d0 = Math.round(Math.hypot((s.x + 0.5) * T - pl.x, (s.y + 0.5) * T - pl.y));
      for (let k = 0; k < 60 * 25; k++) { const dx = (s.x + 0.5) * T - pl.x, dy = (s.y + 0.5) * T - pl.y, l = Math.hypot(dx, dy) || 1; minD = Math.min(minD, l); if (k > 300) a.setMoveStick(dx / l, dy / l); else a.setMoveStick(0, 0); a.setAimStick(0, 0, false); a._update(1 / 60); pl.hp = a.stats.maxHp; const e = w.bossEntity(s.i); if (e && e.active) { woke = k / 60; break; } }
      const e = w.bossEntity(s.i); res.push({ i: s.i, name: s.name, zone: s.zone, ready: w.bossSites()[s.i].ready, startDistPx: d0, minDistPx: Math.round(minD), wokeAfterSec: woke, siteSolid, solidTilesIn5x5: solidRing, bossHp: e && e.active ? e.maxHp : null, warns: w.bossGateWarns(), banner: document.getElementById('realm-banner').textContent }); }
    return res; });
  out.forEach((r) => log('altar', r)); log('errors', A.errors); await b.close();
})();
