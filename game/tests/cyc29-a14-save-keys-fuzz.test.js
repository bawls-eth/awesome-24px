// cycle 29 A14: seeded fuzz + regressions for the additive Realm save keys (dd, eqByHero, eqHero, gc, gp, realmBag mirror) through rmCleanSave /
// rmMergeSave / rmBagKeepOf / rmBagRestore. Node only: no browser, no storage, no network (realm.js top half evaluated in a vm like save-merge-fuzz).
// Fixed defects: (1) an own "__proto__" key in eqByHero re-parented the cleaned map; (2) rmMergeSave put storage's heroes before this tab's, so with
// 12 other heroes in storage the 12-hero cut in the cleaner dropped the worn hero's gear memory (eqHero kept, its eqByHero entry gone).
// Run: node game/tests/cyc29-a14-save-keys-fuzz.test.js   (FUZZ_RUNS=n)
'use strict';
const fs = require('fs'), path = require('path');
const vm = require('vm');
const G = path.join(__dirname, '..');
let failed = 0;
const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + (extra || ''))); if (!ok) failed++; };
const src = fs.readFileSync(path.join(G, 'realm.js'), 'utf8');
const sb = { MMGear: require('../shared/mm-gear.js'), MMGearAffix: require('../shared/mm-gear-affix.js'), console };
vm.createContext(sb);
vm.runInContext('(function(){' + src.slice(0, src.indexOf('\nclass RealmArena')) + '\nglobalThis.R={C:rmCleanSave,M:rmMergeSave,BK:rmBagKeepOf,BR:rmBagRestore};})()', sb);
const R = sb.R, J = JSON.stringify;
const items = [{ n: 1, id: 'wpn_sword', r: 1 }, { n: 2, id: 'heartcharm', r: 0 }];

// ---- regressions ----
{
  const hostile = JSON.parse('{"__proto__":{"weapon":1},"constructor":{"weapon":1},"a":{"weapon":1}}');
  const c = R.C({ items, eqByHero: hostile });
  check('1. eqByHero: an own "__proto__" key is dropped, not used as the map prototype', c.eqByHero.weapon === undefined && J(Object.keys(c.eqByHero)) === '["constructor","a"]', J(c.eqByHero));
}
{
  const b = {}; for (let i = 0; i < 12; i++) b['h' + i] = { weapon: 1 };
  const m = R.M({ items, eqByHero: { mine: { weapon: 1 } }, eqHero: 'mine' }, { items, eqByHero: b });
  check('2. merge with 12 stored heroes keeps THIS tab hero memory (cap 12, the worn hero wins)', !!(m.eqByHero && m.eqByHero.mine && m.eqByHero.mine.weapon === 1) && Object.keys(m.eqByHero).length === 12 && m.eqHero === 'mine', J(Object.keys(m.eqByHero || {})));
  const m2 = R.M({ items, eqByHero: { h3: { weapon: 2 } }, eqHero: 'h3' }, { items, eqByHero: b });
  check('2b. the same hero in both tabs: this tab entry wins, no duplicates', m2.eqByHero.h3.weapon === 2 && Object.keys(m2.eqByHero).length === 12, J(m2.eqByHero.h3));
}

