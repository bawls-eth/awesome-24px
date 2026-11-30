// Cycle 17 S (owner: "Realm should stack armour and weapon upgrades"): in the Realm a bruiser wears two armour-side pieces (T10 heavy armor + a Hearty
// Charm) and an upgraded weapon (T9 Rare Spark Wand, seed 57, forged Swift 3.7%). With stacking on (default) both defence pieces add, the forged Swift
// adds fire rate on top of the rolled affixes (it was trimmed to 0 by the old per-item cap), the Stats tab, the Stats table and the Gear tab show a
// "Gear total" line that equals what the gear adds, and tapping a bag item shows before -> after. ?stack=0 = the old numbers, no new lines.
// Readable at 1280x720, 390x844 and 195x422 (no horizontal scroll). Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc17-realm-gear-stack.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (level, items, eq) => ({ shards: 0, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level, xp: 0, items, nextUid: 100, eq });
const ITEMS = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }, { n: 3, id: 'arm_heavy_ember', r: 0, t: 6 }, { n: 5, id: 'heartcharm', r: 1 }, { n: 7, id: 'arm_heavy_frost', r: 1, t: 8 }];
const EQ = { weapon: 1, armor: 3, charm: 5 };

async function open(browser, query, viewport) {
  const vp = viewport || { width: 1280, height: 720 };
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close()); // never reach the live DB
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(20, ITEMS, EQ)]);
  errors.length = 0;
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const nums = (page) => page.evaluate(() => {
  const a = window.__mm.arena; const st = a._calcStats({ eqOverride: {} }); const b4 = (o) => a._bp4(o);
  const only = (eq) => b4(a._calcStats({ eqOverride: { weapon: eq.weapon || 0, armor: eq.armor || 0, charm: eq.charm || 0, ring: 0 } }));
  const base = b4(a._calcStats({ noGear: true }));
  a._calcStats(); return { res: [a._resistFor('bleed'), a._resistFor('armorBroken'), a._resistFor('curse')], st: { rate: st.rate, maxHp: st.maxHp, guard: st.guard, crit: st.crit, status: st.status, splashR: st.splashR }, all: b4(st), base, armor: only({ armor: 3 }), charm: only({ charm: 5 }), weapon: only({ weapon: 1 }),
    tot: a.gearTotal ? a.gearTotal() : null, eqArmor: a.save.eq.armor, eqCharm: a.save.eq.charm, eqWeapon: a.save.eq.weapon, savedF: JSON.stringify(a.save.items.find((x) => x.n === 1).f || null) };
});
const lines = (page) => page.evaluate(() => {
  const t = (id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return { txt: e.textContent.trim(), l: r.left, r: r.right, w: r.width, vis: r.width > 0 && r.height > 0 }; };
  return { stats: t('realm-bp-gear-total'), cmp: t('realm-bp-cmp-total'), tbl: t('realm-bp-stats-gear-total'), ba: t('realm-bp-ba'), docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
});

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  let on = null, off = null;

  // ---- stacking on (default), desktop 1280x720 ----
  { const A = await open(browser); const page = A.page;
    on = await nums(page);
    check('two armour-side pieces and an upgraded weapon are equipped (armor T6 heavy, Uncommon Hearty Charm, T9 Rare wand with a forged affix)', on.eqArmor === 3 && on.eqCharm === 5 && on.eqWeapon === 1 && /swift/.test(on.savedF), JSON.stringify(on));
    const dA = on.armor.defense - on.base.defense, dC = on.charm.defense - on.base.defense, dAll = on.all.defense - on.base.defense;
    check('defence stacks: armor + charm together add what each adds alone (within 1 HP rounding), both > 0', dA > 0 && dC > 0 && Math.abs(dAll - (dA + dC)) <= 1, JSON.stringify({ dA, dC, dAll }));
    check('gearTotal() = total minus the no-gear base for all four stats', on.tot && ['power', 'defense', 'speed', 'luck'].every((k) => Math.abs(on.tot[k] - Math.round((on.all[k] - on.base[k]) * 10) / 10) < 1e-9), JSON.stringify(on.tot));
    await page.click('#realm-bp-tab-stats');
    let L = await lines(page);
    const exp = `Gear total: PWR +${on.tot.power} · DEF +${on.tot.defense} · SPD ${on.tot.speed > 0 ? '+' : ''}${on.tot.speed} · LCK ${on.tot.luck > 0 ? '+' : ''}${on.tot.luck}%`;
    check('Stats tab shows the stacked gear total line with the same numbers', L.stats && L.stats.vis && L.stats.txt.indexOf(exp) === 0, JSON.stringify({ L: L.stats, exp }));
    await page.click('#realm-bp-stats-toggle');
    L = await lines(page);
    check('the Stats table ends with the same gear total line', L.tbl && L.tbl.vis && L.tbl.txt.indexOf(exp) === 0, JSON.stringify(L.tbl));
    if (SHOT) await page.screenshot({ path: SHOT + '/cyc17-systems-stack-1280.jpg', quality: 70 });
    await page.click('#realm-bp-tab-gear');
    L = await lines(page);
    check('Gear tab compare strip shows the gear total too', L.cmp && L.cmp.vis && L.cmp.txt.indexOf(exp) === 0, JSON.stringify(L.cmp));
    await page.evaluate(() => window.__mm.arena.bpShowDelta(7)); // the T8 Frost Cuirass in the bag: what wearing it instead would do
    const ba = await page.evaluate(() => { const a = window.__mm.arena; const d = a.bpDelta(7); const x = a._bp4(a._calcStats({ eqOverride: {} })); return { d, x, txt: (document.getElementById('realm-bp-ba') || {}).textContent || '' }; });
    const want = `Before → after: PWR ${ba.x.power}→${Math.round((ba.x.power + ba.d.power) * 10) / 10} · DEF ${ba.x.defense}→${Math.round((ba.x.defense + ba.d.defense) * 10) / 10}`;
    check('tapping a bag item shows before -> after for the four stats (DEF goes up with the T8 armor)', ba.txt.indexOf(want) === 0 && ba.d.defense > 0, JSON.stringify({ ba, want }));
    check('desktop: no horizontal scroll', L.docW <= L.vw, JSON.stringify(L));
    check('no DB traffic (blockDb, db.attempts() === 0)', A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close(); }

  // ---- ?stack=0: the old numbers, no new lines ----
  { const B = await open(browser, '&stack=0'); const page = B.page;
    off = await nums(page);
    check('heavy armour family resist reads the additive per-status map (bleed / armorBroken > 0, curse 0) and equals the old ?stack=0 value', on.res[0] > 0 && on.res[1] > 0 && on.res[2] === 0 && JSON.stringify(on.res) === JSON.stringify(off.res), JSON.stringify({ on: on.res, off: off.res }));
    // cycle 24 edit (owner: "There shouldn't be a cap on dps"): stacked, the game passes MMGearStack uncapped, so the forged Swift adds in full: power eff =
    // raw = 1.139810254 (was the T9 soft-cap value 1.1132, hard 1.114) and crit / status keep their full rolled values (were scaled down pro rata). The
    // ?stack=0 half is unchanged (Swift trimmed to 0, rate 6, crit .063).
    check('?stack=0: the forged Swift is trimmed to 0 again (fire rate lower); stacked (cycle 24: no DPS cap) every power affix adds in full: power = raw 1.1398, no hard ceiling, crit / status unscaled, rate higher; HP and guard the same', on.st.rate > off.st.rate + 0.1 && on.st.maxHp === off.st.maxHp && on.st.guard === off.st.guard && on.st.crit === off.st.crit && off.st.crit === 0.063 && on.st.status === off.st.status && on.tot.pw && Math.abs(on.tot.pw.eff - on.tot.pw.raw) < 1e-9 && !(on.tot.pw.hard < 1e300) && Math.abs(on.tot.pw.raw - 1.139810254) < 1e-6, JSON.stringify({ on: on.st, off: off.st, pw: on.tot.pw }));
    await page.click('#realm-bp-tab-stats'); await page.click('#realm-bp-stats-toggle');
    const L = await lines(page);
    check('?stack=0: no gear total / before-after lines anywhere, gearTotal() null', !L.stats && !L.cmp && !L.tbl && !L.ba && off.tot === null, JSON.stringify(L));
    check('?stack=0: no DB traffic', B.db.attempts() === 0);
    errs.push(...B.errors); await B.ctx.close(); }

  // ---- phones ----
  for (const vp of [{ width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const P = await open(browser, '', vp); const page = P.page;
    await page.evaluate(() => window.__mm.arena.bpShowDelta(7));
    let L = await lines(page);
    check(`${vp.width}x${vp.height}: Gear tab total and before -> after lines visible inside the screen, no horizontal scroll`, L.cmp && L.cmp.vis && L.cmp.l >= 0 && L.cmp.r <= L.vw + 0.5 && L.ba && L.ba.vis && L.ba.r <= L.vw + 0.5 && L.docW <= L.vw, JSON.stringify(L));
    if (SHOT) await page.screenshot({ path: `${SHOT}/cyc17-systems-stack-${vp.width}-gear.jpg`, quality: 70 });
    await page.click('#realm-bp-tab-stats');
    L = await lines(page);
    check(`${vp.width}x${vp.height}: Stats tab gear total inside the screen`, L.stats && L.stats.vis && L.stats.l >= 0 && L.stats.r <= L.vw + 0.5 && L.docW <= L.vw, JSON.stringify(L));
    if (SHOT) await page.screenshot({ path: `${SHOT}/cyc17-systems-stack-${vp.width}-stats.jpg`, quality: 70 });
    check(`${vp.width}: no DB traffic`, P.db.attempts() === 0);
    errs.push(...P.errors); await P.ctx.close();
  }

  console.log('numbers', JSON.stringify({ on: on && on.st, off: off && off.st, total: on && on.tot }));
  check('no page or console errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
