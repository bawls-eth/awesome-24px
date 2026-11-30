// Cycle 26 beta: three follow-up probes.
//  A storage blocked: is the player ever told that nothing is saved? (saveOk / saveFails / the #realm-save-warn chip after real play writes)
//  B Treant Elder (Midlands altar): the progression bot did 8% damage in 240 s. Stand still at several distances, fire at it for 10 s each, log bolts and HP.
//  C a combine with one Epic + three Commons of a type: can the three Commons still be combined, or does the Epic block the whole type?
// Run: BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc26-beta-probe.js [A|B|C]
const L = require('./cyc26-beta-lib');
const { blockDb, throwingStorage } = require('../../../tests/helpers');
const ONLY = process.argv[2] || '';
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  if (!ONLY || ONLY === 'A') { const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); const db = await blockDb(ctx); await throwingStorage(ctx); await ctx.routeWebSocket(/.*/, (ws) => ws.close()); await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>town' }));
    const A = await L.open(b, { ctx, db, query: '?test=1&offline=1&mode=world&seed=12345&heropick=1' }); const p = A.page; await p.waitForTimeout(2000);
    const r0 = await p.evaluate(() => { const a = window.__mm.arena; return { saveOk: a.saveOk, saveFails: a.saveFails, chip: !!document.getElementById('realm-save-warn') }; });
    await p.evaluate(() => { const a = window.__mm.arena; a.collectItem('wardring', 1, null, false); a._gainXp(40); a.save.shards += 50; a.onSave(a.save); a.flushSave && a.flushSave(); }); await p.waitForTimeout(1500);
    const r1 = await p.evaluate(() => { const a = window.__mm.arena; const c = document.getElementById('realm-save-warn'); return { saveOk: a.saveOk, saveFails: a.saveFails, chip: c ? { hidden: c.hidden, text: c.textContent, vis: c.getClientRects().length > 0 } : null }; });
    await p.keyboard.press('b'); await p.waitForTimeout(500); await L.shot(p, 'probe-storage-blocked-bp'); const r2 = await p.evaluate(() => ({ bp: document.getElementById('realm-backpack-body').innerText.replace(/\s+/g, ' ').slice(0, 300), anyWarnText: /sav|stor/i.test(document.body.innerText) ? document.body.innerText.match(/[^.\n]*(not be saved|saving|storage|saved)[^.\n]*/i) : null }));
    await p.keyboard.press('b'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await L.shot(p, 'probe-storage-blocked-menu'); const r3 = await p.evaluate(() => (document.body.innerText.match(/[^.\n]*(not be saved|not saved|saving|storage|blocked)[^.\n]*/i) || [null])[0]);
    log('A storage blocked', { atLoad: r0, afterWrites: r1, backpack: r2, menuText: r3, errors: A.errors }); await ctx.close(); }
  if (!ONLY || ONLY === 'B') { const items = [{ n: 1, id: 'wpn_bow_triple', r: 0, t: 6, a: 3 }]; const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 12, { items, nextUid: 5, eq: { weapon: 1 } }) }); const p = A.page; await p.waitForTimeout(1200);
    const out = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world, pl = a.player, T = w.TILE; cancelAnimationFrame(a._raf); a._loop = () => {}; a._die = () => { pl.hp = a.stats.maxHp; };
      const res = []; for (const i of [0, 1]) { const s = w.bossSites()[i]; const f = w.nearestFree(s.x, s.y + 4, 8) || { x: s.x, y: s.y + 4 }; pl.x = (f.x + 0.5) * T; pl.y = (f.y + 0.5) * T; a.enemies.forEach((e) => { if (e.type !== 'boss') e.active = false; });
        let e = null; for (let k = 0; k < 600 && !(e && e.active); k++) { a.setMoveStick(0, 0); a._update(1 / 60); e = w.bossEntity(i); } if (!e || !e.active) { res.push({ i, name: s.name, woke: false }); continue; }
        const rows = []; for (const dist of [120, 200, 300, 420]) { const g = w.nearestFree(Math.floor(e.x / T), Math.floor((e.y + dist) / T), 4) || { x: Math.floor(e.x / T), y: Math.floor((e.y + dist) / T) }; pl.x = (g.x + 0.5) * T; pl.y = (g.y + 0.5) * T; pl.hp = a.stats.maxHp; const h0 = e.hp; let shots = 0, solidBetween = 0; const ex0 = e.x, ey0 = e.y;
          for (let q = 1; q < 10; q++) { if (w.shotSolidAt(pl.x + (e.x - pl.x) * q / 10, pl.y + (e.y - pl.y) * q / 10)) solidBetween++; }
          for (let k = 0; k < 600; k++) { const dx = e.x - pl.x, dy = e.y - pl.y, l = Math.hypot(dx, dy) || 1; a.setAimStick(dx / l, dy / l, true); a.setMoveStick(0, 0); const n0 = a.pBullets.filter((x) => x.active).length; a._update(1 / 60); if (a.pBullets.filter((x) => x.active).length > n0) shots++; if (!e.active) break; }
          rows.push({ dist, realDist: Math.round(Math.hypot(e.x - pl.x, e.y - pl.y)), dmgIn10s: Math.round((h0 - e.hp) * 10) / 10, shotsSeen: shots, solidSamplesOnLine: solidBetween, bossMoved: Math.round(Math.hypot(e.x - ex0, e.y - ey0)), invuln: e.invuln, phase: e.phase, hp: Math.round(e.hp) + '/' + e.maxHp }); if (!e.active) break; }
        res.push({ i, name: s.name, site: [s.x, s.y], range: a._wpnReach ? Math.round(a._wpnReach()) : null, dmg: a._calcStats().dmg, rows }); }
      return res; }); log('B altar boss damage by distance (Lv 12, Common T6 bow)', out); log('B errors', A.errors); await A.ctx.close(); }
  if (!ONLY || ONLY === 'C') { const items = [{ n: 1, id: 'heartcharm', r: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'swiftcharm', r: 0 }, { n: 4, id: 'heartcharm', r: 0 }]; const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 12, { items, nextUid: 9, eq: { charm: 1 } }) }); const p = A.page; await p.waitForTimeout(1200); await p.keyboard.press('b'); await p.waitForTimeout(600);
    const rows = await p.evaluate(() => [...document.querySelectorAll('#realm-bp-list li')].map((li) => li.dataset.uid + ': ' + [...li.querySelectorAll('button[data-combine]')].map((x) => x.textContent.trim() + (x.disabled ? ' [disabled]' : '')).join('|') + ' :: ' + ((li.querySelector('.rm-cb-hint') || {}).textContent || '')));
    await L.shot(p, 'probe-epic-blocks-combine'); log('C one Epic charm + three Common charms', { rows, api: await p.evaluate(() => { const a = window.__mm.arena; return [1, 2, 3, 4].map((u) => ({ u, combinable: a.combinable(u), text: a.combineText(u) })); }) }); log('C errors', A.errors); await A.ctx.close(); }
  await b.close();
})();
