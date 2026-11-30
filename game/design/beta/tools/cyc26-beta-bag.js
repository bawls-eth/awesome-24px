// Cycle 26 beta: BAG, ITEMS, SHOP, FORGE, COMBINE with real clicks / taps on the real Realm page (world mode), 1280x720, 390x844, 195x422.
// The save is seeded (a hook: reaching these states by play would take hours); every action a player does is a real click / key.
// Prints one JSON line per observation; the tester reads them (this is an observation script, not a pass/fail test).
// Run: BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc26-beta-bag.js [1280|390|195]
const L = require('./cyc26-beta-lib');
const G = require('../../../shared/mm-gear.js');
const ONLY = process.argv[2] || '';
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const LT = (t) => G.armorId('light', t), HV = (t) => G.armorId('heavy', t);
const st = (page) => page.evaluate(() => { const a = window.__mm.arena, s = a.save; const c = a._calcStats(); return { n: s.items.length, shards: s.shards, dust: s.dust || 0, eq: Object.assign({}, s.eq), ids: s.items.map((x) => x.n + ':' + x.id.replace(/^(wpn|arm)_/, '') + ':r' + x.r + (x.t ? 't' + x.t : '') + (x.f ? ':f=' + x.f.id + (x.f.l ? 'L' + x.f.l : '') : '') + (x.fx ? ':fx=' + x.fx.map((q) => q.id + (q.l ? 'L' + q.l : '')).join('+') : '')), stats: { dmg: c.dmg, maxHp: c.maxHp, fireRate: c.fireRate, guard: c.guard, speed: c.speed, crit: c.crit } }; });
const settle = async (page) => { await page.waitForFunction(() => !document.querySelector('#realm-bp-list button[data-arm]'), null, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(450); };
async function click(page, sel, opts) { // a real click on the first matching visible element (scrolled into view)
  await settle(page);
  const ok = await page.evaluate((s) => { const b = document.querySelector(s); if (!b) return false; b.scrollIntoView({ block: 'center' }); return true; }, sel);
  if (!ok) return false;
  try { await page.click(sel, Object.assign({ timeout: 4000 }, opts || {})); } catch (e) { log('CLICK-FAIL', { sel, e: String(e.message).split('\n')[0] }); return false; }
  await page.waitForTimeout(250); return true;
}
async function clickTxt(page, root, re) { // real click on the first enabled button under `root` whose text matches
  await settle(page);
  const i = await page.evaluate(([r, src]) => { const re2 = new RegExp(src, 'i'); const bs = [...document.querySelectorAll(r + ' button')]; const k = bs.findIndex((b) => re2.test(b.textContent) && !b.disabled && b.getBoundingClientRect().height > 0); if (k >= 0) { bs[k].scrollIntoView({ block: 'center' }); bs[k].setAttribute('data-c26', '1'); } return k; }, [root, re.source]);
  if (i < 0) return false;
  try { await page.click(root + ' button[data-c26="1"]', { timeout: 4000 }); } catch (e) { log('CLICK-FAIL', { re: re.source, e: String(e.message).split('\n')[0] }); return false; }
  await page.evaluate(() => document.querySelectorAll('[data-c26]').forEach((b) => b.removeAttribute('data-c26')));
  await page.waitForTimeout(300); return true;
}
const rowText = (page, uid) => page.evaluate((u) => { const li = document.querySelector(`#realm-bp-list li[data-uid="${u}"]`); return li ? li.innerText.replace(/\s+/g, ' ').slice(0, 700) : null; }, uid);
const forgeTxt = (page) => page.evaluate(() => { const b = document.getElementById('realm-bp-forge'); return b ? { text: b.innerText.replace(/\s+/g, ' ').slice(0, 1500), btns: [...b.querySelectorAll('button')].map((x) => x.textContent.trim().slice(0, 60) + (x.disabled ? ' [disabled]' : '')), w: Math.round(b.getBoundingClientRect().width), sw: b.scrollWidth } : null; });
// a new scenario = a new stored save + a real reload (writing arena.save in place would be merged with the stored copy by the game's own two-tab merge)
const reset = async (page, o, lv) => {
  await page.evaluate(([k1, p, k3, s]) => { localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k3, JSON.stringify({ realm: s })); localStorage.removeItem('pixeltown-realm-v1'); }, [L.MM, L.prof([L.hero('h-1', 'ranger', lv || 20)]), L.SAVE, L.realm(o)]);
  await page.reload(); await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await page.waitForTimeout(900);
  await page.keyboard.press('b'); await page.waitForTimeout(500);
  if (await page.evaluate(() => document.getElementById('realm-backpack').classList.contains('hidden'))) { await page.click('#realm-bp-btn').catch(() => {}); await page.waitForTimeout(500); }
};
const banner = (page) => page.evaluate(() => { const b = document.getElementById('realm-banner'); return b && !b.classList.contains('hidden') ? b.textContent : ''; });

