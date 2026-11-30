// weaponCompare(uid) deltas (the row hover / long-press line) vs the real stat change after equipping, for many weapon pairs. Observation script.
const L = require('./cyc27-beta2-lib');
(async () => {
  const browser = await L.chromium.launch();
  const ids = ['wpn_bow_triple', 'wpn_bow_longshot', 'wpn_bow_leaf', 'wpn_bow_blast', 'sparkwand', 'quickwand'];
  const items = []; let n = 1; let seed = 3; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 24; i++) { const id = ids[i % ids.length]; const t = id.startsWith('wpn_') ? 1 + Math.floor(rnd() * 12) : 0; const it = { n: n++, id, r: Math.floor(rnd() * 4) }; if (t) { it.t = t; it.a = 1 + (i % 5); } if (t >= 7 && i % 2) it.f = { id: pickF(i), v: 0.1, l: 1 + (i % 7) }; items.push(it); }
  function pickF(i) { return ['keen', 'swift', 'venom', 'reach'][i % 4]; }
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 100, dust: 0, items, nextUid: 100, eq: {} });
  const p = A.page; await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const out = { sample: null, checked: 0, wrongSign: [] };
    const stats = () => { const s = a._calcStats(); return { dmg: s.dmg, rate: s.rate, crit: s.crit || 0, dps: a._gearDps(s) }; };
    const wps = a.save.items.filter((x) => { const d = a.save.items && x.id; return a.equip && true; }).map((x) => x.n);
    for (let k = 0; k < wps.length; k++) {
      const base = wps[k]; a.save.eq = { weapon: base }; if (!a.equip(base) && a.save.eq.weapon !== base) { a.save.eq = { weapon: base }; } a._afterGearChange(); const s0 = stats();
      for (let j = 0; j < wps.length; j++) { if (j === k) continue; const u = wps[j]; let c = null; try { c = a.weaponCompare(u); } catch (e) { c = null; } if (!c || c.locked) continue;
        if (!out.sample) out.sample = JSON.stringify(c).slice(0, 400);
        a.save.eq = { weapon: u }; a._afterGearChange(); const s1 = stats(); a.save.eq = { weapon: base }; a._afterGearChange();
        const ups = c.deltas.filter((x) => x.up).length, dns = c.deltas.filter((x) => !x.up).length; out.checked++;
        const dpsUp = s1.dps > s0.dps + 1e-9, dpsDn = s1.dps < s0.dps - 1e-9;
        if (dpsUp && ups === 0 && dns > 0) out.wrongSign.push(base + '->' + u + ' dps ' + s0.dps.toFixed(2) + '->' + s1.dps.toFixed(2) + ' deltas ' + c.deltas.map((x) => (x.up ? '+' : '-') + x.text).join('|'));
        if (dpsDn && dns === 0 && ups > 0) out.wrongSign.push(base + '->' + u + ' dps ' + s0.dps.toFixed(2) + '->' + s1.dps.toFixed(2) + ' deltas ' + c.deltas.map((x) => (x.up ? '+' : '-') + x.text).join('|'));
      }
    }
    out.wrongSign = out.wrongSign.slice(0, 10); return out;
  });
  L.log('compare', r); L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
