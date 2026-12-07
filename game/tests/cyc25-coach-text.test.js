// Cycle 25 D (coach): the gear tips and the Gear guide must never lie. Node only, no browser, no DB.
//  A. Every number in a tip / guide string is DERIVED from the real constants: MMGearForge.MAX_PERKS / MAX_LEVEL / LEVEL_COST_RATIO, MMGear.MAX_T, MMGearStack.UNCAPPED_HARD
//     (and the real cost ratio between two level-ups from levelCost), and the realm.js numbers (RM_COMBINE_COUNT, RM_RARITIES names, RM_EQ_KEYS, RM_RATE_CAP) which are
//     read out of realm.js itself and compared with MMGearCoach.DEFAULTS. Changing a constant changes the text (the opts / module values are swapped and the text follows).
//  B. Short: a tip is <= 90 characters (two lines on a 390 px card at 13 px), a guide row <= 190; every string is plain text (no markup); no number appears that is not derived.
//  C. State: clean / mark / due are pure, hostile-safe, order-stable; the order epic > combine > forge; a seen tip never returns; the save key `gc` survives rmCleanSave / rmMergeSave
//     (unknown ids dropped, union across tabs) and an old save without it is byte-identical.
// Run: node game/tests/cyc25-coach-text.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const Forge = require('../shared/mm-gear-forge.js'), Gear = require('../shared/mm-gear.js'), Stack = require('../shared/mm-gear-stack.js'), Affix = require('../shared/mm-gear-affix.js');
const Coach = require('../shared/mm-gear-coach.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const J = JSON.stringify;

// ---------- A. the numbers come from the real code ----------
const realmSrc = fs.readFileSync(path.join(__dirname, '../realm.js'), 'utf8');
const num = (re) => { const m = re.exec(realmSrc); return m ? Number(m[1]) : NaN; };
const RM = {
  combine: num(/const RM_COMBINE_COUNT = (\d+);/), rate: num(/const RM_RATE_CAP = (\d+)/),
  eq: (/const RM_EQ_KEYS = \[([^\]]*)\]/.exec(realmSrc) || [0, ''])[1].split(',').filter((x) => x.trim()).length,
  rar: (/const RM_RARITIES = \[([\s\S]*?)\n\];/.exec(realmSrc) || [0, ''])[1].split('\n').map((l) => (/name: '([^']+)'/.exec(l) || [])[1]).filter(Boolean)
};
check('realm.js: RM_COMBINE_COUNT is read', RM.combine > 0, RM.combine);
check('DEFAULTS.combineCount equals realm.js RM_COMBINE_COUNT', Coach.DEFAULTS.combineCount === RM.combine, Coach.DEFAULTS.combineCount + ' vs ' + RM.combine);
check('DEFAULTS.rateCap equals realm.js RM_RATE_CAP', Coach.DEFAULTS.rateCap === RM.rate, Coach.DEFAULTS.rateCap + ' vs ' + RM.rate);
check('DEFAULTS.slots equals the number of realm.js RM_EQ_KEYS', Coach.DEFAULTS.slots === RM.eq, Coach.DEFAULTS.slots + ' vs ' + RM.eq);
check('DEFAULTS.rarities equal the realm.js RM_RARITIES names', J(Coach.DEFAULTS.rarities) === J(RM.rar), J(Coach.DEFAULTS.rarities) + ' vs ' + J(RM.rar));
check('realm.js RM_GC_IDS equals MMGearCoach.IDS', (() => { const m = /const RM_GC_IDS = \[([^\]]*)\]/.exec(realmSrc); return !!m && J(m[1].split(',').map((x) => x.trim().replace(/'/g, ''))) === J(Coach.IDS); })());

const tip = (id) => Coach.tip(id);
const guide = {}; Coach.guide().forEach((r) => { guide[r.id] = r.text; });
check('tip combine names the real combine count', tip('combine') === 'Combine ' + RM.combine + ' of a kind: the best one survives and moves up a rarity.', tip('combine'));
check('tip forge names MMGearForge.MAX_PERKS (' + Forge.MAX_PERKS + ') and Level up', tip('forge') === 'Add up to ' + Forge.MAX_PERKS + ' perks, then Level up a perk to grow it.', tip('forge'));
check('tip epic names the top rarity', tip('epic').indexOf(RM.rar[RM.rar.length - 1] + ' gear') === 0, tip('epic'));
check('guide combine uses the count and the top rarity', guide.combine.indexOf('Combine ' + RM.combine + ' items') === 0 && guide.combine.indexOf('up to ' + RM.rar[RM.rar.length - 1]) > 0, guide.combine);
check('guide forge uses MMGearForge.MAX_PERKS', guide.forge.indexOf('up to ' + Forge.MAX_PERKS + ' perks') > 0, guide.forge);
check('guide levels uses MAX_LEVEL and the cost ratio', guide.levels.indexOf('Lv ' + Forge.MAX_LEVEL) > 0 && guide.levels.indexOf(Forge.LEVEL_COST_RATIO + 'x') > 0, guide.levels);
// cycle 27 fix A (F3): armour perks DO level (cycle 25); the guide must not say they do not, and must say they do
check('guide levels does not claim that armour perks do not level', !/do(es)? not level|never level/i.test(guide.levels), guide.levels);
check('guide levels says armour perks level too (weapon perks add damage, armour perks add defence)', /Armour perks level too/.test(guide.levels) && /defence/.test(guide.levels), guide.levels);
// the printed cost ratio is the real one: two consecutive level-up costs differ by LEVEL_COST_RATIO (a rounded integer cost, so within rounding)
{ const a = Forge.levelCost(12, 3, 5), b = Forge.levelCost(12, 3, 6); const r = b.dust / a.dust; check('real level-up cost ratio equals the printed ' + Forge.LEVEL_COST_RATIO, Math.abs(r - Forge.LEVEL_COST_RATIO) < 0.01, r); }
check('Lv ' + Forge.MAX_LEVEL + ' is the real top: levelMul clamps there and levelOf rejects above', Forge.levelOf({ l: Forge.MAX_LEVEL }) === Forge.MAX_LEVEL && Forge.levelOf({ l: Forge.MAX_LEVEL + 1 }) === 1 && Forge.levelMul(Forge.MAX_LEVEL + 5) === Forge.levelMul(Forge.MAX_LEVEL));
check('MAX_PERKS is the real number of perks an item can hold (perks() keeps no more)', (() => {
  const many = { id: 'sparkwand', r: 2, t: 9, a: 57, f: { id: 'reach', v: 0.05 }, fx: [{ id: 'leech', v: 0.02 }, { id: 'pierce', v: 1 }, { id: 'keen', v: 0.05 }, { id: 'vital', v: 0.01 }] };
  try { return Forge.perks(many).length <= Forge.MAX_PERKS; } catch (e) { return false; } })());
check('guide rarity uses MMGear.MAX_T and every rarity name', guide.rarity.indexOf('T' + Gear.MAX_T) > 0 && RM.rar.every((r) => guide.rarity.indexOf(r) > 0), guide.rarity);
check('guide slots uses the number of equip slots', guide.slots.indexOf('wear ' + RM.eq + ' pieces') > 0, guide.slots);
check('guide limits: crit / resist / pierce come from MMGearStack.UNCAPPED_HARD, fire rate from RM_RATE_CAP',
  guide.limits.indexOf('crit ' + Math.round(Stack.UNCAPPED_HARD.keen * 100) + '%') > 0 && guide.limits.indexOf('resist ' + Math.round(Stack.UNCAPPED_HARD.resist * 100) + '%') > 0
  && guide.limits.indexOf('pierce ' + Stack.UNCAPPED_HARD.pierce) > 0 && guide.limits.indexOf('above ' + RM.rate + ' shots/s') > 0, guide.limits);
// cycle 29 A20: the guide also teaches the cycle 25-28 features (strings only; the UI labels they name are pinned in cyc27-quick-salvage / cyc27-multi-salvage)
check('guide has the eight rows in order', J(Coach.guide().map((r) => r.id)) === J(['slots', 'rarity', 'combine', 'forge', 'levels', 'bag', 'dust', 'limits']), J(Coach.guide().map((r) => r.id)));
check('guide slots says each hero remembers its own gear (eqByHero)', /Each hero remembers its own gear/.test(guide.slots), guide.slots);
check('guide forge names Blast splash', /Blast makes shots splash/.test(guide.forge), guide.forge);
check('guide bag names quick salvage, multi-select salvage and that worn pieces are safe', /Salvage on a row/.test(guide.bag) && /Select several/.test(guide.bag) && /worn piece is never salvaged/.test(guide.bag), guide.bag);
check('guide dust names the dust sources (salvage, bosses, chests, dungeons, quests, Trial)', ['salvage', 'bosses', 'chests', 'dungeons', 'quests', 'Trial'].every((w) => guide.dust.indexOf(w) > 0), guide.dust);
check('guide limits says there is no damage cap (stacking uncapped: true)', /has no cap/.test(guide.limits) && Stack.stack([{ keen: 0.5 }, { keen: 0.5 }], { uncapped: true }).power.uncapped === true);
// change the constants -> the text follows (never a literal)
{ const o = { combineCount: 5, rarities: ['A', 'B', 'C'], slots: 6, rateCap: 33 };
  check('opts change the text: combine 5 / top rarity C / 6 slots / 33 shots', Coach.tip('combine', o).indexOf('Combine 5 of a kind') === 0 && Coach.tip('epic', o).indexOf('C gear') === 0 && Coach.guide(o).find((r) => r.id === 'slots').text.indexOf('wear 6') > 0 && Coach.guide(o).find((r) => r.id === 'limits').text.indexOf('above 33') > 0); }
check('hostile opts fall back to the defaults', Coach.tip('combine', { combineCount: -1 }) === tip('combine') && Coach.tip('combine', { combineCount: 'x' }) === tip('combine') && Coach.guide({ rarities: [1, 2] })[1].text === Coach.guide()[1].text && Coach.tip('combine', null) === tip('combine'));

// ---------- B. short, plain, no invented numbers ----------
Coach.IDS.forEach((id) => check('tip ' + id + ' is <= 70 characters (two lines on a 390 px card, four on a 195 px one)', tip(id).length > 0 && tip(id).length <= 70, tip(id).length + ' ' + tip(id)));
Coach.guide().forEach((r) => check('guide row ' + r.id + ' is short (<= 190 characters) and plain text', r.text.length <= 190 && !/[<>&]/.test(r.text) && r.head.length <= 20, r.text.length));
{ // every number printed in any string is one of the derived numbers
  const allowed = new Set([RM.combine, Forge.MAX_PERKS, Forge.MAX_LEVEL, Forge.LEVEL_COST_RATIO, Gear.MAX_T, RM.eq, 1, 12, Math.round(Stack.UNCAPPED_HARD.keen * 100), Math.round(Stack.UNCAPPED_HARD.resist * 100), Stack.UNCAPPED_HARD.pierce, RM.rate]);
  const texts = Coach.tips().map((t) => t.text).concat(Coach.guide().map((r) => r.text)); const stray = [];
  texts.forEach((t) => (t.match(/\d+(\.\d+)?/g) || []).forEach((m) => { if (!allowed.has(Number(m))) stray.push(m + ' in ' + t); }));
  check('no printed number is outside the derived set', stray.length === 0, stray.join(' | ')); }
check('frozen output', Object.isFrozen(Coach.guide()) && Object.isFrozen(Coach.tips()) && Object.isFrozen(Coach.tips()[0]));

// ---------- C. state ----------
check('clean: garbage -> []', J(Coach.clean(null)) === '[]' && J(Coach.clean('combine')) === '[]' && J(Coach.clean({ 0: 'combine' })) === '[]' && J(Coach.clean([1, null, 'nope', {}])) === '[]');
check('clean: known ids kept, unique, in teaching order', J(Coach.clean(['epic', 'combine', 'combine', 'x'])) === J(['combine', 'epic']));
check('mark: adds once, ignores unknown ids, never mutates', (() => { const a = ['combine']; const b = Coach.mark(a, 'forge'); return J(b) === J(['combine', 'forge']) && J(a) === '["combine"]' && J(Coach.mark(b, 'forge')) === J(b) && J(Coach.mark(b, 'nope')) === J(b); })());
check('seen', Coach.seen(['forge'], 'forge') && !Coach.seen(['forge'], 'epic') && !Coach.seen(undefined, 'forge'));
check('due: nothing yet -> ""', Coach.due({}, []) === '' && Coach.due(null, null) === '' && Coach.due({ trio: 1, epic: 'yes' }, []) === '');
check('due: a trio -> combine; the forge opened -> forge; an Epic -> epic', Coach.due({ trio: true }, []) === 'combine' && Coach.due({ forgeOpened: true }, []) === 'forge' && Coach.due({ epic: true }, []) === 'epic');
check('due: order epic > combine > forge', Coach.due({ epic: true, trio: true, forgeOpened: true }, []) === 'epic' && Coach.due({ trio: true, forgeOpened: true }, []) === 'combine');
check('due: a seen tip never returns, the next one does', Coach.due({ epic: true, trio: true }, ['epic']) === 'combine' && Coach.due({ epic: true, trio: true }, ['epic', 'combine']) === '');

// the save key `gc`: cleaned and merged by realm.js (loaded without the arena class, as cyc21-fx-keep does)
const store = new Map();
const fakeLS = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, key: () => null, length: 0 };
const sandbox = { MMGear: Gear, MMGearAffix: Affix, console, localStorage: fakeLS };
vm.createContext(sandbox);
let R = null;
try { vm.runInContext(realmSrc.slice(0, realmSrc.indexOf('\nclass RealmArena')) + '\n;globalThis.__R = { rmCleanSave, rmMergeSave };', sandbox); R = sandbox.__R; } catch (e) { check('realm.js loads for the save checks', false, e.message); }
if (R) {
  const base = () => ({ shards: 5, bestWave: 1, kills: 2, deaths: 0, kb: { spiral: 0, aimed: 0, ring: 0, drifter: 0, boss: 0 }, bossBestT: 0, level: 3, xp: 0, items: [], nextUid: 1, eq: {} });
  const old = R.rmCleanSave(base());
  check('old save: no gc key appears (byte-identical clean)', !('gc' in old) && J(R.rmCleanSave(old)) === J(old));
  check('gc is kept, cleaned and ordered', J(R.rmCleanSave(Object.assign(base(), { gc: ['epic', 'zzz', 'combine', 'combine', 7] })).gc) === J(['combine', 'epic']));
  check('gc garbage -> absent', !('gc' in R.rmCleanSave(Object.assign(base(), { gc: 'combine' }))) && !('gc' in R.rmCleanSave(Object.assign(base(), { gc: [] }))) && !('gc' in R.rmCleanSave(Object.assign(base(), { gc: { 0: 'combine' } }))));
  const a = R.rmCleanSave(Object.assign(base(), { gc: ['combine'] })), b = R.rmCleanSave(Object.assign(base(), { gc: ['forge'] }));
  check('merge: a tip seen in either tab stays seen (union)', J(R.rmMergeSave(a, b).gc) === J(['combine', 'forge']) && J(R.rmMergeSave(b, a).gc) === J(['combine', 'forge']));
  check('merge: no gc on either side -> no gc key', !('gc' in R.rmMergeSave(old, old)));
  check('merge: a tip THIS tab knew and cleared (Show the tips again) stays cleared; one it never knew stays', J((R.rmMergeSave(old, a, { gcKnown: ['combine'] }).gc || null)) === 'null' && J(R.rmMergeSave(old, a, { gcKnown: [] }).gc) === J(['combine']) && J(R.rmMergeSave(a, a, { gcKnown: ['combine'] }).gc) === J(['combine']));
  check('merge: gc survives a merge with a tab that knows nothing of it', J(R.rmMergeSave(a, old).gc) === J(['combine']) && J(R.rmMergeSave(old, a).gc) === J(['combine']));
}
console.log(`cyc25-coach-text: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
