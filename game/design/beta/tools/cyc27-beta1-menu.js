// Cycle 27 beta1: why did a real click on #realm-menu-btn time out at 390x844 after levelling to Lv 20? What element sits on top? Offline.
const L = require('./cyc27-beta1-lib');
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  const A = await L.open(b, { vp: { width: 390, height: 844 }, query: '?test=1&offline=1&mode=world&heropick=1&seed=12345&tutorial=1', storage: null }); const p = A.page; await p.waitForTimeout(1500);
  await p.click('button:has-text("Thicket Ranger")'); await p.waitForTimeout(900);
  const probe = (tag) => p.evaluate(() => { const e = document.getElementById('realm-menu-btn'); const r = e.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const top = document.elementFromPoint(cx, cy); const a = window.__mm.arena; return { rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], top: top === e ? 'self' : (top ? (top.id || top.className || top.tagName) + ' | ' + top.innerText.replace(/\s+/g, ' ').slice(0, 80) : null), paused: a.paused, openDialogs: [...document.querySelectorAll('[role=dialog]')].filter((x) => x.getClientRects().length && !x.classList.contains('hidden')).map((x) => x.id) }; });
  log('at start', await probe());
  for (const lv of [3, 5, 8, 20]) { await p.evaluate((t) => { const a = window.__mm.arena; let g = 0; while (a.save.level < t && g++ < 9999) a._gainXp(20); }, lv); await p.waitForTimeout(400); log('lv' + lv, await probe()); }
  await p.waitForTimeout(4000); log('after 4 s', await probe());
  await p.evaluate(() => { const a = window.__mm.arena; a.collectItem('heartcharm', 0, null, false); }); await p.waitForTimeout(500); log('after pickup', await probe()); await L.shot(p, 'menu-overlap-390');
  await p.tap('#realm-menu-btn', { timeout: 4000 }).then(() => log('tap ok', 1)).catch((e) => log('tap fail', String(e.message).split('\n').slice(0, 6)));
  log('errors', A.errors); await b.close();
})();
