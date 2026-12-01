#!/usr/bin/env node
// Pack acceptance check for UN-INDEXED art packs (r49 hero packs, r50 boss packs). The repo audit (run.js) only walks INDEX.json, so a pack
// that is not listed there is never audited; this script audits ONE pack folder against the ART-HANDOFF / CODEX-REMAKE-QUEUE spec.
// Node only, no dependencies, read-only, no network.
//
//   node game/tools/art-audit/pack-check.js <pack-folder> [--kind hero|boss] [--class <id>] [--portrait <png>] [--md] [--measure] [--json out.json]
//   e.g. node game/tools/art-audit/pack-check.js game/assets/arcane/r49-hero-punk
//        node game/tools/art-audit/pack-check.js game/assets/arcane/r50-boss-lich_king
// kind defaults from the folder name (r49-hero-* -> hero, r50-boss-* -> boss). --class defaults to the folder suffix.
// Exit code 0 = no FAIL rows (WARN rows are judgement calls: LOOK at the sheet), 1 = at least one FAIL.
// Rows: FAIL = a mechanical rule from the spec is broken (the pack cannot be wired / will be sent back); WARN = measured value outside the usual band.
'use strict';
const fs = require('fs'), path = require('path');
const { decodePng, lookCell } = require('./run.js');

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const packDir = path.resolve(args.find((a) => !a.startsWith('--') && a !== opt('--kind') && a !== opt('--class') && a !== opt('--portrait') && a !== opt('--json')) || '.');
const base = path.basename(packDir);
const kind = opt('--kind') || (/hero/.test(base) ? 'hero' : /boss/.test(base) ? 'boss' : 'hero');
const cls = opt('--class') || base.replace(/^r\d+-(hero|boss)-/, '');
const rows = [];
const add = (sev, file, rule, measured, required) => rows.push({ sev, file, rule, measured: String(measured), required: String(required) });

const HERO = { cell: 256, anchor: [128, 231], stand: 148, standTol: 4, dirs: ['down', 'up', 'right'],
  actions: { idle: [4, 6, true], walk: [6, 10, true], attack: [5, 12, false], cast: [5, 10, false], roll: [6, 12, true], hit: [2, 8, false], death: [6, 8, false] } };
const BOSS = { cell: 384, anchor: [192, 350], dirs: ['down'],
  actions: { idle: [4, 6, true], move: [6, 10, true], attack_a: [6, 12, false], attack_b: [6, 12, false], hit: [2, 12, false], death: [8, 10, false] } };
const SPEC = kind === 'boss' ? BOSS : HERO;

let manifest = null;
try { manifest = JSON.parse(fs.readFileSync(path.join(packDir, 'manifest.json'), 'utf8')); } catch (e) { add('FAIL', 'manifest.json', 'readable JSON', String(e.message).slice(0, 60), 'valid manifest with assets[]'); }
const byId = {}; ((manifest && manifest.assets) || []).forEach((a) => { byId[a.id] = a; });

function strips() {
  const out = [];
  Object.keys(SPEC.actions).forEach((act) => SPEC.dirs.forEach((d) => out.push({ id: cls + '_' + act + '_' + d, act, dir: d, spec: SPEC.actions[act] })));
  return out;
}
const fileOf = (id) => path.join(packDir, kind === 'boss' ? 'bosses' : 'characters', cls, id + '.png');

