// Cycle 26 beta, probe 4.
//  A  A hero made in the Realm's own picker: does it ever level? Fresh profile, real click on Thicket Ranger, Realm Lv 20 through the game's own _gainXp
//     (fast-forward), flush, RELOAD, then: HUD level, arena.heroLevel(), the stored hero record, which class cards are still locked in the picker
//     (opened with real keys: Esc, then a real click on "Pick hero"), the hero Stats tab text, and the Trial of Six entry.
//  B  One Epic charm + three Common charms: can the three Commons be combined (real click), or does the Epic block the whole slot type?
// Run: BASE=http://localhost:9113/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc26-beta-probe4.js [A|B]
const L = require('./cyc26-beta-lib');
const ONLY = process.argv[2] || '';
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
(async () => {
  const b = await L.chromium.launch();
  if (!ONLY || ONLY === 'A') { const A = await L.open(b, { query: '?test=1&offline=1&mode=world&heropick=1&seed=12345', storage: null }); const p = A.page; await p.waitForTimeout(1500);
    await p.click('button:has-text("Thicket Ranger")'); await p.waitForTimeout(900);
    await p.evaluate(() => { const a = window.__mm.arena; let g = 0; while (a.save.level < 20 && g++ < 9000) a._gainXp(40); a.onSave(a.save); a.flushSave && a.flushSave(); }); await p.waitForTimeout(800);
    await p.reload(); await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 }); await p.waitForTimeout(1500);
    const s = await p.evaluate(() => { const a = window.__mm.arena; return { hud: document.getElementById('realm-level').textContent, saveLevel: a.save.level, heroLevel: a.heroLevel(), storedHero: (JSON.parse(localStorage.getItem('pixeltown-mm-v1') || 'null') || { heroes: [] }).heroes[0], abilities: [0, 1, 2, 3].map((i) => a.abilityUnlocked(i)), unl: a._unl ? (() => { const u = a._unl(); return u ? Object.keys(u).slice(0, 12) : null; })() : null }; });
    // the picker: Esc menu > "Pick hero" with real input; if that click cannot land, the game's own openHeroPanel('pick') (what the page calls at load)
    await p.keyboard.press('Escape'); await p.waitForTimeout(600); const viaMenu = await p.click('#realm-pause button:has-text("Pick hero")', { timeout: 5000 }).then(() => true).catch(() => false); if (!viaMenu) await p.evaluate(() => { const a = window.__mm.arena; try { a.setMenu(false); } catch (e) { /* no menu */ } a.openHeroPanel('pick'); }); log('A picker opened through the Esc menu', viaMenu); await p.waitForTimeout(700); await L.shot(p, 'probe-heroes-at-lv20');
    const cards = await p.evaluate(() => { const d = document.getElementById('realm-hero'); return d ? [...d.querySelectorAll('button')].filter((x) => x.getClientRects().length).map((x) => x.textContent.trim().replace(/\s+/g, ' ').slice(0, 70) + (x.disabled ? ' [LOCKED]' : '')) : null; });
    await p.click('#realm-hero button:has-text("Stats")').catch(() => {}); await p.waitForTimeout(500); await L.shot(p, 'probe-hero-stats-at-lv20'); const stats = await p.evaluate(() => { const d = document.getElementById('realm-hero'); return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 900) : null; });
    const rush = await p.evaluate(() => { const w = window.__mm.world, a = window.__mm.arena; a.setPaused(false); const Lr = window.MMEndgame.rushLadder('x', a.heroLevel()); return { ladderOk: Lr.ok, ladderText: Lr.text, start: w.rush.start() }; });
    log('A hero from the picker at Realm Lv 20 (after a reload)', { s, cards, stats, rush, errors: A.errors }); await A.ctx.close(); }
  if (!ONLY || ONLY === 'B') { const items = [{ n: 1, id: 'heartcharm', r: 3 }, { n: 2, id: 'heartcharm', r: 0 }, { n: 3, id: 'swiftcharm', r: 0 }, { n: 4, id: 'heartcharm', r: 0 }]; const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 12, { items, nextUid: 9, eq: { charm: 1 } }) }); const p = A.page; await p.waitForTimeout(1200); await p.keyboard.press('b'); await p.waitForTimeout(600);
    const rows = await p.evaluate(() => [...document.querySelectorAll('#realm-bp-list li')].map((li) => li.dataset.uid + ': ' + [...li.querySelectorAll('button[data-combine]')].map((x) => x.textContent.trim() + (x.disabled ? ' [disabled]' : '')).join('|') + ' :: ' + ((li.querySelector('.rm-cb-hint') || {}).textContent || '')));
    await L.shot(p, 'probe-epic-blocks-combine'); const before = await p.evaluate(() => window.__mm.arena.save.items.map((x) => x.n + ':' + x.id + ':r' + x.r));
    await p.evaluate(() => { const x = document.querySelector('#realm-bp-list button[data-combine="2"]'); if (x) x.scrollIntoView({ block: 'center' }); }); await p.click('#realm-bp-list button[data-combine="2"]', { timeout: 4000 }).catch((e) => log('B combine click', String(e.message).split('\n')[0])); await p.waitForTimeout(900);
    if (await p.$('#realm-bp-list button[data-combine-yes]')) { await p.waitForTimeout(500); await p.click('#realm-bp-list button[data-combine-yes]').catch(() => {}); await p.waitForTimeout(600); }
    log('B one Epic charm (worn) + three Common charms', { rows, before, after: await p.evaluate(() => window.__mm.arena.save.items.map((x) => x.n + ':' + x.id + ':r' + x.r)), errors: A.errors }); await A.ctx.close(); }
  await b.close();
})();
