// Cycle 29 A8: a looping idle / walk (hero) and idle / move (creature) keeps its frame phase when only the FACING flips.
// Before: the animation key was action + dir, so every flip across the 45-degree line (a diagonal key press, a joystick edge, a hero circling a standing creature)
// restarted the loop at frame 0 and the feet froze. All dirs of an action share frames / fps / loop (checked on the shipped manifests below), so keeping t0 is exact.
// A real action change (idle -> walk) and a non-looping action (attack) still restart. Fake art sets only (no pixels): the real _drawHero / _drawEnemyArt run.
// Offline: blockDb + every WebSocket closed, town / hub stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc29-a8-anim-phase.test.js
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');

// static: the rule is only exact when every direction of an action has the same frames / fps / loop (hero b00-b03 packs, all enemy packs)
const ROOT = path.join(__dirname, '..', 'assets', 'arcane');
const seen = {}; let bad = [];
fs.readdirSync(ROOT).filter((d) => fs.existsSync(path.join(ROOT, d, 'manifest.json'))).forEach((d) => {
  let m; try { m = JSON.parse(fs.readFileSync(path.join(ROOT, d, 'manifest.json'), 'utf8')).assets; } catch (e) { return; }
  m.forEach((a) => { const who = a.class || a.enemy; if (!who || !['idle', 'walk', 'move'].includes(a.action) || !['down', 'up', 'right'].includes(a.dir)) return; const k = d + '/' + who + '/' + a.action; const v = a.frames + '/' + a.fps + '/' + !!a.loop; if (seen[k] && seen[k] !== v) bad.push(k); seen[k] = seen[k] || v; });
});
check('every looping idle / walk / move strip has the same frames / fps / loop in all directions (' + Object.keys(seen).length + ' sets)', bad.length === 0, bad.slice(0, 5).join(','));

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await p.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await p.evaluate(() => { localStorage.clear(); });
  await p.goto(ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&seed=12345');
  await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const out = {};
    const cv = document.createElement('canvas'); const g = cv.getContext('2d');
    const rec = []; // one synchronous block: the arena's own frame loop cannot interleave with these calls
    const fake = { has: () => true, anim: (c, act, dir) => ({ id: c + '_' + act + '_' + dir, act, dir, loop: act === 'idle' || act === 'walk' || act === 'move' }), draw: (gg, an, t) => { rec.push({ id: an.id, t }); return 0; } };
    const realNow = performance.now.bind(performance); let T = 100; performance.now = () => T * 1000;
    const oldHero = a._heroArt, oldCls = a._heroClass, oldSt = a._heroSt, oldRed = a._reduced;
    try {
      a._reduced = false; a._heroArt = fake; a._heroClass = 'ranger'; a._heroSt = null; a.state = 'playing'; a.down = false; a._heroHurtAt = -99; a._heroAtkAt = -99;
      const pl = a.player; const hero = (sec, moving, mx, my) => { T = sec; pl.moving = moving; a._mx = mx; a._my = my; rec.length = 0; a._drawHero(g, pl); return rec[0]; };
      const h0 = hero(100, false, 0, 0);            // idle starts
      const h1 = hero(100.5, true, 0.1, 1);         // idle -> walk (real action change): restart
      const h2 = hero(100.8, true, 0.1, 1);         // walk down, 0.3 s in
      const h3 = hero(100.9, true, 1, 0.1);         // facing flips down -> right while walking: the phase continues (0.4 s)
      const h4 = hero(101.0, true, 0.1, -1);        // right -> up: 0.5 s
      const h5 = hero(101.1, false, 0, 0);          // walk -> idle: restart
      out.hero = [h0, h1, h2, h3, h4, h5];
      // attack: non-looping, restarts when a new shot is fired (unchanged rule)
      a._heroAtkAt = 101.2; const h6 = hero(101.25, false, 0, 0); const h7 = hero(101.30, false, 0, 0);
      out.heroAtk = [h6, h7];
      // the shipped roll (dash) / cast (ability) hero strips play for RM_HERO_FX_T (0.4 s), restart per use, lose to hit / death, and skip when the strip is missing
      a._heroSt = null; pl.aim = Math.PI / 2; a._heroHurtAt = -99; a._heroAtkAt = -99;
      a._heroFxKind = 'roll'; a._heroFxAt = 110; const f0 = hero(110.05, false, 1, 0.1), f1 = hero(110.25, false, 0, 0), f2 = hero(110.45, false, 0, 0);
      a._heroFxKind = 'cast'; a._heroFxAt = 111; const k0 = hero(111.05, false, 0, 0), k1 = hero(111.3, false, 0, 0);
      a._heroHurtAt = 111.9; const k2 = hero(112.0, false, 0, 0); a._heroHurtAt = -99;
      a._heroFxAt = 113; a._reduced = true; const k3 = hero(113.05, false, 0, 0); a._reduced = false;
      a._heroArt = { has: () => true, anim: (c, act, dir) => (act === 'roll' || act === 'cast' ? null : { id: c + '_' + act + '_' + dir, act, dir }), draw: fake.draw }; a._heroFxAt = 114; const k4 = hero(114.05, false, 0, 0); a._heroArt = fake;
      out.fx = [f0, f1, f2, k0, k1, k2, k3, k4];
      // the real cast(): a dash and another ability stamp the strip window (dash = roll, others = cast)
      a._heroFxAt = -9; a._heroFxKind = ''; a.save.level = Math.max(a.save.level || 1, 30); a.abilityCd = a.abilityCd.map(() => 0);
      const castA = a.cast(0); out.castDash = [castA, a._heroFxKind, a._heroFxAt > 0];
      a._heroFxAt = -9; a._heroFxKind = ''; a.abilityCd = a.abilityCd.map(() => 0); const castB = a.cast(1); out.castOther = [castB, a._heroFxKind, a._heroFxAt > 0];
      // creature: stands, then walks down and turns right (the facing only changes while it moves or attacks)
      a._enemyArt = fake; a._enemyMap = { aimed: 'archer' };
      a.enemies.forEach((q) => { q.active = false; });
      const e = a.spawnEnemy('aimed', 300, 300); e.art = 'archer'; e.x = 300; e.y = 300; e.cd = 1; e.t = 1; e._lt = 0.9;
      pl.x = 300; pl.y = 400; rec.length = 0;
      const dr = (tt, dx, dy) => { e.x += dx; e.y += dy; e.t = tt; rec.length = 0; a._drawEnemyArt(g, e, null); return rec[0]; };
      const c0 = dr(1.0, 0, 0), c1 = dr(1.1, 0, 0);   // idle
      const c2 = dr(1.2, 0, 5);                         // starts moving down: idle -> move restarts
      const c3 = dr(1.3, 0, 5);                         // move down, 0.1 s in
      const c4 = dr(1.4, 10, 0);                        // turns right while still moving: the phase continues (0.2 s)
      const c5 = dr(1.9, 0, 0);                         // stopped long enough: back to idle (restart)
      out.cre = [c0, c1, c2, c3, c4, c5];
    } finally { performance.now = realNow; a._heroArt = oldHero; a._heroClass = oldCls; a._heroSt = oldSt; a._reduced = oldRed; a._enemyArt = null; a._enemyMap = null; }
    return out;
  });
  const near = (x, y) => x && Math.abs(x.t - y) < 0.011;
  const H = r.hero;
  check('hero: idle -> walk restarts the cycle (t 0)', H[1] && H[1].id === 'ranger_walk_down' && near(H[1], 0), JSON.stringify(H[1]));
  check('hero: walk down at 0.3 s', near(H[2], 0.3), JSON.stringify(H[2]));
  check('hero: walk down -> right keeps the phase (t 0.4, was 0)', H[3] && H[3].id === 'ranger_walk_right' && near(H[3], 0.4), JSON.stringify(H[3]));
  check('hero: walk right -> up keeps the phase (t 0.5, was 0)', H[4] && H[4].id === 'ranger_walk_up' && near(H[4], 0.5), JSON.stringify(H[4]));
  check('hero: walk -> idle restarts (t 0)', H[5] && H[5].id === 'ranger_idle_up' && near(H[5], 0), JSON.stringify(H[5]));
  check('hero: a fired shot restarts the attack strip once', r.heroAtk[0] && /^ranger_attack_/.test(r.heroAtk[0].id) && r.heroAtk[1] && r.heroAtk[1].t > r.heroAtk[0].t, JSON.stringify(r.heroAtk));
  const F = r.fx;
  check('roll: a dash plays the roll strip facing the dash heading (right), t 0 (first drawn frame) .. 0.2, then back to idle after 0.4 s', F[0] && F[0].id === 'ranger_roll_right' && near(F[0], 0) && F[1] && near(F[1], 0.2) && F[2] && /^ranger_idle_/.test(F[2].id), JSON.stringify(F.slice(0, 3)));
  check('cast: an ability plays the cast strip facing the aim (down), t 0 .. 0.25', F[3] && F[3].id === 'ranger_cast_down' && near(F[3], 0) && F[4] && near(F[4], 0.25), JSON.stringify(F.slice(3, 5)));
  check('a hit still wins over the cast strip', F[5] && /^ranger_hit_/.test(F[5].id), JSON.stringify(F[5]));
  check('reduced motion keeps the idle pose (no roll / cast)', F[6] && /^ranger_idle_/.test(F[6].id), JSON.stringify(F[6]));
  check('a class without roll / cast strips just keeps its idle', F[7] && /^ranger_idle_/.test(F[7].id), JSON.stringify(F[7]));
  check('cast(0) (Dash) stamps the roll window; cast(1) stamps the cast window', r.castDash[0] === true && r.castDash[1] === 'roll' && r.castDash[2] && r.castOther[0] === true && r.castOther[1] === 'cast' && r.castOther[2], JSON.stringify([r.castDash, r.castOther]));
  const C = r.cre;
  check('creature: idle at 0 s then 0.1 s', near(C[0], 0) && near(C[1], 0.1), JSON.stringify([C[0], C[1]]));
  check('creature: idle -> move restarts (t 0)', C[2] && /_move_down$/.test(C[2].id) && near(C[2], 0), JSON.stringify(C[2]));
  check('creature: move down at 0.1 s', near(C[3], 0.1), JSON.stringify(C[3]));
  check('creature: turning down -> right while moving keeps the phase (t 0.2, was 0)', C[4] && /_move_right$/.test(C[4].id) && near(C[4], 0.2), JSON.stringify(C[4]));
  check('creature: move -> idle restarts (t 0)', C[5] && /_idle_/.test(C[5].id) && near(C[5], 0), JSON.stringify(C[5]));
  check('no page errors', errors.length === 0, errors.join('; '));
  await b.close();
  done();
})();
