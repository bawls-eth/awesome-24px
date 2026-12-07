// Cycle 29 A17 (copy / wording): scans the text, aria-labels and titles of every Realm panel (backpack tabs, shop, hero, board, menu, gear guide)
// in a set of states for 'undefined' / 'NaN' / 'null' / '[object' / double spaces / "1 pieces"-style plural bugs / raw ids / mixed spellings.
// Offline: blockDb + every WebSocket closed, town/hub stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/beta-c29-a17-copy-scan.test.js   (DUMP=1 prints every harvested string)
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const MAZE = ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&forge=1';
const SAVE = 'pixeltown-save-v1', MM = 'pixeltown-mm-v1', ACTIVE = 'pixeltown-mm-active-v1';
const hero = (id, cls, level) => ({ id, name: cls, cls, level, xp: 0, fame: 0, bonus: 0, mode: 'classic', items: [] });
const prof = (heroes) => ({ v: 1, heroes, stash: new Array(16).fill(null), fame: 0, mode: 'classic', hall: [], migratedFrom: null });
const realm = (items, eq, extra) => Object.assign({ shards: 100, dust: 3, bestWave: 0, kills: 0, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 20, xp: 0, items, nextUid: 100, eq, gc: ['combine', 'forge', 'epic'] }, extra || {});

// the bad-text rules, shared by every harvested string
const RULES = [
  ['undefined', /\bundefined\b/], ['NaN', /\bNaN\b/], ['null', /\bnull\b/i], ['[object', /\[object/], ['Infinity', /Infinity/],
  ['double space', /\S {2,}\S/], ['1 plural', /\b1 (pieces|items|shards|kills|waves|heroes|charms|rings|weapons|bags|perks|levels|gems|minutes|seconds)\b/],
  ['n plural', /(?:^|\s)(?:[02-9]|\d\d+) (piece|item|shard|kill|wave|hero|charm|ring|weapon|bag|perk|gem)(?![a-z])/],
  ['raw id', /\b(?:bow|arm|armor|weapon|charm|ring)_[a-z0-9_]+\b/], ['placeholder', /\b(TODO|FIXME|lorem|debug|placeholder)\b/i], ['three dots', /\.\.\.(?!\.)/],
  ['armor spelling', /\bArmor\b|\barmor\b/], ['Defense spelling', /\bDefense\b|\bdefense\b/], ['Level word', /\bLevel \d/],
];
const GEAR = [
  { n: 1, id: 'heartcharm', r: 0 }, { n: 2, id: 'sparkwand', r: 2 }, { n: 3, id: 'quickwand', r: 1 }, { n: 4, id: 'swiftcharm', r: 3 }, { n: 5, id: 'scholarring', r: 3 },
  { n: 6, id: 'arm_heavy_ember', r: 0, t: 6 }, { n: 7, id: 'arm_light_scout', r: 1, t: 1 }, { n: 8, id: 'arm_robe_cursed', r: 2, t: 9 }, { n: 9, id: 'bow_triple', r: 0, t: 3 },
  { n: 10, id: 'heartcharm', r: 0 }, { n: 11, id: 'heartcharm', r: 0 }, { n: 12, id: 'sparkwand', r: 1, t: 7, f: { id: 'power', v: 0.1, l: 2 } },
];

async function open(browser, rm, opts) {
  const ctx = await browser.newContext(opts || { viewport: { width: 1000, height: 700 } });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await page.evaluate(([k1, p, k2, a, k3, s]) => { localStorage.clear(); localStorage.setItem(k1, JSON.stringify(p)); localStorage.setItem(k2, a); localStorage.setItem(k3, s); },
    [MM, prof([hero('h-1', 'bruiser', 20)]), ACTIVE, JSON.stringify({ v: 1, heroId: 'h-1' }), SAVE, JSON.stringify({ realm: rm })]);
  await page.goto(MAZE);
  await page.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 15000 });
  await page.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a.eBullets.forEach((b) => { b.active = false; }); a.enemies.forEach((e) => { e.active = false; }); a._calcStats(); });
  return { ctx, page, errors };
}
// every visible text node + aria-label / title / placeholder / alt under the given root selectors
const harvest = (page, roots) => page.evaluate((sels) => {
  const out = [];
  const vis = (e) => { for (let n = e; n && n !== document.body; n = n.parentElement) { if (n.hidden || getComputedStyle(n).display === 'none') return false; } return true; };
  sels.forEach((sel) => document.querySelectorAll(sel).forEach((root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) { const s = t.nodeValue; if (s.trim() && t.parentElement && vis(t.parentElement) && !/^(script|style)$/i.test(t.parentElement.tagName)) out.push(s); }
    root.querySelectorAll('[aria-label],[title],[placeholder],[alt]').forEach((e) => { if (!vis(e)) return; ['aria-label', 'title', 'placeholder', 'alt'].forEach((k) => { const v = e.getAttribute(k); if (v) out.push(v); }); });
  }));
  return out;
}, roots);
const ROOTS = ['#realm-backpack', '#realm-board', '#realm-pause', '#realm-death', '#realm-shop', '#realm-hero', '#realm-hud'];
const scan = (label, strs) => {
  const bad = [];
  // the fall banner joins its parts with deliberate double-space separators ("…  no 💎 lost", "  ·  "); every other double space is a defect
  const seen = [...new Set(strs.map((s) => (/^You fell|no 💎 lost/.test(s) ? s.replace(/ {2}/g, ' ') : s).trim()))];
  seen.forEach((s) => RULES.forEach(([n, re]) => { if (re.test(s)) bad.push(n + ': ' + JSON.stringify(s.slice(0, 120))); }));
  if (process.env.DUMP) console.log('--- ' + label + '\n' + seen.join('\n'));
  check(`${label}: ${seen.length} strings, no placeholder / plural / spelling / raw-id defects`, seen.length > 0 && bad.length === 0, bad.slice(0, 8).join(' | '));
};

