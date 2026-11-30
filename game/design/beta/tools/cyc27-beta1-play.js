// Cycle 26 beta: PROGRESSION TO THE END on the real Realm world page (offline). A fresh profile picks a hero with a real click, moves / fires / dashes with real
// keys and the mouse, then a simple in-page bot plays with the game's own stick input (setMoveStick / setAimStick / cast) while the REAL update is stepped at 1/60 s
// (simulated time: the hook only fast-forwards the clock). The bot strafes around the nearest enemy, walks over bags, equips the best wearable piece per slot,
// sells / salvages the rest when the pack nears 24. FAST-FORWARDS (all printed as FF lines, never silent): walking between spawn groups / to an altar is a teleport;
// a death is counted and the hero is refilled on the spot (the real death card is tested by cyc27-beta-death.js); when a zone's level target is not reached inside
// its time cap the missing XP is granted through the game's own _gainXp.
// Modes:  play (default): fresh hero, Shore -> Midlands -> Highlands -> Godlands, each zone's altar bosses, then the Trial of Six.
//         ttk <build>: a Lv 20 hero with a seeded build fights one Godlands altar boss and the Trial (build = low | mid | l10 | l38).
// Run: BASE=http://localhost:9201/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta-play.js [play|ttk low]
const L = require('./cyc27-beta1-lib');
const G = require('../../../shared/mm-gear.js');
const MODE = process.argv[2] || 'play', BUILD = process.argv[3] || 'low';
const CAP = { grind: [240, 300, 300, 300], boss: 240 }; // sim seconds
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
const BOT = `() => {
  const a = window.__mm.arena, w = window.__mm.world, p = a.player, T = w.TILE;
  cancelAnimationFrame(a._raf); a._loop = () => {};
  const S = window.__bot = { deaths: 0, deathLog: [], tele: 0, strafe: 1, st: 0, idle: 0, seen: {}, gi: 0, dmgTaken: 0, sold: 0, salv: 0, picked: 0, lv: [], t0: a.clock };
  a._die = function () { S.deaths++; S.deathLog.push({ t: Math.round(a.clock - S.t0), by: a._felledBy || '', zone: (w.zone() || {}).zone }); p.hp = a.stats.maxHp; p.iframes = 2; a.eBullets.forEach((b) => { b.active = false; }); };
  const oc = a.collectItem.bind(a); a.collectItem = function () { S.picked++; return oc.apply(a, arguments); };
  const ol = a._levelUp.bind(a); a._levelUp = function () { const r = ol.apply(a, arguments); S.lv.push([a.save.level, Math.round(a.clock - S.t0)]); return r; };
  const near = () => { let b = null, bd = 1e9; for (const e of a.enemies) { if (!e.active) continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; b = e; } } return b ? { e: b, d: bd } : null; };
  S.near = near;
  S.tp = (tx, ty) => { const f = w.nearestFree(Math.floor(tx), Math.floor(ty), 8) || { x: Math.floor(tx), y: Math.floor(ty) }; p.x = (f.x + 0.5) * T; p.y = (f.y + 0.5) * T; S.tele++; };
  S.nextGroup = (zone) => { const gs = w.world.spawnGroups.filter((g) => g.zone === zone); if (!gs.length) return false; let best = null, bd = 1e9; for (const g of gs) { const k = g.x + ',' + g.y; if (S.seen[k] > a.clock - 90) continue; const d = Math.hypot((g.x + 0.5) * T - p.x, (g.y + 0.5) * T - p.y); if (d > 300 && d < bd) { bd = d; best = g; } } if (!best) { S.seen = {}; return false; } S.seen[best.x + ',' + best.y] = a.clock; S.tp(best.x + 3, best.y + 3); return true; };
  S.gear = () => { const sv = a.save; const score = (x) => (x.t || 0) * 10 + x.r * 3 + (x.f ? 2 : 0); const bySlot = {};
    sv.items.forEach((x) => { const d = a._itemDef ? a._itemDef(x.id) : null; let ok = true; try { ok = a._gearOk(x) && (!a._wpnCanEquip || a._wpnCanEquip(x.id) !== false); } catch (e) { ok = false; } const sl = a._slotOf ? a._slotOf(x) : null; x.__ok = ok; });
    const rows = [...document.querySelectorAll('#realm-bp-list li')];
    return null; };
  S.think = (dt) => { const n = near(); let mx = 0, my = 0;
    if (n && n.d < 640) { S.idle = 0; const dx = n.e.x - p.x, dy = n.e.y - p.y, l = n.d || 1; a.setAimStick(dx / l, dy / l, true);
      S.st -= dt; if (S.st <= 0) { S.strafe = -S.strafe; S.st = 0.7 + Math.random() * 1.3; }
      const want = n.e.type === 'boss' ? 250 : 190; const rad = n.d > want + 30 ? 1 : (n.d < want - 30 ? -1 : 0);
      mx = dx / l * rad - dy / l * S.strafe * 0.9; my = dy / l * rad + dx / l * S.strafe * 0.9;
      for (let i = 0; i < 4; i++) { if (a.abilityUnlocked(i) && !(a.abilityCd[i] > 0) && (i !== 0 || p.hp < a.stats.maxHp * 0.6)) a.cast(i); }
    } else { a.setAimStick(0, 0, false); S.idle += dt; const bag = a.bags.find((b) => b.active && !b.waitRoom); if (bag) { const dx = bag.x - p.x, dy = bag.y - p.y, l = Math.hypot(dx, dy) || 1; mx = dx / l; my = dy / l; if (l > 30) S.idle = Math.min(S.idle, 1.5); } else if (n) { mx = (n.e.x - p.x) / n.d; my = (n.e.y - p.y) / n.d; } }
    const l = Math.hypot(mx, my) || 1; a.setMoveStick(mx / l, my / l); };
  S.run = (sec, zone) => { const n = Math.round(sec * 60); const hp0 = p.hp; for (let i = 0; i < n; i++) { if (a.paused || a.state !== 'play') break; S.think(1 / 60); const h = p.hp; a._update(1 / 60); a._camStep(1 / 60); if (p.hp < h) S.dmgTaken += h - p.hp; if (zone !== undefined && zone !== null && S.idle > 2.5) { S.idle = 0; S.nextGroup(zone); } }
    a._draw(); return { paused: a.paused, state: a.state, t: Math.round(a.clock - S.t0), lv: a.save.level, hp: Math.round(p.hp) }; };
  return true; }`;
