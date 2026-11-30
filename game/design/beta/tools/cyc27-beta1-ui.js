// Cycle 27 beta1: UI audit of every Realm panel a new player opens, at 390x844 touch and 1280x720: text < 12 px, targets < 44 px, horizontal overflow,
// goal-line text at several levels. Fresh storage, Frostcaller, Lv 1 / 8 / 20 (arena._gainXp fast-forward). Offline.
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta1-ui.js
const L = require('./cyc27-beta1-lib');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const goals = (p) => p.evaluate(() => { const vis = (e) => !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; return [...document.querySelectorAll('[id*="goal"],#realm-banner,#mm-coach,#rw-jhint')].filter(vis).map((e) => e.id + ': ' + e.innerText.replace(/\s+/g, ' ').slice(0, 160)); });
(async () => {
  const b = await L.chromium.launch();
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) { const tag = vp.width;
    const items = [{ n: 1, id: 'wpn_bow_triple', r: 1, t: 4, a: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'heartcharm', r: 0 }, { n: 4, id: 'wardring', r: 1 }];
    const A = await L.open(b, { vp, query: '?test=1&offline=1&mode=world&heropick=1&seed=12345&tutorial=1', storage: null }); const p = A.page; await p.waitForTimeout(1500);
    await p.click('button:has-text("Thicket Ranger")'); await p.waitForTimeout(900);
    log('goal lv1 ' + tag, await goals(p));
    await p.evaluate((it) => { const a = window.__mm.arena; it.forEach((x) => a.collectItem(x.id, x.r, null, false)); a.save.shards += 300; a.save.dust = 40; }, items);
    for (const lv of [8, 20]) { await p.evaluate((t) => { const a = window.__mm.arena; let g = 0; while (a.save.level < t && g++ < 9999) a._gainXp(20); }, lv); await p.waitForTimeout(500); log('goal lv' + lv + ' ' + tag, await goals(p)); }
    const panels = [['backpack', 'realm-bp-btn'], ['board', 'realm-board-btn'], ['menu', 'realm-menu-btn']];
    for (const [name, id] of panels) { await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); document.querySelectorAll('[role=dialog]:not(.hidden) button[id$="close"], #realm-pause:not(.hidden) #realm-menu-close').forEach((x) => x.click()); }); await p.waitForTimeout(300);
      await p.click('#' + id).catch((e) => log(name + ' click fail ' + tag, String(e.message).split('\n')[0])); await p.waitForTimeout(700); await L.shot(p, 'ui-' + name + '-' + tag);
      log('panel ' + name + ' ' + tag, await L.layout(p, 'body')); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); ['realm-backpack', 'realm-board', 'realm-pause'].forEach((i) => { const e = document.getElementById(i); if (e) e.classList.add('hidden'); }); }); }
    for (const sel of ['#realm-leave-btn', '#mm-gear-btn', '.hp-tag']) { const n = await p.$$eval(sel, (es) => es.map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); })); log('target ' + sel + ' ' + tag, n); }
    log('errors ' + tag, A.errors); log('db', A.db.attempts()); await A.ctx.close();
  }
  await b.close();
})();