(async () => {
  const browser = await chromium.launch();
  const states = [
    ['fresh (empty bag, 0 shards)', realm([], {}, { shards: 0, dust: 0 })],
    ['full bag, nothing worn', realm(GEAR, {})],
    ['full bag, worn', realm(GEAR, { weapon: 2, armor: 6, charm: 1, ring: 5 })],
    ['one item, 1 shard, 1 dust', realm([{ n: 1, id: 'heartcharm', r: 0 }], {}, { shards: 1, dust: 1 })],
    ['big numbers', realm(GEAR, { weapon: 2 }, { shards: 1234567, dust: 98765, kills: 123456 })],
  ];
  for (const [label, rm] of states) {
    const A = await open(browser, rm);
    const p = A.page;
    for (const tab of ['gear', 'stats', 'relics']) {
      await p.evaluate((t) => { const a = window.__mm.arena; a._panel('bp'); a.bpTab(t); }, tab);
      scan(`${label} / backpack ${tab}`, await harvest(p, ROOTS));
    }
    await p.evaluate(() => window.__mm.arena._panel('shop')); scan(`${label} / shop`, await harvest(p, ROOTS));
    await p.evaluate(() => window.__mm.arena._panel('board')); scan(`${label} / board`, await harvest(p, ROOTS));
    await p.evaluate(() => { const a = window.__mm.arena; a.setMenuMode(true); a.setMenu(true); }); scan(`${label} / menu`, await harvest(p, ROOTS));
    await p.evaluate(() => { const d = window.__mm.arena._menuDom; const g = d && d.querySelector('button[data-m="gearguide"]'); if (g) g.click(); }); scan(`${label} / gear guide`, await harvest(p, ROOTS));
    await p.evaluate(() => { const d = window.__mm.arena._menuDom; const g = d && d.querySelector('button[data-m="restart"]'); if (g) g.click(); }); scan(`${label} / restart confirm`, await harvest(p, ROOTS));
    await p.evaluate(() => { const a = window.__mm.arena; a._panel('bp'); a.bpTab('gear'); const f = Array.from(document.querySelectorAll('#realm-bp-list button')).find((b) => /Forge/.test(b.textContent)); if (f) f.click(); });
    scan(`${label} / forge open`, await harvest(p, ROOTS));
    await p.evaluate(() => { const a = window.__mm.arena; a._panel('bp'); const f = document.querySelector('#realm-bp-ms button'); if (f) f.click(); });
    scan(`${label} / multi-select`, await harvest(p, ROOTS));
    // the fall card with exactly 1 kill ("1 kill", not "1 kills") and with many
    for (const kills of [1, 7]) {
      await p.evaluate((k) => { const a = window.__mm.arena; a._panel(null); a.state = 'play'; a.run.kills = k; a.run.shards = k; a._die(); if (a._menuMode && !a._deathShown) a._showDeath(); }, kills);
      scan(`${label} / fall card (${kills} kill${kills === 1 ? '' : 's'})`, (await harvest(p, ROOTS)).concat(await p.evaluate(() => { const b = document.getElementById('realm-banner'); return b ? [b.textContent] : []; })));
      await p.evaluate(() => { const a = window.__mm.arena; a.state = 'play'; a._deathShown = false; const d = document.getElementById('realm-death'); if (d) { d.classList.add('hidden'); d.style.display = 'none'; } });
    }
    await p.evaluate(() => window.__mm.arena._panel(null));
    check(`${label}: no page errors`, A.errors.length === 0, A.errors.join(' | '));
    await A.ctx.close();
  }
  await browser.close();
  done();
})();
