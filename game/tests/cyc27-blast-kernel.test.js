// Cycle 27 (owner: "Make it more explode splash damage"): the Blast perk kernel (MMSplash.blastSpec / blastFrac / groupGain), node only.
//  - the old numbers (r 24 + px, frac .30, inner .35 / edge .5, max 3) vs the new (r 30 + px, frac .45 + .35 v/(v+40) <= .8, inner .5 / edge .65, max 4 / 5 from 30 px);
//  - an adjacent enemy takes >= 60% more splash at every tier (v 4..12 px) and at forge levels 2..50 (v(n) = v1 n^0.85) it grows strictly;
//  - the primary target is never picked (never hit twice), max targets <= 6, hostile input is finite, groupGain is 1 without a splash;
//  - the enemy HP threat factor still ignores Blast (dpsFactor / threatDps untouched), so time-to-kill of a Blast build's GROUP strictly falls with every
//    forge level 1..50 and the bosses' single-target time is unchanged (the 45 s fastest-class window is in cyc26-fix3-power-scale).
// Run: node game/tests/cyc27-blast-kernel.test.js
const S = require('../shared/mm-splash.js'), K = require('../shared/mm-gear-stack.js');
let n = 0, bad = 0;
function check(name, ok, info) { n++; if (!ok) { bad++; console.log('FAIL ' + name + (info ? ' :: ' + String(info).slice(0, 400) : '')); } }
const OLD = (v) => ({ r: 24 + v, frac: 0.3, inner: 0.35, edge: 0.5, max: 3 });
check('API exists', ['blastSpec', 'blastFrac', 'groupGain'].every((k) => typeof S[k] === 'function') && S.BLAST && S.BLAST.R0 === 30);
if (bad) { console.log(`cyc27-blast-kernel: ${n - bad}/${n}`); process.exit(1); }
const near = (v, d) => S.dmg(10, d, S.blastSpec(v)), near0 = (v, d) => S.dmg(10, d, OLD(v));
const bad1 = [];
[4, 6, 8, 9, 12].forEach((v) => [0, 10, 20, 30].forEach((d) => { if (d > 24 + v) return; const a = near(v, d), b = near0(v, d); if (!(a >= b * 1.6)) bad1.push(`v${v} d${d}: ${a.toFixed(2)} vs ${b.toFixed(2)}`); }));
check('adjacent splash damage is >= +60% over the old Blast at every tier px (4..12) and distance inside the old radius', bad1.length === 0, bad1.join(' | '));
check('numbers: v 8 at the impact: 10 x .508 = 5.08 (was 3.00, +69%); at 20 px about double the old', Math.abs(near(8, 0) - 5.08) < 0.01 && Math.abs(near0(8, 0) - 3) < 1e-9 && near(8, 20) > near0(8, 20) * 1.9, [near(8, 0), near(8, 20), near0(8, 20)].join(' '));
const v1 = 8; let prev = -1, ok = true, prevR = -1, rOk = true; const fr = [];
for (let L = 1; L <= 50; L++) { const v = v1 * Math.pow(L, 0.85), sp = S.blastSpec(v); if (!(sp.frac > prev)) ok = false; prev = sp.frac; if (!(sp.r >= prevR)) rOk = false; prevR = sp.r; fr.push(sp.frac); }
check('forge levels 1..50: the splash share rises strictly (never pointless), stays under the 0.8 kernel cap; radius never falls and caps at 80', ok && rOk && fr[49] < 0.8 && fr[0] > 0.5 && S.blastSpec(1e6).r === 80 && S.blastSpec(1e6).frac <= 0.8, fr[0] + ' ' + fr[49]);
check('targets: 4 below 30 px, 5 from 30 px, never above the kernel cap 6; radius = 30 + px', S.blastSpec(8).max === 4 && S.blastSpec(30).max === 5 && S.blastSpec(1e9).max <= S.MAX_TARGETS && S.blastSpec(8).r === 38);
check('hostile input: finite specs, no splash for v <= 0 / NaN / junk', [NaN, -3, 0, null, undefined, 'x', {}].every((v) => { const s = S.blastSpec(v); return s.r === 0 && s.frac === 0 && s.max === 0; }) && Number.isFinite(S.blastSpec(Infinity).r) && S.groupGain(null) === 1 && S.groupGain({ r: 0, frac: 0.5, max: 3 }) === 1 && S.groupGain({ r: NaN }) === 1);
// the primary target (skip) is never picked, so one bolt never hits the same enemy twice
const xs = new Float32Array([100, 105, 110, 90, 400]), ys = new Float32Array(5).fill(100), rs = new Float32Array(5).fill(8), out = new Int16Array(6), ok2 = new Uint8Array(5).fill(1);
const cnt = S.pick(xs, ys, rs, 5, 100, 100, S.blastSpec(8), 0, out, ok2), picked = Array.from(out.slice(0, cnt));
check('pick: the primary (index 0) never appears, no index twice, the far one (400 px) is out', picked.indexOf(0) < 0 && new Set(picked).size === picked.length && picked.indexOf(4) < 0 && cnt === 3, JSON.stringify(picked));
const g8 = S.groupGain(S.blastSpec(8)), g50 = S.groupGain(S.blastSpec(8 * Math.pow(50, 0.85)));
check('groupGain (one neighbour at the area-average falloff): v 8 about 1.46, Lv 50 about 1.7; the old proxy gave 1.025; rising with level', Math.abs(g8 - 1.4635) < 0.02 && g50 > 1.65 && g50 < 1.75 && g8 > 1.025 * 1.4, g8 + ' ' + g50);
// threat: Blast stays out of the enemy HP factor (dpsFactor ignores it), so a Blast build's group time-to-kill falls with each level
check('dpsFactor / threat ignore Blast (enemy HP does not grow with Blast levels)', K.dpsFactor({ blast: 400 }) === 1 && K.dpsFactor({ keen: 0.3, blast: 400 }) === K.dpsFactor({ keen: 0.3 }));
let pg = Infinity, tk = true; for (let L = 1; L <= 50; L++) { const t = K.hpScale(1) / S.groupGain(S.blastSpec(8 * Math.pow(L, 0.85))); if (!(t < pg)) tk = false; pg = t; }
check('group time-to-kill (HP scale 1 / group gain) strictly falls at every Blast level 1..50', tk);
console.log(`cyc27-blast-kernel: ${n - bad}/${n}`);
if (bad) process.exit(1);
