// Cycle 25 G (node, no browser, no network): the MMUiIcons registry (game/shared/mm-ui-icons.js) and the item-art resolution audit.
//  - one 16x16 perk icon for every MMGearAffix id (+ regen), every pixel fully opaque or transparent, only palette colours, ring colour per tier;
//  - level tiers: none/1 plain, 2-9 bronze, 10-24 silver, 25-49 gold, 50 (and above) prismatic; hostile input is safe;
//  - the Epic frame / sparkle are hard alpha; the 3 fallback weapon families (tome, fist, star) are exactly the MMWeaponItems families that have no art;
//  - AUDIT: every Realm item (7 base items, 24 armour ids incl. the 6 boss relics, 30 styled weapons) resolves to shipped item art (manifest entry + PNG on
//    disk) or to a code icon from MMUiIcons; none falls back to a bare emoji.
const fs = require('fs'), path = require('path');
const { check, done } = require('./helpers');
const U = require('../shared/mm-ui-icons.js');
const Affix = require('../shared/mm-gear-affix.js');
const Gear = require('../shared/mm-gear.js');
const WI = require('../shared/mm-weapon-items.js');
const Icons = require('../shared/mm-item-icons.js');

const ids = U.PERK_IDS;
check('registry: one perk icon per MMGearAffix id plus regen', Affix.IDS.every((i) => ids.includes(i)) && ids.length === Affix.IDS.length + 1 && ids.includes('regen'), ids.join());
check('registry: every glyph is 10 rows of 10 chars from the palette', ids.every((i) => { const g = U.GLYPH[i]; return g.length === 10 && g.every((r) => r.length === 10 && [...r].every((c) => c === '.' || U.PAL[c])); }));
check('registry: unknown ids give null / empty markup', U.perkPixels('nope', 5) === null && U.perkPixels('__proto__', 5) === null && U.perkPixels(7, 5) === null && U.perkImg('nope', 1) === '' && U.itemPixels('toString') === null);

const palSet = new Set(Object.values(U.PAL).map((c) => c.join(',')));
U.TIERS.forEach((t) => { palSet.add(t[1].join(',')); (t[2] || []).forEach((c) => palSet.add(c.join(','))); });
const ringAt = (px) => { const i = (0 * 16 + 7) * 4; return [px.data[i], px.data[i + 1], px.data[i + 2], px.data[i + 3]]; }; // the ring pixel at the top centre
let bad = [];
[0, 1, 2, 9, 10, 24, 25, 49, 50, 99].forEach((l) => ids.forEach((id) => {
  const px = U.perkPixels(id, l); const a = new Set(); const cols = new Set();
  if (!px || px.w !== 16 || px.h !== 16 || px.data.length !== 16 * 16 * 4) { bad.push(id + l + ' size'); return; }
  for (let i = 0; i < px.data.length; i += 4) { a.add(px.data[i + 3]); if (px.data[i + 3]) cols.add(px.data[i] + ',' + px.data[i + 1] + ',' + px.data[i + 2]); }
  if (![...a].every((v) => v === 0 || v === 255)) bad.push(id + l + ' alpha');
  if (![...cols].every((c) => palSet.has(c))) bad.push(id + l + ' palette');
  if (px.data[3] !== 0 || px.data[(15 * 16 + 15) * 4 + 3] !== 0) bad.push(id + l + ' corners'); // the corners stay transparent (round badge)
  let opaque = 0; for (let i = 3; i < px.data.length; i += 4) if (px.data[i]) opaque++;
  if (opaque < 120 || opaque > 200) bad.push(id + l + ' fill ' + opaque);
}));
check('pixels: 13 icons x 10 levels are 16x16, hard alpha (0 / 255), palette-only, round, 120..200 opaque px', bad.length === 0, bad.slice(0, 5).join(' | '));

const tierOf = (l) => U.tierInfo(l).name;
check('tiers: none/1 plain, 2-9 bronze, 10-24 silver, 25-49 gold, 50+ prism',
  tierOf(undefined) === 'plain' && tierOf(1) === 'plain' && tierOf(2) === 'bronze' && tierOf(9) === 'bronze' && tierOf(10) === 'silver' && tierOf(24) === 'silver' && tierOf(25) === 'gold' && tierOf(49) === 'gold' && tierOf(50) === 'prism' && tierOf(99) === 'prism');
