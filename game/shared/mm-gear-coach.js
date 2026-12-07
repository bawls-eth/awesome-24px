// MMGearCoach (cycle 25 D, "teach the new gear systems"): the pure text + state module behind the short, skippable gear tips and the Gear guide panel.
// Cycles 17-24 added gear stacking, forge perks and perk levels, per-type any-rarity Combine, Epic stats and no DPS cap; the coach said nothing of them.
//  - TIPS: three one-time tips (combine, forge, epic), each at most 2 lines on a phone card, shown once at the moment the system first matters and then
//    remembered in the additive optional save key `realm.gc` (an array of tip ids; old saves have none = nothing seen yet).
//  - guide(): the 'Gear guide' rows of the Realm menu (slots, rarity and tier, combine, forge perks, perk levels, limits).
// Every number in a string is DERIVED from the real modules (MMGearForge.MAX_PERKS / MAX_LEVEL / LEVEL_COST_RATIO, MMGear.MAX_T, MMGearStack.UNCAPPED_HARD)
// or passed in by realm.js from its own constants (combineCount, rarity names, slot count, rate cap), so the text cannot drift; the node test
// (cyc25-coach-text) checks the strings against the constants AND the defaults below against the numbers in realm.js.
// Pure: no DOM, no clock, no Math.random; frozen output; hostile input is skipped.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mm-gear-forge.js'), require('./mm-gear.js'), require('./mm-gear-stack.js'));
  else root.MMGearCoach = factory(root.MMGearForge, root.MMGear, root.MMGearStack);
})(typeof self !== 'undefined' ? self : this, function (Forge, Gear, Stack) {
  const IDS = Object.freeze(['combine', 'forge', 'epic']);
  // Defaults mirror realm.js (RM_COMBINE_COUNT, RM_RARITIES, RM_EQ_KEYS, RM_RATE_CAP); realm.js passes the live values and the node test pins these.
  const DEFAULTS = Object.freeze({ combineCount: 3, rarities: Object.freeze(['Common', 'Uncommon', 'Rare', 'Epic']), slots: 4, rateCap: 20 });
  const posInt = (v, d) => (Number.isInteger(v) && v >= 1 && v <= 99 ? v : d);
  function opts(o) {
    const x = o && typeof o === 'object' ? o : {};
    const r = Array.isArray(x.rarities) && x.rarities.length >= 2 && x.rarities.length <= 8 && x.rarities.every((s) => typeof s === 'string' && s.length > 0 && s.length < 20) ? x.rarities.slice() : DEFAULTS.rarities.slice();
    return { combineCount: posInt(x.combineCount, DEFAULTS.combineCount), rarities: r, slots: posInt(x.slots, DEFAULTS.slots), rateCap: posInt(x.rateCap, DEFAULTS.rateCap) };
  }
  const pct = (v) => Math.round(v * 100) + '%';
  const ratio = (v) => String(Math.round(v * 100) / 100);
  // tip(id, o) -> the card text (<= 2 lines at 390 px, ~65 characters) or ''.
  function tip(id, o) {
    const c = opts(o);
    switch (id) {
      case 'combine': return 'Combine ' + c.combineCount + ' of a kind: the best one survives and moves up a rarity.';
      case 'forge': return 'Add up to ' + Forge.MAX_PERKS + ' perks, then Level up a perk to grow it.';
      case 'epic': return c.rarities[c.rarities.length - 1] + ' gear has bonus stats. Level up a weapon perk: no damage cap.';
      default: return '';
    }
  }
  // tips(o) -> [{ id, text }] in teaching order (the Settings / guide "read the tips again" list).
  function tips(o) { return Object.freeze(IDS.map((id) => Object.freeze({ id: id, text: tip(id, o) }))); }
  // guide(o) -> [{ id, head, text }]: the Gear guide rows. Short (one to three short sentences each) so the panel reads in a few seconds.
  function guide(o) {
    const c = opts(o); const names = c.rarities; const top = names[names.length - 1];
    const U = Stack && Stack.UNCAPPED_HARD ? Stack.UNCAPPED_HARD : { keen: 1, resist: 0.4, pierce: 3 };
    return Object.freeze([
      { id: 'slots', head: 'Slots', text: 'You wear ' + c.slots + ' pieces: weapon, armour, charm and ring. Every piece adds up. Each hero remembers its own gear.' },
      { id: 'rarity', head: 'Rarity and tier', text: 'Rarity runs ' + names.join(', ') + '. Tier runs T1 to T' + Gear.MAX_T + ': a higher tier is a stronger base.' },
      { id: 'combine', head: 'Combine', text: 'Combine ' + c.combineCount + ' items of one type, any rarity or tier. The best one survives and moves up a rarity, up to ' + top + '.' },
      { id: 'forge', head: 'Forge perks', text: 'The forge adds up to ' + Forge.MAX_PERKS + ' perks to one item (dust and shards). Replace swaps one perk and keeps the rest. Blast makes shots splash onto nearby enemies.' },
      { id: 'levels', head: 'Perk levels', text: 'Perks level up to Lv ' + Forge.MAX_LEVEL + '. Each level costs ' + ratio(Forge.LEVEL_COST_RATIO) + 'x the last and adds a little less. Armour perks level too: weapon perks add damage, armour perks add defence.' },
      { id: 'bag', head: 'Backpack', text: 'Matching items stack. Tap ♻ Salvage on a row, or Select several to salvage many at once. A worn piece is never salvaged.' },
      { id: 'dust', head: 'Dust', text: 'Dust comes from salvage, bosses, chests, dungeons, quests and the Trial. Perks and levels cost dust.' },
      { id: 'limits', head: 'No damage cap', text: 'Weapon damage has no cap. Still limited: the cost of levels, crit ' + pct(U.keen) + ', resist ' + pct(U.resist) + ' per status, pierce ' + U.pierce + ', and fire rate above ' + c.rateCap + ' shots/s turns into damage.' }
    ]);
  }
  // clean(raw) -> the sorted, de-duplicated list of KNOWN tip ids from a stored value (anything else is dropped: old saves, garbage, newer builds).
  function clean(raw) {
    const a = Array.isArray(raw) ? raw : [];
    return IDS.filter((id) => a.indexOf(id) >= 0);
  }
  function seen(raw, id) { return clean(raw).indexOf(id) >= 0; }
  function mark(raw, id) { return IDS.indexOf(id) < 0 ? clean(raw) : clean(clean(raw).concat([id])); }
  // which(ctx, seenRaw) -> the id of the tip that is due, or ''. ctx = { sameType: most items of one slot type held (combinable trio), forgeOpened, epic: owns an Epic }.
  // Teaching order: epic > combine (a trio exists) > forge (the forge was opened); a tip already seen never returns.
  function due(ctx, raw) {
    const c = ctx && typeof ctx === 'object' ? ctx : {}; const s = clean(raw);
    const need = (id) => s.indexOf(id) < 0;
    if (c.epic === true && need('epic')) return 'epic';
    if (c.trio === true && need('combine')) return 'combine';
    if (c.forgeOpened === true && need('forge')) return 'forge';
    return '';
  }
  return Object.freeze({ IDS, DEFAULTS, tip, tips, guide, clean, seen, mark, due });
});
