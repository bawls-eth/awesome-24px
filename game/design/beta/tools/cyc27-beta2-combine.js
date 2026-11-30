// combine / equip / class lock / level gate scenario battery through the game API (prints plan + result). Observation script.
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
(async () => {
  const browser = await L.chromium.launch();
  const sc = {
    'A rare+2common weapons': [{ n: 1, id: 'wpn_bow_triple', r: 2, t: 9, a: 1 }, { n: 2, id: 'sparkwand', r: 0 }, { n: 3, id: 'quickwand', r: 0 }],
    'B epic + 3 rares (click a rare)': [{ n: 1, id: 'heartcharm', r: 3 }, { n: 2, id: 'heartcharm', r: 2 }, { n: 3, id: 'swiftcharm', r: 2 }, { n: 4, id: 'luckring', r: 2 }].slice(0, 2).concat([{ n: 3, id: 'heartcharm', r: 2 }, { n: 4, id: 'heartcharm', r: 2 }]),
    'C 3 epics': [{ n: 1, id: 'heartcharm', r: 3 }, { n: 2, id: 'heartcharm', r: 3 }, { n: 3, id: 'heartcharm', r: 3 }],
    'D epic + 2 commons (rows)': [{ n: 1, id: 'heartcharm', r: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'heartcharm', r: 0 }],
    'E forged T9 Rare (lv perks) + plain T12 Rare + common, weapons': [{ n: 1, id: 'wpn_bow_longshot', r: 2, t: 9, a: 1, f: { id: 'keen', v: 0.2, l: 9 } }, { n: 2, id: 'wpn_bow_triple', r: 2, t: 12, a: 2 }, { n: 3, id: 'wpn_bow_leaf', r: 0, t: 1, a: 3 }],
    'F worn weapon T12 Epic-level-gated at hero Lv 5': [{ n: 1, id: 'wpn_bow_longshot', r: 2, t: 9, a: 1 }, { n: 2, id: 'wpn_bow_triple', r: 1, t: 1, a: 2 }, { n: 3, id: 'wpn_bow_leaf', r: 1, t: 1, a: 3 }],
    'G armour: heavy (class-locked) x3 for a ranger': [{ n: 1, id: G.armorId('heavy', 5), r: 1, t: 5, a: 1 }, { n: 2, id: G.armorId('heavy', 5), r: 1, t: 5, a: 1 }, { n: 3, id: G.armorId('heavy', 5), r: 1, t: 5, a: 1 }],
    'H worn armour T5 + T1 + T1 (worn is best)': [{ n: 1, id: G.armorId('light', 5), r: 1, t: 5, a: 1 }, { n: 2, id: G.armorId('light', 1), r: 1, t: 1, a: 1 }, { n: 3, id: G.armorId('light', 1), r: 1, t: 1, a: 1 }],
  };
  const eqs = { 'A rare+2common weapons': { weapon: 1 }, 'E forged T9 Rare (lv perks) + plain T12 Rare + common, weapons': { weapon: 1 }, 'H worn armour T5 + T1 + T1 (worn is best)': { armor: 1 }, 'F worn weapon T12 Epic-level-gated at hero Lv 5': { weapon: 2 } };
  for (const k of Object.keys(sc)) {
    const lv = k[0] === 'F' ? 5 : 20;
    const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', lv, { shards: 1000, dust: 100, items: sc[k], nextUid: 50, eq: eqs[k] || {} });
    const p = A.page; await p.waitForTimeout(1200);
    const r = await p.evaluate(() => {
      const a = window.__mm.arena; const nm = (x) => x.n + ':' + x.id.replace(/^(wpn_|arm_)/, '') + ' r' + x.r + (x.t ? ' T' + x.t : '') + (x.f ? ' f' + (x.f.l || 1) : '');
      const out = { before: a.save.items.map(nm), eq0: Object.assign({}, a.save.eq), stats0: (() => { const s = a._calcStats(); return { dmg: +s.dmg.toFixed(2), hp: Math.round(s.maxHp) }; })() };
      const rows = {};
      a.save.items.forEach((it) => { const c = a.combinable(it.n); rows[it.n] = c ? { blocked: c.blocked || false, keep: c.keep && c.keep.n, spend: c.spend && c.spend.map((x) => x.n), wear: c.wear, to: c.to, sure: a.combineNeedsConfirm(it.n).map((e) => e.n + ':' + e.why.join('/')) } : null; });
      out.plan = rows;
      const first = a.save.items[0].n; const ok = a.combine(first);
      out.did = ok; out.after = a.save.items.map(nm); out.eq1 = Object.assign({}, a.save.eq); const s = a._calcStats(); out.stats1 = { dmg: +s.dmg.toFixed(2), hp: Math.round(s.maxHp) };
      return out;
    });
    L.log(k, r); L.log('  errs', A.errors);
    await A.ctx.close();
  }
  await browser.close();
})();
