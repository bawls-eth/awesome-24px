// Cycle 28 ui: (1) the Lantern Stash slots are real tap targets at 195x422 (>= 44x44 px, text >= 12 px) with an empty and a full stash,
// at every phone width and on desktop; (2) the Realm dungeon HUD honours Text size: the mean rendered text size at hudScale 1.5 is
// >= x1.35 of the baseline (the a11y sweep's own 'text-150' probe asks only x1.2, this is the margin), the glyph buttons grow with it, and
// nothing overflows sideways at 195x422. (3) the a11y sweep's audit window is the whole page height (source check: no `top < 4000`).
// DB-safe: blockDb on every context, no chat. Run: python3 -m http.server 9272 &
//   BASE=http://localhost:9272/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/tests/cyc28-ui.test.js
const { chromium } = require('playwright');
const fs = require('fs');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const hero = (o) => Object.assign({ id: 'h1', name: 'Mossy', cls: 'druid', level: 7, xp: 10, fame: 0, bonus: 0, mode: 'classic', items: [] }, o);
const FULL = { v: 1, heroes: [hero()], stash: [{ id: 'luckring', r: 2 }, { id: 'ability_punk_t1', r: 1 }, { id: 'luckring', r: 1 }, { id: 'slingbow_t3', r: 3 }, { id: 'heartcharm_t1', r: 1 }], fame: 0, mode: 'classic', hall: [] };
const EMPTY = { v: 1, heroes: [hero()], stash: [], fame: 0, mode: 'classic', hall: [] };

async function open(browser, url, vp, profile, access) {
  const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, hasTouch: vp[0] < 900, isMobile: vp[0] < 900 });
  const db = await blockDb(ctx);
  await ctx.addInitScript(([pr, ac]) => {
    if (sessionStorage.c28) return; sessionStorage.c28 = '1';
    localStorage.setItem('pixeltown-mm-v1', JSON.stringify(pr)); localStorage.setItem('pixeltown-mm-active-v1', JSON.stringify({ v: 1, heroId: 'h1' }));
    if (ac) localStorage.setItem('pixeltown-access-v1', JSON.stringify(ac));
  }, [profile, access || null]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  return { ctx, page, db, errors };
}

const SLOTS = () => [...document.querySelectorAll('#stash > button.slot')].map((b) => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); const kids = [...b.querySelectorAll('*')].map((k) => parseFloat(getComputedStyle(k).fontSize)); return { w: r.width, h: r.height, fs: Math.min(parseFloat(cs.fontSize), ...kids), right: r.right }; });
const PROBE = () => {
  let sum = 0, n = 0; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
  while ((t = w.nextNode())) { const p = t.parentElement; if (!p || !t.textContent.trim() || /^(SCRIPT|STYLE)$/.test(p.tagName) || !p.getBoundingClientRect().width) continue; sum += parseFloat(getComputedStyle(p).fontSize) * (p.currentCSSZoom || 1); n++; }
  return n ? sum / n : 0;
};

