// Cycle 27 beta1: the SECOND hero of a Lv 20 Realm account (class-unlock journey). Fresh -> ranger Lv 20 (_gainXp fast-forward, Realm gear bought/seeded the way
// a real run drops it), then "+ New hero" Frostcaller. Looks at: hero level vs realm level, gear gates, abilities, xp per grant, how fast hero 2 levels,
// and which locked classes open. Offline.
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta1-second.js
const L = require('./cyc27-beta1-lib');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  const items = [{ n: 1, id: 'wpn_bow_triple', r: 2, t: 8, a: 3 }, { n: 2, id: 'arm_light_storm', r: 2, t: 8 }, { n: 3, id: 'swiftcharm', r: 1 }, { n: 4, id: 'wardring', r: 2 }, { n: 5, id: 'wpn_quickwand', r: 2 }];
  const A = await L.open(b, { vp: { width: 1280, height: 720 }, query: '?test=1&offline=1&mode=world&seed=12345&heropick=1', storage: L.seeded('ranger', 20, { items, nextUid: 9, eq: { weapon: 1, armor: 2, charm: 3, ring: 4 }, shards: 500, dust: 40 }) });
  const p = A.page; await p.waitForTimeout(1500);
  const snap = () => p.evaluate(() => { const a = window.__mm.arena; const r = JSON.parse(localStorage.getItem('pixeltown-mm-v1')); const c = a._calcStats(); return { cls: a.heroClass(), realmLv: a.save.level, heroLv: a.heroLevel(), heroes: r.heroes.map((h) => h.cls + ':' + h.level + '/' + (h.rx || 0)), eq: a.save.eq, eqOk: a.save.items.map((x) => x.id + ':t' + (x.t || 0) + ':' + (a._gearOk ? a._gearOk(x) : '?')), dmg: Math.round(c.dmg * 100) / 100, hp: c.maxHp, abil: [0, 1, 2, 3].map((i) => a.abilityUnlocked(i)) }; });
  log('seeded ranger', await snap());
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.click('#realm-pause button:has-text("Pick hero")'); await p.waitForTimeout(500);
  await p.click('button[data-newhero]'); await p.waitForTimeout(500); await p.click('#realm-hero button:has-text("Frostcaller")'); await p.waitForTimeout(900);
  log('after Frostcaller created', await snap()); await L.shot(p, 'second-hero-panel');
  const dials = await p.evaluate(() => [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getClientRects().length && !e.classList.contains('hidden')).map((e) => e.id)); log('dialogs', dials);
  await p.evaluate(() => { const a = window.__mm.arena; a.setPaused(false); });
  const rows = [];
  for (let i = 0; i < 12; i++) { await p.evaluate(() => { const a = window.__mm.arena; for (let k = 0; k < 20; k++) a._gainXp(60); a.flushSave && a.flushSave(); }); await p.waitForTimeout(300); const s = await snap(); rows.push([i * 1200 + 1200, s.realmLv, s.heroLv, s.heroes.join(' ')]); }
  log('xp grants vs hero level (each row = +1200 xp)', rows);
  log('final', await snap());
  log('xp needed for hero lv1..20 (rmXpNeeded)', await p.evaluate(() => (typeof rmXpNeeded === 'function' ? [1, 5, 10, 19].map(rmXpNeeded) : (window.MMProfile && MMProfile.realmXpNeeded ? 'api' : 'n/a'))));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.click('#realm-pause button:has-text("Pick hero")'); await p.waitForTimeout(500);
  await p.click('#realm-hero button:has-text("Thicket Ranger")'); await p.waitForTimeout(900); log('switched back to ranger', await snap());
  log('errors', A.errors); log('db', A.db.attempts());
  await b.close();
})();
