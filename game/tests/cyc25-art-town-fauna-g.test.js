// Cycle 25 G: four more SVG Town land animals become original code pixel art in shared/mm-town-fauna.js (true profile + true front view,
// 2 frames idle and move, ?ffstrips=0 keeps the SVG): leafcutter ant (16 px), strawberry poison frog (16), deathstalker scorpion (18),
// desert tortoise (20). Pixel checks per species: body tall / wide enough, >= 6 colours, hard alpha, the two move frames (and the two idle
// frames) differ, the front view is not the profile; Town: 5 animated Sprites each on fft_<id>; the Museum thumbnail is the caught pose.
// Run: BASE=http://localhost:9117/game/index.html NODE_PATH=$(npm root -g) node game/tests/cyc25-art-town-fauna-g.test.js
// OFFLINE (offlineStub), ADMIN bot, literal 0 database attempts. Fails before the art exists (the species are SVG Images).
const { chromium } = require('playwright');
const { check, done, offlineStub, exposeGame, joinOffline } = require('./helpers');
const ORIGIN = (process.env.BASE || 'http://localhost:8440/game/index.html').replace(/\/game\/index\.html.*$/, '');
const NEW = { leafcutter_ant: 16, poison_dart_frog: 16, scorpion: 18, desert_tortoise: 20 };
// minimum body box (opaque pixels): taller / wider than the old specks (14 px SVG ants and frogs were ~10 px of body)
const MIN = { leafcutter_ant: { h: 11, w: 12 }, poison_dart_frog: { h: 10, w: 13 }, scorpion: { h: 11, w: 15 }, desert_tortoise: { h: 11, w: 16 } };

async function sample(browser, q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const db = await offlineStub(ctx); const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await exposeGame(page);
  await page.goto(ORIGIN + '/game/index.html' + q);
  await joinOffline(page, 'ADMINcyc25fauna');
  await page.waitForFunction(() => window.__g && window.__g.scene.getScene('Town') && window.__g.scene.getScene('Town').localBody, null, { timeout: 30000 });
  await page.waitForTimeout(700);
  const r = await page.evaluate(async (NEW) => {
    const s = window.__g.scene.getScene('Town'); const st = s.ffStrips || null; const out = { ids: st ? st.ids.slice() : [], cells: st ? Object.assign({}, st.cells) : {}, sp: {}, px: {}, anims: {} };
    Object.keys(NEW).forEach((id) => {
      const sp = s.ffSpecimens.filter((p) => p.id === id);
      out.sp[id] = { n: sp.length, types: sp.map((p) => p.sprite.type), tex: sp.map((p) => p.sprite.texture.key), w: sp.map((p) => Math.round(p.sprite.displayWidth)) };
      const k = `fft_${id}`; if (!s.textures.exists(k)) return;
      const tex = s.textures.get(k), g = tex.getSourceImage().getContext('2d');
      const fr = (name) => { const f = tex.get(name); return { w: f.cutWidth, h: f.cutHeight, d: Array.from(g.getImageData(f.cutX, f.cutY, f.cutWidth, f.cutHeight).data) }; };
      const stat = (a) => {
        let y0 = 99, y1 = -1, x0 = 99, x1 = -1, semi = 0; const cols = new Set();
        for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
          const i = (y * a.w + x) * 4, A = a.d[i + 3]; if (A > 0 && A < 255) semi++; if (A !== 255) continue;
          y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); cols.add((a.d[i] << 16) | (a.d[i + 1] << 8) | a.d[i + 2]);
        }
        return { w: a.w, h: a.h, hei: y1 - y0 + 1, wid: x1 - x0 + 1, semi, colours: cols.size };
      };
      const same = (a, b) => a.d.join() === b.d.join();
      out.px[id] = { R: stat(fr('idle_right_0')), D: stat(fr('idle_down_0')), M: stat(fr('move_down_1')),
        idleR: !same(fr('idle_right_0'), fr('idle_right_1')), moveR: !same(fr('move_right_0'), fr('move_right_1')),
        idleD: !same(fr('idle_down_0'), fr('idle_down_1')), moveD: !same(fr('move_down_0'), fr('move_down_1')), frontNotProfile: !same(fr('idle_right_0'), fr('idle_down_0')) };
      ['idle_right', 'idle_down', 'move_right', 'move_down'].forEach((a) => { const an = s.anims.get(`${k}_${a}`); out.anims[`${id}_${a}`] = an ? an.frames.length : 0; });
    });
    // Museum grid thumbnail of a new species (logged: its caught pose, PNG)
    s.ffDiscovered.add('scorpion'); s.openMuseum(); s.museumWing = 'wildfauna'; s.showMuseumWing();
    await new Promise((res) => setTimeout(res, 300));
    const b = document.querySelector('#museum-wildfauna-list [data-ff-id="scorpion"] img');
    out.thumb = b ? { cls: b.className, png: /^data:image\/png/.test(b.src), nw: b.naturalWidth } : null;
    s.closeMuseum();
    return out;
  }, NEW);
  await ctx.close();
  check('0 database attempts (literal)', db.attempts() === 0, String(db.attempts()));
  return Object.assign(r, { errors, db: db.attempts() });
}

