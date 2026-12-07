// Cycle 25 D (coach): the gear tips and the Gear guide in the real Mad Maze Realm page (world mode), at 1280x720, 390x844 and 195x422.
//  1. No tip before it matters: 2 weapons, no Epic -> no card. The third weapon (any rarity) -> ONE card at the next quiet moment with the real text
//     'Combine 3 of a kind: ...', <= 2 lines on a 390+ px screen, text >= 12 px, Got it / Skip tips >= 44 px, inside the screen, NEVER over the hero (camera centre +-20 px),
//     no sideways scroll, no animation (reduce motion on or off). Got it = seen: saved as realm.gc (additive key), gone after a reload; old keys untouched.
//  2. First Epic -> the epic tip (after the combine tip); Skip tips marks every tip seen.
//  3. First-ten-minutes comes first: while the realm tutorial is unfinished or the ID-55 card is still due, a trio shows NO tip (blocked, not shown).
//  4. The Dash card (Lv 5) and a gear tip are never up together, and the Dash card still opens at its quiet moment.
//  5. The first forge shows the forge tip once inside the forge box ('Add up to 3 perks, then Level up a perk to grow it.'); never again; Got it works.
//  6. The Gear guide in the ☰ Menu: a 44 px button, eight rows equal to MMGearCoach.guide, reads without sideways scroll, Esc / Back return, 'Show the gear tips again' clears gc.
//  7. A real Combine of the trio really moves the survivor up one rarity (the tip does not lie).
// Offline: blockDb + every WebSocket closed, db.attempts() === 0; no page errors.
// Run: BASE=http://localhost:9120/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-coach-gear.test.js   (SHOT_DIR=dir for screenshots)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const WORLD = ORIGIN + '/game/games/mad-maze/index.html?mode=world&seed=77&test=1&offline=1';
const SHOT = process.env.SHOT_DIR || '';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const W = (n, r, t) => ({ n, id: 'sparkwand', r, t: t || 5 });
const realm = (items, extra) => Object.assign({ shards: 3000, dust: 3000, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq: {}, firstEndSeen: 1, build1: 'n' }, extra || {});