// ---- per-frame measurements (works on the 4x strips by sampling every 4th px after the block check) ----
function frameInfo(png, i, cell) {
  const { rgba: px, w } = png; let x0 = cell, y0 = cell, x1 = -1, y1 = -1, n = 0, soft = 0, badBlock = 0; const cols = new Map();
  const ox = i * cell;
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
    const q = (y * w + ox + x) * 4, a = px[q + 3];
    if (a > 0 && a < 255) soft++;
    if (a > 0) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const k = (px[q] << 16) | (px[q + 1] << 8) | px[q + 2]; cols.set(k, (cols.get(k) || 0) + 1); }
  }
  // 4x grid: every 4x4 block aligned to the cell must be uniform
  for (let by = 0; by < cell; by += 4) for (let bx = 0; bx < cell; bx += 4) {
    const q0 = (by * w + ox + bx) * 4; let diff = false;
    for (let dy = 0; dy < 4 && !diff; dy++) for (let dx = 0; dx < 4; dx++) { const q = ((by + dy) * w + ox + bx + dx) * 4; if (px[q] !== px[q0] || px[q + 1] !== px[q0 + 1] || px[q + 2] !== px[q0 + 2] || px[q + 3] !== px[q0 + 3]) { diff = true; break; } }
    if (diff) badBlock++;
  }
  return { empty: n === 0, x0, y0, x1, y1, bw: x1 - x0 + 1, bh: y1 - y0 + 1, n, soft, badBlock, cols };
}
function frameHash(png, i, cell) {
  const { rgba: px, w } = png; let h = 2166136261 >>> 0;
  for (let y = 0; y < cell; y += 2) for (let x = 0; x < cell; x += 2) { const q = (y * w + i * cell + x) * 4; h = Math.imul(h ^ px[q + 3] ^ (px[q] << 8) ^ (px[q + 1] << 16) ^ (px[q + 2] << 24), 16777619) >>> 0; }
  return h;
}
function band(png, i, cell, yA, yB) { // alpha+rgb signature of rows yA..yB of one frame (for leg-motion checks)
  const { rgba: px, w } = png; const o = []; for (let y = yA; y <= yB; y += 4) for (let x = 0; x < cell; x += 4) { const q = (y * w + i * cell + x) * 4; o.push(px[q + 3] ? (px[q] << 16 | px[q + 1] << 8 | px[q + 2]) : -1); }
  return o;
}
const diffFrac = (a, b) => { let d = 0, t = 0; for (let i = 0; i < a.length; i++) { if (a[i] === -1 && b[i] === -1) continue; t++; if (a[i] !== b[i]) d++; } return t ? d / t : 0; };
const hex = (k) => '#' + k.toString(16).padStart(6, '0');
const palDist = (a, b) => Math.max(Math.abs((a >> 16) - (b >> 16)), Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)), Math.abs((a & 255) - (b & 255)));

