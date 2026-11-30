// Backpack row compare line ("+x% damage/s") vs real stats, clean cases: same bow, same tier, one with forged perks / levels / affix. Observation script.
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const items = [
    { n: 1, id: 'wpn_bow_triple', r: 2, t: 9, a: 1 },                                                           // worn: plain
    { n: 2, id: 'wpn_bow_triple', r: 2, t: 9, a: 1, f: { id: 'keen', v: 0.3, l: 20 }, fx: [{ id: 'venom', v: 0.3, l: 20 }, { id: 'reach', v: 0.1, l: 10 }] }, // same base + 3 levelled perks
    { n: 3, id: 'wpn_bow_triple', r: 2, t: 9, a: 2 },                                                           // other affix roll
    { n: 4, id: 'wpn_bow_triple', r: 3, t: 12, a: 1 },                                                           // better base
  ];
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 100, dust: 0, items, nextUid: 100, eq: { weapon: 1 } });
  const p = A.page; await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const out = {};
    const real = () => { const s = a._calcStats(); return { dmg: +s.dmg.toFixed(2), rate: +s.rate.toFixed(2), crit: +(s.crit || 0).toFixed(3), venom: +(s.venom || 0).toFixed(3), dps: +a._gearDps(s).toFixed(2) }; };
    out.worn1 = real();
    [2, 3, 4].forEach((u) => { const c = a.weaponCompare(u); const before = real(); a.save.eq = { weapon: u }; a._afterGearChange(); const after = real(); a.save.eq = { weapon: 1 }; a._afterGearChange(); out['row' + u] = { compareSays: c.deltas.map((x) => x.text).join(' | ') || '(no deltas)', realDpsChange: Math.round((after.dps / before.dps - 1) * 100) + '%', real: after }; });
    // the DOM line
    return out;
  });
  L.log('compare2', r);
  await p.keyboard.press('b'); await p.waitForTimeout(700);
  L.log('row text uid2', await p.evaluate(() => { const li = document.querySelector('#realm-bp-list li[data-uid="2"]'); return li ? li.innerText.replace(/\s+/g, ' ').slice(0, 500) : null; }));
  await L.shot(p, 'compare-rows');
  L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
