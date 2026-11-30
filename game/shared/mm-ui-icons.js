// MMUiIcons (cycle 25 G): original code-drawn pixel art for the gear UI. UMD, browser global MMUiIcons. No images, no DB, no clock, no Math.random.
//  1. Perk icons: 13 forged-perk glyphs (MMGearAffix ids + regen), 16x16, each inside a TIER RING that shows the perk level:
//     none/Lv 1 = slate, Lv 2-9 = bronze, Lv 10-24 = silver, Lv 25-49 = gold, Lv 50 = prismatic (gold with cyan / pink beads).
//  2. Epic: a violet corner frame + sparkle for Epic armour / charms / rings / wands (static in the backpack; the floor loot twinkle is skipped
//     under reduce-motion), baked into one data URL so CSS and canvas callers share it.
//  3. Item icon fallbacks: the 3 weapon families that have no shipped art (tome, fist, star) as 32x32 art (16x16 grid, each pixel a 2x2 block).
// Every pixel is fully opaque or fully transparent (hard alpha) and from the fixed PAL below. The Town may load this file (it is not mm-art).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.MMUiIcons = factory(root);
}(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  var PAL = {
    k: [13, 17, 23], w: [240, 246, 252], r: [229, 83, 75], R: [155, 44, 44], o: [240, 136, 62], O: [176, 90, 30],
    y: [242, 204, 96], Y: [176, 136, 0], g: [86, 211, 100], G: [35, 134, 54], c: [121, 192, 255], C: [59, 130, 196],
    p: [210, 168, 255], P: [137, 87, 229], s: [177, 186, 196], S: [110, 118, 129], b: [160, 118, 60], B: [105, 72, 36], m: [255, 143, 190], M: [200, 80, 130]
  };
  var PERK_IDS = ['keen', 'blast', 'venom', 'swift', 'reach', 'leech', 'pierce', 'vital', 'ward', 'fleet', 'resist', 'mend', 'regen'];
  // 10x10 glyphs, '.' = empty
  var GLYPH = {
    keen: ['....yy....', '....yy....', '...yyyy...', 'yyyywwyyyy', 'yyywwwwyyy', 'yyywwwwyyy', 'yyyywwyyyy', '...yyyy...', '....yy....', '....yy....'],
    blast: ['o...yy...o', '.o..yy..o.', '..oyyyyo..', '...yrry...', 'yyyrwwryyy', 'yyyrwwryyy', '...yrry...', '..oyyyyo..', '.o..yy..o.', 'o...yy...o'],
    venom: ['....gg....', '....gg....', '...gggg...', '..ggwggg..', '..gwgggg..', '.ggggggGg.', '.gggggGGg.', '..gggGGg..', '...GGGG...', '....GG....'],
    swift: ['.....yyy..', '....yyy...', '...yyy....', '..yyyyyy..', '..yyyyyy..', '....yyy...', '...yyy....', '...yy.....', '..yy......', '..y.......'],
    reach: ['..........', '....c.....', '....cc....', 'cccccccccc', 'cwwwwwwwcc', 'cccccccccc', '....cc....', '....c.....', '..........', '..........'],
    leech: ['....rr....', '....rr....', '...rrrr...', '..rrwrrr..', '..rwrrrr..', '.rrrrrrRr.', '.rrrrrRRr.', '..rrrRRr..', '...RRRR...', '....RR....'],
    pierce: ['.......ww.', '......wss.', '.....wss..', '....wss...', 'SS.wss....', 'sSssS.....', '.sss......', 'sBSs......', 'B.........', '..........'],
    vital: ['..mm..mm..', '.mmmmmmmm.', 'mmwmmmmmmM', 'mwmmmmmmmM', 'mmmmmmmmmM', '.mmmmmmmM.', '..mmmmmM..', '...mmmM...', '....mM....', '..........'],
    ward: ['ssssssssss', 'swwwSSSSSs', 'swwcccCCSs', 'swccccCCSs', 'sccccccCCs', '.sccccCCs.', '..scccCs..', '...sccs...', '....ss....', '..........'],
    fleet: ['......ww..', '.....wwww.', '....wwcw..', '...wwcc...', 'bbbb.c....', 'bbbbbb....', 'bbbbbbb...', 'BBBBBBBB..', 'BBBBBBBB..', '..........'],
    resist: ['...pppp...', '..pwppPp..', '.pwppppPp.', '.pppppPPp.', '.pppppPPp.', '.ppppPPPp.', '..pPPPPp..', '...pPPp...', '....pp....', '..........'],
    mend: ['...gggg...', '...gwwg...', '...gwwg...', 'gggggwwggg', 'gwwwwwwwwg', 'gwwwwwwwwG', 'gggggwwggG', '...gwwgG..', '...gwwgG..', '...GGGGG..'],
    regen: ['......ggg.', '.....gGgg.', '....gGgg..', '.g..gGg...', '.ggggGg...', '..gggG....', '...ggG....', '....bB....', '....bB....', '...bBBB...']
  };
  // Tier rings: [name, ring colour, accent colour]. Tier 0 = no level (a rolled perk / Lv 1), 1 = Lv 2-9, 2 = Lv 10-24, 3 = Lv 25-49, 4 = Lv 50.
  var TIERS = [['plain', [110, 118, 129], null], ['bronze', [205, 127, 50], null], ['silver', [201, 209, 217], null], ['gold', [242, 204, 96], null], ['prism', [242, 204, 96], [[121, 192, 255], [255, 143, 190]]]];
  function levelTier(l) {
    l = typeof l === 'number' && isFinite(l) ? Math.floor(l) : 0;
    return l >= 50 ? 4 : l >= 25 ? 3 : l >= 10 ? 2 : l >= 2 ? 1 : 0;
  }
  function tierInfo(l) { var t = levelTier(l), d = TIERS[t]; return { tier: t, name: d[0], ring: d[1].slice(), accent: d[2] }; }

  var SIZE = 16, MID = 7.5;
  // perkPixels(id, level) -> { w, h, data: Uint8ClampedArray RGBA } or null for an unknown id. 16x16: ring (r 6.5..7.6) around a dark disc around the glyph.
  function perkPixels(id, level) {
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(GLYPH, id)) return null;
    var tr = TIERS[levelTier(level)], data = new Uint8ClampedArray(SIZE * SIZE * 4), g = GLYPH[id], x, y;
    function put(px, py, c) { var i = (py * SIZE + px) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
    var bead = 0;
    for (y = 0; y < SIZE; y++) for (x = 0; x < SIZE; x++) {
      var dx = x - MID, dy = y - MID, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= 6.5 && d <= 7.7) {
        var c = tr[1];
        if (tr[2] && ((x + y) & 1) === 0) c = tr[2][(bead++ >> 1) & 1]; // prismatic: alternate beads
        put(x, y, c);
      } else if (d < 6.5) put(x, y, PAL.k);
    }
    for (y = 0; y < 10; y++) for (x = 0; x < 10; x++) { var ch = g[y].charAt(x); if (ch !== '.' && PAL[ch]) put(x + 3, y + 3, PAL[ch]); }
    return { w: SIZE, h: SIZE, data: data };
  }
  // Item fallback art: 16x16 grids drawn at 2x (32x32).
  var ITEM = {
    tome: ['................', '..kkkkkkkkkk....', '.kBBBBBBBBBBk...', '.kBppPPPPPPBk...', '.kBpwppPPPPBk...', '.kBppyPPPPPBk...', '.kBpppPPPPPBk...', '.kBppppPPPPBk...', '.kBBBBBBBBBBk...', '.kwwwwwwwwwwk...', '.kwsssssssswk...', '.kwwwwwwwwwwk...', '..kkkkkkkkkk....', '................', '................', '................'],
    fist: ['................', '....kkkkkkk.....', '...kssssssskk...', '..kswwssssssSk..', '..ksssssssssSk..', '..kssSsSsSssSk..', '..ksssssssssSk..', '..kSssssssSSSk..', '...kSssssSSSk...', '...kkSSSSSSkk...', '....kbbbbbbk....', '....kbBBBBbk....', '....kbbbbbbk....', '.....kkkkkk.....', '................', '................'],
    star: ['................', '.......kk.......', '......kyyk......', '......kyyk......', '.....kyywyk.....', 'kkkkkkyyyyykkkkk', 'kyyyyyywyyyyyyyk', '.kyyyyyyyyyyyyk.', '..kyyYyyyyYyyk..', '...kyyyyyyyyk...', '...kyyyyyyyyk...', '..kyyyykkyyyyk..', '..kyyykk.kyyyk..', '..kkkk....kkkk..', '................', '................']
  };
  var ITEM_FAMILIES = Object.keys(ITEM);
  function itemFamily(def) { return def && typeof def === 'object' && typeof def.family === 'string' && Object.prototype.hasOwnProperty.call(ITEM, def.family) && !def.art ? def.family : null; }
  function itemPixels(family) {
    if (typeof family !== 'string' || !Object.prototype.hasOwnProperty.call(ITEM, family)) return null;
    var g = ITEM[family], data = new Uint8ClampedArray(32 * 32 * 4), x, y, k;
    for (y = 0; y < 16; y++) for (x = 0; x < 16; x++) {
      var c = PAL[g[y].charAt(x)]; if (!c) continue;
      for (k = 0; k < 4; k++) { var i = ((y * 2 + (k >> 1)) * 32 + x * 2 + (k & 1)) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
    }
    return { w: 32, h: 32, data: data };
  }

  // ---- Epic ----
  var EPIC = [196, 154, 255], EPIC_HI = [240, 246, 252];
  // epicPixels(n) -> n x n frame: 1 px violet L-brackets (4 px arms) in each corner, white corner dots, plus a 3 px sparkle at the top-right. Hard alpha.
  function epicPixels(n) {
    n = Math.max(12, Math.floor(n) || 32);
    var data = new Uint8ClampedArray(n * n * 4);
    function put(x, y, c) { if (x < 0 || y < 0 || x >= n || y >= n) return; var i = (y * n + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
    var a = Math.max(4, Math.round(n / 6)), j;
    for (j = 0; j < a; j++) { put(j, 0, EPIC); put(0, j, EPIC); put(n - 1 - j, 0, EPIC); put(n - 1, j, EPIC); put(j, n - 1, EPIC); put(0, n - 1 - j, EPIC); put(n - 1 - j, n - 1, EPIC); put(n - 1, n - 1 - j, EPIC); }
    put(0, 0, EPIC_HI); put(n - 1, 0, EPIC_HI); put(0, n - 1, EPIC_HI); put(n - 1, n - 1, EPIC_HI);
    return { w: n, h: n, data: data };
  }
  // glintPixels() -> 7x7 four-point sparkle (white core, violet arms). Hard alpha.
  function glintPixels() {
    var rows = ['...p...', '...p...', '..pwp..', 'ppwwwpp', '..pwp..', '...p...', '...p...'], data = new Uint8ClampedArray(7 * 7 * 4), x, y;
    for (y = 0; y < 7; y++) for (x = 0; x < 7; x++) { var ch = rows[y].charAt(x); if (ch === '.') continue; var c = ch === 'w' ? EPIC_HI : EPIC, i = (y * 7 + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; }
    return { w: 7, h: 7, data: data };
  }

  // ---- browser helpers (canvas / data URLs, cached) ----
  var cache = Object.create(null);
  function canvasOf(px) {
    try {
      var d = root && root.document; if (!d || !px) return null;
      var cv = d.createElement('canvas'); cv.width = px.w; cv.height = px.h;
      var g = cv.getContext('2d'); if (!g) return null;
      g.putImageData(new root.ImageData(px.data, px.w, px.h), 0, 0);
      return cv;
    } catch (e) { return null; }
  }
  function urlOf(key, make) {
    if (key in cache) return cache[key];
    var cv = null, u = null;
    try { cv = canvasOf(make()); u = cv ? cv.toDataURL('image/png') : null; } catch (e) { u = null; }
    cache[key] = u; return u;
  }
  function perkUrl(id, level) { var t = levelTier(level); return typeof id === 'string' && Object.prototype.hasOwnProperty.call(GLYPH, id) ? urlOf('p:' + id + ':' + t, function () { return perkPixels(id, t === 0 ? 0 : [0, 2, 10, 25, 50][t]); }) : null; }
  function itemUrl(def) { var f = itemFamily(def); return f ? urlOf('i:' + f, function () { return itemPixels(f); }) : null; }
  function epicUrl(n) { n = Math.floor(n) || 32; return urlOf('e:' + n, function () { return epicPixels(n); }); }
  function glintUrl() { return urlOf('glint', glintPixels); }
  function perkText(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(GLYPH, id) ? id : ''; }
  // perkImg(id, level) -> '<img>' markup (16 px, decorative) or '' without a canvas / for an unknown id. ids are [a-z]+ checked against the registry.
  function perkImg(id, level) {
    var u = perkUrl(id, level); if (!u) return '';
    var ti = tierInfo(level);
    return '<img class="rm-perk-ico mm-ico" src="' + u + '" alt="" aria-hidden="true" width="16" height="16" data-perk="' + id + '" data-ring="' + ti.name + '" style="width:16px;height:16px;vertical-align:-3px;margin-right:2px;image-rendering:pixelated">';
  }

  // ---- floor / canvas Epic glint ----
  // bakeEpic(g, n): the static corner frame onto an n x n canvas context (the cached floor loot icon).
  function bakeEpic(g, n) { var cv = canvasOf(epicPixels(n)); if (cv && g) g.drawImage(cv, 0, 0); }
  var glintCv = null;
  // drawGlint(g, x, y, t, reduced): the sparkle at (x, y) (its centre). Animated: it blinks on a 1.6 s cycle (on 0.5 s); reduced = steady, no blinking.
  function drawGlint(g, x, y, t, reduced) {
    if (!g) return;
    if (!glintCv) glintCv = canvasOf(glintPixels()); if (!glintCv) return;
    if (!reduced) { var ph = ((t || 0) % 1.6 + 1.6) % 1.6; if (ph > 0.5) return; }
    g.drawImage(glintCv, Math.round(x - 3), Math.round(y - 3));
  }
  // CSS for the DOM side (the backpack rows / equipped slots / shop rows of an Epic item). Injected once. `reduce` sets html[data-mm-ui-calm].
  function css() {
    var e = epicUrl(32), gl = glintUrl(); if (!e || !gl) return '';
    return '.rm-epic img.realm-ico{background:url(' + e + ') center/100% 100% no-repeat,rgba(137,87,229,.22);box-shadow:0 0 0 1px #0d1117,0 0 0 2px #c49aff}'
      + '.rm-epic .nm::after,.rm-epic.realm-bp-slot::after{content:"";display:inline-block;width:7px;height:7px;margin-left:3px;vertical-align:top;background:url(' + gl + ') no-repeat;image-rendering:pixelated}'
      + '.rm-epic.realm-bp-slot{position:relative}.rm-epic.realm-bp-slot::after{position:absolute;top:3px;right:3px;margin:0}'
      + '@media (prefers-reduced-motion:no-preference){html:not([data-mm-ui-calm]) .rm-epic .nm::after,html:not([data-mm-ui-calm]) .rm-epic.realm-bp-slot::after{animation:rm-glint 1.6s steps(1,end) infinite}}'
      + '@keyframes rm-glint{0%{opacity:1}31%{opacity:0}100%{opacity:0}}';
  }
  function install(doc) {
    try {
      doc = doc || (root && root.document); if (!doc || !doc.head || doc.getElementById('mm-ui-icons-css')) return false;
      var c = css(); if (!c) return false;
      var s = doc.createElement('style'); s.id = 'mm-ui-icons-css'; s.textContent = c; doc.head.appendChild(s); return true;
    } catch (e) { return false; }
  }
  function setCalm(on, doc) { try { doc = doc || (root && root.document); if (!doc || !doc.documentElement) return; if (on) doc.documentElement.setAttribute('data-mm-ui-calm', '1'); else doc.documentElement.removeAttribute('data-mm-ui-calm'); } catch (e) { /* ignore */ } }

  return { PAL: PAL, PERK_IDS: PERK_IDS, GLYPH: GLYPH, TIERS: TIERS, ITEM_FAMILIES: ITEM_FAMILIES, levelTier: levelTier, tierInfo: tierInfo, perkPixels: perkPixels, itemPixels: itemPixels, itemFamily: itemFamily, epicPixels: epicPixels, glintPixels: glintPixels, perkUrl: perkUrl, itemUrl: itemUrl, epicUrl: epicUrl, glintUrl: glintUrl, perkImg: perkImg, perkText: perkText, bakeEpic: bakeEpic, drawGlint: drawGlint, css: css, install: install, setCalm: setCalm };
}));
