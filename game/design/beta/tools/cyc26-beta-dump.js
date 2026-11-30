// Cycle 26 beta: dump the backpack / shop / stats DOM of a seeded mid-game save (to learn selectors and read the texts a player sees).
const L = require('./cyc26-beta-lib');
const G = require('../../../shared/mm-gear.js');
const items = [
  { n: 1, id: 'sparkwand', r: 0 }, { n: 2, id: 'sparkwand', r: 1 }, { n: 3, id: 'quickwand', r: 2 },
  { n: 4, id: 'heartcharm', r: 0 }, { n: 5, id: 'swiftcharm', r: 1 }, { n: 6, id: 'luckring', r: 0 }, { n: 7, id: 'scholarring', r: 2 }, { n: 8, id: 'wardring', r: 1 },
  { n: 9, id: G.armorId('light', 3), r: 1, t: 3, a: 5 }, { n: 10, id: G.armorId('heavy', 5), r: 2, t: 5, a: 6 }, { n: 11, id: G.armorId('robe', 12), r: 3, t: 12, a: 7 },
];
(async () => {
  const b = await L.chromium.launch();
  const A = await L.open(b, { query: '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded('ranger', 12, { shards: 3000, dust: 900, items, nextUid: 50, eq: { weapon: 1 } }) });
  const p = A.page;
  await p.waitForTimeout(1500);
  await p.keyboard.press('b'); await p.waitForTimeout(600);
  await L.shot(p, 'dump-bp-1280');
  const d = await p.evaluate(() => {
    const out = {}; const bp = document.getElementById('realm-backpack');
    out.hidden = bp.classList.contains('hidden');
    out.html = document.getElementById('realm-backpack-body').innerHTML.replace(/\s+/g, ' ').slice(0, 7000);
    out.btns = [...bp.querySelectorAll('button')].map((x) => (x.id || x.className) + '|' + JSON.stringify(x.dataset) + '|' + x.textContent.trim().slice(0, 30));
    return out;
  });
  console.log(JSON.stringify(d, null, 1).slice(0, 14000));
  console.log('errors', A.errors, 'db', A.db.attempts());
  await b.close();
})();
