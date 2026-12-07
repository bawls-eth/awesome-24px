// Cycle 29 A8: nearest-neighbour everywhere. Every art element the Realm / hero picker puts in the DOM must compute image-rendering pixelated (or crisp-edges),
// otherwise a high-DPI screen or a zoomed HUD upscales it with a blur. Found: the hero-picker canvas.hp-art (a 64 px canvas shown at 64 CSS px) had no rule.
// Elements are injected with the exact class names the game code uses, so the real stylesheets (mad-maze.css + realm-ui.css) decide; the live game canvas is checked too.
// Offline: blockDb + every WebSocket closed, town / hub stubbed, no chat, no Firebase writes.
// Run: BASE=http://localhost:8440/game/index.html node game/tests/cyc29-a8-pixel-css.test.js
const { chromium } = require('playwright');
const { check, done, blockDb } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
  await blockDb(ctx);
  await ctx.route('**/game/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>town</title>town' }));
  await ctx.route('**/hub/index.html*', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>hub</title>hub' }));
  await ctx.routeWebSocket(/.*/, (ws) => ws.close());
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await p.goto(ORIGIN + '/game/games/mad-maze/lantern.css');
  await p.evaluate(() => { localStorage.clear(); });
  await p.goto(ORIGIN + '/game/games/mad-maze/index.html?test=1&offline=1&seed=12345');
  await p.waitForFunction(() => window.__mm && window.__mm.arena && window.__mm.arena.active, null, { timeout: 30000 });
  const r = await p.evaluate(() => {
    const out = {};
    const want = [['canvas', 'hp-art'], ['img', 'hp-portrait'], ['img', 'mm-ico'], ['img', 'rm-slot-ico mm-ico']];
    want.forEach(([tag, cls]) => { const el = document.createElement(tag); el.className = cls; document.body.appendChild(el); out[tag + '.' + cls] = getComputedStyle(el).imageRendering; el.remove(); });
    out.dpr = window.devicePixelRatio; out.game = getComputedStyle(document.getElementById('realm-canvas')).imageRendering;
    return out;
  });
  const ok = (v) => v === 'pixelated' || v === 'crisp-edges';
  check('device pixel ratio 2 is in effect', r.dpr === 2, String(r.dpr));
  check('the live game canvas is pixelated', ok(r.game), r.game);
  check('hero picker canvas.hp-art is pixelated (was auto = blurred upscale)', ok(r['canvas.hp-art']), r['canvas.hp-art']);
  check('hero picker img.hp-portrait is pixelated', ok(r['img.hp-portrait']), r['img.hp-portrait']);
  check('img.mm-ico / rm-slot-ico are pixelated', ok(r['img.mm-ico']) && ok(r['img.rm-slot-ico mm-ico']), JSON.stringify([r['img.mm-ico'], r['img.rm-slot-ico mm-ico']]));
  check('no page errors', errors.length === 0, errors.join('; '));
  await b.close();
  done();
})();
