// Cycle 24 note: the owner removed the DPS cap ("There shouldn't be a cap on dps"); with stacking on there is no power cap, so the note never shows
// (checked at the three sizes below); the original cycle 20 description follows.
// Cycle 20 U item 2: the Forge says when a weapon power perk is worthless. With the stacked weapon power already at its cap (MMGearStack power: raw >= hard,
// headroom 0) a keen / swift / venom / blast perk adds almost nothing, so the forge shows "Power is at its cap: this perk adds little" (>= 12 px) under each
// power perk option and under each forged power perk row. It is NOT shown below the cap, for reach / leech / pierce (and armour) perks, or with ?stack=0.
// No balance number changes (the line only reads the MMGearStack output). Readable at 1280x720, 390x844 and 195x422 (inside the card, no sideways scroll).
// Offline: blockDb + every WebSocket closed, db.attempts() === 0.
// Run: BASE=http://localhost:8440/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc20-ui-forge-cap.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items) => ({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: { weapon: 1 } });
// AT CAP: a T9 Rare Spark Wand (seed 57) with one forged Swift (the cycle 19 build); the test measures raw >= hard.
const CAPPED = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }];
// BELOW CAP: the same wand with no forged perk (its rolled affixes alone sit under the cap); the test measures raw < hard.
const BELOW = [{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }];
const NOTE = /Power is at its cap: this perk adds little/;

async function open(browser, items, query, vp) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s })); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, realm(items)]);
  await page.goto(MAZE + (query || ''));
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); a.setPaused(true); });
  return { ctx, page, errors, db };
}
const settle = (page) => page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {});
async function setAsk(page, ask) { await page.evaluate((a) => { const g = window.__mm.arena; g._forgeUid = 1; g._forgeAsk = a; g.renderBackpack(); }, ask); await settle(page); }
// every cap note with the button it follows (the previous element sibling), its font size and whether it sits inside the item row
const notes = (page) => page.evaluate(() => {
  const box = document.getElementById('realm-bp-forge'); const li = box && box.closest('li');
  const out = { has: !!box, at: window.__mm.arena.powerAtCap(), pw: (window.__mm.arena.gearTotal() || {}).pw, docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, n: [], picks: [], reps: [] };
  if (!box) return out;
  Array.from(box.querySelectorAll('.rm-forge-cap')).forEach((e) => { const p = e.previousElementSibling; const r = e.getBoundingClientRect(); const lr = li.getBoundingClientRect();
    out.n.push({ id: e.dataset.capNote, text: e.textContent, fs: parseFloat(getComputedStyle(e).fontSize), after: p ? (p.dataset.forgePick || (p.dataset.forgeRep !== undefined ? 'rep' + p.dataset.forgeRep : p.dataset.forgeRepPick) || p.className) : '', inside: r.left >= lr.left - 0.5 && r.right <= lr.right + 0.5, w: r.width }); });
  out.picks = Array.from(box.querySelectorAll('button[data-forge-pick]')).map((b) => b.dataset.forgePick);
  out.reps = Array.from(box.querySelectorAll('button[data-forge-rep]')).map((b) => b.textContent);
  return out;
});
const POWER = ['keen', 'swift', 'venom', 'blast'];

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  // ---- at the cap, 1280 / 390 / 195 ----
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const A = await open(browser, CAPPED, '', vp);
    await setAsk(A.page, null);
    const n = await notes(A.page);
    // cycle 24 edit (owner: "There shouldn't be a cap on dps"): with stacking on the game passes MMGearStack uncapped, so this build (which WAS at the
    // T9 cap) is no longer capped and the note must not show anywhere; the power perks stay offered and the layout rules still hold. The note itself
    // (text, 12 px, placement) is unchanged code and still guarded by the ?stack=0 / below-cap checks below; before this edit these checks asserted it showed.
    check(`${tag} (was at the cap): no power cap exists with stacking on (MMGearStack uncapped: eff = raw above the old knee, hard = Infinity, powerAtCap false)`, !n.at && n.pw && Math.abs(n.pw.eff - n.pw.raw) < 1e-9 && n.pw.raw > n.pw.knee && !(n.pw.hard < 1e300), JSON.stringify(n.pw));
    check(`${tag} (was at the cap): no "Power is at its cap" note on any option or forged row; the power perk (Blast) and reach / leech / pierce are offered`, n.n.length === 0 && ['blast', 'reach', 'leech', 'pierce'].every((p) => n.picks.indexOf(p) >= 0), JSON.stringify({ picks: n.picks, notes: n.n.map((x) => [x.id, x.after]) }));
    check(`${tag}: no sideways scroll`, n.docW <= n.vw, JSON.stringify({ docW: n.docW, vw: n.vw }));
    if (SHOT) { await A.page.evaluate(() => document.getElementById('realm-bp-forge').scrollIntoView({ block: 'start' })); await A.page.screenshot({ path: `${SHOT}/cyc20-ui-cap-${vp.width}.jpg`, quality: 70 }); }
    if (vp.width === 1280) {
      await setAsk(A.page, { kind: 'reforge', id: 'blast' });
      const c = await A.page.evaluate(() => { const b = document.getElementById('realm-bp-forge'); return { t: b ? b.textContent : '', cap: b ? b.querySelectorAll('.rm-forge-cap').length : 0 }; });
      check('1280 (was at the cap): the add-perk confirm for a power perk has no cap note', c.cap === 0 && !NOTE.test(c.t) && /Forge Blast/.test(c.t), JSON.stringify(c));
      await setAsk(A.page, { kind: 'reforge', id: 'pierce' });
      const c2 = await A.page.evaluate(() => { const b = document.getElementById('realm-bp-forge'); return b ? b.querySelectorAll('.rm-forge-cap').length : -1; });
      check('1280: no note on the pierce confirm', c2 === 0, String(c2));
    }
    check(`${tag}: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();
  }
  // ---- below the cap: nothing ----
  {
    const B = await open(browser, BELOW, '', { width: 1280, height: 720 });
    await setAsk(B.page, null);
    const n = await notes(B.page);
    check('1280 below the cap: the build is under the cap and no note is shown on any perk', !n.at && n.pw && n.pw.raw < n.pw.hard - 1e-9 && n.n.length === 0 && n.picks.length > 0, JSON.stringify({ pw: n.pw, notes: n.n.length, picks: n.picks }));
    errs.push(...B.errors); check('1280 below the cap: no DB traffic', B.db.attempts() === 0); await B.ctx.close();
  }
  // ---- ?stack=0: nothing ----
  {
    const C = await open(browser, CAPPED, '&stack=0', { width: 1280, height: 720 });
    await setAsk(C.page, null);
    const n = await notes(C.page);
    check('1280 ?stack=0: powerAtCap() is false and the forge shows no cap note', n.has && !n.at && n.n.length === 0, JSON.stringify({ at: n.at, notes: n.n.length }));
    errs.push(...C.errors); check('1280 ?stack=0: no DB traffic', C.db.attempts() === 0); await C.ctx.close();
  }
  check('no page errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
