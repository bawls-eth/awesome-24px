// Cycle 21 S: stale-tab forge perks. A tab running pre-cycle-19 code cleans `realm` without knowing `fx` and writes it back whole, so forged perks 2 and 3
// vanished from storage. realm.js now mirrors fx into the top-level additive key `realmFx` of pixeltown-save-v1 (every page keeps the other top-level keys
// when it writes `realm`), and every read (rmReadStoredRealm, the arena constructor) puts a stripped fx back onto THE SAME item. Node only, no browser.
//  A. rmFxKeepOf / rmFxRestore: round trip, same-item rule (uid, id, r, t, a, f.id, UR tag), hostile mirror, no fx = no mirror, input never mutated.
//  B. rmMergeSave: a fresh tab (no fx in memory) merged with the restored storage keeps fx; old saves byte-identical.
//  C. Storage flow with a fake localStorage: modern write -> old-tab write (fx stripped, realmFx kept) -> modern read keeps perks 2 and 3; rmWriteFxKeep
//     writes nothing for a save without fx and drops the mirror once no item has fx.
// Run: node game/tests/cyc21-fx-keep.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../shared/mm-gear-affix.js');
const G = require('../shared/mm-gear.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;

const store = new Map();
const fakeLS = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, clear: () => store.clear() };
const realmSrc = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const cut = realmSrc.indexOf('\nclass RealmArena');
const sandbox = { MMGear: G, MMGearAffix: A, console, localStorage: fakeLS };
vm.createContext(sandbox);
let R = null;
try {
  vm.runInContext(realmSrc.slice(0, cut) + '\n;globalThis.__R = { rmCleanSave, rmMergeSave, rmReadStoredRealm, rmFxKeepOf, rmFxRestore, rmWriteFxKeep, rmReadFxKeep, RM_FX_KEEP_KEY };', sandbox, { filename: 'realm.js(top)' });
  R = sandbox.__R;
} catch (e) { check('realm.js exposes rmFxKeepOf / rmFxRestore / rmWriteFxKeep / rmReadFxKeep', false, e.message); console.log(`cyc21-fx-keep: ${n - bad}/${n}`); process.exit(1); }

const FX = [{ id: 'blast', v: 0.05 }, { id: 'reach', v: 0.06 }];
const W = { n: 7, id: 'sparkwand', r: 2, t: 9, a: 57, u: 424242, f: { id: 'swift', v: 0.037 }, fx: FX };
const OTHER = { n: 8, id: 'sparkwand', r: 1, t: 5 };
const realm = (items) => ({ shards: 100, bestWave: 3, kills: 9, deaths: 1, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 9, xp: 0, items, nextUid: 20, eq: { weapon: 7 }, dust: 40 });
const strip = (sv) => JSON.parse(J(sv, (k, v) => (k === 'fx' ? undefined : v))); // what an old cleaner writes back
const fxOf = (sv, uid) => { const it = (sv.items || []).find((x) => x.n === uid); return it && it.fx ? J(it.fx.map((p) => p.id)) : null; };
const want = J(['blast', 'reach']);

// ---------- A ----------
const sv = R.rmCleanSave(realm([W, OTHER]));
const snap = J(sv);
check('the test item keeps fx through rmCleanSave (setup)', fxOf(sv, 7) === want, J(sv.items));
const keep = R.rmFxKeepOf(sv);
check('rmFxKeepOf: one entry for the item with fx, keyed by uid|id|r|t|a|f.id, with the UR tag', keep && keep.v === 1 && Object.keys(keep.m).length === 1 && keep.m['7|sparkwand|2|9|57|swift'] && keep.m['7|sparkwand|2|9|57|swift'].u === 424242 && J(keep.m['7|sparkwand|2|9|57|swift'].fx.map((p) => p.id)) === want, J(keep));
check('rmFxKeepOf never mutates its input', J(sv) === snap);
check('rmFxKeepOf: no item with fx -> null (no mirror)', R.rmFxKeepOf(R.rmCleanSave(realm([OTHER, { n: 9, id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'swift', v: 0.037 } }]))) === null && R.rmFxKeepOf({}) === null && R.rmFxKeepOf(null) === null);
const old = strip(sv);
check('the old writer really drops fx (setup)', fxOf(R.rmCleanSave(old), 7) === null && R.rmCleanSave(old).items[0].f.id === 'swift');
const back = R.rmFxRestore(old, keep);
check('rmFxRestore: perks 2 and 3 come back on the same item, f and everything else unchanged', fxOf(back, 7) === want && J(R.rmCleanSave(back)) === J(sv), J(back.items));
check('rmFxRestore never mutates its input', J(old) === J(strip(sv)));
check('rmFxRestore: no mirror / hostile mirror -> the very same object back', R.rmFxRestore(old, null) === old && R.rmFxRestore(old, undefined) === old && R.rmFxRestore(old, 7) === old && R.rmFxRestore(old, []) === old && R.rmFxRestore(old, { v: 2, m: keep.m }) === old && R.rmFxRestore(old, { v: 1, m: [] }) === old && R.rmFxRestore(old, JSON.parse('{"v":1,"m":{"__proto__":{"fx":[]}}}')) === old);
const mk = (patch) => R.rmFxRestore(strip(R.rmCleanSave(realm([Object.assign({}, W, patch), OTHER]))), keep);
check('same-item rule: another uid does not get the perks', fxOf(mk({ n: 11 }), 11) === null);
check('same-item rule: another first perk (f.id) does not get them', fxOf(mk({ f: { id: 'keen', v: 0.03 } }), 7) === null);
check('same-item rule: another rarity / tier / seed does not get them', fxOf(mk({ r: 3 }), 7) === null && fxOf(mk({ t: 10 }), 7) === null && fxOf(mk({ a: 58 }), 7) === null);
check('same-item rule: a different UR tag (uid reused) does not get them', fxOf(mk({ u: 99 }), 7) === null);
check('an old tab that also lost the UR tag still gets them back (f + uid + id + r + t + a match)', fxOf(mk({ u: undefined }), 7) === want);
check('an item that already has fx keeps its own (never overwritten)', (() => { const own = R.rmCleanSave(realm([Object.assign({}, W, { fx: [{ id: 'leech', v: 0.05 }] }), OTHER])); return fxOf(R.rmFxRestore(own, keep), 7) === J(['leech']); })());
check('hostile fx in the mirror is cleaned like a save (duplicates / f.id / junk dropped)', (() => { const hk = { v: 1, m: { '7|sparkwand|2|9|57|swift': { fx: [{ id: 'swift', v: 1 }, null, { id: 'blast', v: 1e9 }, { id: 'blast', v: 0.05 }, { id: 'reach', v: 0.06 }] } } }; return fxOf(R.rmFxRestore(old, hk), 7) === want; })());
check('an old save (no fx, no mirror) stays byte-identical', (() => { const o = R.rmCleanSave(realm([OTHER])); return J(R.rmCleanSave(R.rmFxRestore(o, null))) === J(o) && J(R.rmCleanSave(R.rmFxRestore(o, keep))) === J(o); })());

