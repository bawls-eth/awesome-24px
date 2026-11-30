// MMGearStack (cycle 17, owner request "Realm should stack armour and weapon upgrades"): the one pure function that adds every gear source together.
// Every equipped piece and every upgrade on it is a SOURCE ({ key: value }): the armor piece (hp / guard / speed / status), each item's rolled affixes,
// its forged affix (reforge), the set bonuses (Banded, Dread pair), the weapon tier bonus and the classic charm / ring stats. stack() sums them per key
// (additive, order-independent: each key's values are sorted before they are added), clamps every key at 0 (speed may go negative: heavy armor),
// then caps the weapon power affixes (keen / swift / venom / blast) on the SUMMED list (beta/cycle17-stacking.md 2.1 rule 3):
//  - power product P = MMGearAffix.value of the summed power affixes; knee = the product of the existing per-item power caps (MMGearAffix.cap(t)) of the
//    pieces that carry power (a T7+ weapon, a signature relic), so everything that fitted before is untouched and a relic pair is never nerfed;
//  - above the knee: P' = knee + room x (1 - exp(-(P - knee) / room)), room = (knee - 1) x headroom (< knee + room, monotonic). Cycle 23 (owner: "Raise
//    it."): the default headroom is 0.14 (was 0, P' = min(P, knee)), so a forged power perk or a second power source on a capped weapon still adds: T12
//    1.14 -> 1.1596, T9-10 1.10 -> 1.114, T7-8 1.06 -> 1.0684. 0.14 is the largest headroom whose stacked T12 Epic DPS ratio stays >= 0.02 under the
//    1.9 pin for every class with 1-3 forged perks (beta/cycle23-systems.md, tools/power-headroom-sim.js); `opts.headroom: 0` is the old hard cap;
//  - the power affixes are scaled pro rata (the MMGearAffix.roll rule) so their product is P'. Other hard caps are in HARD (crit 50%, resist 40%, pierce 3);
//    HP / vital / guard / speed / mend go through D's knee-and-ceiling CURVES (identity up to today's best-in-slot).
// Before cycle 17 an over-cap forged affix (review F6) and the Dread pair boost were trimmed against the weapon's OWN rolls, often to 0 (the upgrade was
// lost); now they join the summed list and the one cap is shared pro rata, so every source contributes.
// ?stack=0 (isOn) restores that old path exactly: realm.js then never calls this module.
// Pure: no DOM, no clock, no Math.random; frozen output; hostile input is skipped; inputs are never mutated.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MMGearStack = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const CAPS = Object.freeze([1.06, 1.10, 1.14]); // = MMGearAffix.CAPS (T7-8, T9-10, T11-12); checked by the node test
  const HEADROOM = 0.14; // cycle 23 (was 0, D beta/cycle17-stacking.md 2.2): stacked T12 Epic / old Epic Spark Wand worst class 1.851 -> 1.879 (pin <= 1.9)
  // Per-stat knee H (today's best-in-slot: one T12 Epic weapon + armour + sets, measured by D in beta/cycle17-stacking.md 2.2) and ceiling C. Identity up
  // to H, so no loadout reachable today changes; soft above it, always < C. `with` folds a second key into the same curve (scaled pro rata);
  // `floor` is the lowest total (speed: heavy stacks never stall the hero).
  const CURVES = Object.freeze({
    hp: Object.freeze({ H: 112, C: 128.8 }), vital: Object.freeze({ H: 0.16, C: 0.184 }), guard: Object.freeze({ H: 11, C: 12.65, with: 'ward' }),
    speed: Object.freeze({ H: 24, C: 27.6, with: 'fleet', floor: -12 }), mend: Object.freeze({ H: 1.2, C: 1.38 }),
  });
  const POWER_IDS = Object.freeze(['keen', 'swift', 'venom', 'blast']);
  const KEYS = Object.freeze(['keen', 'blast', 'venom', 'swift', 'reach', 'leech', 'pierce', 'vital', 'ward', 'fleet', 'resist', 'mend', 'hp', 'guard', 'speed', 'status', 'dmg', 'rate', 'shards', 'xp', 'iframes']);
  const SIGNED = Object.freeze(['speed']); // armor speed may be negative (heavy armor); every other key is floored at 0
  const HARD = Object.freeze({ keen: 0.5, resist: 0.4, pierce: 3 }); // the existing hard caps (crit 50%, resist 40%, pierce 3); realm.js applies them too
  // cycle 24 (owner: weapon perks stack as levels "to max weapons to very high levels"): a source may carry `lv` = { key: value }, the EXTRA value of
  // forge-levelled weapon perks above their level-1 value (MMGearForge levels). It is added AFTER the normal power soft cap, so every source that is not a
  // levelled perk is capped exactly as before (knee, HEADROOM 0.14), and the power product with the level excess has its own explicit ceiling LEVEL_CEIL.
  // Then the same HARD caps (crit 50%, pierce 3, ...) apply to the totals. No `lv` source = byte-identical output to cycle 23.
  const LEVEL_CEIL = 1.9; // weapon power product ceiling for forge-levelled weapons on the CAPPED path only (opts.uncapped skips it)
  // cycle 24 owner decision "There shouldn't be a cap on dps": opts.uncapped (what realm.js passes with stacking on) removes every weapon POWER limit: no
  // knee / headroom soft cap, no LEVEL_CEIL, every keen / swift / venom / blast source adds fully. Only mechanic limits stay (UNCAPPED_HARD: crit chance
  // <= 100%, resist <= 40% per status, pierce 3) plus numeric safety: every total is finite and clamped to +-SAFE_MAX, so no NaN / Infinity / overflow.
  const UNCAPPED_HARD = Object.freeze({ keen: 1, resist: 0.4, pierce: 3 });
  const SAFE_MAX = 1e9;
  const isInt = (v) => num(v) && Math.floor(v) === v;
  function capOf(t) { return isInt(t) && t >= 7 && t <= 12 ? CAPS[t >= 11 ? 2 : t >= 9 ? 1 : 0] : 1; }
  // knee(tiers) -> the product of the per-item power caps of the power-carrying pieces (1 with none).
  function knee(tiers) {
    if (!Array.isArray(tiers)) return 1;
    let k = 1; tiers.slice(0, 8).forEach((t) => { k *= capOf(t); });
    return k;
  }
  function factor(id, v) {
    switch (id) {
      case 'keen': case 'swift': return 1 + v;
      case 'venom': return 1 + 0.5 * v;
      case 'blast': return 1 + Math.min(0.45, 0.25 * 0.30 * (v / 24));
      default: return 1;
    }
  }
  // power(totals) -> the weapon power product of the summed power affixes (same weights as MMGearAffix.value).
  function power(tot) {
    let p = 1; if (!tot || typeof tot !== 'object') return p;
    POWER_IDS.forEach((k) => { if (has(tot, k) && num(tot[k]) && tot[k] > 0) p *= factor(k, tot[k]); });
    return p;
  }
  // soft(P, k, headroom?) -> the soft-capped product (identity at or below k; < k + (k - 1) x headroom above it).
  function soft(P, k, hr) {
    const h = num(hr) && hr >= 0 ? hr : HEADROOM;
    if (!num(P) || !num(k) || k < 1 || P <= k) return num(P) ? Math.max(1, P) : 1;
    const room = (k - 1) * h;
    if (room <= 0) return k;
    return k + room * Math.min(1 - 1e-9, 1 - Math.exp(-(P - k) / room)); // the min keeps float rounding strictly under the hard cap
  }
  // eff(stat, raw) -> the knee-and-ceiling value of one stat (identity for a stat without a curve, and at or below its knee H).
  function eff(stat, raw) {
    if (!num(raw)) return 0;
    const c = typeof stat === 'string' && has(CURVES, stat) ? CURVES[stat] : null;
    if (!c) return raw;
    const x = c.floor !== undefined ? Math.max(c.floor, raw) : raw;
    if (x <= c.H) return x;
    const room = c.C - c.H;
    return c.H + room * Math.min(1 - 1e-9, 1 - Math.exp(-(x - c.H) / room));
  }
  // stack(sources, opts) -> frozen { totals, raw, power: { raw, knee, hard, eff, scale } }.
  //  sources: [{ key: number }] (unknown keys and non-finite values are skipped); opts: { knee (product, default 1), headroom }.
  //  raw = the plain sums (floored); totals = raw with the power soft cap and the HARD caps applied.
  function stack(sources, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const lists = {}; KEYS.forEach((k) => { lists[k] = []; });
    (Array.isArray(sources) ? sources.slice(0, 64) : []).forEach((s) => {
      if (!s || typeof s !== 'object' || Array.isArray(s)) return;
      KEYS.forEach((k) => { if (has(s, k) && num(s[k]) && s[k] !== 0) lists[k].push(s[k]); });
    });
    const raw = {};
    KEYS.forEach((k) => {
      const l = lists[k].sort((a, b) => a - b); let v = 0; for (let i = 0; i < l.length; i++) v += l[i];
      raw[k] = SIGNED.indexOf(k) >= 0 ? v : Math.max(0, v);
    });
    const unc = o.uncapped === true;
    KEYS.forEach((k) => { raw[k] = Math.max(-SAFE_MAX, Math.min(SAFE_MAX, raw[k])); }); // numeric safety (a no-op for every real build)
    const kn = num(o.knee) && o.knee >= 1 ? o.knee : 1, hr = num(o.headroom) && o.headroom >= 0 ? o.headroom : HEADROOM;
    const P = power(raw), pe = unc ? P : soft(P, kn, hr);
    const totals = Object.assign({}, raw);
    let scale = 1;
    if (!unc && P > kn) { // the one pro-rata scale whose product is exactly eff (bisection: power() grows with the scale)
      const at = (s) => { const t = {}; POWER_IDS.forEach((k) => { t[k] = raw[k] * s; }); return power(t); };
      let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (at(mid) <= pe) lo = mid; else hi = mid; }
      scale = lo; POWER_IDS.forEach((k) => { totals[k] = raw[k] * scale; });
      // `blast` is whole pixels everywhere else: round it to the nearest integer (never above raw), then fit the fractional power affixes
      // (keen / swift / venom) under the same product by a second pro-rata scale; if they cannot absorb it, floor blast instead.
      if (totals.blast > 0 && totals.blast !== Math.round(totals.blast)) {
        const fr = ['keen', 'swift', 'venom'];
        const fit = (b) => { const t = { blast: b }; fr.forEach((k) => { t[k] = raw[k]; }); if (power(t) <= pe) return 1; let l2 = 0, h2 = 1; for (let i = 0; i < 50; i++) { const m = (l2 + h2) / 2; fr.forEach((k) => { t[k] = raw[k] * m; }); if (power(t) <= pe) l2 = m; else h2 = m; } fr.forEach((k) => { t[k] = raw[k] * l2; }); return power(t) <= pe + 1e-12 ? l2 : -1; };
        let b = Math.min(raw.blast, Math.round(totals.blast)), s2 = fit(b);
        if (s2 < 0) { b = Math.floor(totals.blast); s2 = fit(b); }
        if (s2 >= 0) { totals.blast = b; fr.forEach((k) => { totals[k] = raw[k] * s2; }); }
      }
    }
    // cycle 24: forge-level excess (see LEVEL_CEIL)
    const lvl = {}; let lvAny = false;
    (Array.isArray(sources) ? sources.slice(0, 64) : []).forEach((s) => {
      const m = s && typeof s === 'object' && !Array.isArray(s) && s.lv && typeof s.lv === 'object' && !Array.isArray(s.lv) ? s.lv : null; if (!m) return;
      KEYS.forEach((k) => { if (has(m, k) && num(m[k]) && m[k] > 0) { (lvl[k] || (lvl[k] = [])).push(m[k]); lvAny = true; } });
    });
    let lvInfo = null;
    if (lvAny) {
      const lr = {}; Object.keys(lvl).sort().forEach((k) => { const l = lvl[k].sort((a, b) => a - b); let v = 0; l.forEach((x) => { v += x; }); lr[k] = v; });
      const base = power(totals), withLv = (sc) => { const t = {}; POWER_IDS.forEach((k) => { t[k] = totals[k] + (lr[k] || 0) * sc; }); return t; };
      const ceil = unc ? Infinity : Math.max(base, LEVEL_CEIL), Praw = power(withLv(1));
      let sc = 1;
      if (Praw > ceil) { let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (power(withLv(mid)) <= ceil) lo = mid; else hi = mid; } sc = lo; }
      POWER_IDS.forEach((k) => { if (lr[k]) totals[k] = Math.min(SAFE_MAX, totals[k] + (k === 'blast' ? Math.floor(lr[k] * sc) : lr[k] * sc)); }); // blast stays whole pixels (floored: never above the ceiling)
      Object.keys(lr).forEach((k) => { if (POWER_IDS.indexOf(k) < 0) totals[k] = Math.min(SAFE_MAX, totals[k] + lr[k]); }); // reach / leech / pierce: the hard caps below still apply
      lvInfo = Object.freeze({ raw: Praw, ceil: ceil, eff: power(totals), scale: sc, base: base });
    }
    const HC = unc ? UNCAPPED_HARD : HARD;
    Object.keys(HC).forEach((k) => { totals[k] = Math.min(HC[k], totals[k]); });
    Object.keys(CURVES).forEach((k) => { // per-stat soft caps (a folded key such as ward / fleet shares its stat's curve, pro rata)
      const c = CURVES[k], w = c.with || null, x = raw[k] + (w ? raw[w] : 0), e = eff(k, x);
      if (e === x) return;
      if (!w || x <= 0 || raw[k] <= 0 || raw[w] <= 0) { totals[k] = e - (w ? raw[w] : 0); if (w && totals[k] < 0 && x > 0) { totals[w] = e; totals[k] = 0; } return; }
      totals[k] = raw[k] * (e / x); totals[w] = raw[w] * (e / x);
    });
    // per-status resist map (`res` sources: { res: { statusId: value } }), summed per id, then the existing 40% hard cap per status
    const rm = {}; const rl = {};
    (Array.isArray(sources) ? sources.slice(0, 64) : []).forEach((s) => {
      const m = s && typeof s === 'object' && s.res && typeof s.res === 'object' && !Array.isArray(s.res) ? s.res : null; if (!m) return;
      Object.keys(m).forEach((id) => { if (/^[a-zA-Z]{1,16}$/.test(id) && num(m[id]) && m[id] > 0) (rl[id] || (rl[id] = [])).push(m[id]); });
    });
    Object.keys(rl).sort().forEach((id) => { const l = rl[id].sort((a, b) => a - b); let v = 0; l.forEach((x) => { v += x; }); rm[id] = Math.min(HARD.resist, v); });
    return Object.freeze({ totals: Object.freeze(totals), raw: Object.freeze(raw), resMap: Object.freeze(rm), power: Object.freeze({ raw: P, knee: kn, hard: unc ? Infinity : kn + (kn - 1) * hr, eff: power(totals), scale: scale, lv: lvInfo, uncapped: unc }) });
  }
  // isOn(search) -> false only for ?stack=0 (any duplicate 0 wins, like realm.js rmFlag).
  function isOn(search) {
    try { if (typeof URLSearchParams === 'undefined') return true; return new URLSearchParams(String(search || '')).getAll('stack').map((v) => String(v).trim()).indexOf('0') < 0; } catch (e) { return true; }
  }
  // cycle 25 L (late-game difficulty for uncapped DPS): the player's power is never touched; instead enemy / boss HP grows with the power that forge
  // LEVELS add on top of the same build at level 1. ratio = power(build) / power(build with every `lv` source removed), both uncapped (the game path), so
  // a build with no forge levels has ratio exactly 1 and hpScale exactly 1 (today's numbers, bit for bit). hpScale(r) = r ^ THREAT_B = exp(B x ln r):
  //  - identity for r <= 1 (and for any non-finite / hostile input); smooth and strictly monotonic above 1;
  //  - bounded slope: d hpScale / dr = B x r^(B-1) <= B = 0.7 for every r >= 1; r is clamped to THREAT_RMAX, so the result stays finite (< 700);
  //  - B < 1 means time-to-kill ~ hpScale(r) / gain(r) falls as r rises whenever the DPS gain grows at least like r^B (it grows like r^0.84..r^1 in the
  //    game model, beta/cycle25-scale.md): every level still kills faster, it just pays less. No punishment for investing.
  // (cycle 26 fix3: realm.js now feeds hpScale with threatDps below, the REAL damage/s ratio, and B is 0.78; the cycle 25 note follows.)
  // B 0.7: a Lv 50 build's zone 3 boss takes ~0.64x its level-1 time on the plain bolt (gain = r there, the browser test) and 49 s fastest class /
  // 57 s class median in tools/power-scale-sim.js (class weapons, gain ~ r^0.84), instead of 22-29 s. ?scale=0 = off (scaleOn).
  const THREAT_B = 0.78, THREAT_RMAX = 4000; // cycle 26 fix3: B 0.7 -> 0.78 with the real-DPS ratio (threatDps), RMAX 1e4 -> 4000 so hpScale stays < 700 (4000^0.78 = 645); beta/cycle26-fix3.md
  function threatRatio(pFull, pRef) {
    if (!num(pFull) || !num(pRef) || pRef <= 0 || pFull <= pRef) return 1;
    return Math.min(THREAT_RMAX, pFull / pRef);
  }
  function hpScale(r) { return num(r) && r > 1 ? Math.exp(THREAT_B * Math.log(Math.min(THREAT_RMAX, r))) : 1; }
  // threat(sources, opts) -> the level ratio of a stack() source list (opts as stack: knee; uncapped is forced, the game path). 1 with no `lv` source.
  function threat(sources, opts) {
    if (!Array.isArray(sources)) return 1;
    const lvOf = (s) => s && typeof s === 'object' && !Array.isArray(s) && has(s, 'lv');
    if (!sources.some(lvOf)) return 1;
    const o = Object.assign({}, opts && typeof opts === 'object' ? opts : {}, { uncapped: true });
    const full = stack(sources, o).power.eff, ref = stack(sources.filter((s) => !lvOf(s)), o).power.eff;
    return threatRatio(full, ref);
  }
  // scaleOn(search) -> false only for ?scale=0 (any duplicate 0 wins, like isOn).
  function scaleOn(search) {
    try { if (typeof URLSearchParams === 'undefined') return true; return new URLSearchParams(String(search || '')).getAll('scale').map((v) => String(v).trim()).indexOf('0') < 0; } catch (e) { return true; }
  }
  // cycle 26 fix3 (beta M5: "enemy HP scaling outruns the real forge damage"): threat() above counts the power PRODUCT, which keeps Keen up to 100% and
  // Blast, while the class weapon / class volley roll crit at min(50%, base crit + keen) (realm.js _wShot / _firePlayerVolley) and Blast is splash only.
  // A Lv 38 Keen build then scaled HP by x2.57 for a real gain of x2.75 -> slower than Lv 10. The game now scales by the REAL single-target damage/s
  // gain, the factor realm.js _gearDps (the forge panel's "Damage/s") multiplies the base damage x rate with:
  // dpsFactor(totals, ctx) = (1 + swift) x (1 + min(critCap, crit0 + keen)) x (1 + 0.5 x min(1, venom)).
  //  - swift: realm.js turns fire rate above RM_RATE_CAP into damage at the same product, so (1 + swift) is exact;
  //  - ctx.crit0 = the fire path's own crit (weapon style / class volley), ctx.critCap = what that path rolls (0.5 there, 1 on the plain bolt);
  //  - venom is a chance (bleed / status), wasted above 100%; leech, reach, pierce, blast, vital, ... add no single-target damage: not counted.
  function dpsFactor(tot, ctx) {
    const g = (k) => (tot && typeof tot === 'object' && num(tot[k]) && tot[k] > 0 ? Math.min(SAFE_MAX, tot[k]) : 0);
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const cap = num(c.critCap) && c.critCap >= 0 ? Math.min(1, c.critCap) : 1, c0 = num(c.crit0) && c.crit0 > 0 ? c.crit0 : 0;
    const crit = Math.min(cap, c0 + Math.min(1, g('keen')));
    return (1 + g('swift')) * (1 + crit) * (1 + 0.5 * Math.min(1, g('venom')));
  }
  // threatDps(sources, opts, ctx) -> dpsFactor(build) / dpsFactor(build without its `lv` sources), both uncapped (the game path). 1 with no `lv` source
  // or when the levels add no real damage (Keen past the crit cap, Leech, ...). This is the ratio realm.js scales enemy HP by (hpScale).
  function threatTotals(full, ref, ctx) { return threatRatio(dpsFactor(full, ctx), dpsFactor(ref, ctx)); }
  const lvOf = (s) => s && typeof s === 'object' && !Array.isArray(s) && has(s, 'lv');
  // levelFree(sources, opts) -> the uncapped stack() totals of the same build with every `lv` source removed, or null when it has none (realm.js caches it).
  function levelFree(sources, opts) {
    if (!Array.isArray(sources) || !sources.some(lvOf)) return null;
    return stack(sources.filter((s) => !lvOf(s)), Object.assign({}, opts && typeof opts === 'object' ? opts : {}, { uncapped: true })).totals;
  }
  function threatDps(sources, opts, ctx) {
    const ref = levelFree(sources, opts); if (!ref) return 1;
    return threatTotals(stack(sources, Object.assign({}, opts && typeof opts === 'object' ? opts : {}, { uncapped: true })).totals, ref, ctx);
  }
  return Object.freeze({ CAPS, HEADROOM, LEVEL_CEIL, UNCAPPED_HARD, SAFE_MAX, CURVES, POWER_IDS, KEYS, HARD, capOf, knee, power, soft, eff, stack, isOn, THREAT_B, THREAT_RMAX, threatRatio, hpScale, threat, scaleOn, dpsFactor, threatTotals, threatDps, levelFree });
});
