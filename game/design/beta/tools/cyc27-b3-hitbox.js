// Cycle 27 beta 3: enemy / boss hit circle vs DRAWN sprite, measured in the live Realm (world mode, offline). Viewport 960x540 = canvas 1:1 (no scaling).
// For each creature (type -> creature table of MMOverworld) and each boss art id: spawn one frozen enemy 150 px right and 110 below the hero (bosses 250/130), screenshot with and
// without it (diff = the drawn pixels, over 4 idle frames), and compare with the real bolt hit circle (_hitR) and the 'Gloomheart' radius.
// Prints JSON lines: drawn bbox w x h, centre offset from the hit centre, % of drawn pixels OUTSIDE the hit circle (= bolts that visibly pass through the body).
// Run: BASE=http://localhost:9203/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-b3-hitbox.js [enemies|bosses]
const L = require('./cyc27-b3-lib');
const fs = require('fs'), path = require('path');
const ONLY = process.argv[2] || '';
const FR = 4;
async function analyse(page2, baseB64, shotsB64, cx, cy, R, ox, oy) {
  return page2.evaluate(async ([base, shots, cx, cy, R, ox, oy]) => {
    const load = async (b) => { const im = new Image(); im.src = 'data:image/png;base64,' + b; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
    const B = await load(base); const W = B.width, H = B.height;
    const mask = new Uint8Array(W * H);
    for (const s of shots) { const S = await load(s); for (let i = 0; i < W * H; i++) { const d = Math.abs(S.data[i * 4] - B.data[i * 4]) + Math.abs(S.data[i * 4 + 1] - B.data[i * 4 + 1]) + Math.abs(S.data[i * 4 + 2] - B.data[i * 4 + 2]); if (d > 60) mask[i] = 1; } }
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0, out = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const dx = x + ox - cx, dy = y + oy - cy; if (dx * dx + dy * dy > R * R) out++; }
    return { n, bbox: n ? [x1 - x0 + 1, y1 - y0 + 1] : null, cOff: n ? [Math.round((x0 + x1) / 2 + ox - cx), Math.round((y0 + y1) / 2 + oy - cy)] : null, outPct: n ? Math.round(out * 1000 / n) / 10 : null, topOff: n ? Math.round(y0 + oy - cy) : null };
  }, [baseB64, shotsB64, cx, cy, R, ox, oy]);
}
(async () => {
  const b = await L.chromium.launch();
  const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', vp: { width: 960, height: 540 }, storage: L.seeded('ranger', 20, { shards: 0, items: [], nextUid: 5, eq: {} }) });
  const p = A.page; await p.waitForTimeout(1500);
  const ctx2 = await b.newContext(); const p2 = await ctx2.newPage(); await p2.setContent('<body></body>');
  const lists = await p.evaluate(() => { const O = window.MMOverworld || {}; const T = O.CREATURE_TIERS || {}; const out = []; Object.keys(T).forEach((ty) => T[ty].forEach((arr) => arr.forEach((c) => { if (!out.some((o) => o[1] === c && o[0] === ty)) out.push([ty, c]); }))); const A2 = window.MMArt || {}; return { cre: out, boss: A2.BOSS_MAP || [], vis: A2.ENEMY_VISIBLE_W, bvis: A2.BOSS_VISIBLE_W }; });
  console.log('creatures', lists.cre.length, 'bosses', lists.boss.length, 'visW', lists.vis, lists.bvis);
  const jobs = [];
  if (ONLY !== 'bosses') lists.cre.forEach(([ty, c]) => jobs.push({ kind: 'cre', ty, art: c, dx: 150, dy: 110 }));
  if (ONLY !== 'enemies') lists.boss.forEach((id) => jobs.push({ kind: 'boss', ty: 'boss', art: id, dx: 250, dy: 100 }));
  const rows = [];
  for (const job of jobs) {
    const st = await p.evaluate((j) => { const a = window.__mm.arena; a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((q) => { q.active = false; }); a.player.hp = a.player.maxHp = 1e6; if (window.__mm.world && window.__mm.world.liveEnemies) { /* world spawner keeps its own groups; we only add one */ }
      const e = a.spawnEnemy(j.ty, a.player.x + j.dx, a.player.y + j.dy); e.art = j.art; if (j.kind === 'boss') { e.bossArt = j.art; e.invuln = 0; e.hp = e.maxHp = 1e9; } e.spdMul = 0; e.cd = 1e9; if (e.cd2 !== undefined) e.cd2 = 1e9; window.__enemy = e; window.__dx = j.dx; window.__dy = j.dy; if (window.__pin) clearInterval(window.__pin); if (j.kind === 'cre') window.__pin = setInterval(() => { const q = window.__enemy; if (!q || !q.active) return; q.x = a.player.x + window.__dx; q.y = a.player.y + window.__dy; q.ax = q.x; q.ay = q.y; q.spdMul = 0; q.cd = 1e9; if (q.type === 'boss') { q.invuln = 0; q.hp = 1e9; if (q.cd2 !== undefined) q.cd2 = 1e9; } }, 2);
      return { er: a._er(e), hitR: a._hitR(e), x: e.x - a.camera.x, y: e.y - a.camera.y }; }, job);
    await p.waitForTimeout(job.kind === 'boss' ? 1500 : 500); // boss art loads lazily
    const keep = () => p.evaluate(() => { const e = window.__enemy; const a = window.__mm.arena; e.spdMul = 0; e.cd = 1e9; if (e.type !== 'boss') { e.x = a.player.x + window.__dx; e.y = a.player.y + window.__dy; e.ax = e.x; e.ay = e.y; } a.eBullets.forEach((q) => { q.active = false; }); if (e.type === 'boss') { e.invuln = 0; e.hp = 1e9; if (e.cd2 !== undefined) e.cd2 = 1e9; } return { x: e.x - a.camera.x, y: e.y - a.camera.y }; });
    const pos = await keep(); const cx = Math.round(pos.x), cy = Math.round(pos.y);
    const size = job.kind === 'boss' ? 300 : 120; const clip = { x: Math.max(0, cx - size / 2), y: Math.max(0, cy - size / 2), width: size, height: size };
    const shots = []; let cx2 = cx, cy2 = cy;
    for (let i = 0; i < (job.kind === 'boss' ? 1 : FR); i++) { const q = await keep(); cx2 = Math.round(q.x); cy2 = Math.round(q.y); shots.push((await p.screenshot({ type: 'png', clip })).toString('base64')); await p.waitForTimeout(190); }
    await p.evaluate(() => { window.__enemy.active = false; }); await p.waitForTimeout(120);
    const base = (await p.screenshot({ type: 'png', clip })).toString('base64');
    const r = await analyse(p2, base, shots, cx2, cy2, st.hitR, clip.x, clip.y);
    // dump a 4x crop with the hit circle drawn for the sheet
    rows.push(Object.assign({ job, st, ratioW: r.bbox ? Math.round(r.bbox[0] / 2 / st.hitR * 100) / 100 : null, ratioH: r.bbox ? Math.round(r.bbox[1] / 2 / st.hitR * 100) / 100 : null }, r, { shot: shots[Math.min(1, shots.length - 1)], clip, ccx: cx2 - clip.x, ccy: cy2 - clip.y }));
    const q = rows[rows.length - 1];
    console.log(JSON.stringify({ k: job.kind, ty: job.ty, art: job.art, hitR: st.hitR, bbox: r.bbox, cOff: r.cOff, topOff: r.topOff, outPct: r.outPct, ratioW: q.ratioW, ratioH: q.ratioH, n: r.n }));
  }
  fs.writeFileSync(path.join(L.IMG, 'cyc27-beta3-hitbox-' + (ONLY || 'all') + '.json'), JSON.stringify(rows.map((q) => ({ k: q.job.kind, ty: q.job.ty, art: q.job.art, hitR: q.st.hitR, bbox: q.bbox, cOff: q.cOff, topOff: q.topOff, outPct: q.outPct, ratioW: q.ratioW, ratioH: q.ratioH }))));
  // contact sheet: crop + hit circle (yellow) + hit centre cross
  const items = rows.map((q) => ({ t: q.job.art + ' (' + q.job.ty + ') hitR ' + q.st.hitR + ' out ' + q.outPct + '%', b64: q.shot, R: q.st.hitR, s: q.clip.width, ccx: q.ccx, ccy: q.ccy }));
  const ctx3 = await b.newContext({ viewport: { width: 1500, height: ONLY === 'bosses' ? 820 : 900 } }); const p3 = await ctx3.newPage();
  const per = ONLY === 'bosses' ? 8 : 24; const sc = ONLY === 'bosses' ? 1.2 : 2;
  for (let k = 0; k * per < items.length; k++) {
    const part = items.slice(k * per, k * per + per);
    await p3.setContent('<body style="margin:0;background:#111;color:#fff;font:11px monospace;display:flex;flex-wrap:wrap">' + part.map((i, n) => '<div style="margin:2px;width:' + (i.s * sc) + 'px"><div style="position:relative;width:' + (i.s * sc) + 'px;height:' + (i.s * sc) + 'px"><img style="width:100%;height:100%;image-rendering:pixelated" src="data:image/png;base64,' + i.b64 + '"><div style="position:absolute;width:' + (i.R * 2 * sc) + 'px;height:' + (i.R * 2 * sc) + 'px;margin:0;left:' + ((i.ccx - i.R) * sc) + 'px;top:' + ((i.ccy - i.R) * sc) + 'px;border:2px solid #ff0;border-radius:50%;box-sizing:border-box"></div></div><div>' + i.t + '</div></div>').join('') + '</body>');
    await p3.waitForTimeout(200);
    await L.shot(p3, 'hitbox-' + (ONLY || 'all') + '-' + (k + 1));
  }
  console.log('errors', A.errors, 'db', A.db.attempts());
  await b.close();
})();
