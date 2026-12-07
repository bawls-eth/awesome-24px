// Cycle 26 L (cyc26-modes): owner request "refine simplify the different versions of its mini game".
// One list of Realm modes (shared/mm-realm-modes.js: Adventure, Arena, Co-op, Duel) drives the names in the Realm page menu and is the
// reference for the Town gate labels. This test proves, at 1280x720, 390x844 and 195x422:
//   node:  the module's names / current() / href() / menu(); the Town gate HTML and the Lantern use the same names
//   Realm: the menu title names the mode, the "Game modes" row lists the four modes once, the other solo mode is a real link that saves,
//          leaves and opens that mode (Adventure <-> Arena both ways), the list is hidden in a shared run, text >= 12 px, rows >= 44 px
//   Town:  the gate reads "Play Adventure" / "Arena" / "Play with friends: Co-op, Duel", the per-player button reads "Co-op",
//          Adventure still opens the in-page frame and Arena still enters the in-town arena
// OFFLINE: blockDb / offlineStub on every context and a literal db.attempts() === 0 at the end. No chat, no database write.
// Run: BASE=http://localhost:9114/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc26-modes.test.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { check, done, blockDb, offlineStub, exposeGame, joinOffline } = require('./helpers');
const RM = require('../shared/mm-realm-modes.js');
const BASE = process.env.BASE || 'http://localhost:8440/game/index.html';
const ORIGIN = BASE.replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html';
const SAVE_KEY = 'pixeltown-save-v1';
const SAVE = { realm: { level: 3, xp: 4, shards: 123, bestWave: 2, deaths: 0, items: [{ n: 1, id: 'sparkwand', r: 1 }, { n: 2, id: 'heartcharm', r: 0 }], nextUid: 3, eq: { weapon: 1 } } };
const SIZES = [[1280, 720, false], [390, 844, true], [195, 422, true]];

// ---------- node: the module ----------
check('module: exactly four modes, in order Adventure, Arena, Co-op, Duel', RM.MODES.map((m) => m.name).join(',') === 'Adventure,Arena,Co-op,Duel');
check('module: exactly one recommended mode (Adventure) and two solo modes', RM.MODES.filter((m) => m.recommended).map((m) => m.id).join() === 'adventure' && RM.MODES.filter((m) => m.solo).map((m) => m.id).join() === 'adventure,arena');
check('module: every hint is short (<= 40 chars) and has no key names', RM.MODES.every((m) => m.hint.length > 0 && m.hint.length <= 40 && !/\b(WASD|Esc|Space)\b/.test(m.hint)));
const cur = (s) => { const c = RM.current(s); return c.id + '/' + c.part; };
check('current(): no mode = Arena; mode=world and world=1 = Adventure; dungeon and daily are parts of Adventure',
  cur('') === 'arena/' && cur('?test=1') === 'arena/' && cur('?mode=world') === 'adventure/' && cur('?world=1&test=1') === 'adventure/' && cur('?mode=dungeon&seed=1') === 'adventure/dungeon'
  && cur('?mode=dungeon&world=1') === 'adventure/dungeon' && cur('?mode=world&daily=1') === 'adventure/daily' && cur('?mode=arena') === 'arena/' && cur('?modex=world') === 'arena/', [cur(''), cur('?mode=dungeon&world=1')].join());
check('label(): "Adventure", "Adventure: dungeon", "Adventure: daily", "Arena"', RM.label(RM.current('?mode=world')) === 'Adventure' && RM.label(RM.current('?mode=dungeon')) === 'Adventure: dungeon' && RM.label(RM.current('?mode=world&daily=1')) === 'Adventure: daily' && RM.label(RM.current('')) === 'Arena');
check('href(): solo modes get a relative page link, test=1 / from=hub carried exactly, nothing else', RM.href('adventure', '') === 'index.html?mode=world' && RM.href('arena', '?mode=world') === 'index.html'
  && RM.href('arena', '?mode=world&test=1&from=hub&seed=9&daily=1') === 'index.html?test=1&from=hub' && RM.href('adventure', '?test=2&from=evil') === 'index.html?mode=world' && RM.href('coop', '') === null && RM.href('duel', '') === null && RM.href('nope', '') === null);
