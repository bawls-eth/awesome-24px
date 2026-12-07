// MMXpCurve: the ONE Realm levelling curve (cycle 29 A3, proposal B of beta/cycle28-lategame.md). Pure, no I/O.
// Used by realm.js (rmXpNeeded) and shared/mm-profile.js (hero `rx` levelling, realmNeed). Levels 1..9 are the old line 30 + 20 (L - 1);
// from Lv 9 on it grows x1.25 per level: need(L) = round(190 x 1.25^(L - 9)) (Lv 10 = 238 ... Lv 19 = 1770). Old saves keep their level.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MMXpCurve = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FLAT_TO = 9;      // levels 1..9 follow the original line
  const BASE9 = 190;      // need at Lv 9 (30 + 20 x 8)
  const GROWTH = 1.25;
  function need(level) {
    const l = Math.max(1, Math.floor(Number(level)) || 1);
    return l <= FLAT_TO ? 30 + 20 * (l - 1) : Math.round(BASE9 * Math.pow(GROWTH, l - FLAT_TO));
  }
  // total xp from Lv 1 to the start of Lv `level`
  function total(level) { let s = 0; for (let l = 1; l < level; l++) s += need(l); return s; }
  return { need: need, total: total, FLAT_TO: FLAT_TO, BASE9: BASE9, GROWTH: GROWTH };
});
