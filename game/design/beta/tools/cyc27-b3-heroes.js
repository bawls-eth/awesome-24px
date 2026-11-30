// Cycle 27 beta 3: every Realm hero class, 4 facings (real keys + mouse aim), crops at 3x nearest-neighbour, one contact sheet + per-class facts.
// Also reports hero art state, sprite bbox vs the hurt circle (hitdbg off, diff of frame with/without hero is not possible, so the opaque bbox is read from the art strip).
// Run: BASE=http://localhost:9203/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-b3-heroes.js
const L = require('./cyc27-b3-lib');
const fs = require('fs'), path = require('path');
const CLASSES = ['ranger', 'frostcaller', 'herald', 'punk', 'bruiser', 'graveTender', 'trickster', 'shadowPaw', 'rogue', 'warlock', 'paladin', 'berserker', 'druid', 'necromancer'];
const DIRS = [['down', 'KeyS', 0, 1], ['up', 'KeyW', 0, -1], ['right', 'KeyD', 1, 0], ['left', 'KeyA', -1, 0]];
(async () => {
  const b = await L.chromium.launch();
  const cells = [];
  for (const cls of CLASSES) {
    const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 3 });
    await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: 'town' }));
    await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: 'hub' }));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const A = await L.open(b, { ctx, query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded(cls, 20, { shards: 0, items: [], nextUid: 5, eq: {} }), vp: { width: 960, height: 540 } });
    const p = A.page; await p.waitForTimeout(1800);
    const meta = await p.evaluate(() => { const a = window.__mm.arena; return { cls: a.heroClass && a.heroClass(), art: window.__heroArt ? JSON.stringify(window.__heroArt).slice(0, 160) : null, hurt: a._hurtR, body: 11 }; });
    const row = { cls, meta, imgs: [] };
    for (const [d, key, dx, dy] of DIRS) {
      await p.mouse.move(480 + dx * 120, 270 + dy * 120);
      await p.keyboard.down(key); await p.waitForTimeout(260);
      const buf = await p.screenshot({ type: 'png', clip: { x: 480 - 45, y: 270 - 55, width: 90, height: 90 } });
      await p.keyboard.up(key); await p.waitForTimeout(80);
      row.imgs.push({ d, b64: buf.toString('base64') });
    }
    // idle with art walk frame is what the move shot shows; also one still frame after 1.2 s idle (no keys)
    cells.push(row);
    console.log(cls, JSON.stringify(meta), 'errors', A.errors.length);
    await ctx.close();
  }
  // sheet
  const ctx = await b.newContext({ viewport: { width: 1400, height: 1100 } });
  const page = await ctx.newPage();
  const html = '<body style="margin:0;background:#222;color:#fff;font:14px monospace"><table style="border-collapse:collapse">' + cells.map((r) => '<tr><td style="padding:2px 8px;width:110px">' + r.cls + '</td>' + r.imgs.map((i) => '<td style="padding:1px"><img style="width:240px;height:240px;image-rendering:pixelated" src="data:image/png;base64,' + i.b64 + '"><div style="text-align:center;font-size:11px">' + i.d + '</div></td>').join('') + '</tr>').join('') + '</table></body>';
  // 14 rows x 4: split in two sheets
  for (let s = 0; s < 2; s++) {
    const part = cells.slice(s * 7, s * 7 + 7);
    const h = '<body style="margin:0;background:#222;color:#fff;font:14px monospace"><table style="border-collapse:collapse">' + part.map((r) => '<tr><td style="padding:2px 8px;width:110px">' + r.cls + '</td>' + r.imgs.map((i) => '<td style="padding:1px"><img style="width:200px;height:200px;image-rendering:pixelated" src="data:image/png;base64,' + i.b64 + '"><div style="text-align:center;font-size:11px">' + i.d + '</div></td>').join('') + '</tr>').join('') + '</table></body>';
    await page.setContent(h); await page.setViewportSize({ width: 950, height: 1500 });
    await L.shot(page, 'heroes-sheet' + (s + 1));
  }
  await b.close();
})();