// the pack: equip the best wearable piece per slot (the game's own equip), then when >= 20 items salvage tiered spares (dust) and sell plain spares (shards)
const GEAR = `() => { const a = window.__mm.arena, S = window.__bot, sv = a.save; const slotOf = (x) => (x.id.indexOf('arm_') === 0 ? 'armor' : x.id.indexOf('wpn_') === 0 || /wand/.test(x.id) ? 'weapon' : /charm/.test(x.id) ? 'charm' : 'ring');
  const score = (x) => (x.t || 0) * 10 + x.r * 3 + (x.f ? 2 : 0) + (x.id.indexOf('wpn_') === 0 ? 1 : 0); const best = {};
  sv.items.forEach((x) => { let ok = false; try { ok = a._gearOk(x); } catch (e) { ok = false; } if (!ok) return; const s = slotOf(x); if (!best[s] || score(x) > score(best[s])) best[s] = x; });
  let eqN = 0; Object.keys(best).forEach((s) => { const cur = sv.items.find((x) => x.n === sv.eq[s]); if (!cur || score(best[s]) > score(cur)) { const before = sv.eq[s]; a.equip(best[s].n); if (sv.eq[s] !== before) eqN++; } });
  if (sv.items.length >= 20) { const eq = Object.values(sv.eq); const spare = sv.items.filter((x) => eq.indexOf(x.n) < 0).sort((x, y) => score(x) - score(y)).slice(0, sv.items.length - 10);
    spare.forEach((x) => { if (x.t && a.salvageInfo && a.salvageInfo(x.n)) { if (a.salvage(x.n)) S.salv++; } else { a.discard(x.n); S.sold++; } }); }
  const c = a._calcStats(); return { eqN, n: sv.items.length, eq: Object.keys(sv.eq).map((s) => { const x = sv.items.find((q) => q.n === sv.eq[s]); return x ? s + ':' + x.id.replace(/^(wpn|arm)_/, '') + ':r' + x.r + (x.t ? 't' + x.t : '') : s + ':?'; }), dmg: Math.round(c.dmg * 100) / 100, hp: c.maxHp, guard: c.guard }; }`;
