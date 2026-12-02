// Cycle 28: the r50 Frost Dragon remake is wired, and ONLY frost_dragon changed. Offline (blockDb, WebSockets closed, no Firebase writes).
// Fails on the old code (INDEX has no r50 batch, frost_dragon strips come from b23, RM_HIT_R 72 is far too wide for the smaller remake body).
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc28-art-frost-dragon.test.js
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const ROOT = path.join(__dirname, '..', 'assets', 'arcane');
const ACTIONS = ['idle', 'move', 'attack_a', 'attack_b', 'hit', 'death'];

// static: INDEX order and pack completeness (the boss renderer asks for exactly these six strips; a missing one would mix old and new art)
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'INDEX.json'), 'utf8')).batches.map((b) => b.path.split('/').pop());
check('INDEX lists r50-boss-frost_dragon', idx.indexOf('r50-boss-frost_dragon') >= 0);
check('r50-boss-frost_dragon is listed AFTER b23-bosses-extra (later pack wins in ArtSet.merge)', idx.indexOf('r50-boss-frost_dragon') > idx.indexOf('b23-bosses-extra') && idx.indexOf('b23-bosses-extra') >= 0);
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'r50-boss-frost_dragon', 'manifest.json'), 'utf8')).assets;
const want = { idle: [4, 6, true], move: [6, 10, true], attack_a: [6, 12, false], attack_b: [6, 12, false], hit: [2, 12, false], death: [8, 10, false] };
check('the pack has all six strips with the spec frames/fps/loop, 384 cell, anchor (192,350), down only', man.length === 6 && ACTIONS.every((a) => { const m = man.find((x) => x.id === 'frost_dragon_' + a + '_down'); return m && m.frames === want[a][0] && m.fps === want[a][1] && !!m.loop === want[a][2] && m.frame_w === 384 && m.frame_h === 384 && m.anchor.x === 192 && m.anchor.y === 350 && m.dir === 'down' && fs.existsSync(path.join(ROOT, 'r50-boss-frost_dragon', m.path)); }));
const bn = JSON.parse(fs.readFileSync(path.join(ROOT, 'b23-bosses-extra', 'manifest.json'), 'utf8')).assets.filter((x) => x.boss === 'frost_dragon').map((x) => x.id).sort();
check('every strip id the old b23 frost_dragon had exists in the new pack (no mixed old/new strips)', JSON.stringify(bn) === JSON.stringify(man.map((x) => x.id).sort()), bn.join(','));
const rsrc = fs.readFileSync(path.join(__dirname, '..', 'realm.js'), 'utf8');
const fdR = +(/frost_dragon:\s*(\d+)/.exec(rsrc.slice(rsrc.indexOf('const RM_HIT_R')))[1]);
check('RM_HIT_R.frost_dragon fits the smaller remake body (48..56, was 72)', fdR >= 48 && fdR <= 56, String(fdR));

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
  await p.waitForFunction(() => window.__mm && window.__mm.arena && window.MMArt, null, { timeout: 30000 });
  const r = await p.evaluate(async () => {
    const s = await MMArt.loadBosses('../../assets/arcane/', ['frost_dragon', 'lich_king']);
    const src = (id, act) => { const a = s.anim(id, act, 'down'); return a ? { u: a.img.src.replace(/^.*\/arcane\//, ''), frames: a.frames, fw: a.fw, ax: a.ax, ay: a.ay } : null; };
    return { fd: ['idle', 'move', 'attack_a', 'attack_b', 'hit', 'death'].map((a) => src('frost_dragon', a)), lk: src('lich_king', 'idle') };
  });
  check('all six frost_dragon strips load from r50-boss-frost_dragon (none from b23)', r.fd.every((x) => x && /^r50-boss-frost_dragon\/bosses\/frost_dragon\/frost_dragon_/.test(x.u)), JSON.stringify(r.fd.map((x) => x && x.u)));
  check('frames 4/6/6/6/2/8 at 384 with anchor (192,350)', r.fd.every((x) => x) && r.fd.map((x) => x.frames).join() === '4,6,6,6,2,8' && r.fd.every((x) => x.fw === 384 && x.ax === 192 && x.ay === 350));
  check('another extra boss (lich_king) still comes from b23', r.lk && /^b23-bosses-extra\//.test(r.lk.u), JSON.stringify(r.lk));
  check('no page errors', errors.length === 0, errors.join('; '));
  await b.close();
  done();
})();
