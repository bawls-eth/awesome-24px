// dust faucet / forge cost probe (API only, observation).
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 30, { shards: 100000, dust: 0, items: [], nextUid: 1, eq: {} });
  const p = A.page; await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const out = {};
    // dust yield of every tier/rarity via salvageInfo on synthetic items
    const G = window.MMGear, F = window.MMGearForge;
    out.hasG = !!G; out.hasF = !!F;
    const tab = [];
    for (let t = 1; t <= 12; t++) for (let r = 0; r <= 3; r++) {
      const arm = G.armorId('light', t);
      a.save.items.push({ n: 1000 + t * 10 + r, id: arm, r, t, a: 1 });
      const info = a.salvageInfo(1000 + t * 10 + r);
      tab.push([t, r, info ? info.dust : null, a.salvageInfo ? 1 : 0, (G.sellValue ? G.sellValue(r, t) : null)]);
    }
    out.salv = tab.filter((x) => x[1] === 0 || x[1] === 3).map((x) => x.slice(0, 3).join('/') + 'sv' + x[4]).join(' ');
    // forge costs
    const costs = [];
    for (let t = 7; t <= 12; t++) for (let r = 0; r <= 3; r++) { try { const c = F.levelCost(t, r, 0); const c1 = F.levelCost(t, r, 1); const tot = F.levelCostTotal(t, r, 1, 50); costs.push(t + '/' + r + ' add ' + c.dust + 'd+' + c.shards + 's lv2 ' + c1.dust + 'd+' + c1.shards + 's to50 ' + tot.dust + 'd+' + tot.shards + 's'); } catch (e) { costs.push(t + '/' + r + ' ERR ' + e.message); } }
    out.costs = costs;
    out.fkeys = Object.keys(F);
    return out;
  });
  L.log('dust', r);
  await A.ctx.close(); await browser.close();
})();
