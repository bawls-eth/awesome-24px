// cyc25 L: deterministic dodging-bot measurement of the hero's enemy-bolt hurt circle (owner: "hit box smaller than enemy often",
// follow-up: hits that LOOK like misses). Offline Mad Maze page (?test=1&offline=1, no Firebase), real wave director, seeded rng,
// simulated time (the page loop is stopped; the bot steps arena._update(1/60)). For each seed the SAME run is played at every hurt
// radius in RADII. The bot dodges by what a player SEES (bolt rim radius 6 + hero body 11 + a margin), never by the hurt radius,
// so the difference between radii is the difference a player feels. The hero never dies (hits are counted, then 0.5 s iframes as
// the real _hitPlayer gives). A hit "looks like a miss" when the bolt's straight path never brings its bright core (r 2) onto the
// hero's body (r 11): closest approach > 13 px.
// Run (own server): BASE=http://localhost:9118 SEEDS=24 SECS=60 NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc25-hurt-bot.js
const { chromium } = require('playwright');
const ORIGIN = (process.env.BASE || 'http://localhost:8440').replace(/\/game\/.*$/, '').replace(/\/$/, '');
const URL = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SEEDS = Number(process.env.SEEDS || 24), SECS = Number(process.env.SECS || 60);
const RADII = (process.env.RADII || '15,13,11').split(',').map(Number);
const LEVEL = Number(process.env.LEVEL || 6);