(async () => {
  const browser = await chromium.launch();
  // 1. Lantern Stash slots, full and empty stash, every phone width and desktop
  for (const vp of [[195, 422], [160, 284], [320, 568], [390, 844], [844, 390], [1280, 720]]) {
    for (const [nm, prof] of [['full', FULL], ['empty', EMPTY]]) {
      const s = await open(browser, ORIGIN + '/game/games/mad-maze/lantern.html?test=1', vp, prof);
      await s.page.waitForSelector('#stash > button.slot');
      await s.page.waitForFunction(() => [...document.querySelectorAll('canvas.heroart')].every((c) => c.getBoundingClientRect().height > 0)).catch(() => {});
      await s.page.waitForTimeout(400);
      const sl = await s.page.evaluate(SLOTS);
      const L = `[lantern ${vp.join('x')} ${nm}]`;
      check(L + ' has stash slots', sl.length >= 5, String(sl.length));
      const small = sl.filter((x) => x.w < 43.5 || x.h < 43.5);
      check(L + ' every Stash slot is >= 44x44 px', small.length === 0, small.length + ' small, first ' + (small[0] ? Math.round(small[0].w) + 'x' + Math.round(small[0].h) : ''));
      check(L + ' Stash slot text >= 12 px', sl.every((x) => x.fs >= 11.95), 'min ' + Math.min(...sl.map((x) => x.fs)).toFixed(1));
      const sw = await s.page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);
      check(L + ' no sideways scroll', sw <= 1, String(sw));
      check(L + ' no database request', s.db.attempts() === 0 && s.errors.length === 0, s.db.attempts() + ' ' + s.errors.join(';'));
      await s.ctx.close();
    }
  }
  // 2. Realm dungeon HUD at Text size 150 %
  const D = ORIGIN + '/game/games/mad-maze/index.html?mode=dungeon&test=1&seed=5';
  const banner = () => { const b = document.getElementById('realm-banner'); return !b || !b.classList.contains('hidden'); };
  let base = 0;
  { const s = await open(browser, D, [390, 844], FULL); await s.page.waitForFunction(banner, null, { timeout: 15000 }).catch(() => {}); base = await s.page.evaluate(PROBE); await s.ctx.close(); }
  for (const vp of [[390, 844], [195, 422], [844, 390]]) {
    const s = await open(browser, D, vp, FULL, { v: 1, hudScale: 1.5 });
    await s.page.waitForFunction(banner, null, { timeout: 15000 }).catch(() => {});
    const L = `[dungeon text-150 ${vp.join('x')}]`;
    const sz = await s.page.evaluate(PROBE);
    // the baseline probe at the same viewport (text varies a little with the width)
    const b = await open(browser, D, vp, FULL); await b.page.waitForFunction(banner, null, { timeout: 15000 }).catch(() => {}); const bs = await b.page.evaluate(PROBE); await b.ctx.close();
    check(L + ' mean text size grows >= x1.35', sz / bs >= 1.35, `${bs.toFixed(1)} -> ${sz.toFixed(1)} = x${(sz / bs).toFixed(2)}`);
    const g = await s.page.evaluate(() => { const f = (id) => { const e = document.querySelector(id); return e ? parseFloat(getComputedStyle(e).fontSize) * (e.currentCSSZoom || 1) : 0; }; return { menu: f('#realm-menu-btn'), aim: f('#realm-aim-btn'), ico: f('#realm-abilities .realm-ab .ico'), hp: f('#realm-hp-text'), xp: f('#realm-xp-text'), lv: f('#realm-level'), sw: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth }; });
    check(L + ' hp / xp / level text >= 17 px', g.hp >= 17 && g.xp >= 17 && g.lv >= 17, `${g.hp} ${g.xp} ${g.lv}`);
    check(L + ' glyph buttons scale (menu 30, aim 27, ability icon 33)', g.menu >= 29.5 && g.aim >= 26.5 && g.ico >= 32.5, `${g.menu} ${g.aim} ${g.ico}`);
    check(L + ' no sideways overflow', g.sw <= 1, String(g.sw));
    const tiny = await s.page.evaluate(() => [...document.querySelectorAll('#realm-overlay button, #realm-overlay [role=button]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5); }).map((e) => e.id || e.className));
    check(L + ' HUD buttons stay >= 44 px', tiny.length === 0, tiny.join(','));
    await s.ctx.close();
  }
  check('dungeon baseline probe measured', base > 8, base.toFixed(1));
  // 3. the sweep audit window is the whole page height, not a fixed 4000 px
  const src = fs.readFileSync(__dirname + '/a11y-viewport-sweep.test.js', 'utf8');
  check('a11y sweep no longer cuts the audit at top < 4000', !/r\.top < 4000/.test(src) && /scrollHeight/.test(src.split('const shown')[1].split('\n')[0]));
  await browser.close();
  done();
})();