check('tiers: hostile levels are safe (NaN, strings, negatives, Infinity)', ['x', NaN, -5, null, {}, [], 1e9].every((l) => ['plain', 'prism'].includes(tierOf(l))) && tierOf(Infinity) === 'plain' && tierOf(-5) === 'plain');
const rings = [0, 2, 10, 25].map((l) => ringAt(U.perkPixels('keen', l)).join());
check('tiers: the ring colour differs per tier (slate, bronze, silver, gold) and Lv 50 adds cyan / pink beads', new Set(rings).size === 4 && ringAt(U.perkPixels('keen', 25)).join() === '242,204,96,255');
const pr = U.perkPixels('keen', 50); const prCols = new Set(); for (let i = 0; i < pr.data.length; i += 4) if (pr.data[i + 3]) prCols.add(pr.data[i] + ',' + pr.data[i + 1] + ',' + pr.data[i + 2]);
check('tiers: Lv 50 shows the prismatic accents', prCols.has('121,192,255') && prCols.has('255,143,190'));
check('perkImg / perkUrl are null without a canvas (node)', U.perkUrl('keen', 3) === null && U.perkImg('keen', 3) === '');

const ep = U.epicPixels(32), gl = U.glintPixels();
const hard = (p) => { for (let i = 3; i < p.data.length; i += 4) if (p.data[i] !== 0 && p.data[i] !== 255) return false; return true; };
check('epic: the 32 px frame and the 7 px sparkle are hard alpha, violet / white only', hard(ep) && hard(gl) && ep.w === 32 && gl.w === 7);
let corner = 0; for (let i = 3; i < ep.data.length; i += 4) if (ep.data[i]) corner++;
check('epic: the frame is only corner brackets (not a filled square, 24..64 px)', corner >= 24 && corner <= 64, String(corner));

// fallback weapon art == the families with no shipped art
const noArt = [...new Set(WI.ITEMS.filter((it) => !it.art && !Icons.ITEM_ICON_MAP[it.id]).map((it) => it.family))].sort();
check('fallback: the code art covers exactly the weapon families without shipped art (tome, fist, star)', JSON.stringify(noArt) === JSON.stringify(U.ITEM_FAMILIES.slice().sort()), noArt.join() + ' vs ' + U.ITEM_FAMILIES.join());
check('fallback: 32x32 hard alpha, 2x2 blocks', U.ITEM_FAMILIES.every((f) => { const p = U.itemPixels(f); if (!p || p.w !== 32 || !hard(p)) return false; for (let y = 0; y < 32; y += 2) for (let x = 0; x < 32; x += 2) { const a = (y * 32 + x) * 4, b = (y * 32 + x + 1) * 4, c = ((y + 1) * 32 + x) * 4; if (p.data[a + 3] !== p.data[b + 3] || p.data[a] !== p.data[c] || p.data[a + 3] !== p.data[c + 3]) return false; } return true; }));
check('fallback: itemFamily only for art-less defs', U.itemFamily({ family: 'tome', art: null }) === 'tome' && U.itemFamily({ family: 'tome', art: 'x' }) === null && U.itemFamily({ family: 'bow', art: null }) === null && U.itemFamily(null) === null);

// AUDIT: every realm item resolves to shipped art or a code icon
const root = path.join(__dirname, '..', 'assets', 'arcane') + path.sep;
const idx = JSON.parse(fs.readFileSync(root + 'INDEX.json', 'utf8')); const by = Object.create(null);
idx.batches.forEach((b) => {
  const id = String(b.path).replace(/\/+$/, '').split('/').pop();
  if (!(/(items|weapons|armor|headgear|clothing|accessories|consumables)/.test(id) || id === 'b29-gear-tiers')) return;
  const m = JSON.parse(fs.readFileSync(root + id + '/manifest.json', 'utf8'));
  (m.assets || []).forEach((a) => { if (a.category === 'item' || (id === 'b29-gear-tiers' && a.category === 'items')) by[a.id] = root + id + '/' + a.path; });
});
const ships = (art) => !!art && !!by[art] && fs.existsSync(by[art]);
const miss = [];
['sparkwand', 'quickwand', 'heartcharm', 'swiftcharm', 'luckring', 'scholarring', 'wardring'].forEach((id) => { if (!ships(Icons.ITEM_ICON_MAP[id] || id)) miss.push(id); });
Object.keys(Gear.ARMOR_ART).forEach((id) => { if (!ships(Gear.ARMOR_ART[id])) miss.push(id); });
WI.ITEMS.forEach((it) => { if (!(ships(it.art) || ships(Icons.ITEM_ICON_MAP[it.id]) || U.itemFamily(it))) miss.push(it.id); });
check('AUDIT: 7 base items, 24 armour ids and 30 styled weapons all resolve to shipped art or MMUiIcons code art (0 emoji fallbacks)', miss.length === 0 && Object.keys(Gear.ARMOR_ART).length === 24 && WI.ITEMS.length === 30, miss.join());
const codeArt = WI.ITEMS.filter((it) => !ships(it.art) && !ships(Icons.ITEM_ICON_MAP[it.id])).map((it) => it.id);
check('AUDIT: exactly the 7 tome / fist / star weapons rely on code art', codeArt.length === 7 && codeArt.every((i) => /^wpn_(tome|fist|star)_/.test(i)), codeArt.join());
done();
