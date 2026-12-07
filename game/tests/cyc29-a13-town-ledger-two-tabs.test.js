// Cycle 29 A13: the Museum's wild ledger (ffDiscovered) in two Town tabs. saveFloraFaunaLog used to write the whole set with a plain
// writeSave, so a second (stale) tab that logged another species overwrote the first tab's discovery (the species came back as
// undiscovered and paid its +1 star again); adoptSave never took the set from storage either. Now it is a union write, like the fossils.
// OFFLINE ONLY: offlineStub (blockDb + Firebase SDK answered empty), entry through "Play offline", ADMIN bot, never chats or writes to Firebase.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc29-a13-town-ledger-two-tabs.test.js
const { chromium } = require('playwright');
const { check, done, offlineStub, exposeGame, joinOffline } = require('./helpers');
const BASE = process.env.BASE || 'http://localhost:8440/game/index.html';
const SAVE_KEY = 'pixeltown-save-v1';

const log = (page, id) => page.evaluate((i) => { const t = window.__g.scene.getScene('Town'); const spec = t.ffSpecimens.find((s) => s.id === i); if (!spec) return false; t.collectFloraFauna(spec); return true; }, id);
const stored = (page) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) || '{}').ffDiscovered || []).slice().sort(), SAVE_KEY);
const mem = (page) => page.evaluate(() => [...window.__g.scene.getScene('Town').ffDiscovered].sort());
const listener = (page, on) => page.evaluate((o) => { const t = window.__g.scene.getScene('Town'); window[o ? 'addEventListener' : 'removeEventListener']('storage', t._onSaveStorage); }, on);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = await offlineStub(ctx); // two pages of ONE context (shared localStorage, real storage events)
  const errors = { a: [], b: [] };
  const mk = async (tag) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors[tag].push(e.message)); await exposeGame(p); await p.goto(BASE); return p; };
  const a = await mk('a'); const b = await mk('b');
  await joinOffline(a, 'ADMINa13');
  await joinOffline(b, 'ADMINa13');
  await a.waitForTimeout(400);

  // 1. B is stale (its storage listener off): A logs fox, B logs deer. Storage keeps both (union), B's own set gains fox.
  await listener(b, false);
  check('1. fox and deer exist as specimens in both tabs', (await log(a, 'fox')) && (await log(b, 'deer')));
  await b.waitForTimeout(300);
  const s1 = await stored(a);
  check('1. storage holds BOTH species after the stale tab logged one', s1.includes('fox') && s1.includes('deer'), JSON.stringify(s1));
  check('1. the stale tab adopted the union into its own ledger', JSON.stringify(await mem(b)) === JSON.stringify(s1), JSON.stringify(await mem(b)));

  // 2. B listens again: A logs a third species, B's ledger follows storage (it counts there, no second +1 star for it).
  await listener(b, true);
  await log(a, 'bird');
  await b.waitForFunction(() => window.__g.scene.getScene('Town').ffDiscovered.has('bird'), null, { timeout: 5000 }).catch(() => {});
  check('2. a species another tab logged counts in this tab at once', (await mem(b)).includes('bird'), JSON.stringify(await mem(b)));
  const before = await stored(b);
  await log(b, 'bird');
  check('2. logging it again in the second tab changes nothing (already logged)', JSON.stringify(await stored(b)) === JSON.stringify(before));

  check('3. no page errors', errors.a.length === 0 && errors.b.length === 0, JSON.stringify(errors).slice(0, 300));
  check('4. literal 0 database attempts', db.attempts() === 0, String(db.attempts()));
  await ctx.close(); await browser.close(); done();
})().catch((e) => { console.error(e); process.exitCode = 1; });