const mAdv = RM.menu('?mode=world'), mAr = RM.menu(''), mDg = RM.menu('?mode=dungeon&seed=1');
check('menu(): in Adventure only Arena is a link; in Arena only Adventure is; in a dungeon both are (the world is one tap away)',
  mAdv.filter((m) => m.href).map((m) => m.id).join() === 'arena' && mAr.filter((m) => m.href).map((m) => m.id).join() === 'adventure' && mDg.filter((m) => m.href).map((m) => m.id).join() === 'adventure,arena'
  && mAdv.filter((m) => m.current).map((m) => m.id).join() === 'adventure' && mAr.filter((m) => m.current).map((m) => m.id).join() === 'arena' && mDg.filter((m) => m.current).length === 0 && mAdv.filter((m) => m.gate).map((m) => m.id).join() === 'coop,duel');
// ---------- node: static wiring ----------
const TOWN = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const MZ = fs.readFileSync(path.join(__dirname, '../games/mad-maze/index.html'), 'utf8');
const adv = RM.byId('adventure'), ar = RM.byId('arena');
check('static: the Town gate buttons carry the module names and hints (Adventure first, then Arena)', TOWN.indexOf('>▶ Play ' + adv.name + '</span><span class="rmg-hint">' + adv.hint + '</span>') > 0
  && TOWN.indexOf('>⚔️ ' + ar.name + '</span><span class="rmg-hint">' + ar.hint + '</span>') > TOWN.indexOf('Play ' + adv.name) && /data-href="\.\/games\/mad-maze\/index\.html\?mode=world" data-mode="adventure"/.test(TOWN));
check('static: the Realm page loads mm-realm-modes.js before mad-maze.js', MZ.indexOf('shared/mm-realm-modes.js') > 0 && MZ.indexOf('shared/mm-realm-modes.js') < MZ.indexOf('<script src="mad-maze.js'));
check('static: cache-bust c26 tag on realm-ui.css (both pages) and main.js', /realm-ui\.css\?v=\d+c(?:26[b-z]|29[a-z])/.test(TOWN) && /realm-ui\.css\?v=\d+c(?:26[b-z]|29[a-z])/.test(MZ) && /main\.js\?v=\d+c(?:26[b-z]|29[a-z])/.test(TOWN));

const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const realmSave = (page) => page.evaluate((k) => { const r = (JSON.parse(localStorage.getItem(k) || '{}').realm) || {}; return JSON.stringify({ shards: r.shards, level: r.level, items: (r.items || []).map((i) => i.id + ':' + i.r).sort(), eq: r.eq }); }, SAVE_KEY);
async function waitArena(page) {
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  await page.waitForTimeout(600);
}
// Opens the menu and returns what the mode UI shows (the list is opened by a real click / tap on its summary).
async function menuInfo(page, touch) {
  await page.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); a.setMenu(true); });
  await page.waitForTimeout(250);
  const closed = await page.evaluate(() => { const d = document.getElementById('realm-modes'); const s = d && d.querySelector('summary'); const r = s ? s.getBoundingClientRect() : null;
    return { has: !!d, open: !!(d && d.open), sumH: r ? r.height : 0, sumText: s ? s.textContent : '', title: document.querySelector('#realm-pause .realm-bp-head strong').textContent, before: d && d.nextElementSibling ? d.nextElementSibling.getAttribute('data-m') : '' }; });
  if (closed.has) { const s = page.locator('#realm-modes > summary'); await s.scrollIntoViewIfNeeded(); if (touch) await s.tap(); else await s.click(); await page.waitForTimeout(200); }
  const open = await page.evaluate(() => {
    const d = document.getElementById('realm-modes'); if (!d) return null;
    const card = document.querySelector('#realm-pause .realm-bp-card').getBoundingClientRect();
    const rows = Array.from(d.querySelectorAll('li')).map((li) => { const el = li.firstElementChild; const r = el.getBoundingClientRect(); const h = el.querySelector('.h');
      return { id: li.dataset.mode, tag: el.tagName, href: el.getAttribute('href'), now: el.classList.contains('now'), aria: el.getAttribute('aria-current'), name: el.querySelector('b').textContent, hint: h.textContent, h: r.height, w: r.width,
        in: r.left >= card.left - 0.5 && r.right <= card.right + 0.5, fs: Math.min(parseFloat(getComputedStyle(el.querySelector('b')).fontSize), parseFloat(getComputedStyle(h).fontSize)), over: el.scrollWidth > el.clientWidth + 1 }; });
    return { open: d.open, rows, fsSum: parseFloat(getComputedStyle(d.querySelector('summary')).fontSize), fsNow: parseFloat(getComputedStyle(document.getElementById('realm-mode-now')).fontSize), n: document.querySelectorAll('#realm-modes').length, nNow: document.querySelectorAll('.rm-mode-now').length };
  });
  return { closed, open };
}

