// Cycle 26 S (owner: 'En large bag size'): the Realm backpack holds 60 with stacking on (RM_STACK_ON: the Mad Maze page, which loads mm-gear-stack.js);
// ?stack=0 and the Town page (no mm-gear-stack.js) keep 24 exactly. An older tab (or the Town) cleans `realm` with a 24-slot cleaner and would cut a
// 60-item pack to 24 when it writes, so a 60-slot tab mirrors the overflow (items 25..60) in the sibling top-level key `realmBag` and every read puts the
// SAME items back (uid + UR tag), never one this player sold or combined. Node only, no browser, no network.
//  A. caps: 60 with stacking on, 24 without mm-gear-stack.js, 24 with ?stack=0 even when it is loaded.
//  B. cleaner keeps the first 60; the merge cut at 61 drops the LEAST valuable (unequipped, lowest tier, lowest rarity), never the T12 or the equipped one.
//  C. rmBagKeepOf: overflow only, null at <= 24, undefined on a 24-slot page (the Town never touches the key), input not mutated.
//  D. storage flow (fake localStorage): 60-slot write -> 24-slot (old / Town) write -> 60-slot read gets all 40 back (same uids, tags, fx, equip);
//     a later 60-slot write puts them back into storage; the 24-slot tab's own write never removes realmBag.
//  E. no resurrection: an overflow item sold / combined in a 60-slot tab stays gone after an old write; an item the OLD tab sold stays gone;
//     a stored pack of > 24 is never touched by the mirror.
//  F. hostile mirror input never throws and never adds a bad item (wrong v, non-array, __proto__, duplicate uid, uid >= nextUid, reused tag, 5000 entries).
//  G. Backup export / import (MMBackup) of a full 60-item save with realmBag round-trips (no item or byte cap rejects it).
// Run: node game/tests/cyc26-bag.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../shared/mm-gear-affix.js');
const G = require('../shared/mm-gear.js');
const K = require('../shared/mm-gear-stack.js');
const B = require('../shared/mm-backup.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;

const realmSrc = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const cut = realmSrc.indexOf('\nclass RealmArena');
const EXPORT = '\n;globalThis.__R = { rmCleanSave, rmMergeSave, rmReadStoredRealm, rmWriteFxKeep, rmReadFxKeep, rmBagKeepOf, rmBagRestore, rmKnownOf, RM_BACKPACK, RM_BACKPACK_OLD, RM_BAG_KEEP_KEY };';
function load(ls, opts) {
  const sandbox = { MMGear: G, MMGearAffix: A, console, localStorage: ls, URLSearchParams };
  if (opts.stack) sandbox.MMGearStack = K;
  if (opts.search) sandbox.location = { search: opts.search };
  vm.createContext(sandbox);
  vm.runInContext(realmSrc.slice(0, cut) + EXPORT, sandbox, { filename: 'realm.js(top)' });
  return sandbox.__R;
}
const store = new Map();
const fakeLS = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
let R60, R24, R0;
try { R60 = load(fakeLS, { stack: true }); R24 = load(fakeLS, {}); R0 = load(fakeLS, { stack: true, search: '?stack=0' }); } catch (e) { check('realm.js loads with rmBagKeepOf / rmBagRestore', false, e.message); console.log(`cyc26-bag: ${n - bad}/${n}`); process.exit(1); }

// ---------- A ----------
check('A: 60 slots with stacking on (mm-gear-stack.js loaded)', R60.RM_BACKPACK === 60, R60.RM_BACKPACK);
check('A: 24 slots without mm-gear-stack.js (the Town page)', R24.RM_BACKPACK === 24, R24.RM_BACKPACK);
check('A: 24 slots with ?stack=0', R0.RM_BACKPACK === 24, R0.RM_BACKPACK);
check('A: the old size is still 24', R60.RM_BACKPACK_OLD === 24);

const SAVE = 'pixeltown-save-v1';
// 40 items: classic charms / rings (some tagged) + a tiered, forged weapon at uid 33 (overflow) that is equipped
const mk = (count) => { const items = []; for (let i = 1; i <= count; i++) items.push(i === 33 ? { n: 33, id: 'sparkwand', r: 2, t: 9, a: 57, u: 9033, f: { id: 'swift', v: 0.037 }, fx: [{ id: 'blast', v: 8 }] } : { n: i, id: i % 2 ? 'heartcharm' : 'luckring', r: i % 3, u: 9000 + i }); return items; };
const realm = (items, eq) => ({ shards: 500, bestWave: 3, kills: 9, deaths: 1, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 9, xp: 0, items, nextUid: 100, eq: eq || {} });
const uids = (sv) => (sv && sv.items ? sv.items.map((x) => x.n) : []);
const sorted = (a) => a.slice().sort((x, y) => x - y).join(',');

// ---------- B ----------
{
  const big = realm(mk(70).map((it) => (it.n === 33 ? { n: 33, id: 'heartcharm', r: 0 } : it)));
  const c = R60.rmCleanSave(big);
  check('B: the 60-slot cleaner keeps the first 60 items in order', c.items.length === 60 && uids(c).join(',') === Array.from({ length: 60 }, (_, i) => i + 1).join(','), uids(c).join(','));
  check('B: the 24-slot cleaner (Town, ?stack=0) keeps the first 24 exactly as before', R24.rmCleanSave(big).items.length === 24 && R0.rmCleanSave(big).items.length === 24);
  // merge at 61: storage holds 60 (one T12 near the end, one equipped common; another tab picked 31..60), this tab knew 1..30 and picked uid 61 itself
  const st = []; for (let i = 1; i <= 60; i++) st.push({ n: i, id: 'heartcharm', r: i === 5 ? 0 : 1, u: 7000 + i });
  st[58] = { n: 59, id: 'sparkwand', r: 0, t: 12, a: 3, u: 7059 };
  st[0] = { n: 1, id: 'heartcharm', r: 0, u: 7001 };
  const stored = realm(st.map((x) => ({ ...x })), { charm: 1 });
  const mine = realm(st.slice(0, 30).map((x) => ({ ...x })).concat([{ n: 61, id: 'luckring', r: 2, u: 7061 }]), { charm: 1 }); mine.nextUid = 62;
  const m = R60.rmMergeSave(mine, stored, { base: 500, known: R60.rmKnownOf(st.slice(0, 30)) });
  check('B: a merge of 61 items keeps 60', m.items.length === 60, m.items.length);
  check('B: the cut drops the least valuable: the unequipped untiered Common (uid 5), never the T12 or the equipped Common', !uids(m).includes(5) && uids(m).includes(59) && uids(m).includes(1) && uids(m).includes(61) && m.eq.charm === 1, uids(m).join(','));
  check('B: the kept items stay in their order', uids(m).join(',') === uids(mine).concat(uids(stored).slice(30)).filter((u) => u !== 5).join(','), uids(m).join(','));
}

// ---------- C ----------
const sv40 = R60.rmCleanSave(realm(mk(40), { weapon: 33 }));
{
  const snap = J(sv40);
  const k = R60.rmBagKeepOf(sv40);
  check('C: the mirror holds exactly the overflow (items 25..40)', k && k.v === 1 && Array.isArray(k.m) && k.m.map((x) => x.n).join(',') === uids(sv40).slice(24).join(','), J(k));
  check('C: the mirror keeps the overflow item\'s equip, fx and tag', k && k.e && k.e.weapon === 33 && J(k.m.find((x) => x.n === 33)) === J(sv40.items.find((x) => x.n === 33)), J(k && k.e));
  check('C: no mirror at 24 items or fewer (an old save stays byte-identical)', R60.rmBagKeepOf(R60.rmCleanSave(realm(mk(24)))) === null && R60.rmBagKeepOf({}) === null);
  check('C: a 24-slot page returns undefined (leaves the key alone)', R24.rmBagKeepOf(sv40) === undefined && R0.rmBagKeepOf(sv40) === undefined);
  check('C: rmBagKeepOf never mutates its input', J(sv40) === snap);
}

// ---------- D ----------
const writeModern = (R, sv) => { const raw = store.get(SAVE); const p = raw ? JSON.parse(raw) : {}; store.set(SAVE, J({ ...p, realm: sv })); R.rmWriteFxKeep(); };
const writeOld = (R, sv, coins) => { // a 24-slot tab: merge its own (cleaned) memory with storage (cleaned to 24), write {...stored, realm}, then its own mirror pass
  const p = JSON.parse(store.get(SAVE)); const st = R.rmCleanSave(p.realm);
  const m = R.rmMergeSave(sv, st, { base: sv.shards, known: R.rmKnownOf(st.items) });
  store.set(SAVE, J({ ...p, coins, realm: m })); R.rmWriteFxKeep(); return m;
};
const disk = () => JSON.parse(store.get(SAVE));
store.clear(); store.set(SAVE, J({ coins: 1, realm: sv40 }));
R60.rmWriteFxKeep();
check('D: a 60-slot write puts realmBag next to realm (overflow 16 items)', disk().realmBag && disk().realmBag.m.length === 16, J(Object.keys(disk())));
const oldMem = R24.rmCleanSave(disk().realm); // the old tab loaded: it only sees the first 24
writeOld(R24, oldMem, 2);
check('D: the 24-slot write cut storage to 24 items (setup) and kept realmBag', disk().realm.items.length === 24 && !!disk().realmBag && disk().coins === 2, J({ n: disk().realm.items.length, bag: !!disk().realmBag }));
check('D: the 24-slot write dropped the overflow weapon\'s equip (setup)', !disk().realm.eq.weapon);
let back = R60.rmReadStoredRealm();
check('D: a 60-slot read gets all 40 items back, same uids', back && sorted(uids(back)) === sorted(uids(sv40)), uids(back).join(','));
check('D: the restored items are the SAME items (tags, tier, fx) and the overflow weapon is equipped again', back && J(back.items.find((x) => x.n === 33)) === J(sv40.items.find((x) => x.n === 33)) && back.items.every((it) => it.u === sv40.items.find((x) => x.n === it.n).u) && back.eq.weapon === 33, J(back && back.eq));
writeModern(R60, back);
check('D: the next 60-slot write puts the 40 items back into storage; the old tab\'s coins kept', disk().realm.items.length === 40 && disk().coins === 2 && disk().realmBag.m.length === 16);
check('D: the 24-slot reader still reads 24 (Town behaviour unchanged)', R24.rmCleanSave(R24.rmReadStoredRealm()).items.length === 24);
// a merge in a 60-slot tab against the cut storage keeps everything
writeOld(R24, oldMem, 3);
{
  const mem = R60.rmCleanSave(sv40); const known = R60.rmKnownOf(mem.items);
  const m = R60.rmMergeSave(mem, R60.rmReadStoredRealm(), { base: mem.shards, known });
  check('D: a 60-slot tab\'s merge after the old write keeps all 40', m.items.length === 40 && sorted(uids(m)) === sorted(uids(sv40)), uids(m).join(','));
}

// ---------- E ----------
{
  // sold in a 60-slot tab (overflow uid 30), then an old write
  store.clear(); store.set(SAVE, J({ coins: 1, realm: sv40 })); R60.rmWriteFxKeep();
  const mem = R60.rmCleanSave(sv40); const known = R60.rmKnownOf(mem.items);
  mem.items = mem.items.filter((x) => x.n !== 30);
  const m1 = R60.rmMergeSave(mem, R60.rmReadStoredRealm(), { base: mem.shards, known }); writeModern(R60, m1);
  check('E: after the sale the mirror no longer lists uid 30', !disk().realmBag.m.some((x) => x.n === 30) && disk().realmBag.m.length === 15);
  writeOld(R24, R24.rmCleanSave(disk().realm), 2);
  const r = R60.rmReadStoredRealm();
  check('E: an overflow item sold in a 60-slot tab is not resurrected by the old write + restore', r.items.length === 39 && !uids(r).includes(30), uids(r).join(','));
  // combined: three overflow items removed, one survivor gets a fresh uid + tag
  const mem2 = R60.rmCleanSave(r); const known2 = R60.rmKnownOf(mem2.items);
  mem2.items = mem2.items.filter((x) => ![34, 36, 38].includes(x.n)); mem2.items.push({ n: 101, id: 'heartcharm', r: 2, u: 9101 }); mem2.nextUid = 102;
  writeModern(R60, R60.rmMergeSave(mem2, R60.rmReadStoredRealm(), { base: mem2.shards, known: known2 }));
  writeOld(R24, R24.rmCleanSave(disk().realm), 3);
  const r2 = R60.rmReadStoredRealm();
  check('E: combined items stay gone, the combine result comes back', ![34, 36, 38, 30].some((u) => uids(r2).includes(u)) && uids(r2).includes(101) && r2.items.length === 37, uids(r2).join(','));
  // sold in the OLD tab (uid 3, within its first 24): not in the mirror, stays gone
  const oldMem2 = R24.rmCleanSave(disk().realm); oldMem2.items = oldMem2.items.filter((x) => x.n !== 3);
  const st = R24.rmCleanSave(disk().realm);
  const mo = R24.rmMergeSave(oldMem2, st, { base: oldMem2.shards, known: R24.rmKnownOf(st.items) });
  store.set(SAVE, J({ ...disk(), realm: mo })); R24.rmWriteFxKeep();
  const r3 = R60.rmReadStoredRealm();
  check('E: an item the old tab sold stays gone (the mirror only covers the overflow it cannot see)', !uids(r3).includes(3) && r3.items.length === 36, uids(r3).join(','));
  // a stored pack of > 24 is never touched by the mirror
  const big = R60.rmCleanSave(realm(mk(30)));
  const keepFake = { v: 1, m: [{ n: 50, id: 'heartcharm', r: 1, u: 9550 }] };
  check('E: rmBagRestore leaves a stored pack of > 24 alone (written by a 60-slot tab)', R60.rmBagRestore(big, keepFake) === big);
  check('E: a 24-slot page never restores (Town keeps 24)', R24.rmBagRestore(R24.rmCleanSave(realm(mk(10))), keepFake).items.length === 10);
}

// ---------- F ----------
{
  const base = R60.rmCleanSave(realm(mk(20))); // uids 1..20, nextUid 100
  const hostile = [null, 7, 'x', [], { v: 2, m: [] }, { v: 1 }, { v: 1, m: 'no' }, { v: 1, m: {} }, JSON.parse('{"v":1,"m":[{"__proto__":{"n":1}}]}'),
    { v: 1, m: [null, 3, 'a', [], { n: 5, id: 'heartcharm', r: 0 }] }, // uid 5 already held
    { v: 1, m: [{ n: 150, id: 'heartcharm', r: 0 }] }, // uid >= nextUid: never written by a real 60-slot tab
    { v: 1, m: [{ n: 60, id: 'heartcharm', r: 0, u: 9001 }] }, // tag 9001 already on uid 1
    { v: 1, m: [{ n: 61, id: 'nosuchitem', r: 0 }, { n: 62, id: 'heartcharm', r: 99 }, { n: -4, id: 'heartcharm', r: 0 }, { n: 63, id: 'constructor', r: 0 }] },
    { v: 1, m: [{ n: 70, id: 'heartcharm', r: 1 }], e: { weapon: 70, __proto__: { charm: 70 } } }];
  let threw = '', badAdd = '';
  hostile.forEach((h, i) => {
    let r; try { r = R60.rmBagRestore(base, h); } catch (e) { threw += i + ':' + e.message + ' '; return; }
    const extra = uids(r).filter((u) => u > 20);
    if (i === hostile.length - 1) { if (extra.join() !== '70' || r.eq.weapon !== undefined) badAdd += i + ':' + J({ extra, eq: r.eq }) + ' '; } // a charm is never equipped as a weapon by the mirror
    else if (extra.length || r.items.length !== 20) badAdd += i + ':' + extra.join('/') + ' ';
  });
  check('F: hostile mirrors never throw', !threw, threw);
  check('F: hostile mirrors add no bad item (held uid, uid >= nextUid, reused tag, unknown id, bad rarity, bad uid, bad equip)', !badAdd, badAdd);
  const huge = { v: 1, m: Array.from({ length: 5000 }, (_, i) => ({ n: 21 + i, id: 'heartcharm', r: 0 })) };
  const t0 = Date.now(); const rh = R60.rmBagRestore(R60.rmCleanSave({ ...realm(mk(20)), nextUid: 9000 }), huge);
  check('F: a 5000-entry mirror is cut to 36 entries (60-slot cap), fast', rh.items.length === 56 && Date.now() - t0 < 500, rh.items.length + ' items, ' + (Date.now() - t0) + ' ms');
  store.clear(); store.set(SAVE, '{not json'); let ok = true; try { R60.rmWriteFxKeep(); R60.rmReadStoredRealm(); } catch (e) { ok = false; }
  check('F: corrupt storage never throws', ok);
  store.clear(); store.set(SAVE, J({ coins: 1, realm: R60.rmCleanSave(realm(mk(20))) })); R60.rmWriteFxKeep();
  check('F: a 20-item save never gets realmBag (byte-identical keys)', J(Object.keys(disk())) === J(['coins', 'realm']));
}

// ---------- G ----------
{
  const s60 = R60.rmCleanSave(realm(mk(60), { weapon: 33 }));
  check('G: setup: a full 60-item save', s60.items.length === 60);
  const src = new Map(); const ls = { getItem: (k) => (src.has(k) ? src.get(k) : null), setItem: (k, v) => src.set(k, String(v)), removeItem: (k) => src.delete(k) };
  src.set(SAVE, J({ coins: 5, realm: s60, realmBag: R60.rmBagKeepOf(s60) }));
  const file = J(B.bundle(ls));
  const p = B.plan(file);
  check('G: Backup import plan accepts a full 60-item save', p && p.ok && p.keys.includes(SAVE), J(p).slice(0, 300));
  const dst = new Map(); const ld = { getItem: (k) => (dst.has(k) ? dst.get(k) : null), setItem: (k, v) => dst.set(k, String(v)), removeItem: (k) => dst.delete(k) };
  const r = B.restore(ld, file);
  const got = dst.has(SAVE) ? JSON.parse(dst.get(SAVE)) : {};
  check('G: Backup restore writes all 60 items and the realmBag mirror', r && r.ok && got.realm && got.realm.items.length === 60 && got.realmBag && got.realmBag.m.length === 36, J(r).slice(0, 300));
  check('G: the restored save reads back as 60 items in a 60-slot tab', R60.rmCleanSave(got.realm).items.length === 60);
}

console.log(`cyc26-bag: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
