// Cycle 26 beta: first look at a FRESH profile in world mode and wave (arena) mode; dumps the test hook surface.
const L = require('./cyc26-beta-lib');
(async () => {
  const b = await L.chromium.launch();
  for (const q of ['?test=1&offline=1&mode=world&heropick=1', '?test=1&offline=1']) {
    const A = await L.open(b, { query: q, storage: null });
    await A.page.waitForTimeout(2500);
    await L.shot(A.page, 'explore-' + (q.includes('world') ? 'world' : 'arena'));
    const info = await A.page.evaluate(() => { const m = window.__mm || {}; const a = m.arena; const proto = a ? Object.getOwnPropertyNames(Object.getPrototypeOf(a)) : [];
      return { keys: Object.keys(m), world: m.world ? Object.keys(m.world) : null, proto, ls: Object.keys(localStorage), state: a && a.state, save: a && JSON.stringify(a.save).slice(0, 600) }; });
    console.log(q, JSON.stringify(info));
    console.log('errors', A.errors, 'db', A.db.attempts());
    await A.ctx.close();
  }
  await b.close();
})();
