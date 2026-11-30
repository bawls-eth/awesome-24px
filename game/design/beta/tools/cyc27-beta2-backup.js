// backup export -> wipe -> import round trip of a realm save with 60 forged / levelled items (page-level, offline, own origin storage only).
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
(async () => {
  const browser = await L.chromium.launch();
  const items = []; let n = 1;
  for (let i = 0; i < 60; i++) { const t = 7 + (i % 6); const it = { n: n++, id: i % 2 ? G.armorId('light', t) : 'wpn_bow_triple', r: i % 4, t, a: 1 + (i % 5) }; if (i % 3 === 0) { it.f = { id: i % 2 ? 'resist' : 'keen', v: 0.1, l: 1 + i % 9 }; if (i % 2 === 0) it.fx = [{ id: 'swift', v: 0.05, l: 2 }, { id: 'venom', v: 0.2 }]; } items.push(it); }
  const A = await L.wopen(browser, { width: 1280, height: 720 }, 'ranger', 30, { shards: 12345, dust: 6789, items, nextUid: 100, eq: { weapon: 1, armor: 2 }, gc: ['combine'] });
  const p = A.page; await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const out = { has: typeof window.MMBackup };
    if (typeof window.MMBackup !== 'object') return out;
    const B = window.MMBackup; const before = JSON.parse(localStorage.getItem('pixeltown-save-v1')).realm;
    const bun = B.bundle(localStorage); out.bundleKeys = Object.keys(bun.keys || bun.entries || bun).slice(0, 10);
    const json = JSON.stringify(bun); out.bytes = json.length;
    const pl = B.plan(json); out.plan = { ok: pl.ok, error: pl.error, message: pl.message, keys: (pl.keys || []).length };
    localStorage.removeItem('pixeltown-save-v1');
    const ap = pl.ok ? B.apply(localStorage, pl) : null; out.apply = ap && { ok: ap.ok, error: ap.error };
    const after = JSON.parse(localStorage.getItem('pixeltown-save-v1') || 'null'); const ar = after && after.realm;
    out.same = ar ? { items: ar.items.length === before.items.length, deep: JSON.stringify(ar.items) === JSON.stringify(before.items), shards: ar.shards === before.shards, dust: ar.dust === before.dust, eq: JSON.stringify(ar.eq) === JSON.stringify(before.eq), nextUid: ar.nextUid + '/' + before.nextUid, gc: JSON.stringify(ar.gc) + '/' + JSON.stringify(before.gc) } : 'no realm after';
    // hostile import: item with NaN / huge levels / duplicate uid / negative dust
    const evil = JSON.parse(json); const key = Object.keys(evil.keys || {}).find((k) => k === 'pixeltown-save-v1');
    if (key) { const s = JSON.parse(evil.keys[key]); s.realm.dust = -50; s.realm.shards = 1e30; s.realm.items.push(Object.assign({}, s.realm.items[0])); s.realm.items[3].f = { id: 'keen', v: 99, l: 9999 }; s.realm.items[4].r = 9; evil.keys[key] = JSON.stringify(s); const pe = B.plan(JSON.stringify(evil)); out.evilPlan = { ok: pe.ok, error: pe.error }; if (pe.ok) { localStorage.removeItem('pixeltown-save-v1'); B.apply(localStorage, pe); const q = JSON.parse(localStorage.getItem('pixeltown-save-v1')).realm; const uids = q.items.map((x) => x.n); out.evil = { dust: q.dust, shards: q.shards, items: q.items.length, dupUid: uids.length !== new Set(uids).size, lvl3: q.items[3] && q.items[3].f, r4: q.items[4] && q.items[4].r }; } }
    return out;
  });
  L.log('backup', r);
  await p.reload(); await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await p.waitForTimeout(800);
  L.log('after hostile import + reload (what the game made of it)', await p.evaluate(() => { const a = window.__mm.arena; const uids = a.save.items.map((x) => x.n); return { dust: a.save.dust, shards: a.save.shards, items: uids.length, dupUid: uids.length !== new Set(uids).size, rMax: Math.max.apply(null, a.save.items.map((x) => x.r)), perk3: JSON.stringify(a.save.items.find((x) => x.f && x.f.l > 60) || null).slice(0, 100) }; }));
  L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
