// Cycle 25 L (late-game difficulty for uncapped DPS): the enemy HP scale curve, MMGearStack.threat / threatRatio / hpScale / scaleOn. Node only.
//  A. hpScale: identity for r <= 1 and hostile input, strictly monotonic, bounded slope (<= THREAT_B), finite and bounded at THREAT_RMAX, smooth.
//  B. "investing never hurts": time-to-kill ~ hpScale(r) / r falls strictly as r rises (B < 1), at every r from 1 to THREAT_RMAX.
//  C. threat(): exactly 1 for any source list without a forge-level `lv` source (uninvested = today's numbers), > 1 with levels, rising with the level,
//     order independent, inputs never mutated, numeric safety (huge / NaN / Infinity values), the ?scale=0 parser.
//  D. The sim (tools/power-scale-sim.js, game crit model): zone 3 boss solo for the fastest class at Lv 50 back in 45-60 s, class median <= 60 s, every
//     class's time-to-kill non-increasing with the level (0 / 1 / 5 / 10 / 25 / 50), Lv 0 and Lv 1 exactly unchanged.
//  E. realm.js wiring: RM_SCALE_ON needs stacking on and not ?scale=0; the guest input field `ps` is additive and clamped; the dungeon boss / world sites
//     call the scale; rewards (shards / XP) never read e.maxHp.
// Run: node game/tests/cyc25-power-scale.test.js
const fs = require('fs'), path = require('path');
const K = require('../shared/mm-gear-stack.js');
const F = require('../shared/mm-gear-forge.js');
const LV = require('../design/beta/tools/power-level-sim.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }

const api = ['threat', 'threatRatio', 'hpScale', 'scaleOn'].every((k) => typeof K[k] === 'function') && typeof K.THREAT_B === 'number' && typeof K.THREAT_RMAX === 'number';
check('module: MMGearStack.threat / threatRatio / hpScale / scaleOn, THREAT_B, THREAT_RMAX exist', api);
if (!api) { console.log(`cyc25-power-scale: ${n - bad}/${n}`); process.exit(1); }

// ---------- A. curve ----------
check('hpScale: identity (exactly 1) for r <= 1 and for hostile input', [1, 0.5, 0, -3, NaN, Infinity, -Infinity, undefined, null, '2', {}, []].every((r) => K.hpScale(r) === 1));
const R = []; for (let r = 1; r <= K.THREAT_RMAX; r *= 1.01) R.push(r); R.push(K.THREAT_RMAX);
check('hpScale: strictly monotonic from 1 to THREAT_RMAX', R.every((r, i) => i === 0 || K.hpScale(r) > K.hpScale(R[i - 1]) || r === R[i - 1]));
check('hpScale: bounded slope <= THREAT_B (< 1) everywhere', K.THREAT_B > 0 && K.THREAT_B < 1 && R.every((r) => (K.hpScale(r + 1e-6) - K.hpScale(r)) / 1e-6 <= K.THREAT_B + 1e-6));
check('hpScale: continuous at 1 (no jump) and smooth', Math.abs(K.hpScale(1 + 1e-9) - 1) < 1e-8 && Math.abs(K.hpScale(1.0001) - 1 - K.THREAT_B * 0.0001) < 1e-7);
check('hpScale: bounded at THREAT_RMAX, finite for any huge input', Number.isFinite(K.hpScale(1e300)) && K.hpScale(1e300) === K.hpScale(K.THREAT_RMAX) && K.hpScale(K.THREAT_RMAX) < 400, K.hpScale(1e300));
check('threatRatio: 1 for full <= ref and hostile input, clamped to THREAT_RMAX', K.threatRatio(1, 1) === 1 && K.threatRatio(0.5, 1) === 1 && K.threatRatio(NaN, 1) === 1 && K.threatRatio(2, 0) === 1 && K.threatRatio(Infinity, 1) === 1 && K.threatRatio(2, 1) === 2 && K.threatRatio(1e300, 1) === K.THREAT_RMAX);

// ---------- B. investment always pays ----------
check('time-to-kill hpScale(r) / r strictly falls as the power ratio r rises (every level still kills faster)', R.every((r, i) => i === 0 || K.hpScale(r) / r < K.hpScale(R[i - 1]) / R[i - 1]));

// ---------- C. threat() on real sources ----------
const WPN = (a) => ({ n: 1, id: 'sparkwand', r: 3, t: 12, a, sig: 'venom' });
const kn = { knee: K.knee([12]) };
function perked(L, ids) { let w = WPN(5); (ids || ['swift', 'keen', 'venom']).forEach((id) => { w = F.addPerk(w, id) || w; }); return LV.levelled(w, L); }
const uninv = LV.sourcesOf('rogue', WPN(5));
check('threat: exactly 1 for an uninvested build (no forge perks)', K.threat(uninv, kn) === 1);
const lv1 = LV.sourcesOf('rogue', perked(1));
check('threat: exactly 1 for forge perks at level 1 (no `lv` source)', lv1.every((s) => !Object.prototype.hasOwnProperty.call(s, 'lv')) && K.threat(lv1, kn) === 1);
check('threat: 1 for hostile lists', [null, undefined, 3, 'x', {}, [null, 4, 'y']].every((s) => K.threat(s, kn) === 1));
const levels = [2, 5, 10, 25, 50], th = levels.map((L) => K.threat(LV.sourcesOf('rogue', perked(L)), kn));
check('threat: > 1 with levels and strictly rising with the level (2 / 5 / 10 / 25 / 50)', th.every((t, i) => t > 1 && (i === 0 || t > th[i - 1])), th.map((t) => t.toFixed(3)).join(' '));
const s50 = LV.sourcesOf('rogue', perked(50)), snap = JSON.stringify(s50);
const t50 = K.threat(s50, kn), rev = K.threat(s50.slice().reverse(), kn), rot = K.threat(s50.slice(1).concat(s50.slice(0, 1)), kn);
check('threat: order independent (reversed / rotated source list)', t50 === rev && t50 === rot, [t50, rev, rot].join(' '));
check('threat: inputs never mutated', JSON.stringify(s50) === snap);
check('threat: = stack(full).power.eff / stack(without lv).power.eff (uncapped)', Math.abs(t50 - K.stack(s50, Object.assign({ uncapped: true }, kn)).power.eff / K.stack(s50.filter((s) => !s.lv), Object.assign({ uncapped: true }, kn)).power.eff) < 1e-12);
const huge = K.threat([{ keen: 0.1 }, { lv: { swift: 1e300, venom: NaN, blast: Infinity } }], kn);
check('threat: numeric safety (1e300 / NaN / Infinity in a lv source) -> finite, <= THREAT_RMAX, hpScale finite', Number.isFinite(huge) && huge >= 1 && huge <= K.THREAT_RMAX && Number.isFinite(K.hpScale(huge)), huge);
check('scaleOn: false only for ?scale=0 (any duplicate 0 wins), true otherwise', K.scaleOn('?scale=0') === false && K.scaleOn('?a=1&scale=1&scale=0') === false && K.scaleOn('?scale=1') === true && K.scaleOn('') === true && K.scaleOn(null) === true && K.scaleOn('?stack=0') === true);

// ---------- D. the sim ----------
const SIM = require('../design/beta/tools/power-scale-sim.js');
SIM.setGame(true);
const LVLS = [0, 1, 5, 10, 25, 50], rows = SIM.run(30, LVLS);
const at = (cls, L) => rows.find((r) => r.cls === cls && r.L === L);
const classes = Object.keys(SIM.BOSS);
check('sim: Lv 0 and Lv 1 boss / mob numbers exactly unchanged (scale 1)', classes.every((c) => [0, 1].every((L) => at(c, L).scale === 1 && at(c, L).bossAfter === at(c, L).bossBefore && at(c, L).kpmAfter === at(c, L).kpmBefore)));
const fast50 = Math.min(...classes.map((c) => at(c, 50).bossAfter)), before50 = Math.min(...classes.map((c) => at(c, 50).bossBefore));
check('sim: Lv 50 zone 3 boss solo, fastest class, back in 45-60 s (was well under)', fast50 >= 45 && fast50 <= 60 && before50 < 30, `${before50.toFixed(1)} -> ${fast50.toFixed(1)}`);
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
check('sim: Lv 50 class median boss solo <= 60 s (investment still pays vs Lv 0 78 s)', med(classes.map((c) => at(c, 50).bossAfter)) <= 60 && med(classes.map((c) => at(c, 50).bossAfter)) < med(classes.map((c) => at(c, 0).bossAfter)));
check('sim: every class kills the boss no slower at each higher level (0 / 1 / 5 / 10 / 25 / 50)', classes.every((c) => LVLS.every((L, i) => i === 0 || at(c, L).bossAfter <= at(c, LVLS[i - 1]).bossAfter + 1e-9)),
  classes.map((c) => c + ':' + LVLS.map((L) => at(c, L).bossAfter.toFixed(1)).join('/')).join(' '));

// ---------- E. realm.js wiring (source checks) ----------
const root = path.join(__dirname, '..');
const realm = fs.readFileSync(path.join(root, 'realm.js'), 'utf8'), team = fs.readFileSync(path.join(root, 'realm-team.js'), 'utf8');
const world = fs.readFileSync(path.join(root, 'games/mad-maze/realm-world.js'), 'utf8'), dun = fs.readFileSync(path.join(root, 'games/mad-maze/dungeon.js'), 'utf8');
check('realm: RM_SCALE_ON = stacking on and not ?scale=0', /const RM_SCALE_ON = RM_STACK_ON && !rmFlagOff\('scale'\)/.test(realm));
check('realm: a guest and a duel never scale (host decides)', /if \(t && \(t\.isPvp \|\| this\.role !== 'host'\)\) return 1;/.test(realm));
check('team: guest input `ps` is optional and clamped 1..1e4 (an old guest = 1), sent only with levels', /ps: rtNum\(m\.ps, 1, 1e4, 1\)/.test(team) && /if \(a\._threatR > 1\) msg\.ps =/.test(team));
check('team: the snapshot protocol is unchanged (enemy entries still 8 fields)', /snap\.en\.push\(\[i, RT_TYPES\.indexOf\(e\.type\), Math\.round\(e\.x\), Math\.round\(e\.y\), r1\(e\.hp\), Math\.ceil\(e\.maxHp\), e\.phase \|\| 0, e\.invuln > 0 \? 1 : 0\]\)/.test(team));
check('world: zone mobs, bosses, event boss + swarm, rush boss call threatHp (5 sites)', (world.match(/arena\.threatHp\(e\)/g) || []).length === 5);
check('dungeon: mobs call threatHp and the boss state HP is x enemyHpScale()', /arena\.threatHp\(e\)/.test(dun) && /arena\.enemyHpScale \? arena\.enemyHpScale\(\) : 1/.test(dun));
const killBlock = realm.slice(realm.indexOf('const gain = Math.max(1, Math.round(def.shards'), realm.indexOf('const gain = Math.max(1, Math.round(def.shards') + 1600);
check('rewards: the kill shards / XP lines read the enemy type and multipliers, never maxHp / _hp0 / _hsc', killBlock.length > 1000 && !/maxHp|_hp0|_hsc/.test(killBlock));

console.log(`cyc25-power-scale: ${n - bad}/${n}`);
process.exit(bad ? 1 : 0);