const packColors = new Map(); const info = {}; // id -> {png, frames:[frameInfo]}
strips().forEach((s) => {
  const f = fileOf(s.id), rel = path.relative(process.cwd(), f).replace(/\\/g, '/');
  const m = byId[s.id], [frames, fps, loop] = s.spec;
  if (!fs.existsSync(f)) { add('FAIL', rel, 'strip present', 'missing', 'file exists'); if (!m) add('FAIL', s.id, 'manifest entry', 'missing', 'entry in manifest.json'); return; }
  if (!m) add('FAIL', s.id, 'manifest entry', 'missing', 'entry {id,category,class,action,dir,path,frames,frame_w,frame_h,fps,loop,anchor' + (kind === 'hero' && /^(attack|cast)/.test(s.act) ? ',muzzle[' + frames + ']' : '') + '}');
  else {
    const want = { class: cls, action: s.act, dir: s.dir, frames, frame_w: SPEC.cell, frame_h: SPEC.cell, fps, loop };
    Object.keys(want).forEach((k) => { if (k === 'class' && kind === 'boss' && m.boss === cls) return; if (m[k] !== want[k]) add('FAIL', s.id, 'manifest.' + k, JSON.stringify(m[k]), JSON.stringify(want[k])); });
    if (!m.anchor || m.anchor.x !== SPEC.anchor[0] || m.anchor.y !== SPEC.anchor[1]) add('FAIL', s.id, 'manifest.anchor', JSON.stringify(m.anchor), '{"x":' + SPEC.anchor[0] + ',"y":' + SPEC.anchor[1] + '}');
    if (typeof m.path !== 'string' || path.join(packDir, m.path) !== f) add('FAIL', s.id, 'manifest.path resolves to the file', m.path, (kind === 'boss' ? 'bosses/' : 'characters/') + cls + '/' + s.id + '.png');
    if (kind === 'hero' && !m.category) add('WARN', s.id, 'manifest.category', 'absent', '"character"');
    if (kind === 'hero' && /^(attack|cast)/.test(s.act)) {
      const mz = m.muzzle;
      if (!Array.isArray(mz) || mz.length !== frames) add('FAIL', s.id, 'muzzle array (projectile spawn point per frame)', Array.isArray(mz) ? mz.length + ' entries' : 'absent', frames + ' {x,y} entries (weapon tip / casting hand)');
      else if (mz.some((p) => !p || !isFinite(p.x) || !isFinite(p.y) || p.x < 0 || p.x >= SPEC.cell || p.y < 0 || p.y >= SPEC.cell)) add('FAIL', s.id, 'muzzle coordinates inside the cell', JSON.stringify(mz).slice(0, 80), '0..' + (SPEC.cell - 1));
    }
  }
  let png; try { png = decodePng(fs.readFileSync(f)); } catch (e) { add('FAIL', rel, 'decodes as 8-bit PNG', e.message, 'RGBA PNG'); return; }
  if (!png.rgba) { add('FAIL', rel, 'decodes as 8-bit PNG', png.why, '8-bit RGBA'); return; }
  if (png.w !== frames * SPEC.cell || png.h !== SPEC.cell) { add('FAIL', rel, 'PNG size', png.w + 'x' + png.h, frames * SPEC.cell + 'x' + SPEC.cell + ' (' + frames + ' frames of ' + SPEC.cell + ')'); return; }
  const fr = []; for (let i = 0; i < frames; i++) fr.push(frameInfo(png, i, SPEC.cell));
  info[s.id] = { png, fr, s };
  const soft = fr.reduce((a, x) => a + x.soft, 0), bad = fr.reduce((a, x) => a + x.badBlock, 0);
  if (soft) add('FAIL', s.id, 'hard alpha (0 or 255 only)', soft + ' soft-alpha px', '0');
  if (bad) add('FAIL', s.id, 'exact 4x4 art-pixel blocks', bad + ' non-uniform blocks', '0');
  fr.forEach((x, i) => { if (x.empty) add('FAIL', s.id, 'frame ' + i + ' non-empty', 'empty cell', 'a drawn pose'); x.cols.forEach((n, k) => packColors.set(k, (packColors.get(k) || 0) + n)); });
  const hs = fr.map((_, i) => frameHash(png, i, SPEC.cell)), distinct = new Set(hs).size;
  if (distinct < frames) add(/^(hit|idle)$/.test(s.act) ? 'WARN' : 'FAIL', s.id, 'every frame a different pose', distinct + ' distinct of ' + frames, frames + ' distinct');
});

// ---- geometry rules ----
const I = (id) => info[id];
const live = fr => fr.filter((x) => !x.empty);
Object.keys(info).forEach((id) => {
  const { fr, s } = info[id], c = SPEC.cell, ay = SPEC.anchor[1];
  const lo = fr.map((x) => x.y1);
  if (kind === 'hero') {
    if (/^(idle|walk|attack|cast|hit)$/.test(s.act)) { const bad = lo.map((y, i) => [i, y]).filter(([, y]) => Math.abs(y - ay) > 4); if (bad.length) add('FAIL', id, 'feet on baseline y=' + ay + ' (+-4) every frame', 'frames ' + bad.map(([i, y]) => i + ':' + y).join(' '), ay); }
    if (s.act === 'death') { const l = lo[lo.length - 1]; if (Math.abs(l - ay) > 4) add('FAIL', id, 'last death frame lies on the baseline', 'lowest row ' + l, ay); }
    if (s.act === 'roll') { const mx = Math.max.apply(null, lo); if (mx > ay + 4) add('FAIL', id, 'roll stays above baseline+4', 'lowest row ' + mx, '<= ' + (ay + 4)); }
    fr.forEach((x, i) => { if (!x.empty && (x.x0 < 12 || x.y0 < 12 || x.x1 > c - 13 || x.y1 > c - 13) && !(x.y1 > c - 13 && s.act !== 'roll')) add('FAIL', id, 'frame ' + i + ' 12 px margin to cell edge', 'bbox x' + x.x0 + '-' + x.x1 + ' y' + x.y0 + '-' + x.y1, 'x 12..243, y 12..243'); });
  } else {
    if (/^(idle|move|attack_a|attack_b|hit)$/.test(s.act)) { const bad = lo.map((y, i) => [i, y]).filter(([, y]) => y < ay - 3 || y > ay + 3); if (bad.length) add('FAIL', id, 'feet/hem row ' + ay + '-' + (ay + 1) + ' (b07 range; floating bosses +-3) every frame', 'frames ' + bad.map(([i, y]) => i + ':' + y).join(' '), ay + '..' + (ay + 1)); }
    if (s.act === 'death') { const l = lo[lo.length - 1]; if (l < ay - 1 || l > ay + 1) add('FAIL', id, 'last death frame lowest opaque row', l, '350 (350-351)'); }
    fr.forEach((x, i) => { if (!x.empty && (x.x0 < 40 || c - 1 - x.x1 < 40 || x.y0 < 30)) add('FAIL', id, 'frame ' + i + ' clear space (>=40 px left/right, >=30 px top)', 'left ' + x.x0 + ' right ' + (c - 1 - x.x1) + ' top ' + x.y0, '40 / 40 / 30'); });
  }
});