// ---------- B ----------
// A new tab whose memory came from the stripped storage (fx lost) merged with storage read through the mirror keeps the perks; and a tab holding fx
// merged with stripped storage keeps them (cycle 19 rule, still true).
const fresh = R.rmCleanSave(old);
const known = new Set([7, 8, '7:', '7:424242', '8:']);
const m1 = R.rmMergeSave(fresh, R.rmFxRestore(old, keep), { known });
check('rmMergeSave(stale memory, restored storage) keeps perks 2 and 3 on the same item', fxOf(m1, 7) === want && m1.items.length === 2, J(m1.items));
const m2 = R.rmMergeSave(sv, old, { known });
check('rmMergeSave(modern memory, stripped storage) keeps them (cycle 19 rule)', fxOf(m2, 7) === want);
const m3 = R.rmMergeSave(fresh, old, { known });
check('without the mirror the perks ARE lost (the hole this closes)', fxOf(m3, 7) === null);

// ---------- C ----------
const SAVE = 'pixeltown-save-v1';
store.clear();
store.set(SAVE, J({ coins: 5, realm: sv }));
R.rmWriteFxKeep();
let top = JSON.parse(store.get(SAVE));
check('rmWriteFxKeep writes the top-level realmFx next to realm (other keys untouched)', top.coins === 5 && top.realmFx && top.realmFx.m['7|sparkwand|2|9|57|swift'] && J(top.realm) === J(sv), J(top));
const before = store.get(SAVE); R.rmWriteFxKeep();
check('rmWriteFxKeep does not rewrite an unchanged mirror', store.get(SAVE) === before);
// the old tab: reads realm, cleans it with a cleaner that has no fx, writes { ...stored, realm } (mad-maze.js / main.js writeSave)
store.set(SAVE, J(Object.assign(JSON.parse(store.get(SAVE)), { realm: strip(sv), coins: 6 })));
check('after the old tab wrote, storage holds no fx but keeps realmFx', !/"fx"/.test(J(JSON.parse(store.get(SAVE)).realm)) && !!JSON.parse(store.get(SAVE)).realmFx);
const rd = R.rmReadStoredRealm();
check('rmReadStoredRealm (every resync / persist read) gives perks 2 and 3 back on the same item', fxOf(rd, 7) === want, J(rd && rd.items));
R.rmWriteFxKeep();
check('the mirror survives a modern write that follows the old one (rebuilt from the restored storage)', !!JSON.parse(store.get(SAVE)).realmFx);
// the item is salvaged in a modern tab: once no item has fx the mirror is removed
store.set(SAVE, J(Object.assign(JSON.parse(store.get(SAVE)), { realm: R.rmCleanSave(realm([OTHER])) })));
R.rmWriteFxKeep();
check('no item with fx left: the mirror key is removed', !('realmFx' in JSON.parse(store.get(SAVE))));
store.set(SAVE, J({ coins: 1, realm: R.rmCleanSave(realm([OTHER])) }));
const plain = store.get(SAVE); R.rmWriteFxKeep();
check('a save without fx is never touched (byte-identical, no realmFx added)', store.get(SAVE) === plain);
store.set(SAVE, '{"realm":'); R.rmWriteFxKeep();
check('a corrupt save is left alone (no throw, nothing written)', store.get(SAVE) === '{"realm":' && R.rmReadStoredRealm() === null && R.rmReadFxKeep() === null);

console.log(`cyc21-fx-keep: ${n - bad}/${n}`);
if (bad) { console.log('FAILED'); process.exit(1); }
console.log('ALL PASSED');
