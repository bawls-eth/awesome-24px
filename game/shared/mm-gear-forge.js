// MMGearForge: salvage, deterministic reforge and the fixed vendor list (NEXT-SLICES-2 Wave 2, slice GF).
// Pure and fully deterministic: no rng, no clock. Frozen output, inputs are never mutated, hostile input returns null.
// Currencies are free in-game dust and shards only; there is no real money and no paid pack anywhere.
// Item shape (additive): { n, id, r, t?, a?, sig?, f?, fx? } where `f` = { id, v } is the first forged perk (only on t >= 7) and `fx` (cycle 19,
// optional) = up to 2 more { id, v } (perks / addPerk / replacePerk). reforge() is the old replace-only path (?stack=0).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mm-gear.js'), require('./mm-gear-affix.js'));
  else root.MMGearForge = factory(root.MMGear, root.MMGearAffix);
})(typeof self !== 'undefined' ? self : this, function (MMGear, MMGearAffix) {
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const MIN_T = 7, MAX_T = 12;
  const BUYBACK_RATIO = 0.5;               // buy-back pays this share of sellValue (in dust)
  const PRICE_MULT = 4;                    // vendor price (dust) = sellValue(Common, t) x this
  const VENDOR_MAX_T = 3;
  const RARITY_FACTOR = Object.freeze([1, 1.02, 1.05, 1.08]); // forged value = range midpoint x this, never above the range max
  const WEEK_RE = /^\d{4}-W\d{2}$/;

  // validated view of a backpack entry through MMGear.clean; the forge acts only on exact data (no silent tier / rarity repair).
  function view(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    if (has(item, '__proto__') || has(item, 'constructor') || has(item, 'prototype')) return null;
    if (typeof item.id !== 'string') return null;
    const c = MMGear.clean({ n: has(item, 'n') ? item.n : 1, id: item.id, r: has(item, 'r') ? item.r : 0, t: has(item, 't') ? item.t : undefined, a: has(item, 'a') ? item.a : undefined, sig: has(item, 'sig') ? item.sig : undefined }); // sig: a T12 weapon's boss signature (review F5)
    if (!c) return null;
    if (has(item, 't') && item.t !== undefined && item.t !== (c.t || 0)) return null;
    if (has(item, 'r') && item.r !== c.r) return null;
    if (has(item, 'a') && item.a !== undefined && item.a !== c.a) return null;
    return c;
  }
  const slotOf = (id) => (id.indexOf('arm_') === 0 ? 'armor' : 'weapon');

  const dustFor = (t, r) => 1 + (t || 0) * (1 + r);
  // cycle 25 D (economy study, beta/cycle25-econ.md): with the any-rarity combine (cycle 24) three equal items fuse into one that salvages for only
  // 67 / 50 / 44% of their dust (g = 1 / 2 / 3 / 4 per rarity). With opts.stack (the Realm passes it only while gear stacking is on) dust = 1 + t x g[r],
  // g = 1 / 2 / 4 / 7: a combine keeps 67 / 67 / 58%. Common and Uncommon are unchanged; no opts (and ?stack=0) = the old numbers exactly.
  const DUST_G_STACK = Object.freeze([1, 2, 4, 7]);
  const dustForStack = (t, r) => 1 + (t || 0) * DUST_G_STACK[Math.max(0, Math.min(3, r | 0))];
  // salvage(item[, { stack }]) -> frozen { dust, t, r, soulbound } or null. Soulbound items may be salvaged. The caller removes the item and adds the dust.
  function salvage(item, opts) {
    const c = view(item);
    if (!c) return null;
    const t = c.t || 0;
    return Object.freeze({ dust: opts && opts.stack === true ? dustForStack(t, c.r) : dustFor(t, c.r), t: t, r: c.r, soulbound: MMGear.soulbound(t) });
  }

  // lvl (cycle 24, optional, weapon perks only): the perk level; the value is the level-1 value x levelMul(lvl) on the same unit grid.
  function forgedValue(affixId, t, r, lvl) {
    const rg = MMGearAffix.rangeOf(affixId, t), d = MMGearAffix.get(affixId);
    if (!rg || !d) return null;
    let raw = Math.min(rg[1], (rg[0] + rg[1]) / 2 * RARITY_FACTOR[r]);
    if (lvl !== undefined && lvl > 1) {
      const v1 = forgedValue(affixId, t, r);
      raw = v1 * levelMul(lvl);
    }
    if (d.unit === 'int') return Math.round(raw);
    if (d.unit === 'pct') return Math.round(raw * 1000) / 1000;
    return Math.round(raw * 10) / 10;
  }
  const costFor = (t, r) => Object.freeze({ dust: 20 * (t - 6) + 10 * r, shards: 25 * (t - 6) }); // cycle 3 D: was t - 6 (1-6 shards: never a real sink, see beta/cycle3-design.md and tools/economy-sim.js)
  const forgedOf = (item) => {
    const f = has(item, 'f') ? item.f : null;
    return f && typeof f === 'object' && !Array.isArray(f) && typeof f.id === 'string' && has(MMGearAffix.AFFIXES, f.id) ? f : null;
  };

  // reforgeOptions(item) -> frozen [{ id, v, text, cost: { dust, shards }, current }] for every legal affix of the item's slot, or null.
  // Legal: the slot's affixes that exist at this tier, minus those already rolled on the item (with its signature: `sig` changes the seeded picks and
  // is itself an affix the item has, so it is never offered either). Value and cost are exact and fixed, so the outcome is known before paying. Only t >= 7.
  function reforgeOptions(item) {
    const c = view(item);
    if (!c || !c.t || c.t < MIN_T || c.t > MAX_T) return null;
    const slot = slotOf(c.id);
    const rolled = c.a ? MMGearAffix.roll(c.id, slot, c.t, c.r, c.a, c.sig || null).map((e) => e.id) : [];
    const cur = forgedOf(item);
    const out = [];
    MMGearAffix.SLOTS[slot].forEach((aid) => {
      if (rolled.indexOf(aid) >= 0) return;
      const v = forgedValue(aid, c.t, c.r);
      if (v === null) return;
      out.push(Object.freeze({ id: aid, v: v, text: MMGearAffix.describe([{ id: aid, v: v }])[0], cost: costFor(c.t, c.r), current: !!(cur && cur.id === aid) }));
    });
    return Object.freeze(out);
  }
  // reforge(item, affixId) -> a NEW frozen item with f = { id, v } (replaces any earlier forged affix), or null. The caller charges the cost shown by reforgeOptions.
  function reforge(item, affixId) {
    if (typeof affixId !== 'string') return null;
    const opts = reforgeOptions(item);
    if (!opts) return null;
    const o = opts.find((e) => e.id === affixId);
    if (!o) return null;
    const c = view(item);
    const out = { n: c.n, id: c.id, r: c.r, t: c.t };
    if (c.a) out.a = c.a;
    if (c.sig) out.sig = c.sig;
    out.f = Object.freeze({ id: o.id, v: o.v });
    return Object.freeze(out);
  }

  // ---------- cycle 19 (owner: "Realm forge works but doesn't stack perks"): stacked forged perks ----------
  // An item carries up to MAX_PERKS forged perks: `f` is the first, the additive optional array `fx` holds up to MAX_PERKS - 1 more ({ id, v } each).
  // Every perk is a DISTINCT affix id, never one the item rolled and never its signature. Values are the fixed per-affix rule (forgedValue), never the
  // stored v. Adding the k-th extra perk (k = perks already forged) costs costFor x (k + 1); replacing one chosen perk costs costFor (the old reforge)
  // and keeps the others. The game sums every perk through MMGearStack (power cap and soft caps). Old items with only `f` read as a 1-perk list.
  const MAX_PERKS = 3;
  // ---------- cycle 24 (owner: "stacked perks so you can max weapons to very high levels stacking perks of the same to add more dps") ----------
  // A WEAPON perk can be levelled: the optional integer `l` on an f / fx entry (2..MAX_LEVEL; absent = level 1, so old items read as level 1). Owner: "There
  // shouldn't be a cap on dps", so the curve has NO finite limit: value at level n = the level-1 value x levelMul(n) = n^LEVEL_EXP (0.85: every level adds,
  // a little less each time, and it keeps growing: Lv 10 = 7.1x, Lv 25 = 15.4x, Lv 50 = 27.8x). MAX_LEVEL 50 is a save-format bound, not a DPS cap: the
  // limiter is the cost, costFor(t, r) x LEVEL_COST_RATIO^l (geometric x1.25) for level l -> l + 1. Armour perks did not level until cycle 25 (see below: they level too now).
  // The 3-distinct-perk limit stays. The stored v stays the level-1 value (old tabs and ?stack=0 read level 1).
  // cycle 25 (owner: "Fix armour upgrade levels"): with the optional last argument o = { armor: true } (realm.js passes it with gear stacking on) ARMOUR
  // perks level too, with the same curve, cost and limits. Without it (every old caller, ?stack=0) armour perks read level 1, exactly as before.
  const lvOn = (id, o) => slotOf(id) === 'weapon' || !!(o && o.armor === true);
  const MAX_LEVEL = 50, LEVEL_EXP = 0.85, LEVEL_COST_RATIO = 1.25;
  function levelMul(n) { const k = Number.isInteger(n) && n >= 1 ? Math.min(MAX_LEVEL, n) : 1; return Math.pow(k, LEVEL_EXP); }
  // levelOf(p) -> the stored level of a perk entry: an integer 2..MAX_LEVEL, anything else (absent, hostile, out of range) reads 1.
  function levelOf(p) { const l = p && typeof p === 'object' ? p.l : undefined; return Number.isInteger(l) && l >= 2 && l <= MAX_LEVEL ? l : 1; }
  function levelCost(t, r, l) { const b = costFor(t, r), m = Math.pow(LEVEL_COST_RATIO, l); return Object.freeze({ dust: Math.round(b.dust * m), shards: Math.round(b.shards * m) }); }
  // levelCostTotal(t, r, from, to) -> the summed cost of going from level `from` to level `to` (economy reports)
  function levelCostTotal(t, r, from, to) { let d = 0, s = 0; for (let l = Math.max(1, from); l < Math.min(MAX_LEVEL, to); l++) { const c = levelCost(t, r, l); d += c.dust; s += c.shards; } return Object.freeze({ dust: d, shards: s }); }
  const cleanPerk = (p) => (p && typeof p === 'object' && !Array.isArray(p) && typeof p.id === 'string' && has(MMGearAffix.AFFIXES, p.id) ? p : null);
  function legalIds(item) { // null, or { c, rolled: [ids, signature included], legal: [ids that may be forged] }
    const c = view(item);
    if (!c || !c.t || c.t < MIN_T || c.t > MAX_T) return null;
    const slot = slotOf(c.id);
    const rolled = c.a ? MMGearAffix.roll(c.id, slot, c.t, c.r, c.a, c.sig || null).map((e) => e.id) : [];
    if (c.sig && rolled.indexOf(c.sig) < 0) rolled.push(c.sig);
    const legal = MMGearAffix.SLOTS[slot].filter((aid) => rolled.indexOf(aid) < 0 && forgedValue(aid, c.t, c.r) !== null);
    return { c, rolled, legal };
  }
  // perks(item) -> frozen [{ id, v }] (canonical values, f first, then fx; illegal / duplicate / extra entries dropped), or null for a non-forgeable item.
  function perks(item, o) {
    const L = legalIds(item);
    if (!L) return null;
    const raw = [forgedOf(item)];
    const fx = has(item, 'fx') && Array.isArray(item.fx) ? item.fx.slice(0, 8) : []; // a few junk entries are skipped, never more than MAX_PERKS kept
    fx.forEach((p) => raw.push(cleanPerk(p)));
    const out = [], seen = [];
    const lvOk = lvOn(L.c.id, o);
    raw.forEach((p) => {
      if (!p || out.length >= MAX_PERKS || seen.indexOf(p.id) >= 0 || L.legal.indexOf(p.id) < 0) return;
      const l = lvOk ? levelOf(p) : 1;
      seen.push(p.id);
      // cycle 24: l (and base, the level-1 value) only when levelled, so a level-1 list is exactly the cycle 19 shape
      out.push(Object.freeze(l > 1 ? { id: p.id, v: forgedValue(p.id, L.c.t, L.c.r, l), l: l, base: forgedValue(p.id, L.c.t, L.c.r) } : { id: p.id, v: forgedValue(p.id, L.c.t, L.c.r) }));
    });
    return Object.freeze(out);
  }
  const scaled = (c, m) => Object.freeze({ dust: c.dust * m, shards: c.shards * m });
  // addOptions(item) -> frozen [{ id, v, text, cost, k }] (k = perks already forged; [] at the cap), or null.
  function addOptions(item) {
    const L = legalIds(item), have = perks(item);
    if (!L || !have) return null;
    const k = have.length;
    if (k >= MAX_PERKS) return Object.freeze([]);
    const ids = have.map((p) => p.id), cost = scaled(costFor(L.c.t, L.c.r), k + 1);
    return Object.freeze(L.legal.filter((aid) => ids.indexOf(aid) < 0).map((aid) => { const v = forgedValue(aid, L.c.t, L.c.r); return Object.freeze({ id: aid, v: v, text: MMGearAffix.describe([{ id: aid, v: v }])[0], cost: cost, k: k }); }));
  }
  // replaceOptions(item, index) -> frozen [{ id, v, text, cost, index }] for swapping perk `index` (every legal affix not already forged), or null.
  function replaceOptions(item, index) {
    const L = legalIds(item), have = perks(item);
    if (!L || !have || !Number.isInteger(index) || index < 0 || index >= have.length) return null;
    const ids = have.map((p) => p.id), cost = costFor(L.c.t, L.c.r);
    return Object.freeze(L.legal.filter((aid) => ids.indexOf(aid) < 0).map((aid) => { const v = forgedValue(aid, L.c.t, L.c.r); return Object.freeze({ id: aid, v: v, text: MMGearAffix.describe([{ id: aid, v: v }])[0], cost: cost, index: index }); }));
  }
  function withPerks(item, list) {
    const c = view(item);
    const out = { n: c.n, id: c.id, r: c.r, t: c.t };
    if (c.a) out.a = c.a;
    if (c.sig) out.sig = c.sig;
    const ent = (p) => Object.freeze(p.l > 1 ? { id: p.id, v: p.base !== undefined ? p.base : p.v, l: p.l } : { id: p.id, v: p.base !== undefined ? p.base : p.v }); // the stored v is the level-1 value
    if (list.length) out.f = ent(list[0]);
    if (list.length > 1) out.fx = Object.freeze(list.slice(1).map(ent));
    return Object.freeze(out);
  }
  // levelOptions(item) -> frozen [{ index, id, l, next, max, v, vNext, text, textNext, cost }] (one per forged perk; at MAX_LEVEL next / vNext /
  // cost are null), [] for armour (no levels) or an item without perks, null for a non-forgeable item.
  function levelOptions(item, o) {
    const L = legalIds(item), have = perks(item, o);
    if (!L || !have) return null;
    if (!lvOn(L.c.id, o)) return Object.freeze([]);
    return Object.freeze(have.map((p, i) => {
      const l = p.l || 1, top = l >= MAX_LEVEL, vn = top ? null : forgedValue(p.id, L.c.t, L.c.r, l + 1);
      return Object.freeze({ index: i, id: p.id, l: l, next: top ? null : l + 1, max: MAX_LEVEL, v: p.v, vNext: vn, text: MMGearAffix.describe([{ id: p.id, v: p.v }])[0],
        textNext: top ? null : MMGearAffix.describe([{ id: p.id, v: vn }])[0], cost: top ? null : levelCost(L.c.t, L.c.r, l) });
    }));
  }
  // levelUp(item, index) -> a NEW frozen item where perk `index` is one level higher (every other perk kept), or null (armour, max level, bad index).
  function levelUp(item, index, o) {
    const opts = levelOptions(item, o);
    if (!opts || !Number.isInteger(index) || index < 0 || index >= opts.length || opts[index].next === null) return null;
    const list = perks(item, o).map((p) => ({ id: p.id, v: p.base !== undefined ? p.base : p.v, l: p.l || 1 }));
    list[index].l = opts[index].next;
    return withPerks(item, list);
  }
  // addPerk(item, affixId) -> a NEW frozen item with the perk appended (f, then fx), or null. The caller charges the cost addOptions showed.
  function addPerk(item, affixId, lo) {
    if (typeof affixId !== 'string') return null;
    const opts = addOptions(item);
    const o = opts ? opts.find((e) => e.id === affixId) : null;
    if (!o) return null;
    return withPerks(item, perks(item, lo).concat([{ id: o.id, v: o.v }])); // cycle 25: lo keeps armour perk levels
  }
  // replacePerk(item, index, affixId) -> a NEW frozen item where perk `index` is swapped for affixId and every other perk is kept, or null.
  function replacePerk(item, index, affixId, lo) {
    if (typeof affixId !== 'string') return null;
    const opts = replaceOptions(item, index);
    const o = opts ? opts.find((e) => e.id === affixId) : null;
    if (!o) return null;
    const list = perks(item, lo).slice(); list[index] = { id: o.id, v: o.v }; // cycle 24: the new perk starts at level 1 (the replaced perk's levels go with it)
    return withPerks(item, list);
  }

  // vendorStock(weekKey) -> frozen [{ id, t, r: 0, price }] (dust). A fixed T1-T3 list: it does not vary with the week, never holds soulbound items
  // and rolls nothing. weekKey must look like '2026-W47'; anything else returns null.
  const STOCK = [];
  [1, 2, 3].forEach((t) => {
    STOCK.push({ id: 'sparkwand', t: t });
    MMGear.FAMILY_KEYS.forEach((fam) => STOCK.push({ id: MMGear.armorId(fam, t), t: t }));
  });
  const STOCK_FROZEN = Object.freeze(STOCK.map((s) => Object.freeze({ id: s.id, t: s.t, r: 0, price: MMGear.sellValue(0, s.t) * PRICE_MULT })));
  function vendorStock(weekKey) {
    if (typeof weekKey !== 'string' || !WEEK_RE.test(weekKey)) return null;
    return STOCK_FROZEN;
  }

  // buyBack(item) -> frozen { dust } at BUYBACK_RATIO of sellValue, or null. Only items the vendor could sell (T1-T3, never soulbound) qualify.
  function buyBack(item) {
    const c = view(item);
    if (!c || !c.t || c.t > VENDOR_MAX_T || MMGear.soulbound(c.t)) return null;
    return Object.freeze({ dust: Math.floor(MMGear.sellValue(c.r, c.t) * BUYBACK_RATIO) });
  }

  // cyc4-S ID-40 dust-first hint: a FIXED income table (Godlands kill, all bags salvaged; beta/cycle3-design.md item 3, tools/economy-sim.js),
  // no tracking of what the player really earns. shortHint(cost, have) -> null when both sides are covered, else
  // frozen { dustKills, shardKills, text }: "12 more kills of dust, shards are enough" (dust is the usual gate of a reforge).
  const INCOME = Object.freeze({ dust: 4.74, shards: 9.75 }); // per Godlands kill
  function shortHint(cost, have) {
    if (!cost || !have) return null;
    const need = (c, h, per) => { const s = Math.max(0, (Number(c) || 0) - (Number(h) || 0)); return s > 0 ? Math.max(1, Math.ceil(s / per)) : 0; };
    const dk = need(cost.dust, have.dust, INCOME.dust), sk = need(cost.shards, have.shards, INCOME.shards);
    if (!dk && !sk) return null;
    const text = dk && sk ? `${dk} more kills of dust and ${sk} of shards` : dk ? `${dk} more kills of dust, shards are enough` : `${sk} more kills of shards, dust is enough`;
    return Object.freeze({ dustKills: dk, shardKills: sk, text: text });
  }
  // ---------- cycle 27 (owner: "dust is the real wall"): the dust FAUCET ----------
  // Dust used to come ONLY from salvaging a tiered piece (and the Nexus buy-back), about 19 dust per 20 minutes for a player who sells most drops
  // (beta/cycle27-beta1-journey.md) against forge costs of 150 (first T12 perk) to millions (perk Lv 50). The faucet pays a fixed amount of dust for
  // play events, scaled by zone / floor (tables below, all integers; the only chance-based part is the small mob mote, which the caller rolls from its
  // seeded stream). The two repeatable big sources (a Trial of Six run, a dungeon boss) pay in full for the first FULL_DAILY runs of a UTC day and
  // REST_SHARE of that afterwards, so grinding them is never an infinite loop. Altar bosses are limited by their own respawn timers (10 / 15 / 20 min),
  // camp chests are one-time. Dust is only ever ADDED here from play; sell / buy / combine / salvage / the vendor never create a net positive (the loop
  // check: beta/cycle27-dust.md and tests/cyc27-dust.test.js). ?dust=0 (realm.js) restores today's behaviour exactly.
  const FAUCET = Object.freeze({
    mobP: Object.freeze([0.03, 0.05, 0.08, 0.10]),   // chance a world mob kill drops a dust mote, by zone 0..3
    mobA: Object.freeze([1, 2, 3, 5]),               // dust per mote
    elite: Object.freeze([4, 8, 16, 40]),            // elite kill (zone 3 spider queen), by zone
    boss: Object.freeze([15, 40, 80, 160]),          // world altar boss kill, by zone
    chest: Object.freeze([8, 20, 40, 80]),           // opened camp chest (one-time per camp), by zone
    dboss: Object.freeze([30, 45, 65]),              // dungeon boss, by floor 1..3 (a lair boss pays LAIR_MUL x)
    dchest: Object.freeze([8, 12, 18]),              // dungeon chest, by floor 1..3
    trialStep: 70, trialDone: 140,                   // Trial of Six: per boss (6) and the completion bonus
    quest: 15,                                       // a claimed daily quest
    LAIR_MUL: 1.5, FULL_DAILY: Object.freeze({ trial: 1, dboss: 4, boss: 12 }), REST_SHARE: 0.25,
  });
  const clampI = (v, lo, hi) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo; };
  // faucetDust(kind, i, o) -> integer dust for one play event. kind: mob | elite | boss | chest | dboss | dchest | trialStep | trialDone | quest.
  // i = zone 0..3 (mob / elite / boss / chest) or floor 1..3 (dboss / dchest). o = { lair: true, done: runs of this kind already paid today (trial / dboss) }.
  function faucetDust(kind, i, o) {
    const F = FAUCET; let v = 0;
    if (kind === 'mob') v = F.mobA[clampI(i, 0, 3)];
    else if (kind === 'elite' || kind === 'boss' || kind === 'chest') v = F[kind][clampI(i, 0, 3)];
    else if (kind === 'dboss' || kind === 'dchest') { v = F[kind][clampI(i, 1, 3) - 1]; if (kind === 'dboss' && o && o.lair === true) v = Math.round(v * F.LAIR_MUL); }
    else if (kind === 'trialStep' || kind === 'trialDone' || kind === 'quest') v = F[kind];
    else return 0;
    const daily = kind === 'dboss' ? 'dboss' : kind === 'boss' ? 'boss' : kind === 'trialStep' || kind === 'trialDone' ? 'trial' : '';
    if (daily && o && Number.isFinite(o.done) && o.done >= F.FULL_DAILY[daily]) v = Math.max(1, Math.floor(v * F.REST_SHARE));
    return v;
  }
  const faucetMobChance = (zone) => FAUCET.mobP[clampI(zone, 0, 3)];
  return Object.freeze({ FAUCET, faucetDust, faucetMobChance, DUST_G_STACK, MIN_T, MAX_PERKS, MAX_LEVEL, LEVEL_EXP, LEVEL_COST_RATIO, levelMul, levelOf, levelCost, levelCostTotal, levelOptions, levelUp, BUYBACK_RATIO, PRICE_MULT, RARITY_FACTOR, INCOME, salvage, reforgeOptions, reforge, perks, addOptions, replaceOptions, addPerk, replacePerk, vendorStock, buyBack, shortHint });
});
