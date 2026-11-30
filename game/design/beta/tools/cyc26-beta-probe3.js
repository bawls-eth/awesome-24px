// Cycle 26 beta, probe 3.
//  A  Why does a Godlands altar sometimes not wake? Stand on the Shadow Hydra / Void Maw / Lich King altars WITHOUT killing anything and log, each second,
//     the live enemy count against the pool size, whether any boss entity is live, and the wake.
//  B  The Trial of Six for a hero made in the picker: a fresh profile picks Thicket Ranger (real click), earns levels through the game's own _gainXp up to
//     Realm Lv 20 (fast-forward), then: arena.save.level, arena.heroLevel(), the stored hero record, the Nexus Trial label and rush.start().
// Run: BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc26-beta-probe3.js [A|B]
const L = require('./cyc26-beta-lib');
const ONLY = process.argv[2] || '';
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  if (!ONLY || ONLY === 'A') { const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 20, { items: [{ n: 1, id: 'wpn_bow_triple', r: 0, t: 6, a: 3 }], nextUid: 5, eq: { weapon: 1 } }) }); const p = A.page; await p.waitForTimeout(1200);
    const out = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world, pl = a.player, T = w.TILE; cancelAnimationFrame(a._raf); a._loop = () => {}; a._die = () => { pl.hp = a.stats.maxHp; }; const res = [];
      for (const i of [5, 7, 6, 5]) { const s = w.bossSites()[i]; const f = w.nearestFree(s.x, s.y + 2, 6) || { x: s.x, y: s.y + 2 }; pl.x = (f.x + 0.5) * T; pl.y = (f.y + 0.5) * T; const rows = []; let woke = -1;
        for (let k = 0; k < 60 * 40; k++) { a.setMoveStick(0, 0); a.setAimStick(0, 0, false); a._update(1 / 60); pl.hp = a.stats.maxHp; const e = w.bossEntity(i); if (e && e.active) { woke = k / 60; break; }
          if (k % 300 === 0) rows.push({ t: k / 60, live: a.enemies.filter((x) => x.active).length, pool: a.enemies.length, anyBoss: !!a._boss(), bossTypes: a.enemies.filter((x) => x.active && x.type === 'boss').map((x) => x.bossName || x.art), events: (w.eventsNow ? w.eventsNow() : []).length, ready: w.bossSites()[i].ready, dPx: Math.round(Math.hypot((s.x + 0.5) * T - pl.x, (s.y + 0.5) * T - pl.y)), zone: (w.zone() || {}).zone }); }
        res.push({ i, name: s.name, wokeAfterSec: woke, rows }); const e = w.bossEntity(i); if (e && e.active) { a.damageEnemy ? null : null; e.hp = 1; for (let k = 0; k < 600 && e.active; k++) { const dx = e.x - pl.x, dy = e.y - pl.y, l = Math.hypot(dx, dy) || 1; a.setAimStick(dx / l, dy / l, true); a._update(1 / 60); pl.hp = a.stats.maxHp; } res[res.length - 1].killedForNext = !e.active; } }
      return res; }); out.forEach((r) => log('A altar', r)); log('A errors', A.errors); await A.ctx.close(); }
  if (!ONLY || ONLY === 'B') { const A = await L.open(b, { query: '?test=1&offline=1&mode=world&heropick=1&seed=12345', storage: null }); const p = A.page; await p.waitForTimeout(1500);
    await p.click('button:has-text("Thicket Ranger")'); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; let g = 0; while (a.save.level < 20 && g++ < 9000) a._gainXp(40); a.flushSave && a.flushSave(); const prof = JSON.parse(localStorage.getItem('pixeltown-mm-v1') || 'null'); const L2 = (() => { try { return window.MMEndgame.rushLadder('x', a.heroLevel()); } catch (e) { return null; } })();
      return { saveLevel: a.save.level, heroLevel: a.heroLevel(), heroGateLevel: a.heroGateLevel(), storedHero: prof && prof.heroes && prof.heroes[0], hud: document.getElementById('realm-level').textContent, ladderOk: L2 && L2.ok, ladderText: L2 && L2.text }; });
    await p.waitForTimeout(1500); const r2 = await p.evaluate(() => { const a = window.__mm.arena; a.refreshHeroLevel && a.refreshHeroLevel(); return { heroLevelAfterRefresh: a.heroLevel(), storedHero: (JSON.parse(localStorage.getItem('pixeltown-mm-v1') || 'null') || { heroes: [] }).heroes[0] }; });
    const st = await p.evaluate(() => { const w = window.__mm.world; const s = w.rush.start(); const o = { start: s, state: w.rush.state() }; if (s) w.rush.leave(); return o; });
    // what the Nexus says about the Trial (real Enter at the Nexus is not walked here; the label is the game's own text)
    const nx = await p.evaluate(() => { const w = window.__mm.world; try { w.nexus.open(); } catch (e) { return { err: String(e) }; } const el = document.getElementById('rw-nx-trial'); const dlg = [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getClientRects().length && !e.classList.contains('hidden')).map((e) => e.id + ': ' + e.innerText.replace(/\s+/g, ' ').slice(0, 500)); return { trialBtn: el ? el.textContent + (el.disabled ? ' [disabled]' : '') : null, dlg }; }); await p.waitForTimeout(500); await L.shot(p, 'probe-nexus-lv20-fresh-hero');
    const nx2 = await p.evaluate(() => { const el = document.getElementById('rw-nx-trial'); if (!el) return null; el.click(); return { say: [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getClientRects().length && !e.classList.contains('hidden')).map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 400)), rush: window.__mm.world.rush.state() }; }); await p.waitForTimeout(400); await L.shot(p, 'probe-nexus-trial-click');
    log('B fresh hero at Realm Lv 20', { afterXp: r, later: r2, rushStart: st, nexus: nx, afterTrialClick: nx2, errors: A.errors }); await A.ctx.close(); }
  await b.close();
})();
