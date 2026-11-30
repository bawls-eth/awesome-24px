// Cycle 26 beta: the Town's Realm gate, OFFLINE (offlineStub, ADMIN bot, literal db.attempts() === 0). The gate menu is opened through the scene's own
// openRealmGateMenu() (fast-forward of the walk to the gate); the co-op / duel entries are only listed, never used. Then "Solo" with a real click:
// the Town's own Realm arena with a save that holds cycle 19-25 gear (3 forged perks with levels, armour perk level, Epic charm): does the Town backpack
// show it, and does anything the Town writes strip fx / levels?
// Run: BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc26-beta-town.js
const { chromium } = require('playwright');
const path = require('path');
const { offlineStub, exposeGame, joinOffline } = require('../../../tests/helpers');
const G = require('../../../shared/mm-gear.js');
const BASE = process.env.BASE || 'http://localhost:9113/game/index.html';
const IMG = path.join(__dirname, '..', 'img');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const realm = { shards: 400, dust: 300, bestWave: 6, kills: 10, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, nextUid: 40,
  items: [{ n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3, f: { id: 'keen', v: 0.081, l: 7 }, fx: [{ id: 'swift', v: 0.054, l: 4 }, { id: 'leech', v: 0.032 }] }, { n: 2, id: G.armorId('light', 12), r: 3, t: 12, a: 7, f: { id: 'vital', v: 0.108, l: 5 } },
    { n: 3, id: 'swiftcharm', r: 3 }, { n: 4, id: 'heartcharm', r: 0 }, { n: 5, id: 'heartcharm', r: 0 }, { n: 6, id: 'heartcharm', r: 0 }, { n: 7, id: 'sparkwand', r: 0 }, { n: 8, id: 'sparkwand', r: 0 }, { n: 9, id: 'sparkwand', r: 0 }], eq: { weapon: 1, armor: 2, charm: 3 } };