if (kind === 'hero') {
  SPEC.dirs.forEach((d) => {
    const idle = I(cls + '_idle_' + d); if (!idle) return; const h0 = idle.fr[0].bh;
    if (Math.abs(h0 - SPEC.stand) > SPEC.standTol) add('FAIL', cls + '_idle_' + d, 'standing height (frame 0 bbox, ~148 like warrior)', h0, SPEC.stand + ' +-' + SPEC.standTol);
    const hs = idle.fr.map((x) => x.bh); if (Math.max.apply(null, hs) - Math.min.apply(null, hs) > 12) add('WARN', cls + '_idle_' + d, 'idle height wobble', hs.join(','), '<= 12 px spread');
  });
  const heights = SPEC.dirs.map((d) => I(cls + '_idle_' + d) && I(cls + '_idle_' + d).fr[0].bh).filter(Boolean);
  if (heights.length === 3 && Math.max.apply(null, heights) - Math.min.apply(null, heights) > 4) add('FAIL', cls + '_idle_*', 'same standing height in down/up/right', heights.join('/'), 'spread <= 4 (b01 ranger/mage were accepted at 8 with scales.json fudge)');
  // true back / true side: not copies of the front
  const dn = I(cls + '_idle_down'), up = I(cls + '_idle_up'), rt = I(cls + '_idle_right');
  const sil = (a, b) => { let inter = 0, uni = 0, same = 0; const A = a.png.rgba, B = b.png.rgba, c = SPEC.cell; for (let y = 0; y < c; y += 4) for (let x = 0; x < c; x += 4) { const qa = (y * a.png.w + x) * 4, qb = (y * b.png.w + x) * 4, pa = A[qa + 3] > 0, pb = B[qb + 3] > 0; if (pa || pb) uni++; if (pa && pb) { inter++; if (A[qa] === B[qb] && A[qa + 1] === B[qb + 1] && A[qa + 2] === B[qb + 2]) same++; } } return { iou: uni ? inter / uni : 0, colourSame: inter ? same / inter : 0 }; };
  if (dn && up) { const r = sil(dn, up); if (r.colourSame > 0.92) add('FAIL', cls + '_idle_up', 'true back view (not the front recoloured/copied)', 'colour-identical on ' + (r.colourSame * 100).toFixed(0) + '% of shared pixels', '< 92% (shipped heroes b00-b03 measure 5-29%; flat dark palettes read higher)'); else if (r.colourSame > 0.45) add('WARN', cls + '_idle_up', 'back view differs from front', (r.colourSame * 100).toFixed(0) + '% identical pixels', '< 45% (shipped b00-b03: 5-29%); LOOK at the 3x sheet: a back has no face, hair/hood/cape back, pack straps'); }
  if (dn && rt) { const r = sil(dn, rt); if (r.iou > 0.9 && r.colourSame > 0.7) add('FAIL', cls + '_idle_right', 'true side profile (not the front)', 'IoU ' + r.iou.toFixed(2) + ' colour-same ' + (r.colourSame * 100).toFixed(0) + '%', 'a narrower profile silhouette'); }
  if (rt) { const f = rt.fr[0], A = rt.png.rgba, w = rt.png.w; let sym = 0, tot = 0; const cx = (f.x0 + f.x1) / 2; for (let y = f.y0; y <= f.y1; y += 4) for (let x = f.x0; x <= f.x1; x += 4) { const mx = Math.round(2 * cx - x), q = (y * w + x) * 4, q2 = (y * w + mx) * 4; if (mx < 0 || mx >= 256) continue; const a = A[q + 3] > 0, b = A[q2 + 3] > 0; if (a || b) { tot++; if (a === b && (!a || (A[q] === A[q2] && A[q + 1] === A[q2 + 1] && A[q + 2] === A[q2 + 2]))) sym++; } } if (tot && sym / tot > 0.75) add('WARN', cls + '_idle_right', 'side view is not left/right symmetric (symmetric = a front view)', (sym / tot * 100).toFixed(0) + '% mirror-symmetric', '< 75%'); }
  // walk: legs must alternate (lower band changes between consecutive frames)
  SPEC.dirs.forEach((d) => { const w = I(cls + '_walk_' + d); if (!w) return; const top = Math.round(w.fr[0].y1 - 60), n = w.fr.length; const bands = w.fr.map((_, i) => band(w.png, i, SPEC.cell, top, w.fr[0].y1)); let motion = 0; for (let i = 0; i < n; i++) motion += diffFrac(bands[i], bands[(i + 1) % n]); motion /= n; if (motion < 0.12) add('FAIL', cls + '_walk_' + d, 'legs visibly alternate (lower 60 px change frame to frame)', (motion * 100).toFixed(0) + '% mean change', '>= 12%'); const half = diffFrac(bands[0], bands[3]); if (half < 0.1) add('WARN', cls + '_walk_' + d, 'frame 0 vs 3 are opposite stride phases', (half * 100).toFixed(0) + '% differ', '>= 10%'); });
  // idle vs walk upper body should move too (not a pasted idle)
  SPEC.dirs.forEach((d) => { const a = I(cls + '_attack_' + d), idle = I(cls + '_idle_' + d); if (!a || !idle) return; const gw = Math.max.apply(null, a.fr.map((x) => x.bw)), g = (gw - idle.fr[0].bw) / idle.fr[0].bw, gh = Math.max.apply(null, a.fr.map((x) => x.bh)); if (g < 0.12 && gh < idle.fr[0].bh * 1.08) add('FAIL', cls + '_attack_' + d, 'attack lunges / swings out of the idle bbox (a clear wind-up and strike)', 'max width +' + (g * 100).toFixed(0) + '%', '>= +12% width or +8% height in some frame'); });
  SPEC.dirs.forEach((d) => { const a = I(cls + '_cast_' + d), idle = I(cls + '_idle_' + d); if (!a || !idle) return; const gw = Math.max.apply(null, a.fr.map((x) => x.bw)), g = (gw - idle.fr[0].bw) / idle.fr[0].bw, gh = Math.max.apply(null, a.fr.map((x) => x.bh)); if (g < 0.08 && gh < idle.fr[0].bh * 1.06) add('WARN', cls + '_cast_' + d, 'cast raises the casting hand / weapon (bbox grows)', 'max width +' + (g * 100).toFixed(0) + '%', '>= +8% width or +6% height'); });
  SPEC.dirs.forEach((d) => { const a = I(cls + '_roll_' + d), idle = I(cls + '_idle_' + d); if (!a || !idle) return; const mn = Math.min.apply(null, a.fr.map((x) => x.bh)); if (mn > idle.fr[0].bh * 0.8) add('WARN', cls + '_roll_' + d, 'roll tumbles (a curled / spinning frame is clearly shorter than standing; the b00 master itself measures 144 in down)', 'min bbox height ' + mn + ' vs standing ' + idle.fr[0].bh, '<= ' + Math.round(idle.fr[0].bh * 0.8)); });
  SPEC.dirs.forEach((d) => { const a = I(cls + '_death_' + d), idle = I(cls + '_idle_' + d); if (!a || !idle) return; const L = a.fr[a.fr.length - 1]; if (L.bh > idle.fr[0].bh * 0.66) add('FAIL', cls + '_death_' + d, 'last death frame lies down (low and wide)', 'bbox ' + L.bw + 'x' + L.bh, 'height <= ' + Math.round(idle.fr[0].bh * 0.66) + ' (b00 master measures 80-92 of 148)'); if (L.bw < L.bh * 1.2) add('WARN', cls + '_death_' + d, 'lying body is wider than tall', L.bw + 'x' + L.bh, 'width >= 1.2 x height'); const hs = a.fr.map((x) => x.bh); for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 8) { add('WARN', cls + '_death_' + d, 'death only falls (height never grows back up)', hs.join(','), 'monotone non-increasing'); break; } });
  SPEC.dirs.forEach((d) => { const a = I(cls + '_hit_' + d), idle = I(cls + '_idle_' + d); if (!a || !idle) return; const r = diffFrac(band(a.png, 0, 256, 0, 255), band(idle.png, 0, 256, 0, 255)); if (r < 0.04) add('WARN', cls + '_hit_' + d, 'hit is a recoil pose, not the idle recoloured', (r * 100).toFixed(0) + '% differ from idle', '>= 4%'); });
} else {
  const idle = I(cls + '_idle_down');
  if (idle) {
    const f = idle.fr[0], mw = Math.max.apply(null, idle.fr.map((x) => x.bw)), mh = Math.max.apply(null, idle.fr.map((x) => x.bh));
    if (mw > 244 || mh > 236) add('FAIL', cls + '_idle_down', 'SIZE BAND idle bbox <= 244 x 236', mw + ' x ' + mh, '<= 244 x 236');
    if (mw < 120 || mh < 150) add('WARN', cls + '_idle_down', 'idle bbox not tiny (b07 range 164-284 x 188-236)', mw + ' x ' + mh, '>= 164 x 188 typical');
    ['attack_a', 'attack_b'].forEach((a) => { const s = I(cls + '_' + a + '_down'); if (!s) return; const gw = Math.max.apply(null, s.fr.map((x) => x.bw)), gh = Math.max.apply(null, s.fr.map((x) => x.bh)); if (a === 'attack_b' && gw < mw * 1.1 && gh < mh * 1.1) add('FAIL', cls + '_attack_b_down', 'attack_b bbox grows vs idle (rear-up / arms wide)', gw + ' x ' + gh + ' vs idle ' + mw + ' x ' + mh, '>= +10% width or height in some frame'); if (a === 'attack_a') { const d = diffFrac(band(s.png, 2, 384, 0, 383), band(idle.png, 0, 384, 0, 383)); if (d < 0.05) add('WARN', cls + '_attack_a_down', 'attack_a differs from idle (wind-up, point at player)', (d * 100).toFixed(0) + '% differ', '>= 5%'); if (gw > 244 || gh > 300) add('FAIL', cls + '_attack_a_down', 'attack bbox <= 244 wide', gw + ' x ' + gh, '<= 244 wide'); } });
    const hit = I(cls + '_hit_down'); if (hit) { const d = diffFrac(band(hit.png, 0, 384, 0, 383), band(idle.png, 0, 384, 0, 383)); if (d < 0.05) add('FAIL', cls + '_hit_down', 'hit is a recoil, not a recolour', (d * 100).toFixed(0) + '% differ from idle', '>= 5%'); }
    const dth = I(cls + '_death_down'); if (dth) { const L = dth.fr[dth.fr.length - 1]; if (L.bh > mh * 0.6) add('FAIL', cls + '_death_down', 'last death frame lying down (low)', 'bbox ' + L.bw + 'x' + L.bh, '<= ' + Math.round(mh * 0.6) + ' tall'); }
    const lk = lookCell(idle.png.rgba, idle.png.w, 0, 0, 384, 384, 4); if (lk && lk.smiley) add('FAIL', cls + '_idle_down', 'no smiley mascot face (audit "face" row)', lk.smiley, 'none');
    if (lk && lk.rimDark < 0.5) add('WARN', cls + '_idle_down', 'dark colour-matched outline share', lk.rimDark.toFixed(2), '>= 0.5');
  }
}

