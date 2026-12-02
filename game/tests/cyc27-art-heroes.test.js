// Cycle 27 fix D (B3-03): readiness guard for the four classes with no Realm hero art (punk, graveTender, trickster, shadowPaw).
// Node-only. A class may be in MMArt.CLASS_MAP only when its r49 pack holds all 21 strips (7 actions x down/up/right) and is listed in
// INDEX.json; an incomplete pack must NOT be wired and must NOT be aliased to another class's art. When Codex completes a pack this test
// turns into a wiring requirement (the CLASS_MAP entry becomes mandatory), so the class can never silently stay on the orb.
const fs = require('fs');
const path = require('path');
const MMArt = require('../shared/mm-art.js');
const ARC = path.join(__dirname, '..', 'assets', 'arcane');
let failed = 0;
function check(name, cond, extra = '') { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' ' + extra)); if (!cond) failed++; }

const CLASSES = { punk: 'punk', graveTender: 'gravetender', trickster: 'trickster', shadowPaw: 'shadowpaw' };
const ACTIONS = ['idle', 'walk', 'attack', 'cast', 'roll', 'hit', 'death'], DIRS = ['down', 'up', 'right'];
// Cycle 28: a pack with 21 files is not automatically accepted (the three '-attack' WIP merges also hold 21 files). A class is listed in HELD only while
// game/design/CODEX-FEEDBACK-2026-12-01.md carries a dated cycle-28 hold for its pack (exact failures); a held class must stay unwired, un-aliased and out of
// INDEX.json (inert draft). To wire a class, fix the pack, then delete it from HELD here: the full 'complete -> wired + listed' requirement applies again.
const HELD = { punk: 1, graveTender: 1, trickster: 1, shadowPaw: 1 };
const FEEDBACK = fs.readFileSync(path.join(__dirname, '..', 'design', 'CODEX-FEEDBACK-2026-12-01.md'), 'utf8');
const index = JSON.parse(fs.readFileSync(path.join(ARC, 'INDEX.json'), 'utf8'));
const indexText = JSON.stringify(index);

for (const mm of Object.keys(CLASSES)) {
  const art = CLASSES[mm], pack = 'r49-hero-' + art, dir = path.join(ARC, pack, 'characters', art);
  const have = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const missing = [];
  for (const a of ACTIONS) for (const d of DIRS) if (!have.includes(art + '_' + a + '_' + d + '.png')) missing.push(art + '_' + a + '_' + d);
  const complete = missing.length === 0;
  const mapped = MMArt.artClassFor(mm);
  if (HELD[mm]) {
    check(mm + ': held back (cycle-28 hold documented for ' + pack + ') -> not wired, not aliased, not in INDEX.json', mapped === null && indexText.indexOf(pack) < 0, 'got ' + mapped);
    check(mm + ': the hold is written in CODEX-FEEDBACK-2026-12-01.md (section "Cycle 28 intake" names ' + pack + ')', /Cycle 28 intake/.test(FEEDBACK) && FEEDBACK.slice(FEEDBACK.indexOf('Cycle 28 intake')).indexOf(pack) >= 0);
  } else if (complete) {
    check(mm + ': pack complete -> CLASS_MAP maps it to its own art id', mapped === art, 'got ' + mapped);
    check(mm + ': pack complete -> listed in INDEX.json', indexText.indexOf(pack) >= 0);
  } else {
    check(mm + ': pack incomplete (' + missing.length + ' of 21 strips missing) -> not wired (no half-broken class)', mapped === null, 'got ' + mapped);
    check(mm + ': never silently aliased to another class art', mapped === null || mapped === art);
    check(mm + ': incomplete pack is not in INDEX.json', indexText.indexOf(pack) < 0);
  }
}
// The ten shipped classes are untouched.
check('existing ten classes still mapped', ['bruiser', 'ranger', 'frostcaller', 'herald', 'rogue', 'warlock', 'paladin', 'berserker', 'druid', 'necromancer'].every((c) => MMArt.artClassFor(c)));
console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
process.exit(failed ? 1 : 0);
