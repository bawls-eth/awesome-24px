const L = require('./cyc27-b3-lib');
(async () => {
  const b = await L.chromium.launch();
  const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345&hitdbg=1', vp: { width: 1280, height: 720 }, storage: L.seeded('ranger', 20, { shards: 500, items: [], nextUid: 5, eq: {} }) });
  await A.page.waitForTimeout(2500);
  await L.shot(A.page, 'explore');
  const info = await A.page.evaluate(() => { const m = window.__mm; const a = m.arena; return { keys: Object.keys(m), world: Object.keys(m.world || {}), proto: Object.getOwnPropertyNames(Object.getPrototypeOf(a)).filter(n=>/spawn|art|hero|boss|dash|ability|freeze|pause/i.test(n)), canvas: [...document.querySelectorAll('canvas')].map(c=>c.id+' '+c.width+'x'+c.height+' '+c.getBoundingClientRect().width), player: {x:a.player.x,y:a.player.y}, ha: Object.keys(window.__heroArt||{}) }; });
  console.log(JSON.stringify(info));
  console.log(A.errors, A.db.attempts());
  await b.close();
})();