// ---- palette ----
const nCols = packColors.size, limit = kind === 'boss' ? 64 : 48;
if (nCols > limit) add('FAIL', 'pack', 'palette size (distinct RGB over the whole pack)', nCols, '<= ' + limit + (kind === 'hero' ? ' (b00 shared 48-colour ramp)' : ''));
let palMsg = '';
const portrait = opt('--portrait') || (kind === 'hero' ? path.resolve(packDir, '..', 'b20-class-portraits-and-ability-icons', 'portraits', 'portrait_' + cls + '.png') : null);
if (portrait && fs.existsSync(portrait)) {
  const pp = decodePng(fs.readFileSync(portrait)), pc = new Map();
  for (let i = 0; i < pp.w * pp.h; i++) { const q = i * 4; if (pp.rgba[q + 3] > 0) { const k = (pp.rgba[q] << 16) | (pp.rgba[q + 1] << 8) | pp.rgba[q + 2]; pc.set(k, (pc.get(k) || 0) + 1); } }
  const sorted = [...pc.entries()].sort((a, b) => b[1] - a[1]); const tot = sorted.reduce((a, e) => a + e[1], 0);
  const top = []; let acc = 0; for (const [k, n] of sorted) { top.push(k); acc += n; if (acc / tot > 0.85) break; }
  const mine = [...packColors.keys()];
  const covered = top.filter((k) => mine.some((m) => palDist(k, m) <= 40)).length;
  palMsg = covered + '/' + top.length + ' dominant portrait colours (85% of the portrait) have a pack colour within 40/255';
  if (covered / top.length < 0.5) add('FAIL', path.basename(portrait), 'palette matches the class portrait (menu and map agree)', palMsg, '>= 50% of dominant portrait colours matched; portrait colours: ' + top.slice(0, 10).map(hex).join(' '));
  else if (covered / top.length < 0.75) add('WARN', path.basename(portrait), 'palette matches the class portrait', palMsg, '>= 75%');
}
// ---- vs the shipped pack's validation report ----
const vr = path.join(packDir, 'validation-report.json');
if (!fs.existsSync(vr)) add('FAIL', 'validation-report.json', 'measured heights/palette report present', 'missing', 'file with standing_heights per view');
else { try { const v = JSON.parse(fs.readFileSync(vr, 'utf8')); if (/WIP|partial|design/i.test(String(v.status))) add('WARN', 'validation-report.json', 'status', v.status, 'a non-WIP status (e.g. "provisional") when complete'); } catch (e) { add('FAIL', 'validation-report.json', 'valid JSON', e.message, 'JSON'); } }
((manifest && manifest.assets) || []).forEach((a) => { if (a.class === cls && (!byId[a.id] || !strips().some((s) => s.id === a.id))) add('WARN', a.id, 'manifest entry that is not a required strip', 'extra', 'none'); });

