// panel numbers vs real arena stats: forge "Damage/s a -> b" and armour "HP/guard/resist -> ..." predicted by forgeLevelOptions vs what _calcStats says after the real forgeLevelUp; noGain flags vs reality.
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
(async () => {
  const browser = await L.chromium.launch();
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 40, { shards: 1e7, dust: 1e7, items: [], nextUid: 1, eq: {} });
  const p = A.page; await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const a = window.__mm.arena; const G = window.MMGear; const out = { mism: [], noGainWrong: [], checked: 0, dpsDown: [] }; let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; const pick = (x) => x[Math.floor(rnd() * x.length)];
    const put = (it) => { it.n = a.save.nextUid++; a.save.items.push(it); return it.n; };
    const realDps = () => a._gearDps(a._calcStats());
    for (let k = 0; k < 40; k++) {
      a.save.items = []; a.save.eq = {};
      const t = 7 + Math.floor(rnd() * 6), r = Math.floor(rnd() * 4), isArm = k % 3 === 0;
      let uid = put(isArm ? { id: G.armorId(pick(['light', 'medium', 'heavy']), t), r, t, a: 1 } : { id: pick(['wpn_bow_triple', 'wpn_bow_longshot', 'wpn_bow_leaf', 'wpn_bow_blast']), r, t, a: 1 + Math.floor(rnd() * 5) });
      a.save.eq[isArm ? 'armor' : 'weapon'] = uid;
      // add perks
      for (let i = 0; i < 3; i++) { const o = a.forgeAddOptions(uid); if (!o || !o.opts.length) break; const nn = a.forgeAdd(uid, pick(o.opts).id); if (nn) uid = nn; }
      for (let step = 0; step < 25; step++) {
        const opts = a.forgeLevelOptions(uid); if (!opts || !opts.length) break; const x = pick(opts); if (x.next === null || !x.afford) continue;
        const d0 = isArm ? JSON.stringify(a._defWith(uid, null)) : realDps(); const st0 = JSON.stringify(Object.fromEntries(Object.entries(a._calcStats()).filter(([, v]) => typeof v === 'number')));
        const nn = a.forgeLevelUp(uid, x.index); if (!nn) { out.mism.push('levelUp failed ' + JSON.stringify([t, r, x.l])); break; }
        uid = nn; out.checked++;
        const real = isArm ? JSON.stringify(a._defWith(uid, null)) : realDps(); const st1 = JSON.stringify(Object.fromEntries(Object.entries(a._calcStats()).filter(([, v]) => typeof v === 'number')));
        if (isArm) { if (real !== JSON.stringify(x.defNext)) out.mism.push('arm T' + t + ' r' + r + ' ' + x.id + ' Lv' + x.l + ' pred ' + JSON.stringify(x.defNext) + ' real ' + real); if (x.noGain !== (d0 === real)) out.noGainWrong.push('arm ' + x.id + ' L' + x.l + ' flag ' + x.noGain + ' real change ' + (d0 !== real)); }
        else { if (Math.abs(real - x.dpsNext) > 1e-6 * Math.max(1, real)) out.mism.push('wpn T' + t + ' r' + r + ' ' + x.id + ' Lv' + x.l + ' pred ' + x.dpsNext.toFixed(3) + ' real ' + real.toFixed(3)); if (!!x.noGain !== (st0 === st1)) out.noGainWrong.push('wpn ' + x.id + ' L' + x.l + ' flag ' + !!x.noGain + ' stats ' + (st0 === st1 ? 'identical' : 'changed')); if (real < d0 - 1e-9) out.dpsDown.push('wpn ' + x.id + ' Lv' + x.l + ' ' + d0.toFixed(2) + '->' + real.toFixed(2)); }
      }
    }
    out.mism = out.mism.slice(0, 12); out.noGainWrong = out.noGainWrong.slice(0, 12); out.dpsDown = out.dpsDown.slice(0, 12);
    return out;
  });
  L.log('numbers', r); L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
