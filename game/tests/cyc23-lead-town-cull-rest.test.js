// cycle 23 L (owner decision on the Town sprite budget, "Change."): the pin rule "a pass measures at least every sprite" became "at
// least every MOVING sprite". The ~117 strip animals (animated fft_* Sprites) that rest far from the camera were measured on EVERY
// cull pass for nothing. A resting one says so (o._crest, refreshFloraFaunaNear / stepFloraFauna); measured and found beyond the
// cull line it keeps its box (_cs 5) and is read again on the 8th pass, culled unmeasured while that box is beyond the line.
// Proven here, standing still and then moving the camera (fails before: no Sprite is ever skipped):
//   [1] >= 100 strip animals rest far with a kept box, and each is measured on at most 1 pass in 4 (and at least once in 40: re-read);
//   [2] on every pass the cull measures at least every sprite that moved since the last pass;
//   [3] no resting animal is ever culled while any part of it is on screen (checked every frame);
//   [4] the camera arrives on a resting animal (no uncull, no refresh): it is measured and drawn on the very next pass;
//   [5] a resting animal that starts to walk (stepFloraFauna) wakes at once and is measured on every pass while it walks;
//   [6] uncull() and hide + show read a resting animal on the next pass;
//   [7] the staged tarantula and daddy longlegs ship by default (5 + 5 animated Sprites) and the pass stays under 20.5%.
// OFFLINE: helpers.offlineStub, db.attempts() === 0. Never chats, never writes to Firebase.
// Run: BASE=http://localhost:9101/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc23-lead-town-cull-rest.test.js
const { chromium } = require('playwright');
const { check, done, offlineStub, exposeGame, joinOffline } = require('./helpers');
const BASE = process.env.BASE || 'http://localhost:8440/game/index.html';
const frames = (page, n) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = await offlineStub(ctx);
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await exposeGame(page);
  await page.goto(BASE);
  await joinOffline(page, 'ADMINcyc23rest');
  await page.waitForTimeout(800);
  await frames(page, 300);

  const r = await page.evaluate(() => new Promise((res) => {
    const s = window.__g.scene.getScene('Town'); const cam = s.cameras.main, bit = cam.id; const L = s.sys.displayList.list;
    const reads = new Map(); const orig = s._cullSpriteBox;
    s._cullSpriteBox = function (o, pass) { reads.set(o, (reads.get(o) || 0) + 1); return orig.call(this, o, pass); };
    const onScreen = (o) => { const v = cam.worldView; const w = o.displayWidth, h = o.displayHeight; const l = o.x - w * o.originX, t = o.y - h * o.originY; return !(l + w < v.x || l > v.right || t + h < v.y || t > v.bottom); };
    const SP = L.filter((o) => o.type === 'Sprite'), PX = new Float64Array(SP.length), PY = new Float64Array(SP.length), PR = new Float64Array(SP.length);
    let mvSeen = 0, mvMax = 0, mvSlack = Infinity;
    const mvPass = () => { let m = 0; for (let k = 0; k < SP.length; k++) { const o = SP[k]; if (o.visible && (o.x !== PX[k] || o.y !== PY[k] || o.rotation !== PR[k])) m++; PX[k] = o.x; PY[k] = o.y; PR[k] = o.rotation; } if (mvSeen++) { if (m > mvMax) mvMax = m; if (s._cullMeasured - m < mvSlack) mvSlack = s._cullMeasured - m; } };
    const rest0 = L.filter((o) => o.type === 'Sprite' && o._crest === 1 && o._cs === 5 && (o.cameraFilter & bit));
    let last = s._cullPass, passes = 0, measured = 0, max = 0, onScreenCulled = 0, framesN = 0;
    const f = () => {
      framesN++;
      for (const o of rest0) if ((o.cameraFilter & bit) && onScreen(o)) onScreenCulled++;
      if (s._cullPass !== last) { last = s._cullPass; passes++; measured += s._cullMeasured; if (s._cullMeasured > max) max = s._cullMeasured; mvPass(); if (passes === 1) reads.clear(); }
      if (passes >= 41) {
        s._cullSpriteBox = orig;
        const still = rest0.filter((o) => o._crest === 1); // stayed at rest the whole window (standing still: all of them)
        const per = still.map((o) => reads.get(o) || 0);
        res({ objects: L.length, sprites: SP.length, rest: rest0.length, still: still.length, perMin: Math.min(...per), perMax: Math.max(...per), passes: passes - 1,
          measured: measured / passes, max, moving: mvMax, movingPasses: mvSeen, slack: mvSlack, onScreenCulled, framesN,
          tar: L.filter((o) => o.type === 'Sprite' && o.texture.key === 'fft_tarantula').length, dll: L.filter((o) => o.type === 'Sprite' && o.texture.key === 'fft_daddy_longlegs').length,
          stripKinds: new Set(L.filter((o) => o._crest === 1).map((o) => o.texture.key)).size });
      } else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }));
  console.log(`INFO Town standing still: ${r.objects} objects, ${r.sprites} sprites, ${r.measured.toFixed(1)} measured per pass (max ${r.max}), ${r.rest} resting far, up to ${r.moving} moving`);
  check('[1] >= 100 strip animals rest far from the camera with a kept box', r.rest >= 100 && r.stripKinds >= 10, JSON.stringify({ rest: r.rest, kinds: r.stripKinds }));
  check('[1] each resting far animal is measured on at most 1 pass in 4 (before: every pass) and re-read at least once in 40', r.passes === 40 && r.still >= 100 && r.perMax <= 10 && r.perMin >= 1, JSON.stringify({ still: r.still, perMin: r.perMin, perMax: r.perMax, passes: r.passes }));
  check('[2] on every pass the cull measures at least every sprite that moved since the last pass', r.movingPasses >= r.passes && r.slack >= 0 && r.moving >= 1, JSON.stringify({ moving: r.moving, slack: r.slack, passes: r.movingPasses }));
  check('[3] no resting animal is ever culled while it is on screen', r.onScreenCulled === 0 && r.framesN >= 150, JSON.stringify({ onScreenCulled: r.onScreenCulled, frames: r.framesN }));
  check('[7] the tarantula and the daddy longlegs ship by default: 5 + 5 animated Sprites', r.tar === 5 && r.dll === 5, `${r.tar} / ${r.dll}`);
  check('[7] a pass measures under 20.5% of the objects with them', r.measured < r.objects * 0.205, `${r.measured.toFixed(1)} of ${r.objects}`);

  const m = await page.evaluate(() => new Promise((res) => {
    const s = window.__g.scene.getScene('Town'); const cam = s.cameras.main, bit = cam.id; const L = s.sys.displayList.list;
    const out = {};
    const read = new Set(); const orig = s._cullSpriteBox;
    s._cullSpriteBox = function (o, pass) { read.add(o); return orig.call(this, o, pass); };
    const nextPass = () => new Promise((ok) => { read.clear(); const last = s._cullPass; const f = () => (s._cullPass !== last ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const resting = () => s.ffSpecimens.filter((x) => x.strip && x.sprite._crest === 1 && x.sprite._cs === 5 && (x.sprite.cameraFilter & bit) && x.sprite.visible);
    (async () => {
      await nextPass(); await nextPass();
      // [4] the camera arrives (no uncull, before the 400 ms refresh can wake it)
      if (resting().length < 3) { s._cullSpriteBox = orig; return res({ none: true, arrive: {}, walk: {} }); } // nothing rests far (before the change)
      const a = resting()[0]; cam.stopFollow();
      cam.centerOn(a.sprite.x, a.sprite.y);
      await nextPass();
      out.arrive = { crest: a.sprite._crest, measured: read.has(a.sprite), culled: !!(a.sprite.cameraFilter & bit) };
      const sameRefresh = []; for (let k = 0; k < 8; k++) { await nextPass(); sameRefresh.push(!!(a.sprite.cameraFilter & bit)); }
      out.arrive.culledLater = sameRefresh.filter(Boolean).length;
      // back home: the player again
      cam.startFollow(s.localBody || s.player, true); for (let k = 0; k < 16; k++) await nextPass();
      // [5] a resting animal starts to walk (far from the camera): measured on every pass while it walks
      const b = resting()[0]; b.active = true; b.moving = true; s.stepFloraFauna(b); // as refreshFloraFaunaNear starts a walk
      out.walk = { crestNow: b.sprite._crest, passes: 0, measured: 0, moved: 0 };
      const x0 = b.sprite.x, y0 = b.sprite.y;
      for (let k = 0; k < 5; k++) { await nextPass(); out.walk.passes++; if (read.has(b.sprite)) out.walk.measured++; }
      out.walk.moved = Math.round(Math.abs(b.sprite.x - x0) + Math.abs(b.sprite.y - y0));
      b.active = false; // its next step parks it
      // [6] uncull() and hide + show
      const c = resting()[0]; s.uncull(c.sprite); await nextPass(); out.uncull = read.has(c.sprite);
      const d = resting().find((x) => x !== c) || resting()[1]; d.sprite.setVisible(false); await nextPass(); d.sprite.setVisible(true); await nextPass(); out.hideShow = read.has(d.sprite);
      s._cullSpriteBox = orig;
      res(out);
    })().catch((e) => { s._cullSpriteBox = orig; res({ err: String(e), arrive: {}, walk: {} }); });
  }));
  check('[4] the camera arrives on a resting animal: measured and drawn on the very next pass', m.arrive.measured && !m.arrive.culled && m.arrive.culledLater === 0, JSON.stringify(m.arrive));
  check('[5] a resting animal that starts to walk wakes at once and is measured on every pass while it walks', m.walk.crestNow === 0 && m.walk.passes === 5 && m.walk.measured === 5 && m.walk.moved > 0, JSON.stringify(m.walk));
  check('[6] uncull() and hide + show read a resting animal on the next pass', m.uncull === true && m.hideShow === true, JSON.stringify({ uncull: m.uncull, hideShow: m.hideShow }));
  check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 200));
  check('0 database attempts (literal)', db.attempts() === 0, String(db.attempts()));
  await browser.close();
  done();
})();