// ---- measurements (--measure): per strip, per frame bbox w x h and lowest opaque row ----
if (args.includes('--measure')) Object.keys(info).forEach((id) => console.log('measure ' + id + ' ' + info[id].fr.map((x, i) => i + ':' + x.bw + 'x' + x.bh + '@' + x.y1).join(' ')));
// ---- report ----
const fails = rows.filter((r) => r.sev === 'FAIL'), warns = rows.filter((r) => r.sev === 'WARN');
const have = Object.keys(info).length, need = strips().length;
const head = 'pack-check ' + path.relative(process.cwd(), packDir) + ' [' + kind + ' ' + cls + '] strips decoded ' + have + '/' + need + ', colours ' + nCols + (palMsg ? ', ' + palMsg : '') + ': FAIL ' + fails.length + ', WARN ' + warns.length;
if (args.includes('--md')) {
  console.log('### ' + head + '\n\n| sev | file | rule | measured | required |\n|---|---|---|---|---|');
  rows.forEach((r) => console.log('| ' + [r.sev, r.file, r.rule, r.measured, r.required].map((x) => String(x).replace(/\|/g, '/')).join(' | ') + ' |'));
} else { console.log(head); rows.forEach((r) => console.log(r.sev.padEnd(5) + ' ' + r.file + ' [' + r.rule + '] measured ' + r.measured + ' | required ' + r.required)); }
const j = args.indexOf('--json'); if (j >= 0) fs.writeFileSync(args[j + 1], JSON.stringify({ head, rows }, null, 1));
process.exit(fails.length ? 1 : 0);