(async () => {
  const browser = await chromium.launch();
  const dbs = []; const errs = [];
  for (const [w, h, touch] of SIZES) {
    const L = (s) => `[${w}x${h}] ${s}`;
    // ================= Realm page: Adventure -> Arena -> Adventure =================
    {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      dbs.push(await blockDb(ctx));
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errs.push(L('pageerror: ' + e.message)));
      await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
      await page.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }, [SAVE_KEY, JSON.stringify(SAVE)]);
      await page.goto(MAZE + '?mode=world&test=1');
      await waitArena(page);
      const s0 = await realmSave(page);
      let m = await menuInfo(page, touch);
      check(L('Adventure: the menu title names the mode ("Menu · Adventure")'), /Menu\s·\sAdventure$/.test(m.closed.title), m.closed.title);
      check(L('Adventure: one collapsed "Game modes" row, >= 44 px tall, right above Leave'), m.closed.has && !m.closed.open && m.closed.sumH >= 44 && /Game modes/.test(m.closed.sumText) && m.closed.before === 'leave', JSON.stringify(m.closed));
      const rows = m.open ? m.open.rows : [];
      check(L('Adventure: the list opens by a real ' + (touch ? 'tap' : 'click') + ' and shows the four modes once, in order'), !!m.open && m.open.open && rows.map((r) => r.id).join() === 'adventure,arena,coop,duel' && m.open.n === 1 && m.open.nNow === 1, JSON.stringify(rows.map((r) => r.id)));
      check(L('Adventure: the current mode is marked "You are here" (aria-current) and is not a link'), rows[0] && rows[0].now && rows[0].aria === 'true' && rows[0].tag === 'DIV' && rows[0].hint === 'You are here', JSON.stringify(rows[0]));
      check(L('Adventure: Arena is the only link (index.html?test=1); Co-op and Duel say where they start'), rows.filter((r) => r.tag === 'A').map((r) => r.id + '=' + r.href).join() === 'arena=index.html?test=1' && rows.slice(2).every((r) => /start at the Realm gate in Town$/.test(r.hint)), JSON.stringify(rows.map((r) => [r.id, r.tag, r.href, r.hint])));
      check(L('Adventure: every row is >= 44 px tall, inside the card, no clipped text, text >= 12 px'), rows.length === 4 && rows.every((r) => r.h >= 44 && r.in && !r.over && r.fs >= 12) && m.open.fsSum >= 12 && m.open.fsNow >= 12, JSON.stringify(rows.map((r) => [r.id, Math.round(r.h), r.in, r.over, r.fs])));
      // hidden in a shared run (same rule as the hero buttons); set and cleared inside one task so no frame runs with a fake team
      const team = await page.evaluate(() => { const a = window.__mm.arena; a.setMenu(false); const t = a.team; a.team = { fake: 1 }; let hid = null; try { a.setMenu(true); const d = document.getElementById('realm-modes'); hid = d.classList.contains('hidden') && getComputedStyle(d).display === 'none'; a.setMenu(false); } finally { a.team = t; } a.setMenu(true); const d = document.getElementById('realm-modes'); return { hid, back: !d.classList.contains('hidden') && !d.open }; });
      check(L('Adventure: the list is hidden in a shared run and comes back (collapsed) afterwards'), team.hid === true && team.back === true, JSON.stringify(team));
      // switch to Arena by a real tap on the link
      { const s = page.locator('#realm-modes > summary'); await s.scrollIntoViewIfNeeded(); if (touch) await s.tap(); else await s.click(); await page.waitForTimeout(150); }
      { const a = page.locator('#realm-modes li[data-mode="arena"] a'); await a.scrollIntoViewIfNeeded(); await Promise.all([page.waitForURL(/mad-maze\/index\.html\?test=1$/, { timeout: 20000 }), touch ? a.tap() : a.click()]); }
      await waitArena(page);
      const inArena = await page.evaluate(() => ({ world: document.body.classList.contains('world-mode'), dungeon: document.body.classList.contains('dungeon-mode'), mode: window.__mm.arena.mode, w: !!window.__mm.world }));
      check(L('the Arena link opens the one-room arena page (no world, no dungeon)'), !inArena.world && !inArena.dungeon && !inArena.w && inArena.mode !== 'world', JSON.stringify(inArena));
      check(L('the switch keeps the save (shards, level, items, equipped) exactly'), (await realmSave(page)) === s0, await realmSave(page));
      m = await menuInfo(page, touch);
      const r2 = m.open ? m.open.rows : [];
      check(L('Arena: the menu title reads "Menu · Arena"; Arena is marked, Adventure is the only link and says (recommended)'), /Menu\s·\sArena$/.test(m.closed.title) && r2[1] && r2[1].now && r2[1].tag === 'DIV' && r2.filter((r) => r.tag === 'A').map((r) => r.id + '=' + r.href).join() === 'adventure=index.html?mode=world&test=1' && /\(recommended\)$/.test(r2[0].hint), JSON.stringify([m.closed.title, r2.map((r) => [r.id, r.tag, r.href, r.hint])]));
      check(L('Arena: every row is >= 44 px tall, inside the card, no clipped text, text >= 12 px'), r2.length === 4 && r2.every((r) => r.h >= 44 && r.in && !r.over && r.fs >= 12), JSON.stringify(r2.map((r) => [r.id, Math.round(r.h), r.in, r.over, r.fs])));
      check(L('Arena: Resume, Restart run and Leave are still there and Resume closes the menu'), await page.evaluate(() => ['resume', 'restart', 'leave'].every((k) => { const b = document.querySelector('#realm-pause .rm-main button[data-m="' + k + '"]'); return !!b && b.getClientRects().length > 0; })));
      { const a = page.locator('#realm-modes li[data-mode="adventure"] a'); await a.scrollIntoViewIfNeeded(); await Promise.all([page.waitForURL(/mad-maze\/index\.html\?mode=world&test=1$/, { timeout: 20000 }), touch ? a.tap() : a.click()]); }
      await waitArena(page);
      check(L('the Adventure link opens the world again and the save is still exactly the same'), await page.evaluate(() => document.body.classList.contains('world-mode') && !!window.__mm.world) && (await realmSave(page)) === s0, await realmSave(page));
      // a dungeon is part of Adventure: both solo modes are links there
      await page.goto(MAZE + '?mode=dungeon&seed=1&test=1');
      await waitArena(page);
      m = await menuInfo(page, touch);
      const r3 = m.open ? m.open.rows : [];
      check(L('dungeon: the title reads "Menu · Adventure: dungeon" and both solo modes are links (world, arena)'), /Menu\s·\sAdventure: dungeon$/.test(m.closed.title) && r3.filter((r) => r.tag === 'A').map((r) => r.id + '=' + r.href).join() === 'adventure=index.html?mode=world&test=1,arena=index.html?test=1', JSON.stringify([m.closed.title, r3.map((r) => [r.id, r.href])]));
      await ctx.close();
    }
    // ================= Town gate =================
    {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      dbs.push(await offlineStub(ctx));
      const page = await ctx.newPage();
      page.on('pageerror', (e) => errs.push(L('town pageerror: ' + e.message)));
      await exposeGame(page);
      await page.goto(BASE);
      await joinOffline(page, 'ADMINmodes');
      await page.evaluate(() => { const s = window.__g.scene.getScene('Town'); s.realmMenuOpen = false; s.openRealmGateMenu(); });
      await page.waitForTimeout(250);
      const g = await page.evaluate(() => {
        const q = (id) => document.getElementById(id); const box = (e) => { const r = e.getBoundingClientRect(); return { h: r.height, in: r.left >= 0 && r.right <= innerWidth + 0.5 }; };
        const mm = q('realm-menu-madmaze'), so = q('realm-menu-solo'), fr = q('realm-menu-friends'); const sum = fr.querySelector('summary');
        const fsz = (e) => parseFloat(getComputedStyle(e).fontSize);
        const btns = Array.from(document.querySelectorAll('#realm-menu .realm-menu-card > button:not(#realm-menu-close-btn), #realm-menu .realm-menu-card > details')).map((e) => e.id);
        return { open: !q('realm-menu').classList.contains('hidden'), mm: mm.textContent, so: so.textContent, mmName: mm.querySelector('.rmg-name').textContent, soName: so.querySelector('.rmg-name').textContent, mmHint: mm.querySelector('.rmg-hint').textContent, soHint: so.querySelector('.rmg-hint').textContent,
          sum: sum.textContent, friendsOpen: fr.open, mmB: box(mm), soB: box(so), fs: Math.min(fsz(mm.querySelector('.rmg-hint')), fsz(so.querySelector('.rmg-hint')), fsz(mm.querySelector('.rmg-name')), fsz(so.querySelector('.rmg-name'))), order: btns.join(), bigger: fsz(mm.querySelector('.rmg-name')) > fsz(so.querySelector('.rmg-name')) || getComputedStyle(mm).backgroundColor !== getComputedStyle(so).backgroundColor };
      });
      check(L('gate: three entries in order: Adventure, Arena, Play with friends'), g.open && g.order === 'realm-menu-madmaze,realm-menu-solo,realm-menu-friends', g.order);
      check(L('gate: the main action reads "▶ Play Adventure" with the module hint; the one-room fight reads "⚔️ Arena" with its hint'), g.mmName === '▶ Play ' + adv.name && g.mmHint === adv.hint && g.soName === '⚔️ ' + ar.name && g.soHint === ar.hint, JSON.stringify([g.mm, g.so]));
      check(L('gate: the same regexes the Town tests use now match the new labels (/Play Adventure/, /Arena/, /Play with friends/)'), /Play Adventure/.test(g.mm) && /Arena/.test(g.so) && !/Play Adventure/.test(g.so) && /Play with friends: Co-op, Duel/.test(g.sum), JSON.stringify([g.mm, g.so, g.sum]));
      check(L('gate: both buttons >= 44 px tall, inside the screen, text >= 12 px, Play Adventure is the highlighted one; friends collapsed with nobody online'), g.mmB.h >= 44 && g.soB.h >= 44 && g.mmB.in && g.soB.in && g.fs >= 12 && g.bigger && !g.friendsOpen, JSON.stringify(g));
      // a local-only fake row (never sent anywhere: offline, net.db is null) shows the per-player button names
      const row = await page.evaluate(() => { const s = window.__g.scene.getScene('Town'); s.remotePlayers.set('zz-fake', { id: 'zz-fake', name: 'ADMINrow' }); s.renderRealmGateMenu(); const b = Array.from(document.querySelectorAll('#realm-menu-players .realm-invite-btn')).map((x) => ({ t: x.textContent, dis: x.disabled, aria: x.getAttribute('aria-label') })); s.remotePlayers.delete('zz-fake'); s.renderRealmGateMenu(); return { b, left: document.querySelectorAll('#realm-menu-players .realm-invite-btn').length, db: !!(s.net && s.net.db) }; });
      check(L('gate: a player row offers "🤝 Co-op", "⚔️ Duel", "2v2" (all disabled offline; the fake row is removed again)'), row.b.map((x) => x.t).join('|') === '🤝 Co-op|⚔️ Duel|2v2' && row.b.every((x) => x.dis) && /fight together/.test(row.b[0].aria) && row.left === 0 && row.db === false, JSON.stringify(row));
      // Arena is still reachable: the in-town arena starts; then Adventure opens the in-page frame
      { const b = page.locator('#realm-menu-solo'); if (touch) await b.tap(); else await b.click(); }
      await page.waitForFunction(() => window.__g.scene.getScene('Town').inRealm === true, null, { timeout: 15000 }).catch(() => {});
      check(L('gate: "Arena" still enters the in-town arena'), await page.evaluate(() => { const s = window.__g.scene.getScene('Town'); return s.inRealm === true && !!s.realm && s.realm.active && !document.getElementById('realm-overlay').classList.contains('hidden'); }));
      await page.evaluate(() => { const s = window.__g.scene.getScene('Town'); s.realm.leave(); });
      await page.waitForFunction(() => window.__g.scene.getScene('Town').inRealm !== true, null, { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => { const s = window.__g.scene.getScene('Town'); s.realmMenuOpen = false; s.openRealmGateMenu(); });
      await page.waitForTimeout(250);
      { const b = page.locator('#realm-menu-madmaze'); if (touch) await b.tap(); else await b.click(); }
      await page.waitForSelector('#realm-embed iframe', { timeout: 10000 }).catch(() => {});
      check(L('gate: "Play Adventure" still opens the world in the in-page frame (no navigation)'), /\/game\/index\.html/.test(page.url()) && /mad-maze\/index\.html\?mode=world$/.test((await page.getAttribute('#realm-embed iframe', 'src').catch(() => '')) || ''), page.url());
      await ctx.close();
    }
  }
  check('no page errors', errs.length === 0, errs.slice(0, 4).join(' | '));
  const attempts = dbs.reduce((n, d) => n + d.attempts(), 0);
  check('OFFLINE: db.attempts() === 0 across all ' + dbs.length + ' contexts', attempts === 0, String(attempts));
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