const SNAP = `() => { const a = window.__mm.arena, w = window.__mm.world, S = window.__bot || {}; const sv = a.save; return { t: Math.round(a.clock - (S.t0 || 0)), lv: sv.level, xp: sv.xp, shards: sv.shards, dust: sv.dust || 0, kills: w.kills(), items: sv.items.length, deaths: S.deaths, tele: S.tele, picked: S.picked, sold: S.sold, salv: S.salv, dmgTaken: Math.round(S.dmgTaken || 0), zone: (w.zone() || {}).name || (w.zone() || {}).zone, hp: Math.round(a.player.hp) + '/' + a.stats.maxHp }; }`;
const ev = (page, src, arg) => page.evaluate(`(${src})(${arg === undefined ? '' : JSON.stringify(arg)})`);
async function overlays(page, tag) { // anything a player would have to answer: the dash card, the first-session card, a paused panel
  const o = await page.evaluate(() => { const a = window.__mm.arena, w = window.__mm.world; const vis = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && !e.classList.contains('hidden') && e.getClientRects().length > 0; };
    return { paused: a.paused, state: a.state, b1: vis('rw-build1'), b1st: w.build1Card(), fe: w.firstEnd.state().open, coach: vis('mm-coach') ? document.getElementById('mm-coach').innerText.replace(/\s+/g, ' ').slice(0, 200) : '', banner: vis('realm-banner') ? document.getElementById('realm-banner').textContent : '' }; });
  if (o.b1) { await L.shot(page, tag + '-dashcard'); const lay = await L.layout(page, '#rw-build1'); const txt = await page.evaluate(() => document.getElementById('rw-build1').innerText.replace(/\s+/g, ' ')); await page.click('#rw-b1-quick'); await page.waitForTimeout(200);
    log('DASH-CARD', { tag, text: txt, layout: lay, after: await page.evaluate(() => ({ b1: window.__mm.arena.save.build1, cds: window.__mm.arena.build1Cds && window.__mm.arena.build1Cds(), open: window.__mm.world.build1Card().open })) }); }
  if (o.fe) { await L.shot(page, tag + '-firstend'); log('FIRST-SESSION-CARD', await page.evaluate(() => { const e = document.querySelector('#rw-firstend, .rw-fe, [id*="firstend"], [id*="first-end"]'); return { st: window.__mm.world.firstEnd.state(), text: e ? e.innerText.replace(/\s+/g, ' ').slice(0, 400) : null }; })); await page.evaluate(() => window.__mm.world.firstEnd.close && window.__mm.world.firstEnd.close()); }
  return o;
}
async function grind(page, zone, untilLv, cap, tag) {
  const s0 = await ev(page, SNAP); let last = null; const tips = new Set();
  await page.evaluate((z) => { window.__bot.seen = {}; window.__bot.nextGroup(z); }, zone);
  for (let t = 0; t < cap; t += 10) {
    const r = await ev(page, `(z) => window.__bot.run(10, z)`, zone); const o = await overlays(page, tag); if (o.coach) tips.add(o.coach); if (o.banner) tips.add('banner: ' + o.banner);
    if (r.paused && !o.b1) { log('PAUSED-UNEXPECTED', { tag, o }); await page.evaluate(() => window.__mm.arena.setPaused(false)); }
    if (t % 30 === 20) last = await ev(page, GEAR);
    if (r.lv >= untilLv) break;
  }
  const s1 = await ev(page, SNAP); const dt = Math.max(1, s1.t - s0.t);
  log('GRIND ' + tag, { zone, simSec: dt, lv: [s0.lv, s1.lv], kills: s1.kills - s0.kills, killsPerMin: Math.round((s1.kills - s0.kills) * 600 / dt) / 10, shards: s1.shards - s0.shards, shardsPerMin: Math.round((s1.shards - s0.shards) * 600 / dt) / 10, dust: s1.dust - s0.dust, picked: s1.picked - s0.picked, deaths: s1.deaths - s0.deaths, dmgTaken: s1.dmgTaken - s0.dmgTaken, teleports: s1.tele - s0.tele, gear: last, snap: s1, tips: [...tips].slice(0, 12) });
  if (s1.lv < untilLv) { const ff = await page.evaluate((lv) => { const a = window.__mm.arena; let n = 0, g = 0; while (a.save.level < lv && g++ < 5000) { a._gainXp(50); n += 50; } return { xp: n, lv: a.save.level }; }, untilLv); log('FF level (not reached inside the cap)', { tag, target: untilLv, granted: ff }); await overlays(page, tag); }
  await L.shot(page, 'play-' + tag);
  return s1;
}
async function boss(page, i, tag) {
  const site = await page.evaluate((k) => window.__mm.world.bossSites()[k], i);
  await page.evaluate((s) => { const a = window.__mm.arena; a.enemies.forEach((e) => { if (e.type !== 'boss') e.active = false; }); a.eBullets.forEach((b) => { b.active = false; }); window.__bot.tp(s.x, s.y + 4); a.player.hp = a.stats.maxHp; }, site);
  const s0 = await ev(page, SNAP); let t0 = null, hp = null, res = null, minFrac = 1;
  for (let t = 0; t < CAP.boss + 30; t += 2) {
    await ev(page, `() => window.__bot.run(2, null)`);
    const b = await page.evaluate((k) => { const w = window.__mm.world, a = window.__mm.arena; const e = w.bossEntity(k); const s = w.bossSites()[k]; const p = a.player; return { live: !!(e && e.active), hp: e && e.active ? e.hp : 0, max: e ? e.maxHp : 0, hp0: e ? e._hp0 : 0, hsc: e ? e._hsc : 0, ready: s.ready, d: e ? Math.round(Math.hypot(e.x - p.x, e.y - p.y)) : -1, warn: w.bossGateWarns ? w.bossGateWarns() : null, bar: (document.getElementById('realm-boss-name') || {}).textContent, barVis: !document.getElementById('realm-boss').classList.contains('hidden'), clock: a.clock, paused: a.paused }; }, i);
    if (b.live && t0 === null) { t0 = b.clock; hp = { max: b.max, hp0: b.hp0, hsc: b.hsc, name: b.bar }; if (i % 3 === 0) await L.shot(page, 'play-boss-' + tag); }
    if (t0 !== null && b.live) minFrac = Math.min(minFrac, b.hp / b.max);
    if (t0 !== null && !b.live) { res = { ttk: Math.round((b.clock - t0) * 10) / 10 }; break; }
    if (t0 === null && t >= 20) { res = { neverWoke: true, b }; break; }
    if (b.paused) { log('PAUSED in boss fight', b); await page.evaluate(() => window.__mm.arena.setPaused(false)); }
    if (t0 !== null && b.clock - t0 > CAP.boss) { res = { timeout: true, hpLeftFrac: Math.round(b.hp / b.max * 100) / 100 }; break; }
  }
  await ev(page, `() => window.__bot.run(4, null)`); // walk over the bag
  const s1 = await ev(page, SNAP); const g = await ev(page, GEAR);
  log('BOSS ' + tag, Object.assign({ site: { i, zone: site.zone, name: site.name, boss: site.boss }, hp, deaths: s1.deaths - s0.deaths, dmgTaken: s1.dmgTaken - s0.dmgTaken, shards: s1.shards - s0.shards, picked: s1.picked - s0.picked, lv: s1.lv, gear: g }, res));
  return res;
}
async function trial(page, tag) {
  await page.evaluate(() => { const a = window.__mm.arena; a.enemies.forEach((e) => { e.active = false; }); a.eBullets.forEach((b) => { b.active = false; }); a.player.hp = a.stats.maxHp; });
  const lad = await page.evaluate(() => { const w = window.__mm.world; const ns = w.nexus && w.nexus.site; const site = typeof ns === 'function' ? ns() : ns; if (site) { window.__mm.arena.player.x = site.x; window.__mm.arena.player.y = site.y + w.TILE * 2; } const r = w.rush.start(); const L2 = w.rush.ladder(); return { r, on: w.rush.on, steps: L2 && L2.steps ? L2.steps.map((s) => s.name + ' hp x' + s.hpMul + ' dmg x' + s.dmgMul) : null, text: L2 && L2.text }; });
  log('TRIAL start ' + tag, lad); if (!lad.r) return null;
  const out = []; const s0 = await ev(page, SNAP); let t0 = (await page.evaluate(() => window.__mm.arena.clock)); let shot = false;
  for (let t = 0; t < 6 * (CAP.boss + 20); t += 2) {
    await ev(page, `() => window.__bot.run(2, null)`);
    const st = await page.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; const s = w.rush.state(); const e = w.rush.entity(); const el = document.getElementById('rw-rush'); return { s, hp: e && e.active ? [Math.round(e.hp), e.maxHp, e._hsc] : null, clock: a.clock, panel: el && !el.classList.contains('hidden') ? el.innerText.replace(/\s+/g, ' ').slice(0, 300) : '', paused: a.paused, state: a.state }; });
    if (!shot && st.hp) { shot = true; await L.shot(page, 'play-trial-' + tag); }
    if (st.s.phase === 'rest') { out.push({ fight: st.s.i, sec: Math.round((st.clock - t0) * 10) / 10, panel: st.panel.slice(0, 160) }); if (out.length === 1) { await L.shot(page, 'play-trial-rest-' + tag); log('TRIAL rest layout', await L.layout(page, '#rw-rush')); }
      const clicked = await page.evaluate(() => { const el = document.getElementById('rw-rush'); const b = el && [...el.querySelectorAll('button')].find((x) => /next|fight|continue|go/i.test(x.textContent)); if (b) { b.click(); return b.textContent; } return window.__mm.world.rush.next() ? 'api next()' : null; }); out[out.length - 1].next = clicked; t0 = (await page.evaluate(() => window.__mm.arena.clock)); }
    if (st.s.phase === 'done' || !st.s.on) { out.push({ end: st.s.phase, kills: st.s.kills, sec: Math.round((st.clock - t0) * 10) / 10, panel: st.panel, log: st.s.log }); await L.shot(page, 'play-trial-end-' + tag); log('TRIAL end layout', await L.layout(page, '#rw-rush')); break; }
    if (st.clock - t0 > CAP.boss) { out.push({ timeout: true, fight: st.s.i, hp: st.hp }); break; }
  }
  const s1 = await ev(page, SNAP);
  log('TRIAL ' + tag, { fights: out, deaths: s1.deaths - s0.deaths, dmgTaken: s1.dmgTaken - s0.dmgTaken, shards: s1.shards - s0.shards, picked: s1.picked - s0.picked, after: await page.evaluate(() => ({ rush: window.__mm.world.rush.state(), banner: document.getElementById('realm-banner').textContent, relic: window.__mm.arena.relicInfo ? window.__mm.arena.relicInfo() : null, chase: window.__mm.arena.chaseInfo ? window.__mm.arena.chaseInfo() : null })) });
  return out;
}
(async () => {
  const browser = await L.chromium.launch(); const wall0 = Date.now();
  if (MODE === 'play') {
    const A = await L.open(browser, { query: '?test=1&offline=1&mode=world&heropick=1&seed=12345', storage: null }); const page = A.page; await page.waitForTimeout(1500);
    // ---- real input: pick the hero, move, fire, dash ----
    const cards = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Thicket Ranger/.test(b.textContent)).length); log('hero cards with "Thicket Ranger"', cards);
    await page.click('button:has-text("Thicket Ranger")'); await page.waitForTimeout(900); await L.shot(page, 'play-after-pick');
    let st = await page.evaluate(() => { const a = window.__mm.arena; return { paused: a.paused, state: a.state, cls: a.heroClass(), lv: a.save.level, panels: [...document.querySelectorAll('[role=dialog]')].filter((e) => e.getClientRects().length && !e.classList.contains('hidden') && !e.hidden).map((e) => e.id + ':' + e.innerText.replace(/\s+/g, ' ').slice(0, 160)), coach: (document.getElementById('mm-coach') || {}).innerText }; }); log('after hero pick', st);
    for (let k = 0; k < 3 && (await page.evaluate(() => window.__mm.arena.paused)); k++) { const b = await page.evaluate(() => { const d = [...document.querySelectorAll('[role=dialog]')].find((e) => e.getClientRects().length && !e.classList.contains('hidden') && !e.hidden); const x = d && [...d.querySelectorAll('button')].find((q) => /play|start|close|✖|✕|begin|go/i.test(q.textContent + (q.getAttribute('aria-label') || ''))); if (x) { x.setAttribute('data-c26', '1'); return x.textContent + '|' + (x.getAttribute('aria-label') || ''); } return null; }); log('closing panel with', b); if (!b) break; await page.click('[data-c26="1"]'); await page.evaluate(() => document.querySelectorAll('[data-c26]').forEach((x) => x.removeAttribute('data-c26'))); await page.waitForTimeout(500); }
    const p0 = await page.evaluate(() => ({ x: window.__mm.arena.player.x, y: window.__mm.arena.player.y, paused: window.__mm.arena.paused }));
    await page.keyboard.down('d'); await page.waitForTimeout(900); await page.keyboard.up('d'); const p1 = await page.evaluate(() => ({ x: window.__mm.arena.player.x, y: window.__mm.arena.player.y, coach: (document.getElementById('mm-coach') || {}).innerText }));
    await page.mouse.move(900, 300); await page.mouse.down(); await page.waitForTimeout(700); const shots = await page.evaluate(() => window.__mm.arena.pBullets.filter((b) => b.active).length); await page.mouse.up();
    await page.keyboard.press('q'); await page.waitForTimeout(400); const p2 = await page.evaluate(() => ({ x: window.__mm.arena.player.x, cd: window.__mm.arena.abilityCd.slice(), unl: [0, 1, 2, 3].map((i) => window.__mm.arena.abilityUnlocked(i)), coach: (document.getElementById('mm-coach') || {}).innerText, help: document.getElementById('realm-help').innerText }));
    log('REAL INPUT', { movedRightPx: Math.round(p1.x - p0.x), pausedAtStart: p0.paused, boltsWhileMouseHeld: shots, afterQ: p2, coachAfterMove: p1.coach }); await L.shot(page, 'play-first-seconds'); log('layout first screen', await L.layout(page, 'body'));
    await ev(page, BOT);
    // ---- zone by zone ----
    const sites = await page.evaluate(() => window.__mm.world.bossSites()); log('boss sites', sites.map((s) => s.i + ':z' + s.zone + ':' + s.name));
    const REC = [1, 5, 10, 15]; const tgt = [5, 10, 15, 20]; const names = ['shore', 'midlands', 'highlands', 'godlands'];
    for (let z = 0; z < 4; z++) {
      await grind(page, z, tgt[z], CAP.grind[z], names[z]);
      const zs = sites.filter((s) => s.zone === z); for (let k = 0; k < zs.length && k < (z === 3 ? 6 : 2); k++) await boss(page, zs[k].i, names[z] + '-' + k);
      const sv = await page.evaluate(() => { const a = window.__mm.arena; a.flushSave && a.flushSave(); const s = JSON.parse(localStorage.getItem('pixeltown-save-v1') || '{}').realm || {}; return { storedLv: s.level, memLv: a.save.level, storedItems: (s.items || []).length, memItems: a.save.items.length, storedShards: s.shards, memShards: a.save.shards, zk: s.zk, keys: Object.keys(s) }; }); log('SAVE after ' + names[z], sv);
    }
    await trial(page, 'fresh');
    const fin = await ev(page, SNAP); log('FINAL', Object.assign(fin, { bot: await page.evaluate(() => ({ deaths: window.__bot.deaths, deathLog: window.__bot.deathLog.slice(0, 40), lv: window.__bot.lv })), bad: L.badNums(await page.evaluate(() => JSON.parse(JSON.stringify(window.__mm.arena.save)))), wallSec: Math.round((Date.now() - wall0) / 1000) }));
    await page.evaluate(() => { const a = window.__mm.arena; a.setPaused(true); a.renderBackpack(); }); await page.keyboard.press('b').catch(() => {}); await page.waitForTimeout(400); await L.shot(page, 'play-final-bag');
    // reload: does the run persist
    await page.evaluate(() => window.__mm.arena.flushSave && window.__mm.arena.flushSave()); await page.reload(); await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await page.waitForTimeout(800);
    log('AFTER RELOAD', await page.evaluate(() => { const a = window.__mm.arena; return { lv: a.save.level, items: a.save.items.length, shards: a.save.shards, dust: a.save.dust, eq: a.save.eq, cls: a.heroClass(), b1: a.save.build1, zone: (window.__mm.world.zone() || {}).name }; }));
    log('errors', A.errors); log('db', A.db.attempts());
  } else {
    const LT = (t) => G.armorId('light', t); const perk = (l) => ({ f: { id: 'keen', v: 0.081, l }, fx: [{ id: 'swift', v: 0.054, l }, { id: 'leech', v: 0.032, l }] }); const strip = (o) => { if (o.f.l <= 1) { delete o.f.l; o.fx.forEach((x) => delete x.l); } return o; };
    const builds = {
      low: { items: [{ n: 1, id: 'wpn_bow_triple', r: 1, t: 8, a: 3 }, { n: 2, id: LT(8), r: 1, t: 8, a: 7 }], eq: { weapon: 1, armor: 2 } },
      mid: { items: [{ n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 }, { n: 2, id: LT(12), r: 3, t: 12, a: 7 }, { n: 3, id: 'heartcharm', r: 3 }, { n: 4, id: 'wardring', r: 3 }], eq: { weapon: 1, armor: 2, charm: 3, ring: 4 } },
      l10: { items: [Object.assign({ n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 }, strip(perk(10))), { n: 2, id: LT(12), r: 3, t: 12, a: 7, f: { id: 'vital', v: 0.108, l: 10 } }, { n: 3, id: 'heartcharm', r: 3 }, { n: 4, id: 'wardring', r: 3 }], eq: { weapon: 1, armor: 2, charm: 3, ring: 4 } },
      l38: { items: [Object.assign({ n: 1, id: 'wpn_bow_triple', r: 3, t: 12, a: 3 }, strip(perk(38))), { n: 2, id: LT(12), r: 3, t: 12, a: 7, f: { id: 'vital', v: 0.108, l: 30 } }, { n: 3, id: 'heartcharm', r: 3 }, { n: 4, id: 'wardring', r: 3 }], eq: { weapon: 1, armor: 2, charm: 3, ring: 4 } },
    };
    const bd = builds[BUILD]; const A = await L.open(browser, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 20, Object.assign({ shards: 100, dust: 0, nextUid: 50, bestWave: 6 }, bd)) }); const page = A.page; await page.waitForTimeout(1200);
    log('BUILD ' + BUILD, await page.evaluate(() => { const a = window.__mm.arena; const c = a._calcStats(); return { items: a.save.items.map((x) => x.id + ':r' + x.r + 't' + (x.t || 0) + (x.f ? ':' + x.f.id + 'L' + (x.f.l || 1) : '') + (x.fx ? '+' + x.fx.map((q) => q.id + 'L' + (q.l || 1)).join('+') : '')), dmg: c.dmg, hp: c.maxHp, guard: c.guard, crit: c.crit, dps: a._gearDps ? a._gearDps() : null, hpScale: a.enemyHpScale(), threatR: a._threatR, lv: a.save.level, cls: a.heroClass() }; }));
    await ev(page, BOT);
    // a plain Godlands creature: HP with and without the scale
    await page.evaluate(() => window.__bot.nextGroup(3)); await ev(page, `() => window.__bot.run(1, null)`);
    log('godlands mobs', await page.evaluate(() => window.__mm.arena.enemies.filter((e) => e.active).slice(0, 5).map((e) => ({ type: e.type, art: e.art, hp: e.maxHp, hp0: e._hp0, hsc: e._hsc }))));
    const mob = await page.evaluate(() => { const a = window.__mm.arena, S = window.__bot; const k0 = window.__mm.world.kills(), t0 = a.clock, d0 = S.deaths; S.run(60, 3); return { kills: window.__mm.world.kills() - k0, sec: Math.round(a.clock - t0), deaths: S.deaths - d0, dmgTaken: Math.round(S.dmgTaken) }; }); log('godlands 60 s ' + BUILD, mob);
    const sites = await page.evaluate(() => window.__mm.world.bossSites()); const z3 = sites.filter((s) => s.zone === 3);
    await boss(page, z3[0].i, 'ttk-' + BUILD + '-god0'); const z1 = sites.filter((s) => s.zone === 1)[0]; if (z1) await boss(page, z1.i, 'ttk-' + BUILD + '-mid0'); // (no altar boss on the Shore)
    await trial(page, BUILD);
    log('errors', A.errors); log('db', A.db.attempts());
  }
  log('wallSec', Math.round((Date.now() - wall0) / 1000));
  await browser.close();
})();