async function open(browser, vp, rs, opt) {
  opt = opt || {};
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.width < 500, isMobile: vp.width < 500 });
  const db = await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s, ex]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, JSON.stringify({ realm: s }));
    Object.keys(ex).forEach((k) => localStorage.setItem(k, ex[k])); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, rs, opt.ls || {}]);
  await page.goto(opt.url || WORLD);
  await page.waitForFunction(() => { const m = window.__mm; return !!(m && m.world && m.arena && m.arena.active && m.arena.state === 'play'); }, null, { timeout: 25000 });
  await page.waitForSelector('#realm-hero-close', { timeout: 4000 }).then(() => page.click('#realm-hero-close')).catch(() => {});
  // keep the world quiet (no enemy near, no bullets): the coach only shows at a quiet moment
  await page.evaluate(() => { window.__quiet = setInterval(() => { const a = window.__mm.arena; if (a.eBullets) a.eBullets.forEach((b) => { b.active = false; }); if (a.enemies) a.enemies.forEach((e) => { e.active = false; }); }, 60); });
  return { ctx, page, errors, db };
}
const gcState = (page) => page.evaluate(() => { const g = window.__mm.world.gearCoach; return { st: g.state(), due: g.due(), why: g.blocked(), shown: !g.el.hidden && g.el.getBoundingClientRect().height > 0 }; });
const waitShown = (page, ms) => page.waitForFunction(() => { const g = window.__mm.world.gearCoach; return !g.el.hidden && g.el.getBoundingClientRect().height > 0; }, null, { timeout: ms || 7000 }).then(() => true).catch(() => false);
const savedGc = (page) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).realm.gc || null; } catch (e) { return 'ERR'; } }, SAVE);
const measureCard = (page) => page.evaluate(() => {
  const el = document.getElementById('rw-gear-coach'); const r = el.getBoundingClientRect(); const t = el.querySelector('.gc-text'); const cs = getComputedStyle(t);
  const hero = { left: innerWidth / 2 - 20, right: innerWidth / 2 + 20, top: innerHeight / 2 - 20, bottom: innerHeight / 2 + 20 };
  const nav = document.getElementById('mm-nav-btn'); const nr = nav ? nav.getBoundingClientRect() : null;
  const navHit = !!(nr && nr.width > 0 && r.left < nr.right && nr.left < r.right && r.top < nr.bottom && nr.top < r.bottom);
  const hit = r.left < hero.right && hero.left < r.right && r.top < hero.bottom && hero.top < r.bottom;
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.35; const tr = t.getBoundingClientRect();
  const bs = Array.from(el.querySelectorAll('button')).map((b) => { const q = b.getBoundingClientRect(); return { id: b.id, h: Math.round(q.height), w: Math.round(q.width), fs: parseFloat(getComputedStyle(b).fontSize) }; });
  const topmost = Array.from(el.querySelectorAll('button')).every((b) => { const q = b.getBoundingClientRect(); const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return e === b; });
  const ecs = getComputedStyle(el);
  return { navHit, topmost, text: t.textContent, fs: parseFloat(cs.fontSize), lines: Math.round(tr.height / lh), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), hit, bs,
    inside: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight, docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth,
    anim: ecs.animationName, trans: ecs.transitionDuration, tip: el.dataset.tip };
});

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) {
    const tag = `${vp.width}x${vp.height}`;
    const phone = vp.width < 500;
    // ---------- 1. combine tip ----------
    const A = await open(browser, vp, realm([W(1, 1), W(2, 2)]));
    await A.page.waitForTimeout(2600);
    let g = await gcState(A.page);
    check(`${tag} 1: two weapons, no Epic: no tip is due and no card is up`, g.due === '' && !g.shown, JSON.stringify(g));
    // the third weapon (a plain Common: any rarity counts)
    await A.page.evaluate(() => { const a = window.__mm.arena; a.save.items.push({ n: a.save.nextUid++, id: 'sparkwand', r: 0, t: 5 }); a._syncHud && a._syncHud(); });
    const sh = await waitShown(A.page, 9000);
    g = await gcState(A.page);
    check(`${tag} 1: the third weapon (Common) shows the combine tip at a quiet moment`, sh && g.st.id === 'combine', JSON.stringify(g));
    if (sh) {
      const m = await measureCard(A.page);
      const want = await A.page.evaluate(() => MMGearCoach.tip('combine', window.__mm.arena.gearCoachOpts()));
      check(`${tag} 1: the card says the real text`, m.text === want && /^Combine 3 of a kind: the best one survives and moves up a rarity\.$/.test(m.text), m.text);
      check(`${tag} 1: text >= 12 px and, from 390 px up, at most 2 lines`, m.fs >= 12 && (phone && vp.width < 300 ? true : m.lines <= 2), JSON.stringify({ fs: m.fs, lines: m.lines }));
      check(`${tag} 1: Got it and Skip tips are >= 44 px targets with 12 px text and nothing sits over them (elementFromPoint)`, m.topmost && m.bs.length === 2 && m.bs.every((b) => b.h >= 44 && b.w >= 44 && b.fs >= 12), JSON.stringify(m.bs));
      check(`${tag} 1: the card is inside the screen, never over the hero or the compass, no sideways scroll`, m.inside && !m.hit && !m.navHit && m.docW <= m.vw, JSON.stringify(m));
      if (vp.width === 195) check(`${tag} 1: the card is at most 45% of the screen tall (the hero stays clear)`, (m.bottom - m.top) / vp.height <= 0.45, JSON.stringify(m));
      check(`${tag} 1: no animation or transition on the card (reduce motion needs nothing)`, (m.anim === 'none' || m.anim === '') && /^0s(, 0s)*$/.test(m.trans), JSON.stringify({ a: m.anim, t: m.trans }));
      if (SHOT) await A.page.screenshot({ path: `${SHOT}/cyc25-coach-shot-combine-${vp.width}.jpg`, type: 'jpeg', quality: 70 });
      await A.page.click('#rw-gc-ok');
      g = await gcState(A.page);
      check(`${tag} 1: Got it closes the card, saved as realm.gc = ["combine"]`, !g.shown && JSON.stringify(await savedGc(A.page)) === '["combine"]', JSON.stringify({ g, gc: await savedGc(A.page) }));
      await A.page.waitForTimeout(2600);
      g = await gcState(A.page);
      check(`${tag} 1: shown once: it does not come back`, !g.shown && g.due === '', JSON.stringify(g));
      // a real Combine: the trio really moves the survivor up ONE rarity (Rare -> Epic here: the best of Rare / Uncommon / Common)
      const cb = await A.page.evaluate(() => { const a = window.__mm.arena; const c = a.combinable(1); const ok = a.combine(1); const best = a.save.items.filter((x) => x.id === 'sparkwand'); return { plan: c && { keep: c.keep.r, to: c.to, blocked: !!c.blocked }, ok, left: best.map((x) => x.r), n: best.length }; });
      check(`${tag} 7: a real Combine of the trio leaves ONE item, one rarity above the best (Rare -> Epic)`, cb.ok === true && cb.n === 1 && cb.left[0] === 3 && cb.plan.keep === 2 && cb.plan.to === 3, JSON.stringify(cb));
    }
    check(`${tag} 1: no DB traffic (db.attempts() === 0)`, A.db.attempts() === 0, JSON.stringify({ http: A.db.http, ws: A.db.ws }));
    errs.push(...A.errors); await A.ctx.close();

    // ---------- reload: remembered ----------
    const R1 = await open(browser, vp, realm([W(1, 1), W(2, 1), W(3, 1)], { gc: ['combine'] }));
    await R1.page.waitForTimeout(3200);
    g = await gcState(R1.page);
    check(`${tag} 1: a save with gc = ["combine"] and a trio shows no tip (remembered)`, g.due === '' && !g.shown, JSON.stringify(g));
    errs.push(...R1.errors); await R1.ctx.close();
    // an old save (no gc key at all) + a trio: the tip is due once
    const R0 = await open(browser, vp, realm([W(1, 1), W(2, 1), W(3, 1)]));
    check(`${tag} 1: an old save (no gc key) with a trio shows the combine tip`, await waitShown(R0.page, 9000), JSON.stringify(await gcState(R0.page)));
    errs.push(...R0.errors); await R0.ctx.close();

    // ---------- 2. epic + skip ----------
    const E = await open(browser, vp, realm([W(1, 3, 9), { n: 2, id: 'luckycharm', r: 0 }], { gc: [] }));
    const she = await waitShown(E.page, 9000);
    let me = she ? await measureCard(E.page) : null;
    check(`${tag} 2: the first Epic shows the epic tip (real text, no hero overlap, inside)`, she && me.tip === 'epic' && /^Epic gear has bonus stats\./.test(me.text) && !me.hit && !me.navHit && me.inside && me.fs >= 12, JSON.stringify(me));
    if (SHOT && she) await E.page.screenshot({ path: `${SHOT}/cyc25-coach-shot-epic-${vp.width}.jpg`, type: 'jpeg', quality: 70 });
    if (she) { await E.page.click('#rw-gc-skip'); g = await gcState(E.page); const sg = await savedGc(E.page);
      check(`${tag} 2: Skip tips marks every tip seen (combine, forge, epic)`, !g.shown && JSON.stringify(sg) === '["combine","forge","epic"]', JSON.stringify({ g, sg })); }
    errs.push(...E.errors); await E.ctx.close();

    // ---------- 3. first-ten-minutes first ----------
    const T = await open(browser, vp, realm([W(1, 1), W(2, 1), W(3, 1)], { level: 1 }), { url: WORLD + '&tutorial=1', ls: { 'pixeltown-realm-tutorial-v1': JSON.stringify({ v: 1, s: { v: 1, done: ['move'], finished: false, rewarded: false }, p0: 0 }) } });
    await T.page.waitForTimeout(3200);
    g = await gcState(T.page);
    check(`${tag} 3: the realm tutorial is unfinished: a trio shows no tip (blocked: ${g.why})`, g.due === 'combine' && !g.shown && g.why === 'tutorial', JSON.stringify(g));
    errs.push(...T.errors); await T.ctx.close();
    const F = await open(browser, vp, realm([W(1, 1), W(2, 1), W(3, 1)], { level: 3, firstEndSeen: undefined, build1: undefined }));
    await F.page.waitForTimeout(3200);
    g = await gcState(F.page);
    check(`${tag} 3: the ID-55 first-end card is still due: a trio shows no tip (blocked: ${g.why})`, g.due === 'combine' && !g.shown && g.why === 'firstend', JSON.stringify(g));
    errs.push(...F.errors); await F.ctx.close();

    // ---------- 4. the Dash card and a tip never overlap ----------
    const D = await open(browser, vp, realm([W(1, 1), W(2, 1)], { level: 4, build1: undefined }));
    await D.page.evaluate(() => { window.__both = false; setInterval(() => { const b = document.getElementById('rw-build1'); const c = document.getElementById('rw-gear-coach'); if (b && c && !b.hidden && !c.hidden) window.__both = true; }, 50); const a = window.__mm.arena; a.save.level = 5; });
    const shd = await D.page.waitForFunction(() => { const b = document.getElementById('rw-build1'); return b && !b.hidden; }, null, { timeout: 12000 }).then(() => true).catch(() => false);
    g = await gcState(D.page);
    check(`${tag} 4: the Dash card opens at its quiet moment and no tip is up with it`, shd && !g.shown, JSON.stringify({ shd, g }));
    if (shd) { await D.page.evaluate(() => { const a = window.__mm.arena; a.save.items.push({ n: a.save.nextUid++, id: 'sparkwand', r: 0, t: 5 }); }); await D.page.waitForTimeout(2500); // the third copy arrives while the Dash card is up: the tip waits
      g = await gcState(D.page); check(`${tag} 4: a third copy arriving while the Dash card is up shows no tip yet`, !g.shown && g.due === 'combine', JSON.stringify(g));
      await D.page.click('#rw-b1-later'); const sh2 = await waitShown(D.page, 9000); check(`${tag} 4: after the Dash card is answered the gear tip follows`, sh2, JSON.stringify(await gcState(D.page))); }
    check(`${tag} 4: the two cards were never visible together`, (await D.page.evaluate(() => window.__both)) === false);
    errs.push(...D.errors); await D.ctx.close();

    // ---------- 5. the forge tip ----------
    const FG = await open(browser, vp, realm([{ n: 1, id: 'sparkwand', r: 2, t: 9, a: 57 }, { n: 2, id: 'luckycharm', r: 0 }], { eq: { weapon: 1 }, gc: ['combine', 'epic'] }));
    await FG.page.evaluate(() => { const g = window.__mm.arena; g.setPaused(true); g._forgeUid = 1; g.renderBackpack(); });
    await FG.page.waitForTimeout(300);
    const fm = await FG.page.evaluate(() => { const t = document.getElementById('rm-gear-tip-forge'); if (!t) return null; const q = t.getBoundingClientRect(); const li = t.closest('li').getBoundingClientRect();
      return { text: t.querySelector('.rm-gear-tip-t').textContent, fs: parseFloat(getComputedStyle(t.querySelector('.rm-gear-tip-t')).fontSize), inLi: q.right <= li.right + 0.5 && q.left >= li.left - 0.5, bs: Array.from(t.querySelectorAll('button')).map((b) => Math.round(b.getBoundingClientRect().height)), docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, gc: JSON.parse(localStorage.getItem('pixeltown-save-v1')).realm.gc }; });
    check(`${tag} 5: the first forge shows the real forge tip, 12 px+, inside the row, 44 px buttons, saved as seen`, !!fm && fm.text === 'Add up to 3 perks, then Level up a perk to grow it.' && fm.fs >= 12 && fm.inLi && fm.bs.length === 2 && fm.bs.every((h) => h >= 44) && fm.docW <= fm.vw && /forge/.test(JSON.stringify(fm.gc)), JSON.stringify(fm));
    if (SHOT && fm) { await FG.page.evaluate(() => document.getElementById('realm-bp-forge').scrollIntoView({ block: 'start' })); await FG.page.screenshot({ path: `${SHOT}/cyc25-coach-shot-forge-${vp.width}.jpg`, type: 'jpeg', quality: 70 }); }
    await FG.page.evaluate(() => { document.querySelector('#rm-gear-tip-forge button[data-gc-done="forge"]').click(); });
    await FG.page.waitForTimeout(200);
    check(`${tag} 5: Got it hides the forge tip`, (await FG.page.evaluate(() => !document.getElementById('rm-gear-tip-forge'))) === true);
    await FG.page.evaluate(() => { const g = window.__mm.arena; g._forgeUid = 0; g.renderBackpack(); g._forgeUid = 1; g.renderBackpack(); });
    check(`${tag} 5: shown once: reopening the forge shows no tip`, (await FG.page.evaluate(() => !document.getElementById('rm-gear-tip-forge'))) === true);
    errs.push(...FG.errors); await FG.ctx.close();

    // ---------- 6. the Gear guide ----------
    const GD = await open(browser, vp, realm([W(1, 1)], { gc: ['combine', 'forge', 'epic'] }));
    await GD.page.evaluate(() => { window.__mm.arena.setMenu(true); });
    await GD.page.waitForTimeout(200);
    const gb = await GD.page.evaluate(() => { const b = document.querySelector('#realm-pause button[data-m="gearguide"]'); const r = b && b.getBoundingClientRect(); return b ? { h: Math.round(r.height), w: Math.round(r.width), shown: r.height > 0 } : null; });
    check(`${tag} 6: the menu has a Gear guide button >= 44 px`, !!gb && gb.shown && gb.h >= 44 && gb.w >= 44, JSON.stringify(gb));
    await GD.page.click('#realm-pause button[data-m="gearguide"]');
    await GD.page.waitForTimeout(200);
    const gm = await GD.page.evaluate(() => {
      const g = document.getElementById('rm-gear-guide'); const rows = Array.from(g.querySelectorAll('.rm-guide-row')).map((p) => ({ id: p.dataset.guide, text: p.textContent, fs: parseFloat(getComputedStyle(p).fontSize) }));
      const want = MMGearCoach.guide(window.__mm.arena.gearCoachOpts()).map((r) => ({ id: r.id, text: r.head + ': ' + r.text }));
      const card = g.closest('.rm-card'); const cr = card.getBoundingClientRect(); const bs = Array.from(g.querySelectorAll('button')).map((b) => Math.round(b.getBoundingClientRect().height));
      return { rows, want, fsMin: Math.min.apply(null, rows.map((r) => r.fs)), cardInside: cr.left >= 0 && cr.right <= innerWidth + 0.5, docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, bs,
        mainHidden: document.querySelector('#realm-pause .rm-main').classList.contains('hidden'), scrolls: card.scrollHeight > card.clientHeight, ovf: getComputedStyle(card).overflowY, tipsAgainDisabled: g.querySelector('button[data-m="tips-again"]').disabled };
    });
    check(`${tag} 6: the guide shows the eight rows, equal to MMGearCoach.guide (slots, rarity, combine, forge, levels, backpack, dust, no cap)`, gm.rows.length === 8 && JSON.stringify(gm.rows.map((r) => [r.id, r.text])) === JSON.stringify(gm.want.map((r) => [r.id, r.text])) && gm.mainHidden, JSON.stringify(gm).slice(0, 300));
    check(`${tag} 6: the guide text is >= 12 px, buttons >= 44 px, no sideways scroll, the card scrolls if long`, gm.fsMin >= 12 && gm.bs.every((h) => h >= 44) && gm.docW <= gm.vw && gm.cardInside && (!gm.scrolls || /auto|scroll/.test(gm.ovf)), JSON.stringify({ fsMin: gm.fsMin, bs: gm.bs, docW: gm.docW, vw: gm.vw, scrolls: gm.scrolls, ovf: gm.ovf }));
    check(`${tag} 6: "Show the gear tips again" is enabled once tips were seen`, gm.tipsAgainDisabled === false);
    if (SHOT) await GD.page.screenshot({ path: `${SHOT}/cyc25-coach-shot-guide-${vp.width}.jpg`, type: 'jpeg', quality: 70 });
    await GD.page.keyboard.press('Escape');
    await GD.page.waitForTimeout(150);
    const back = await GD.page.evaluate(() => ({ guideHidden: document.getElementById('rm-gear-guide').classList.contains('hidden'), mainShown: !document.querySelector('#realm-pause .rm-main').classList.contains('hidden'), menuOpen: window.__mm.arena.panel === 'menu' }));
    check(`${tag} 6: Esc leaves the guide first (menu still open)`, back.guideHidden && back.mainShown && back.menuOpen, JSON.stringify(back));
    await GD.page.click('#realm-pause button[data-m="gearguide"]'); await GD.page.click('#realm-pause button[data-m="tips-again"]'); await GD.page.waitForTimeout(150);
    check(`${tag} 6: Show the gear tips again clears realm.gc (the tips can show again)`, (await savedGc(GD.page)) === null, JSON.stringify(await savedGc(GD.page)));
    errs.push(...GD.errors); check(`${tag} 6: no DB traffic (db.attempts() === 0)`, GD.db.attempts() === 0); await GD.ctx.close();
  }
  check('no page errors', errs.length === 0, errs.join(' | '));
  await browser.close();
  done();
})();