(async () => {
  const browser = await chromium.launch();
  const on = await sample(browser, '');
  const ids = Object.keys(NEW);
  check('ids baked by default at their cells (16 / 16 / 18 / 20)', ids.every((id) => on.ids.includes(id) && on.cells[id] === NEW[id]), JSON.stringify([on.ids.length, on.cells]));
  check('every specimen (5 each) is an animated Sprite on fft_<id> drawn at its cell size', ids.every((id) => on.sp[id].n === 5 && on.sp[id].types.every((t) => t === 'Sprite') && on.sp[id].tex.every((t) => t === `fft_${id}`) && on.sp[id].w.every((w) => w === NEW[id])), JSON.stringify(on.sp));
  check('body tall / wide enough (profile and front), >= 6 colours, hard alpha (no semi-transparent pixel)',
    ids.every((id) => on.px[id] && [on.px[id].R, on.px[id].D].every((p) => p.w === NEW[id] && p.h === NEW[id] && p.semi === 0 && p.colours >= 6) && on.px[id].R.wid >= MIN[id].w && on.px[id].R.hei >= MIN[id].h
      && on.px[id].D.hei >= MIN[id].w - 2 && on.px[id].D.wid >= MIN[id].h - 2), JSON.stringify(on.px));
  check('idle 2 f + move 2 f in both directions, each pair of frames differs, the front view is not the profile',
    ids.every((id) => ['idle_right', 'idle_down', 'move_right', 'move_down'].every((a) => on.anims[`${id}_${a}`] === 2) && on.px[id].idleR && on.px[id].moveR && on.px[id].idleD && on.px[id].moveD && on.px[id].frontNotProfile), JSON.stringify([on.anims, ids.map((id) => on.px[id] && [on.px[id].idleR, on.px[id].moveR, on.px[id].idleD, on.px[id].moveD, on.px[id].frontNotProfile])]));
  check('Museum grid: the scorpion thumbnail is the caught pose PNG (integer zoom)', on.thumb && on.thumb.cls === 'ff-strip-thumb' && on.thumb.png && on.thumb.nw === 54, JSON.stringify(on.thumb));
  check('default: no page errors, 0 database attempts (literal)', on.errors.length === 0 && on.db === 0, on.errors.join('|') + ' / ' + on.db);
  const off = await sample(browser, '?ffstrips=0');
  check('?ffstrips=0: all four stay SVG Images (not baked, no Sprites)', ids.every((id) => !off.ids.includes(id) && off.sp[id].n === 5 && off.sp[id].types.every((t) => t === 'Image')), JSON.stringify(off.sp));
  const st0 = await sample(browser, '?ffstaged=0');
  check('?ffstaged=0 does not touch them (not staged species: still strips)', ids.every((id) => st0.ids.includes(id)), JSON.stringify(st0.ids));
  check('?ffstrips=0 / ?ffstaged=0: no page errors, 0 database attempts', off.errors.length === 0 && st0.errors.length === 0 && off.db === 0 && st0.db === 0, `${off.db} / ${st0.db}`);
  await browser.close();
  done();
})().catch((e) => { console.error(e); process.exit(1); });
