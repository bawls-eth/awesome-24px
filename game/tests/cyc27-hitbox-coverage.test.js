// Cycle 27 fix B (B3-01, B3-02): the bolt hit circle covers the drawn creature / boss.
// For every world creature (MMOverworld.CREATURE_TIERS) and every boss art id (MMArt.BOSS_MAP) the REAL draw path (_drawEnemyArt / _drawBossArt) is drawn to an
// offscreen canvas at the enemy's position; every opaque pixel (alpha > 40, union of 4 idle frames, 1 for bosses) is compared with the real bolt hit circle
// (arena._hitR). At most 15 % of the drawn pixels may lie outside the circle. Also checks the things that must NOT change: the hero's hurt circle (_hurtR),
// the type's own radius (_er, used for contact / enemy bullets / art scale), the generic hit radius of the 24 unlisted creatures, and an explicit e.rad.
// Offline: blockDb + every WebSocket closed, town / hub stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc27-hitbox-coverage.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1', SAVE = 'pixeltown-save-v1';
const MAX_OUT = 15; // percent of drawn pixels outside the hit circle
const WIDE = ['wind_sprite', 'harpy', 'wraith_knight', 'water_elemental', 'thorn_vine', 'fire_elemental', 'giant_spider_queen', 'crab_giant', 'ghoul', 'ogre', 'stone_golem', 'minotaur', 'golem_lava', 'puffcap'];
const XBOSS = ['lich_king', 'hydra', 'treant_elder', 'sand_titan', 'frost_dragon', 'shadow_hydra', 'clockwork_golem', 'void_maw'];

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 960, height: 540 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await p.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await p.evaluate(([a, b2, c]) => { localStorage.clear(); localStorage.setItem(a, JSON.stringify({ v: 1, heroes: [{ id: 'h-1', name: 'r', cls: 'ranger', level: 20, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] }], stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null })); localStorage.setItem(b2, JSON.stringify({ v: 1, heroId: 'h-1' })); localStorage.setItem(c, JSON.stringify({ realm: { shards: 0, bestWave: 0, kills: 0, deaths: 0, kb: {}, bossBestT: 0, level: 20, xp: 0, items: [], nextUid: 5, eq: {} } })); }, [MM, ACTIVE, SAVE]);
  await p.goto(ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&mode=world&seed=12345');
  await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  await p.waitForFunction(() => window.__mm.arena._enemyArt && window.__mm.arena._bossArt, null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(4000); // the creature strips load after the arena is up
  const lists = await p.evaluate(() => { const T = (window.MMOverworld || {}).CREATURE_TIERS || {}; const out = []; Object.keys(T).forEach((ty) => T[ty].forEach((arr) => arr.forEach((c) => { if (!out.some((o) => o[1] === c)) out.push([ty, c]); }))); return { cre: out, boss: (window.MMArt || {}).BOSS_MAP || [] }; });
  check('world has 38 creatures and 16 boss art ids to measure', lists.cre.length === 38 && lists.boss.length === 16, lists.cre.length + ' / ' + lists.boss.length);

  const res = await p.evaluate(async (lists) => {
    const a = window.__mm.arena; const out = {}; const W = 500;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true });
    const draw = (e, f) => { g.clearRect(0, 0, W, W); e.t = f * 0.19 + 0.01; e._lt = e.t - 0.01; return e.type === 'boss' ? a._drawBossArt(g, e) : a._drawEnemyArt(g, e, null); };
    const jobs = lists.cre.map(([ty, c]) => [ty, c, 'cre']).concat(lists.boss.map((c) => ['boss', c, 'boss']));
    for (const [ty, c, k] of jobs) {
      a.enemies.forEach((q) => { q.active = false; });
      const e = a.spawnEnemy(ty, 250, 250); e.x = 250; e.y = 250; e.art = c; if (k === 'boss') { e.bossArt = c; e.invuln = 0; }
      let ok = draw(e, 0); for (let i = 0; i < 50 && !ok && k === 'boss'; i++) { await new Promise((r) => setTimeout(r, 100)); ok = draw(e, 0); }
      const px = new Uint8Array(W * W); let drew = false;
      for (let f = 0; f < (k === 'boss' ? 1 : 4); f++) { if (draw(e, f)) drew = true; const d = g.getImageData(0, 0, W, W).data; for (let i = 0; i < W * W; i++) if (d[i * 4 + 3] > 40) px[i] = 1; }
      const R = a._hitR(e); let n = 0, o = 0;
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (px[y * W + x]) { n++; if ((x - 250) * (x - 250) + (y - 250) * (y - 250) > R * R) o++; }
      out[c] = { k, ty, R, er: a._er(e), drew, n, out: n ? Math.round(o * 1000 / n) / 10 : null };
    }
    // unchanged things
    const e2 = a.spawnEnemy('ring', 300, 300); e2.art = 'ogre'; e2.rad = 30; const radOwn = a._hitR(e2);
    const e3 = a.spawnEnemy('ring', 300, 300); e3.art = null; const generic = a._hitR(e3);
    return { out, hurtR: a._hurtR, radOwn, radOwnExpect: Math.ceil(30 * 1.3) + 2, generic };
  }, lists);

  const names = Object.keys(res.out);
  const noDraw = names.filter((n) => !res.out[n].drew || !res.out[n].n);
  check('every creature and boss drew pixels (art loaded)', noDraw.length === 0, noDraw.join(','));
  const over = names.filter((n) => res.out[n].out > MAX_OUT).map((n) => n + ' ' + res.out[n].out + '% (R ' + res.out[n].R + ')');
  check('every creature and boss has <= ' + MAX_OUT + ' % of its drawn pixels outside the bolt hit circle (' + names.length + ' measured)', over.length === 0, over.join('; '));
  const worst = names.map((n) => [res.out[n].out, n]).sort((x, y) => y[0] - x[0]).slice(0, 3);
  console.log('worst:', JSON.stringify(worst));
  check('the 8 extra bosses: circle > the old 47 and <= 15 % outside', XBOSS.every((n) => res.out[n] && res.out[n].R > 47 && res.out[n].out <= MAX_OUT), XBOSS.map((n) => n + ':' + res.out[n].R + '/' + res.out[n].out).join(' '));
  check('the 14 wide creatures: circle > the type\'s generic one and <= 15 % outside', WIDE.every((n) => res.out[n] && res.out[n].R > Math.ceil(res.out[n].er * 1.3) + 2 && res.out[n].out <= MAX_OUT), WIDE.map((n) => n + ':' + res.out[n].R + '/' + res.out[n].out).join(' '));
  const others = lists.cre.map((x) => x[1]).filter((n) => WIDE.indexOf(n) < 0);
  check('the other ' + others.length + ' creatures keep the generic hit radius (1.3 x type radius + 2)', others.every((n) => res.out[n].R === Math.ceil(res.out[n].er * 1.3) + 2), others.filter((n) => res.out[n].R !== Math.ceil(res.out[n].er * 1.3) + 2).join(','));
  check('the type radius _er (contact, enemy bullets, art scale) is unchanged: spiral 17, aimed 13, ring 15, boss 34', res.out.moth.er === 17 && res.out.archer.er === 13 && res.out.slime_green.er === 15 && res.out.lich_king.er === 34, JSON.stringify([res.out.moth.er, res.out.archer.er, res.out.slime_green.er, res.out.lich_king.er]));
  check('the hero hurt circle stays 15 px (RM_PLAYER.r 11 + 4)', res.hurtR === 15, String(res.hurtR));
  check('an explicit e.rad still wins over the per-art table; no art = the generic circle', res.radOwn === res.radOwnExpect && res.generic === 22, JSON.stringify([res.radOwn, res.radOwnExpect, res.generic]));
  check('no page errors', errors.length === 0, errors.join('; '));
  await b.close();
  done();
})();
