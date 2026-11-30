// Cycle 27 beta 3: one frozen boss in the live Realm with ?hitdbg=1 (the game's own hit circles) to see the real hit area over the drawn boss.
// Run: BASE=http://localhost:9203/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-b3-bossdbg.js [bossId ...]
const L = require('./cyc27-b3-lib');
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['dread_knight', 'lich_king'];
(async () => {
  const b = await L.chromium.launch();
  for (const id of ids) {
    const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345&hitdbg=1', vp: { width: 960, height: 540 }, storage: L.seeded('ranger', 20, { shards: 0, items: [], nextUid: 5, eq: {} }) });
    const p = A.page; await p.waitForTimeout(1200);
    const info = await p.evaluate((id) => { const a = window.__mm.arena; a.enemies.forEach((e) => { e.active = false; }); a.player.hp = a.player.maxHp = 1e6; const e = a.spawnEnemy('boss', a.player.x + 250, a.player.y + 130); e.art = id; e.bossArt = id; e.invuln = 0; e.hp = e.maxHp = 1e9; e.spdMul = 0; window.__e = e; window.__pin = setInterval(() => { e.x = a.player.x + 250; e.y = a.player.y + 130; e.ax = e.x; e.ay = e.y; e.cd = 1e9; if (e.cd2 !== undefined) e.cd2 = 1e9; a.eBullets.forEach((q) => { q.active = false; }); }, 2); return { x: e.x, y: e.y, px: a.player.x, py: a.player.y, cam: [a.camera.x, a.camera.y] }; }, id);
    await p.waitForTimeout(2500);
    const after = await p.evaluate(() => { const e = window.__e, a = window.__mm.arena; return { x: e.x, y: e.y, active: e.active, type: e.type, bn: a._bossName && a._bossName(e), phase: e.phase, invuln: e.invuln, hitR: a._hitR(e), er: a._er(e), cam: [a.camera.x, a.camera.y], px: a.player.x }; });
    console.log(id, JSON.stringify(info), JSON.stringify(after));
    await L.shot(p, 'bossdbg-' + id);
    await A.ctx.close();
  }
  await b.close();
})();
