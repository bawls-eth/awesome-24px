// Cycle 29 A2: dungeon floors 1..3 scale (proposal C of cycle28-lategame): hp [1,1.6,2.4], dmg [1,1.4,1.9], count [1,1.2,1.35], fire [1,1.1,1.2]
// on top of MMDifficulty.dungeonScale, and the easy-room ramp (rooms 1-3) fades out for hero Lv 5 -> 20. Lv <= 5 floor 1 = today's numbers exactly.
// The dust faucet (dboss / dchest) is a function of floor only: unchanged by the scaling.
// Offline: blockDb + every WebSocket closed. Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc29-a2-dungeon-floor-scale.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const PAGE = ORIGIN + '/game/games/mad-maze/index.html';

async function open(browser, q, level) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const db = await blockDb(ctx);
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  await ctx.addInitScript((lv) => { try { localStorage.setItem('pixeltown-save-v1', JSON.stringify({ realm: { level: lv, xp: 0, shards: 0, bestWave: 0, items: [{ n: 1, id: 'sparkwand', r: 0 }], nextUid: 2, eq: { weapon: 1 } } })); } catch (e) { /* storage */ } }, level);
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(`${PAGE}?mode=dungeon&test=1&lv=2&seed=7&biome=${q.biome}&floor=${q.floor}`);
  await page.waitForFunction(() => window.__mm && window.__mm.dungeon && window.__mm.dungeon.room !== null, null, { timeout: 15000 });
  return { ctx, page, db };
}
const info = (p) => p.evaluate(() => { const d = window.__mm.dungeon; const boss = d.graph.bossRoomId; return { floor: d.floor, lvl: window.__mm.arena.save.level, rooms: d.graph.rooms.map((r) => ({ id: r.id, depth: d.depthOf(r.id), boss: r.id === boss, sc: d.scaleFor(r.id), plan: d.layout(r.id).plan.length })), plain: d.graph.rooms.map((r) => MMDifficulty.dungeonScale(d.biome, Math.max(1, d.depthOf(r.id) || 1), d.maxDepth, r.id === boss, { mode: 'classic' })) }; });

(async () => {
  const browser = await chromium.launch(); let dbHits = 0; const errs = [];
  const run = async (q, lv) => { const o = await open(browser, q, lv); const r = await info(o.page); errs.push(...o.page.errors); dbHits += o.db.attempts(); await o.ctx.close(); return r; };
  const F = { hp: [1, 1.6, 2.4], dmg: [1, 1.4, 1.9], count: [1, 1.2, 1.35], fire: [1, 1.1, 1.2] };
  const CL = { hp: [0.4, 4], dmg: [0.5, 2], count: [0.5, 1.6], fire: [0.7, 1.5] };
  const near = (a, b) => Math.abs(a - b) < 0.0015;

  const r1 = await run({ biome: 'warren', floor: 1 }, 1);
  check('hero Lv 1, floor 1: every room scale is exactly the plain MMDifficulty.dungeonScale (new players unchanged)', r1.rooms.every((r, i) => JSON.stringify(r.sc) === JSON.stringify(r1.plain[i])), JSON.stringify(r1.rooms.map((r) => r.sc)));
  const r1b = await run({ biome: 'warren', floor: 1 }, 5);
  check('hero Lv 5, floor 1: still the plain scale', r1b.rooms.every((r, i) => JSON.stringify(r.sc) === JSON.stringify(r1b.plain[i])));

  const r3 = await run({ biome: 'warren', floor: 3 }, 1);
  check('floor 3 (hero Lv 1) is on the floor multiplier x plain, re-clamped', r3.floor === 3 && r3.rooms.every((r, i) => ['hp', 'dmg', 'count', 'fire'].every((k) => near(r.sc[k], Math.max(CL[k][0], Math.min(CL[k][1], r3.plain[i][k] * F[k][2]))))), JSON.stringify(r3.rooms.map((r) => r.sc)));
  const r2 = await run({ biome: 'warren', floor: 2 }, 1);
  const bs = (r) => r.rooms.find((x) => x.boss).sc.hp;
  check('boss HP scale rises strictly floor 1 < 2 < 3', bs(r1) < bs(r2) && bs(r2) < bs(r3), [bs(r1), bs(r2), bs(r3)].join());
  const room3 = (r) => r.rooms.find((x) => x.depth === 3 && !x.boss).sc;
  check('room-3 enemy damage and fire rise with the floor', room3(r1).dmg < room3(r2).dmg && room3(r2).dmg < room3(r3).dmg && room3(r1).fire < room3(r3).fire, JSON.stringify([room3(r1), room3(r2), room3(r3)]));

  const hi = await run({ biome: 'warren', floor: 1 }, 20);
  const ease = hi.rooms.filter((x) => x.depth >= 1 && x.depth <= 3 && !x.boss);
  check('hero Lv 20 floor 1: rooms 1-3 ramp lifted (hp / dmg above the Lv 1 easy values, never past the CLAMP)', ease.length > 0 && ease.every((x) => { const i = hi.rooms.indexOf(x); return x.sc.hp > hi.plain[i].hp && x.sc.dmg > hi.plain[i].dmg && x.sc.hp <= CL.hp[1] && x.sc.dmg <= CL.dmg[1]; }), JSON.stringify(ease.map((x) => x.sc)));
  const mid = await run({ biome: 'warren', floor: 1 }, 12);
  const e1 = ease[0], m1 = mid.rooms.find((x) => x.id === e1.id);
  check('hero Lv 12 is between Lv 1 and Lv 20 on room 1 (blend)', m1.sc.hp > r1.rooms.find((x) => x.id === e1.id).sc.hp && m1.sc.hp < e1.sc.hp, [r1.rooms.find((x) => x.id === e1.id).sc.hp, m1.sc.hp, e1.sc.hp].join());
  const boss20 = hi.rooms.find((x) => x.boss).sc, boss1 = r1.rooms.find((x) => x.boss).sc;
  check('the boss room is not blended by hero level', JSON.stringify(boss20) === JSON.stringify(boss1));

  const cr = await run({ biome: 'crypt', floor: 3 }, 20);
  check('crypt floor 3 Lv 20: bolt damage scale within clamp and above floor 1', cr.rooms.every((x) => x.sc.dmg <= 2 && x.sc.hp <= 4 && x.sc.count <= 1.6) && cr.rooms.some((x) => x.sc.dmg >= 1.5), JSON.stringify(cr.rooms.map((x) => x.sc.dmg)));

  // the faucet is a function of floor / lair only, not of the scaling
  const MMGearForge = require('../shared/mm-gear-forge.js');
  const d3 = [MMGearForge.faucetDust('dboss', 3, {}), MMGearForge.faucetDust('dboss', 3, { done: 0 })];
  check('dust faucet for a floor 3 dungeon boss is unchanged by scaling (pure function of floor and today count)', d3[0] === d3[1] && d3[0] > 0, JSON.stringify(d3));

  check('no page errors', errs.length === 0, errs.join(' | '));
  check('0 database requests (offline)', dbHits === 0, String(dbHits));
  await browser.close(); done();
})().catch((e) => { console.error(e); process.exit(1); });