// ---- seeded fuzz ----
let seed = 29; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const junk = () => pick([NaN, Infinity, -Infinity, -1, 0, 1, 1e308, 'x', '', null, undefined, true, [], {}, [1, 2], { a: 1 }, '__proto__', 9e15, 0.5, '2026-01-01']);
function hostile() {
  const its = []; const n = Math.floor(rnd() * 70);
  for (let i = 1; i <= n; i++) its.push(rnd() < 0.1 ? junk() : { n: rnd() < 0.1 ? junk() : i, id: pick(['wpn_sword', 'heartcharm', 'sparkwand', 'x', junk()]), r: rnd() < 0.1 ? junk() : Math.floor(rnd() * 5) });
  const heroes = {}; const hn = Math.floor(rnd() * 16); for (let i = 0; i < hn; i++) heroes['h' + i] = { weapon: Math.floor(rnd() * 70), charm: junk() };
  const s = { items: its, nextUid: junk(), shards: junk(), dust: junk(), level: junk(), xp: junk(), eq: rnd() < 0.5 ? { weapon: junk(), charm: 2, ring: 3 } : junk(),
    dd: rnd() < 0.6 ? { d: pick(['2026-01-01', '2026-01-02', junk()]), t: junk(), g: junk() } : junk(),
    eqByHero: rnd() < 0.7 ? Object.assign(JSON.parse('{"__proto__":{"weapon":1},"constructor":{"ring":2}}'), heroes) : junk(), eqHero: rnd() < 0.5 ? 'h' + Math.floor(rnd() * 16) : junk(),
    gc: rnd() < 0.5 ? [junk(), 'x'] : junk(), gp: junk(), build1: junk(), build1T: junk() };
  Object.keys(s).forEach((k) => { if (rnd() < 0.1) delete s[k]; });
  return s;
}
const RUNS = Number(process.env.FUZZ_RUNS) || 3000; const bad = [];
const num = (v) => v === undefined || (Number.isInteger(v) && v >= 0);
for (let i = 0; i < RUNS; i++) {
  const a = hostile(), b = hostile();
  try {
    const c1 = R.C(a); if (J(R.C(c1)) !== J(c1)) bad.push('clean not idempotent #' + i);
    const m = R.M(a, b, { known: new Set() }); if (J(R.C(m)) !== J(m)) bad.push('merge not clean #' + i);
    if (m.items.length > 60) bad.push('pack > 60 #' + i);
    if (({}).weapon !== undefined || ({}).x !== undefined) bad.push('Object.prototype polluted #' + i);
    ['shards', 'dust', 'level', 'xp', 'kills', 'nextUid'].forEach((k) => { if (!num(m[k])) bad.push(k + ' = ' + m[k] + ' #' + i); });
    if (m.eqByHero) {
      const ids = Object.keys(m.eqByHero); if (ids.length > 12) bad.push('eqByHero > 12 #' + i);
      ids.forEach((h) => Object.keys(m.eqByHero[h]).forEach((s) => { if (!m.items.some((x) => x.n === m.eqByHero[h][s])) bad.push('eqByHero dangling #' + i); }));
    }
    const ca = R.C(a); // this tab's own hero memory survives a merge with a stored save that only adds heroes (no uid clashes: b keeps just its heroes)
    {
      const mh = R.M(a, { eqByHero: b && typeof b.eqByHero === 'object' && b.eqByHero ? b.eqByHero : undefined, items: ca.items.map((x) => ({ ...x })), nextUid: ca.nextUid }, { known: new Set(ca.items.map((x) => x.n)) });
      if (ca.eqHero && ca.eqByHero && ca.eqByHero[ca.eqHero] && mh.eqHero === ca.eqHero && !(mh.eqByHero && mh.eqByHero[ca.eqHero])) bad.push('worn hero memory lost #' + i);
    }
    if (ca.dd && (!m.dd || m.dd.d < ca.dd.d)) bad.push('dd went back #' + i);
    const keep = R.BK(m); if (keep && J(keep).length > 2e6) bad.push('bag keep too big #' + i);
    const cut = R.C({ items: m.items.slice(0, 24), nextUid: m.nextUid, eq: {} });
    const r = R.BR(cut, keep && rnd() < 0.7 ? keep : { v: 1, m: [junk(), junk()] }); // hostile mirrors never throw and never drop items
    if (R.C(r).items.length < cut.items.length) bad.push('bag restore lost items #' + i);
  } catch (e) { bad.push('throw #' + i + ' ' + e.message); }
}
check('3. ' + RUNS + ' hostile merge / clean / bag-mirror runs: ' + bad.length + ' problems', bad.length === 0, J(bad.slice(0, 5)));

// ---- backup: export never writes a bundle that import refuses (6 MB per bundle) ----
{
  const Backup = require('../shared/mm-backup.js');
  const big = (n) => JSON.stringify({ pad: 'x'.repeat(n) });
  const st = {}; const store = { getItem: (k) => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: (k) => { delete st[k]; }, key: (i) => Object.keys(st)[i] || null, get length() { return Object.keys(st).length; } };
  st['pixeltown-save-v1'] = JSON.stringify({ name: 'A', realm: { level: 7, items: [] } });
  ['pixeltown-realm-v1', 'pixeltown-arms-v1', 'pixeltown-stalk-v1', 'pixeltown-jam-v1'].forEach((k) => { st[k] = big(1900000); }); // 4 x 1.9 MB = 7.6 MB
  const b = Backup.bundle(store);
  const total = Object.keys(b.keys).reduce((n, k) => n + b.keys[k].length, 0);
  check('4. export total stays within MAX_TOTAL (' + total + ')', total <= Backup.MAX_TOTAL, String(total));
  check('4b. the town save is always in the file; what did not fit is named in warnings', !!b.keys['pixeltown-save-v1'] && b.warnings.length >= 1 && b.warnings.every((w) => w.why === 'too big for one backup file'), J(b.warnings));
  const p = Backup.plan(J(b));
  check('4c. that exported file restores (plan ok, town save restorable)', p.ok === true && p.keys.indexOf('pixeltown-save-v1') >= 0, p.message || p.error);
}
console.log(failed ? failed + ' FAILED' : 'ALL PASSED'); process.exitCode = failed ? 1 : 0;