const SIM = ({ seed, hurtR, secs, level, dodge, margin }) => {
  const a = window.__mm.arena, p = a.player;
  cancelAnimationFrame(a._raf); a._loop = () => {};
  a.rng = rmRng(seed >>> 0); a._wpnRng = rmRng(((seed >>> 0) ^ 0x5bd1e995) >>> 0);
  a.save.level = level; a._beginRun(); a._calcStats(); a._hurtR = hurtR;
  a.rng = rmRng(seed >>> 0); // the same stream from the first wave on, whatever _beginRun drew
  let hits = 0, graze = 0, distSum = 0, frames = 0, ebF = 0, enF = 0;
  a._hitPlayer = function () {
    const b = a._hitSrc; a._hitSrc = null; hits++;
    if (b) { const dx = b.x - p.x, dy = b.y - p.y, v2 = b.vx * b.vx + b.vy * b.vy; const t = v2 > 0 ? Math.max(0, -(dx * b.vx + dy * b.vy) / v2) : 0;
      const cx = dx + b.vx * t, cy = dy + b.vy * t; const miss = Math.hypot(cx, cy); distSum += Math.hypot(dx, dy); if (miss > 13) graze++; }
    p.iframes = 0.5; // the real hit's iframes; hp untouched so the run is the same length for every radius
  };
  let he = 0; const he0 = a._hitEnemy.bind(a); a._hitEnemy = function () { he++; return he0.apply(a, arguments); };
  a._die = () => {}; p.hp = 1e9; const MARGIN = margin;
  const DODGE = dodge !== 0; const SEE = 6 + 11 + MARGIN, LOOK = 0.3, REACT = 8, ATT = 2; let hx = 0, hy = 0; const th = []; dt = 1 / 60, N = Math.round(secs / dt);
  // seeded enemy mix: every 6 s the field is replaced by 4 enemies (spiral / aimed / ring) at seeded spots, so every run sees
  // all three bolt patterns; the bot's own bolts do not need to kill anything for the numbers to mean something
  const TYPES = ['spiral', 'aimed', 'ring']; const mixRng = rmRng((seed ^ 0x9e3779b9) >>> 0);
  const reMix = () => { a.enemies.forEach((e) => { e.active = false; }); for (let k = 0; k < 4; k++) { const t = TYPES[Math.floor(mixRng() * 3)];
    const ang = mixRng() * Math.PI * 2, R = 170 + mixRng() * 120; const ex = Math.max(40, Math.min(a.W - 40, a.W / 2 + Math.cos(ang) * R)), ey = Math.max(40, Math.min(a.H - 40, a.H / 2 + Math.sin(ang) * R));
    const e = a.spawnEnemy(t, ex, ey); if (e) e.hp = 1e6; } };
  a.state = 'play'; a.nextWaveIn = 1e9;
  for (let f = 0; f < N; f++) {
    if (f % 360 === 0) reMix();
    // dodge like a person: a new decision every REACT frames (~133 ms), held in between; only the ATT most urgent bolts are seen;
    // each pushes away from its closest approach when that approach visually touches the hero (rim 6 + body 11 + MARGIN)
    if (f % REACT === 0) { hx = 0; hy = 0; th.length = 0;
      for (let i = 0; i < a.eBullets.length; i++) { const b = a.eBullets[i]; if (!b.active) continue;
        const dx = b.x - p.x, dy = b.y - p.y; if (dx * dx + dy * dy > 160 * 160) continue;
        const v2 = b.vx * b.vx + b.vy * b.vy; const t = v2 > 0 ? Math.min(LOOK, Math.max(0, -(dx * b.vx + dy * b.vy) / v2)) : 0;
        const cx = dx + b.vx * t, cy = dy + b.vy * t; const d = Math.hypot(cx, cy) || 0.01;
        if (DODGE && d < SEE) th.push({ t, cx, cy, d }); }
      th.sort((u, v) => u.t - v.t);
      for (let i = 0; i < Math.min(ATT, th.length); i++) { const q = th[i]; const w = (SEE - q.d) / SEE; hx -= q.cx / q.d * w; hy -= q.cy / q.d * w; } }
    let mx = hx, my = hy;
    // keep a fighting distance (~220 px) from the nearest enemy and drift back toward the middle; aim + fire at it
    let ne = null, nd = 1e9; for (let i = 0; i < a.enemies.length; i++) { const e = a.enemies[i]; if (!e.active) continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < nd) { nd = d; ne = e; } }
    let ax = (a.W / 2 - p.x) / a.W * 0.6, ay = (a.H / 2 - p.y) / a.H * 0.6;
    if (ne) { const k = nd < 220 ? -0.5 : 0.2; ax += (ne.x - p.x) / nd * k; ay += (ne.y - p.y) / nd * k; }
    mx = mx * 3 + ax; my = my * 3 + ay; const L = Math.hypot(mx, my);
    a.moveVec.x = L > 0.05 ? mx / Math.max(1, L) : 0; a.moveVec.y = L > 0.05 ? my / Math.max(1, L) : 0;
    a.aimVec.on = !!ne; if (ne) { const ft = nd / RM_PLAYER.bulletSpeed; const tx = ne.x + (ne.vx || 0) * ft - p.x, ty = ne.y + (ne.vy || 0) * ft - p.y; const tl = Math.hypot(tx, ty) || 1; a.aimVec.x = tx / tl; a.aimVec.y = ty / tl; } // lead the target like the one-thumb auto-fire
    p.hp = 1e9; a._update(dt); frames++; for (let i = 0; i < a.eBullets.length; i++) if (a.eBullets[i].active) ebF++; for (let i = 0; i < a.enemies.length; i++) if (a.enemies[i].active) enF++;
    if (a.state === 'dead') break;
  }
  return { hits, graze, perMin: hits / (frames * dt / 60), meanDist: hits ? distSum / hits : 0, wave: a.run.wave, frames, eb: ebF / frames, en: enF / frames, st: a.state, kills: a.run.kills, pb: a.pBullets.filter((b) => b.active).length, px: Math.round(p.x), py: Math.round(p.y), ifr: p.iframes, down: a.down, he, bl: a.pBullets.filter((b) => b.active).map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.vx), +b.life.toFixed(2), b.ws ? 1 : 0]), ens: a.enemies.filter((e) => e.active).map((e) => [e.type, Math.round(e.x), Math.round(e.y), e.hp, e.tame ? 1 : 0, e.invuln]), aim: p.aim, fc: p.fireCd, firing: a._firing };
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let dbAttempts = 0; await ctx.route(/firebaseio|firebasedatabase|googleapis/, (r) => { dbAttempts++; r.abort(); });
  await ctx.routeWebSocket(/firebaseio|firebasedatabase|googleapis/, (ws) => { dbAttempts++; ws.close(); }); // sockets too: route() alone never stops the SDK socket
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const out = {}; RADII.forEach((r) => { out[r] = []; });
  for (let s = 0; s < SEEDS; s++) {
    const seed = 20261130 + s * 7919;
    for (const r of RADII) {
      await page.goto(URL); await page.waitForFunction(() => window.__mm && window.__mm.arena);
      out[r].push(await page.evaluate(SIM, { seed, hurtR: r, secs: SECS, level: LEVEL, dodge: Number(process.env.DODGE || 1), margin: Number(process.env.MARGIN || 2) }));
    }
  }
  const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  const base = sum(out[RADII[0]], 'hits');
  console.log('seeds', SEEDS, 'secs', SECS, 'level', LEVEL, 'margin', process.env.MARGIN || 2);
  for (const r of RADII) { const a = out[r]; const h = sum(a, 'hits'); const pm = a.map((x) => x.perMin); const mean = pm.reduce((t, x) => t + x, 0) / pm.length;
    const sd = Math.sqrt(pm.reduce((t, x) => t + (x - mean) * (x - mean), 0) / Math.max(1, pm.length - 1));
    console.log(`hurtR ${r}: hits ${h}, per min mean ${mean.toFixed(2)} (sd ${sd.toFixed(2)}), vs ${RADII[0]}: ${(h / base * 100).toFixed(1)}%, looks-like-miss hits ${sum(a, 'graze')} (${(sum(a, 'graze') / Math.max(1, h) * 100).toFixed(1)}%), mean wave ${(sum(a, 'wave') / a.length).toFixed(1)}`); }
  console.log('sample', JSON.stringify(out[RADII[0]][0]));
  console.log('per-seed hits', JSON.stringify(RADII.map((r) => out[r].map((x) => x.hits))));
  console.log('page errors', errors.length, errors.slice(0, 3), 'db attempts', dbAttempts);
  await browser.close();
})();
