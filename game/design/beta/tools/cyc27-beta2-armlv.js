// do ARMOUR perks level? (Gear guide says "Armour perks do not level"; realm.js says "cycle 25: armour perks level too"). Also the forge UI text for an armour piece.
const L = require('./cyc27-beta2-lib');
const G = require('../../../shared/mm-gear.js');
(async () => {
  const browser = await L.chromium.launch();
  const A = await L.wopen(browser, { width: 390, height: 844 }, 'ranger', 20, { shards: 1e6, dust: 1e6, items: [{ n: 1, id: G.armorId('light', 9), r: 2, t: 9, a: 1, f: { id: 'resist', v: 0.1 } }], nextUid: 5, eq: { armor: 1 }, gc: [] });
  const p = A.page; await p.waitForTimeout(1200);
  L.log('armour levelOptions', await p.evaluate(() => { const a = window.__mm.arena; const o = a.forgeLevelOptions(1); return { opts: o && o.map((x) => ({ id: x.id, l: x.l, max: x.max, text: x.textNext, def: x.def, defNext: x.defNext, cost: x.cost })), perks: a.forgePerks(1) }; }));
  await p.tap('#realm-bp-btn'); await p.waitForTimeout(700);
  await p.evaluate(() => { const b = document.querySelector('#realm-bp-list li[data-uid="1"] button[data-forge-open]'); b.scrollIntoView({ block: 'center' }); });
  await p.tap('#realm-bp-list li[data-uid="1"] button[data-forge-open]'); await p.waitForTimeout(600);
  L.log('armour forge text', await p.evaluate(() => document.getElementById('realm-bp-forge').innerText.replace(/\s+/g, ' ').slice(0, 900)));
  await L.shot(p, 'armour-forge');
  // guide text
  L.log('guide levels row', await p.evaluate(() => window.MMGearCoach.guide(window.__mm.arena.gearCoachOpts()).filter((r) => r.id === 'levels' || r.id === 'forge').map((r) => r.text)));
  L.log('errors', A.errors);
  await A.ctx.close(); await browser.close();
})();