async function run(browser, vp) {
  const tag = vp.width + 'x' + vp.height; const S = (n) => 'bag-' + n + '-' + vp.width;
  const base = [
    { n: 1, id: 'wpn_bow_triple', r: 0, t: 1, a: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'luckring', r: 1 }, { n: 4, id: LT(1), r: 0, t: 1, a: 5 },
    { n: 5, id: HV(5), r: 2, t: 5, a: 6 }, { n: 6, id: LT(12), r: 3, t: 12, a: 7 }, { n: 7, id: 'wpn_bow_longshot', r: 2, t: 9, a: 9 }, { n: 8, id: 'sparkwand', r: 0 }, { n: 9, id: 'quickwand', r: 1 },
    { n: 10, id: 'swiftcharm', r: 3 }, { n: 11, id: 'wardring', r: 2 }, { n: 12, id: 'scholarring', r: 0 },
  ];
  const A = await L.open(browser, { vp, query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 12, { shards: 500, dust: 0, items: base, nextUid: 50, eq: {} }) });
  const page = A.page; await page.waitForTimeout(1200);
  const tapOrClick = vp.width < 500 ? (sel) => page.tap(sel) : (sel) => page.click(sel);
  // ---- open the backpack the way a player does ----
  if (vp.width < 500) await tapOrClick('#realm-bp-btn'); else await page.keyboard.press('b');
  await page.waitForTimeout(600);
  log(tag + ' bp-open', await page.evaluate(() => ({ open: !document.getElementById('realm-backpack').classList.contains('hidden'), paused: window.__mm.arena.paused, count: (document.querySelector('.realm-bp-count') || {}).textContent })));
  await L.shot(page, S('open'));
  log(tag + ' layout-gear', await L.layout(page, '#realm-backpack'));
  // ---- ITEMS: equip every slot with real clicks ----
  const s0 = await st(page);
  for (const uid of [1, 2, 3, 4]) { await click(page, `#realm-bp-list button[data-act="equip"][data-uid="${uid}"]`); }
  const s1 = await st(page); log(tag + ' equip-4-slots', { before: s0.stats, after: s1.stats, eq: s1.eq });
  log(tag + ' gear-total', await page.evaluate(() => ({ line: (document.getElementById('realm-bp-cmp-total') || {}).textContent, cmp4: (document.getElementById('realm-bp-cmp4') || {}).innerText.replace(/\s+/g, ' '), api: window.__mm.arena.gearTotal() })));
  // class lock, level gate
  log(tag + ' row-heavy(class lock)', await rowText(page, 5)); log(tag + ' row-T12-light(level gate at Lv 12)', await rowText(page, 6)); log(tag + ' row-T9-bow(gate Lv16)', await rowText(page, 7));
  const lockBtn = await page.evaluate(() => [...document.querySelectorAll('#realm-bp-list button[data-gear-lock],#realm-bp-list button[data-wpn-lock]')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, lock: b.dataset.gearLock || b.dataset.wpnLock, dis: b.disabled, uid: b.closest('li').dataset.uid, w: Math.round(r.width), h: Math.round(r.height) }; }));
  log(tag + ' lock-buttons', lockBtn);
  await click(page, '#realm-bp-list li[data-uid="6"] button[data-gear-lock]'); log(tag + ' tap-locked-T12', { banner: await banner(page), eq: (await st(page)).eq, row: await rowText(page, 6) });
  // compare line (tap a row = before -> after)
  await click(page, '#realm-bp-list li[data-uid="7"] .nm'); log(tag + ' compare-after-tap', await page.evaluate(() => ({ ba: (document.getElementById('realm-bp-ba') || {}).textContent, cmp4: document.getElementById('realm-bp-cmp4').innerText.replace(/\s+/g, ' ') })));
  // ---- Stats tab ----
  await click(page, '#realm-bp-tab-stats'); await page.waitForTimeout(300);
  log(tag + ' stats-tab', await page.evaluate(() => ({ text: document.querySelector('[data-bp-pane="stats"]').innerText.replace(/\s+/g, ' ').slice(0, 1600), rows: window.__mm.arena.statsRows() })));
  await L.shot(page, S('stats')); log(tag + ' layout-stats', await L.layout(page, '#realm-backpack'));
  await click(page, '#realm-bp-tab-relics'); await page.waitForTimeout(300);
  log(tag + ' relics-tab', await page.evaluate(() => document.querySelector('[data-bp-pane="relics"]').innerText.replace(/\s+/g, ' ').slice(0, 700)));
  await L.shot(page, S('relics')); log(tag + ' layout-relics', await L.layout(page, '#realm-backpack'));
  await click(page, '#realm-bp-tab-gear');
  // ---- SELL: a plain one, then the equipped one (sell-ask) ----
  let b = await st(page); await click(page, '#realm-bp-list button[data-act="discard"][data-uid="12"]'); let c = await st(page);
  log(tag + ' sell-common-ring', { shards: [b.shards, c.shards], n: [b.n, c.n] });
  b = c; await click(page, '#realm-bp-list button[data-act="sell-ask"][data-uid="2"]'); await page.waitForTimeout(200);
  log(tag + ' sell-equipped-ask', { row: await rowText(page, 2), btns: await page.evaluate(() => [...document.querySelectorAll('#realm-bp-list li[data-uid="2"] button')].map((x) => x.textContent + '|' + JSON.stringify(x.dataset))) });
  await L.shot(page, S('sell-ask'));
  await page.waitForTimeout(600); await clickTxt(page, '#realm-bp-list li[data-uid="2"]', /sure|confirm|yes|sell/); c = await st(page);
  log(tag + ' sell-equipped-done', { shards: [b.shards, c.shards], n: [b.n, c.n], eq: c.eq });
  // ---- PACK FULL at 24 ----
  await page.evaluate(() => { const a = window.__mm.arena; while (a.save.items.length < 23) a.save.items.push({ n: a.save.nextUid++, id: 'sparkwand', r: 0 }); a.renderBackpack(); });
  await page.evaluate(() => { const a = window.__mm.arena; a.collectItem('quickwand', 1, null, false); }); let f1 = await st(page);
  const r2 = await page.evaluate(() => { const a = window.__mm.arena; const s0 = a.save.shards; const took = a.collectItem('quickwand', 2, null, false); return { took, gain: a.save.shards - s0, sale: a.lastFullSale, toast: a.lastFullToast, n: a.save.items.length }; });
  await page.waitForTimeout(4200);
  const r3 = await page.evaluate(() => { const a = window.__mm.arena; const s0 = a.save.shards; const took = a.collectItem('wpn_bow_leaf', 3, { t: 12, a: 4 }, false); return { took, gain: a.save.shards - s0, toast: a.lastFullToast, n: a.save.items.length, bags: a.bags.filter((x) => x.active).length }; });
  await page.evaluate(() => window.__mm.arena.renderBackpack());
  log(tag + ' pack-full', { at24: f1.n, count: await page.evaluate(() => document.querySelector('.realm-bp-count').textContent), plainDropWhenFull: r2, t12DropWhenFull: r3 });
  await L.shot(page, S('full24'));
  const perf = await page.evaluate(() => { const a = window.__mm.arena; const t0 = performance.now(); for (let i = 0; i < 20; i++) a.renderBackpack(); return (performance.now() - t0) / 20; }); log(tag + ' render-24-items-ms', Math.round(perf * 10) / 10);
  log(tag + ' layout-full', await L.layout(page, '#realm-backpack'));
  log(tag + ' sort-controls', await page.evaluate(() => ({ any: [...document.querySelectorAll('#realm-backpack button, #realm-backpack select')].filter((x) => /sort/i.test(x.textContent + (x.getAttribute('aria-label') || ''))).length, order: [...document.querySelectorAll('#realm-bp-list li')].slice(0, 8).map((li) => li.dataset.uid + ':' + li.dataset.rar) })));
  // ---- SHOP with the pack full, then with room ----
  await page.evaluate(() => { const a = window.__mm.arena; a.save.shards = 500; a._syncHud(); a.renderBackpack(); });
  await click(page, '#realm-backpack button[data-open-shop]'); await page.waitForTimeout(400);
  const shopDump = () => page.evaluate(() => { const sh = document.getElementById('realm-shop'); if (!sh) return null; return { open: !sh.classList.contains('hidden') && sh.style.display !== 'none', head: document.getElementById('realm-shop-body').innerText.replace(/\s+/g, ' ').slice(0, 260), rows: [...sh.querySelectorAll('button[data-buy]')].map((x) => x.dataset.buy.replace(/^(wpn|arm)_/, '') + ':r' + x.dataset.r + ':' + x.textContent.trim().replace(/\s+/g, ' ') + (x.disabled ? '[dis]' : '')), pins: sh.querySelectorAll('button[data-pin]').length }; });
  log(tag + ' shop-full-pack', await shopDump()); await L.shot(page, S('shop-full')); log(tag + ' layout-shop', await L.layout(page, '#realm-shop'));
  b = await st(page); await click(page, '#realm-shop button[data-buy="heartcharm"][data-r="0"]'); await click(page, '#realm-shop button[data-buy="heartcharm"][data-r="0"]'); c = await st(page);
  log(tag + ' buy-with-full-pack', { shards: [b.shards, c.shards], n: [b.n, c.n], banner: await banner(page), body: await page.evaluate(() => document.getElementById('realm-shop-body').innerText.replace(/\s+/g, ' ').slice(0, 200)) });
  await page.evaluate(() => { const a = window.__mm.arena; a.save.items = a.save.items.filter((x) => x.id !== 'sparkwand'); a.renderShop(); });
  for (const [id, r] of [['heartcharm', 0], ['swiftcharm', 1], ['luckring', 2], [LT(1), 0], [LT(3), 1], [LT(5), 2], ['wpn_bow_blast', 2]]) {
    b = await st(page); const sel = `#realm-shop button[data-buy="${id}"][data-r="${r}"]`; const has = await page.$(sel);
    if (!has) { log(tag + ' buy', { id, r, missing: true }); continue; }
    await click(page, sel); let mid = await st(page); if (mid.n === b.n) await click(page, sel); c = await st(page);
    log(tag + ' buy', { id, r, paid: b.shards - c.shards, gotItem: c.n - b.n, twoTaps: mid.n === b.n });
  }
  // pin star + too poor
  const pinSel = '#realm-shop button[data-pin]'; if (await page.$(pinSel)) { await click(page, pinSel); log(tag + ' pin', await page.evaluate(() => ({ ls: localStorage.getItem('mm-shop-pin'), hud: (document.getElementById('realm-shards') || {}).textContent, pinBtn: (() => { const r = document.querySelector('#realm-shop button[data-pin]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })() }))); }
  await page.evaluate(() => { const a = window.__mm.arena; a.save.shards = 10; a._syncHud(); a.renderShop(); });
  b = await st(page); await click(page, '#realm-shop button[data-buy="luckring"][data-r="2"]', { force: true }); await click(page, '#realm-shop button[data-buy="luckring"][data-r="2"]', { force: true }); c = await st(page);
  log(tag + ' too-poor', { shards: [b.shards, c.shards], n: [b.n, c.n], rows: (await shopDump()).rows.slice(0, 4) }); await L.shot(page, S('shop-poor'));
  await click(page, '#realm-shop-close');
  log(tag + ' after-shop-close', await page.evaluate(() => ({ bp: !document.getElementById('realm-backpack').classList.contains('hidden'), paused: window.__mm.arena.paused, panel: window.__mm.arena._panelName || null })));
  // ---- FORGE: a worn T12 Epic bow (hero Lv 20), real clicks ----
  // ---- level-gated fodder: a Lv 12 hero wears a Common T1 jerkin; a Rare T5 heavy and an Epic T12 light (wearable at Lv 20) are in the bag: tap Combine on the Epic row ----
  await reset(page, { level: 12, shards: 100, dust: 0, items: [{ n: 4, id: LT(1), r: 0, t: 1, a: 5 }, { n: 5, id: HV(5), r: 2, t: 5, a: 6 }, { n: 6, id: LT(12), r: 3, t: 12, a: 7 }], nextUid: 50, eq: { armor: 4 } }, 12);
  { b = await st(page); const btn = await page.evaluate(() => { const x = document.querySelector('#realm-bp-list button[data-combine="6"]'); return x ? x.textContent + '|' + x.getAttribute('aria-label') : null; });
    await click(page, '#realm-bp-list button[data-combine="6"]'); await page.waitForTimeout(300);
    const sure = await page.evaluate(() => { const li = document.querySelector('#realm-bp-list [data-cb-sure]'); return li ? li.innerText.replace(/\s+/g, ' ').slice(0, 500) : null; }); await L.shot(page, S('combine-gated'));
    if (await page.$('#realm-bp-list button[data-combine-yes]')) await click(page, '#realm-bp-list button[data-combine-yes]'); c = await st(page);
    log(tag + ' COMBINE-LEVEL-GATED-EPIC', { btn, sure, before: b.ids, after: c.ids, eq: [b.eq, c.eq] }); await L.shot(page, S('combine-gated-after')); }
  await reset(page, { level: 20, shards: 3000, dust: 3000, items: [{ n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 }, { n: 2, id: LT(12), r: 3, t: 12, a: 7 }, { n: 3, id: LT(7), r: 1, t: 7, a: 8 }, { n: 4, id: 'wpn_bow_leaf', r: 0, t: 6, a: 2 }, { n: 5, id: 'sparkwand', r: 0 }], nextUid: 60, eq: { weapon: 1, armor: 2 } });
  log(tag + ' forge-buttons', await page.evaluate(() => [...document.querySelectorAll('#realm-bp-list li')].map((li) => li.dataset.uid + ':' + [...li.querySelectorAll('button')].map((x) => x.textContent.trim()).join('|'))));
  const wUid = async () => (await st(page)).eq.weapon; const aUid = async () => (await st(page)).eq.armor;
  await click(page, `#realm-bp-list button[data-forge-open="1"]`); log(tag + ' forge-open-weapon', await forgeTxt(page)); await L.shot(page, S('forge-open'));
  log(tag + ' layout-forge', await L.layout(page, '#realm-backpack'));
  // add perk 1..3: click the first three offered perks (each: pick, then confirm)
  for (let k = 0; k < 3; k++) {
    b = await st(page); const u = await wUid();
    if (!(await page.$('#realm-bp-forge'))) await click(page, `#realm-bp-list button[data-forge-open="${u}"]`);
    const f0 = await forgeTxt(page);
    let ok = await clickTxt(page, '#realm-bp-forge', /^(?!.*(level up|replace|salvage|cancel|close|lv )).*(keen|swift|venom|blast|reach|leech|pierce|add)/);
    const f1 = await forgeTxt(page); let ok2 = await clickTxt(page, '#realm-bp-forge', /confirm|yes|forge it|add .* for/);
    c = await st(page); log(tag + ' forge-add-' + (k + 1), { ok, ok2, before: f0 && f0.btns, confirm: f1 && f1.text.slice(0, 400), paid: { dust: b.dust - c.dust, shards: b.shards - c.shards }, weapon: c.ids.find((x) => x.startsWith(c.eq.weapon + ':')), dmg: [b.stats.dmg, c.stats.dmg], crit: [b.stats.crit, c.stats.crit] });
  }
  await L.shot(page, S('forge-3perks'));
  // level up with real clicks x4
  for (let k = 0; k < 4; k++) {
    b = await st(page); const u = await wUid(); if (!(await page.$('#realm-bp-forge'))) await click(page, `#realm-bp-list button[data-forge-open="${u}"]`);
    const f0 = await forgeTxt(page); const ok = await clickTxt(page, '#realm-bp-forge', /level up/); const f1 = await forgeTxt(page); const ok2 = await clickTxt(page, '#realm-bp-forge', /confirm|yes/); c = await st(page);
    log(tag + ' forge-level-' + (k + 1), { ok, ok2, panel: k === 0 ? f0 : undefined, confirm: f1 && f1.text.slice(0, 300), paid: { dust: b.dust - c.dust, shards: b.shards - c.shards }, weapon: c.ids.find((x) => x.startsWith(c.eq.weapon + ':')), dust: c.dust });
  }
  await L.shot(page, S('forge-levels'));
  // not enough dust: what does the panel say
  await page.evaluate(() => { const a = window.__mm.arena; a.save.dust = 1; a.save.shards = 1; a.renderBackpack(); });
  { const u = await wUid(); if (!(await page.$('#realm-bp-forge'))) await click(page, `#realm-bp-list button[data-forge-open="${u}"]`); log(tag + ' forge-poor', await forgeTxt(page)); await L.shot(page, S('forge-poor')); }
  // fast-forward: huge wallet, level every perk to 50 through the game's own forgeLevelUp (the same call the Confirm button makes)
  const big = await page.evaluate(() => { const a = window.__mm.arena; a.save.dust = 9e8; a.save.shards = 9e8; const out = { steps: 0, spent: 0, dps: [] }; let guard = 0;
    for (;;) { const u = a.save.eq.weapon; const o = a.forgeLevelOptions(u); if (!o) break; const nx = o.filter((x) => x.next !== null && x.cost); if (!nx.length || guard++ > 400) break; const pick = nx.sort((x, y) => x.l - y.l)[0]; const d0 = a.save.dust; const nu = a.forgeLevelUp(u, pick.index); if (!nu) { out.stop = { l: pick.l, cost: pick.cost, afford: pick.afford, dust: a.save.dust }; break; } out.steps++; out.spent += d0 - a.save.dust; if (out.steps % 30 === 0) out.dps.push([pick.l + 1, Math.round(pick.dpsNext * 100) / 100]); }
    const u = a.save.eq.weapon; out.final = a.forgeLevelOptions(u); out.stats = a._calcStats(); out.dust = a.save.dust; out.shards = a.save.shards; a.renderBackpack(); return out; });
  log(tag + ' forge-to-50', { steps: big.steps, spent: big.spent, stop: big.stop, dps: big.dps, final: (big.final || []).map((x) => ({ id: x.id, l: x.l, max: x.max, next: x.next, text: x.text, dps: x.dps })), stats: { dmg: big.stats.dmg, fireRate: big.stats.fireRate, crit: big.stats.crit }, bad: L.badNums(big.stats), wallet: [big.dust, big.shards] });
  { const u = await wUid(); if (!(await page.$('#realm-bp-forge'))) await click(page, `#realm-bp-list button[data-forge-open="${u}"]`); log(tag + ' forge-at-50', await forgeTxt(page)); await L.shot(page, S('forge-lv50')); log(tag + ' layout-forge50', await L.layout(page, '#realm-backpack')); log(tag + ' row-lv50', await rowText(page, u));
    log(tag + ' hud-big-wallet', await page.evaluate(() => ({ shards: document.getElementById('realm-shards').textContent, dust: (document.getElementById('realm-bp-dust') || {}).textContent, cmp4: document.getElementById('realm-bp-cmp4').innerText.replace(/\s+/g, ' ') }))); }
  // armour perks: add one and level it with clicks
  { const u = await aUid(); await click(page, `#realm-bp-list button[data-forge-open="${u}"]`); const f0 = await forgeTxt(page); b = await st(page);
    await clickTxt(page, '#realm-bp-forge', /^(?!.*(level up|replace|salvage|cancel|close|lv )).*(vital|ward|fleet|resist|mend|add)/); await clickTxt(page, '#realm-bp-forge', /confirm|yes/); c = await st(page);
    const u2 = await aUid(); if (!(await page.$('#realm-bp-forge'))) await click(page, `#realm-bp-list button[data-forge-open="${u2}"]`); const f1 = await forgeTxt(page);
    await clickTxt(page, '#realm-bp-forge', /level up/); const f2 = await forgeTxt(page); await clickTxt(page, '#realm-bp-forge', /confirm|yes/); const d = await st(page);
    log(tag + ' forge-armour', { open: f0, afterAdd: c.ids.find((x) => x.startsWith(c.eq.armor + ':')), panel: f1 && f1.text.slice(0, 500), lvConfirm: f2 && f2.text.slice(0, 300), afterLv: d.ids.find((x) => x.startsWith(d.eq.armor + ':')), hp: [b.stats.maxHp, c.stats.maxHp, d.stats.maxHp], guard: [b.stats.guard, c.stats.guard, d.stats.guard] }); await L.shot(page, S('forge-armour'));
    const arm50 = await page.evaluate(() => { const a = window.__mm.arena; let n = 0; for (let g = 0; g < 400; g++) { const u = a.save.eq.armor; const o = a.forgeLevelOptions(u); const nx = o && o.filter((x) => x.next !== null && x.cost)[0]; if (!nx || !a.forgeLevelUp(u, nx.index)) break; n++; } const s = a._calcStats(); a.renderBackpack(); return { n, opts: (a.forgeLevelOptions(a.save.eq.armor) || []).map((x) => ({ id: x.id, l: x.l, text: x.text, def: x.def })), hp: s.maxHp, guard: s.guard, speed: s.speed }; });
    log(tag + ' armour-to-max', arm50); }
  // Replace on a levelled weapon perk: the warning; Cancel keeps it
  { const u = await wUid(); await click(page, `#realm-bp-list button[data-forge-open="${u}"]`); b = await st(page); const ok = await clickTxt(page, '#realm-bp-forge', /replace/); const f1 = await forgeTxt(page); await L.shot(page, S('forge-replace'));
    const ok2 = await clickTxt(page, '#realm-bp-forge', /^(?!.*(cancel|close|back)).*(keen|swift|venom|blast|reach|leech|pierce)/); const f2 = await forgeTxt(page); log(tag + ' layout-replace', await L.layout(page, '#realm-backpack'));
    const ok3 = await clickTxt(page, '#realm-bp-forge', /cancel|back|keep/); c = await st(page);
    log(tag + ' forge-replace', { ok, ok2, ok3, pick: f1, confirm: f2, kept: b.ids.find((x) => x.startsWith(b.eq.weapon + ':')) === c.ids.find((x) => x.startsWith(c.eq.weapon + ':')) }); }
  // Salvage: an unworn T7 piece, then the worn weapon (what does it ask?)
  { b = await st(page); await click(page, '#realm-bp-list button[data-forge-open="3"]'); const f0 = await forgeTxt(page); const ok = await clickTxt(page, '#realm-bp-forge', /salvage/); const f1 = await forgeTxt(page); const ok2 = await clickTxt(page, '#realm-bp-forge', /confirm|yes|salvage/); c = await st(page);
    log(tag + ' salvage-T7', { ok, ok2, panel: f0 && f0.text.slice(0, 300), ask: f1 && f1.text.slice(0, 300), dustGain: c.dust - b.dust, n: [b.n, c.n] });
    const u = await wUid(); await click(page, `#realm-bp-list button[data-forge-open="${u}"]`); await clickTxt(page, '#realm-bp-forge', /salvage/); const f2 = await forgeTxt(page); await L.shot(page, S('salvage-worn-ask')); await clickTxt(page, '#realm-bp-forge', /cancel|back|keep/);
    log(tag + ' salvage-worn-lv50-ask', f2 && { text: f2.text.slice(0, 500), btns: f2.btns }); }
  // T6 item: forge?
  log(tag + ' row-T6-bow', await rowText(page, 4));
  // ---- COMBINE ----
  await reset(page, { level: 20, shards: 100, dust: 0, items: [{ n: 1, id: 'heartcharm', r: 0 }, { n: 2, id: 'swiftcharm', r: 0 }, { n: 3, id: 'heartcharm', r: 1 }, { n: 4, id: 'luckring', r: 0 }, { n: 5, id: 'wardring', r: 0 },
    { n: 6, id: 'wpn_bow_triple', r: 0, t: 2, a: 3 }, { n: 7, id: 'wpn_bow_leaf', r: 2, t: 9, a: 4, f: { id: 'keen', v: 0.05 } }, { n: 8, id: 'sparkwand', r: 1 }, { n: 9, id: LT(12), r: 3, t: 12, a: 7 }, { n: 10, id: LT(3), r: 3, t: 3, a: 7 }, { n: 11, id: LT(1), r: 0, t: 1, a: 1 }], nextUid: 70, eq: { weapon: 6, charm: 1 } });
  log(tag + ' combine-rows', await page.evaluate(() => [...document.querySelectorAll('#realm-bp-list li')].map((li) => li.dataset.uid + ':' + [...li.querySelectorAll('button[data-combine]')].map((x) => x.textContent.trim() + (x.dataset.cbBlocked ? '[blocked]' : '') + (x.disabled ? '[dis]' : '')).join('|') + ' :: ' + ((li.querySelector('.rm-cb-hint') || {}).textContent || '').slice(0, 230))));
  await L.shot(page, S('combine-rows')); log(tag + ' layout-combine', await L.layout(page, '#realm-backpack'));
  // rings: only 2 -> no combine; charms: 3 with the worn one
  b = await st(page); await click(page, '#realm-bp-list button[data-combine="2"]'); await page.waitForTimeout(300);
  const sure = await page.evaluate(() => { const li = document.querySelector('#realm-bp-list [data-cb-sure]'); return li ? { text: li.innerText.replace(/\s+/g, ' ').slice(0, 400), btns: [...li.querySelectorAll('button')].map((x) => { const r = x.getBoundingClientRect(); return x.textContent.trim() + ' ' + Math.round(r.width) + 'x' + Math.round(r.height); }) } : null; });
  await L.shot(page, S('combine-sure')); let mid = await st(page);
  await click(page, '#realm-bp-list button[data-combine-yes]'); c = await st(page);
  log(tag + ' combine-charms(worn Common Hearty)', { sure, changedBeforeConfirm: mid.n !== b.n, before: b.ids.filter((x) => /charm/.test(x)), after: c.ids.filter((x) => /charm/.test(x)), eq: [b.eq, c.eq], hp: [b.stats.maxHp, c.stats.maxHp] });
  // weapons: worn Common T2 bow + Rare T9 forged bow + Uncommon wand, tapped from the WORN row
  b = c; await click(page, '#realm-bp-list button[data-combine="6"]'); await page.waitForTimeout(300); const sureW = await page.evaluate(() => { const li = document.querySelector('#realm-bp-list [data-cb-sure]'); return li ? li.innerText.replace(/\s+/g, ' ').slice(0, 400) : null; });
  if (await page.$('#realm-bp-list button[data-combine-no]')) { await click(page, '#realm-bp-list button[data-combine-no]'); const k = await st(page); log(tag + ' combine-weapon-cancel', { same: JSON.stringify(k.ids) === JSON.stringify(b.ids) }); await click(page, '#realm-bp-list button[data-combine="6"]'); }
  await click(page, '#realm-bp-list button[data-combine-yes]'); c = await st(page);
  log(tag + ' combine-weapons(worn weakest)', { sure: sureW, before: b.ids.filter((x) => /bow|wand/.test(x)), after: c.ids.filter((x) => /bow|wand/.test(x)), eq: [b.eq, c.eq], dmg: [b.stats.dmg, c.stats.dmg], slotText: await page.evaluate(() => document.querySelector('.realm-bp-slot[data-slot="weapon"]').innerText.replace(/\s+/g, ' ')), row: await rowText(page, c.eq.weapon) });
  // armour: Epic T12 + Epic T3 + Common -> Already Epic
  b = c; await click(page, '#realm-bp-list button[data-combine="11"]'); await page.waitForTimeout(300); if (await page.$('#realm-bp-list button[data-combine-yes]')) await click(page, '#realm-bp-list button[data-combine-yes]'); c = await st(page);
  log(tag + ' combine-already-epic', { same: JSON.stringify(b.ids) === JSON.stringify(c.ids), banner: await banner(page), row: (await rowText(page, 11) || '').slice(0, 300) });
  await L.shot(page, S('combine-done'));
  // save persisted?
  const persisted = await page.evaluate(() => { const a = window.__mm.arena; a.flushSave && a.flushSave(); const s = JSON.parse(localStorage.getItem('pixeltown-save-v1') || '{}').realm || {}; return { items: (s.items || []).length, mem: a.save.items.length, eq: s.eq, shards: s.shards }; });
  log(tag + ' persisted', persisted);
  await page.reload(); await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await page.waitForTimeout(800);
  log(tag + ' after-reload', await st(page));
  log(tag + ' errors', A.errors); log(tag + ' db', A.db.attempts());
  await A.ctx.close();
}
(async () => {
  const browser = await L.chromium.launch();
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }, { width: 195, height: 422 }]) { if (ONLY && String(vp.width) !== ONLY) continue; try { await run(browser, vp); } catch (e) { log(vp.width + ' CRASH', String(e.stack).slice(0, 900)); } }
  await browser.close();
})();
