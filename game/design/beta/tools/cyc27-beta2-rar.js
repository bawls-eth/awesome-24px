// stat per rarity per tier (what a combine buys) and DPS/time-to-kill of a stack through the real _calcStats. Observation script.
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
(async () => {
  const browser = await L.chromium.launch();
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 1e7, dust: 1e8, items: [], nextUid: 1, eq: {} });
  const p = A.page; await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const G = window.MMGear; const out = { rar: [], stack: [] };
    const put = (it) => { it.n = a.save.nextUid++; a.save.items.push(it); return it.n; };
    for (const t of [1, 5, 9, 12]) for (let rr = 0; rr <= 3; rr++) {
      const w = put({ id: t < 7 ? 'wpn_bow_triple' : 'wpn_bow_triple', r: rr, t, a: 1 }); const ar = put({ id: G.armorId('light', t), r: rr, t, a: 1 });
      out.rar.push('T' + t + ' r' + rr + ' W[' + a._itemText(a.save.items.find((x) => x.n === w)) + '] A[' + a._itemText(a.save.items.find((x) => x.n === ar)) + ']');
    }
    a.save.items = [];
    // stacking: T12 Epic bow, add perks one by one and level to see DPS and a TTK proxy
    const n = put({ id: 'wpn_bow_triple', r: 3, t: 12, a: 1 }); a.save.eq.weapon = n; a._calcStats();
    let uid = n; const dps = () => +a._gearDps(a._calcStats()).toFixed(2); out.stack.push(['base', dps()]);
    const add = (id) => { const o = a.forgeAddOptions(uid); const x = o.opts.find((y) => y.id === id); if (!x) return 'none:' + id; const nn = a.forgeAdd(uid, id); if (nn) uid = nn; return nn ? 'ok' : 'fail'; };
    ['keen', 'swift', 'venom'].forEach((id) => { const res = add(id); out.stack.push(['add ' + id + ' ' + res, dps()]); });
    for (let lv = 2; lv <= 50; lv++) { let any = false; for (let ix = 0; ix < 3; ix++) { const o = a.forgeLevelOptions(uid); const x = o && o.find((y) => y.index === ix); if (x && x.next !== null && x.l < lv) { const nn = a.forgeLevelUp(uid, ix); if (nn) { uid = nn; any = true; } } } if ([2, 5, 10, 20, 30, 40, 50].indexOf(lv) >= 0) out.stack.push(['all perks Lv' + lv, dps(), 'dust used ' + (1e8 - a.save.dust)]); }
    const st = a._calcStats(); out.final = { dmg: st.dmg, rate: st.rate, crit: st.crit, venom: st.venom };
    return out;
  });
  r.rar.forEach((x) => console.log(x)); console.log(JSON.stringify(r.stack)); console.log(JSON.stringify(r.final));
  L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