const gear = (page) => page.evaluate(() => { const s = (JSON.parse(localStorage.getItem('pixeltown-save-v1') || '{}').realm) || {}; return { n: (s.items || []).length, shards: s.shards, dust: s.dust, eq: s.eq, items: (s.items || []).map((x) => x.n + ':' + x.id.replace(/^(wpn|arm)_/, '') + ':r' + x.r + (x.t ? 't' + x.t : '') + (x.f ? ':f=' + x.f.id + 'L' + (x.f.l || 1) : '') + (x.fx ? ':fx=' + x.fx.map((q) => q.id + 'L' + (q.l || 1)).join('+') : '')) }; });
(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: vp.width < 500, isMobile: vp.width < 500 }); const db = await offlineStub(ctx); const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push('console: ' + m.text()); });
    await exposeGame(page);
    // the player owns a Lv 20 Thicket Ranger (the hero that wears the bow and the light armour in the Realm world)
    const prof = { v: 1, heroes: [{ id: 'h-1', name: 'ranger', cls: 'ranger', level: 20, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] }], stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null };
    await page.addInitScript(([v, p2]) => { if (!sessionStorage.c26) { sessionStorage.c26 = '1'; localStorage.setItem('pixeltown-save-v1', v); localStorage.setItem('pixeltown-mm-v1', p2); localStorage.setItem('pixeltown-mm-active-v1', JSON.stringify({ v: 1, heroId: 'h-1' })); } }, [JSON.stringify({ realm }), JSON.stringify(prof)]);
    const tag = 'town ' + vp.width;
    try {
      await page.goto(BASE); await joinOffline(page, 'ADMINbeta'); await page.waitForTimeout(1500);
      log(tag + ' stored before', await gear(page));
      await page.evaluate(() => window.__g.scene.getScene('Town').openRealmGateMenu()); await page.waitForTimeout(700); await page.screenshot({ path: path.join(IMG, 'cyc26-beta-town-gate-' + vp.width + '.jpg'), type: 'jpeg', quality: 70 });
      log(tag + ' gate menu', await page.evaluate(() => { const m = document.getElementById('realm-menu') || [...document.querySelectorAll('[id*="realm-menu"]')][0]; const root = m ? (m.closest('[role=dialog]') || m.parentElement || m) : document.body; const bs = [...document.querySelectorAll('[id^="realm-menu"] button, [id^="realm-menu"] a, button[id^="realm-menu"], a[id^="realm-menu"]')].filter((x) => x.getClientRects().length); return { text: (root.innerText || '').replace(/\s+/g, ' ').slice(0, 500), btns: bs.map((x) => { const r = x.getBoundingClientRect(); return (x.id || '') + '|' + x.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) + '|' + Math.round(r.width) + 'x' + Math.round(r.height) + '|' + parseFloat(getComputedStyle(x).fontSize); }) }; }));
      await page.click('#realm-menu-solo'); await page.waitForTimeout(2500); await page.screenshot({ path: path.join(IMG, 'cyc26-beta-town-realm-' + vp.width + '.jpg'), type: 'jpeg', quality: 70 });
      const st = await page.evaluate(() => { const s = window.__g.scene.getScene('Town'); const a = s.realm; if (!a) return null; const c = a._calcStats(); return { active: a.active, state: a.state, mode: a.mode, wave: a.run && a.run.wave, items: a.save.items.length, eq: a.save.eq, dmg: c.dmg, hp: c.maxHp, crit: c.crit, guard: c.guard, cls: a.heroClass && a.heroClass(), forgeOn: a.forgeOn && a.forgeOn(), stackOn: a.forgeStackOn && a.forgeStackOn(), hud: (document.getElementById('realm-info') || {}).innerText }; }); log(tag + ' town realm arena', st);
      if (st) {
        await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.setPaused(true); a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((b) => { b.active = false; }); });
        await page.click('#realm-bp-btn').catch(() => page.keyboard.press('b')); await page.waitForTimeout(700); await page.screenshot({ path: path.join(IMG, 'cyc26-beta-town-bp-' + vp.width + '.jpg'), type: 'jpeg', quality: 70 });
        log(tag + ' town backpack rows', await page.evaluate(() => [...document.querySelectorAll('#realm-bp-list li')].map((li) => li.dataset.uid + ': ' + li.innerText.replace(/\s+/g, ' ').slice(0, 230))));
        log(tag + ' town backpack total', await page.evaluate(() => ({ total: (document.getElementById('realm-bp-cmp-total') || {}).textContent || null, tabs: [...document.querySelectorAll('[data-bp-tab]')].map((x) => x.textContent), forgeBtns: document.querySelectorAll('#realm-bp-list button[data-forge-open]').length, tiny: [...document.querySelectorAll('#realm-backpack *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => (e.className || e.tagName) + ' ' + getComputedStyle(e).fontSize + ' "' + e.textContent.trim().slice(0, 20) + '"').slice(0, 8) })));
        // real clicks: sell a spare wand, combine the three Common charms (the old identical-item rule lives here), unequip + re-equip the levelled bow
        const c0 = await gear(page);
        log(tag + ' backpack visible?', await page.evaluate(() => { const bp = document.getElementById('realm-backpack'); const b = document.querySelector('#realm-bp-list button[data-act="discard"][data-uid="9"]'); const r = b ? b.getBoundingClientRect() : null; return { hiddenClass: bp.classList.contains('hidden'), rects: bp.getClientRects().length, btn: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, panel: window.__g.scene.getScene('Town').realm._panelName || null }; }));
        if (await page.evaluate(() => document.getElementById('realm-backpack').classList.contains('hidden'))) { await page.keyboard.press('b'); await page.waitForTimeout(600); }
        await page.evaluate(() => { const b = document.querySelector('#realm-bp-list button[data-act="discard"][data-uid="9"]'); if (b) b.scrollIntoView({ block: 'center' }); });
        await page.click('#realm-bp-list button[data-act="discard"][data-uid="9"]', { timeout: 5000 }).catch((e) => log(tag + ' sell click fail', String(e.message).split('\n')[0])); await page.waitForTimeout(700);
        // the write every Town run makes sooner or later (a kill pays shards): the arena's own save call
        await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.save.shards += 1; a.onSave(a.save); a.flushSave && a.flushSave(); }); await page.waitForTimeout(500);
        log(tag + ' stored after one Town save write', await gear(page));
        const cb = await page.$('#realm-bp-list button[data-combine="4"]'); if (cb) { await cb.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(900); const y = await page.$('#realm-bp-list button[data-combine-yes]'); if (y) { await page.waitForTimeout(500); await y.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(600); } }
        const eqb = await page.$('#realm-bp-list button[data-act="equip"][data-uid="1"]'); if (eqb) { await eqb.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(700); const eq2 = await page.$('#realm-bp-list button[data-act="equip"][data-uid="1"]'); if (eq2) { await eq2.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(700); } }
        await page.evaluate(() => { const a = window.__g.scene.getScene('Town').realm; a.flushSave && a.flushSave(); }); await page.waitForTimeout(500);
        const c1 = await gear(page); log(tag + ' stored after Town sell / combine / re-equip', { before: c0, after: c1, combineButtonShown: !!cb, forgedKept: c1.items.filter((x) => /f=/.test(x)).join(' | ') === c0.items.filter((x) => /f=/.test(x)).join(' | ') });
        await page.screenshot({ path: path.join(IMG, 'cyc26-beta-town-bp-after-' + vp.width + '.jpg'), type: 'jpeg', quality: 70 });
      }
      // end to end: the same player now opens the Realm world page (same storage): is the T12 bow still worn?
      { const rp = await ctx.newPage(); await rp.goto(BASE.replace(/\/game\/index\.html.*$/, '') + '/game/games/mad-maze/index.html?test=1&offline=1&mode=world&seed=12345'); await rp.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }).catch(() => {}); await rp.waitForTimeout(1200); await rp.keyboard.press('b'); await rp.waitForTimeout(600);
        log(tag + ' BACK IN THE REALM WORLD after the Town visit', await rp.evaluate(() => { const a = window.__mm.arena; const c = a._calcStats(); return { cls: a.heroClass(), eq: a.save.eq, weaponSlot: (document.querySelector('.realm-bp-slot[data-slot="weapon"]') || {}).innerText, dmg: c.dmg, crit: c.crit, bow: JSON.stringify(a.save.items.find((x) => x.n === 1)) }; })); await rp.screenshot({ path: path.join(IMG, 'cyc26-beta-town-then-realm-' + vp.width + '.jpg'), type: 'jpeg', quality: 70 }); await rp.close(); }
      log(tag + ' errors', errors.slice(0, 6)); log(tag + ' db.attempts() === 0', db.attempts() === 0); log(tag + ' db detail', { http: db.http.length, ws: db.ws.length });
    } catch (e) { log(tag + ' CRASH', String(e.stack).slice(0, 700)); log(tag + ' db.attempts()', db.attempts()); }
    await ctx.close();
  }
  await browser.close();
})();
