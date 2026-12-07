// Keeps test runs from dirtying tracked files. Tests write evidence (ftue-metrics.json, design/beta/img/*.jpg screenshots) into game/design/;
// those committed copies are the record of the LAST deliberate refresh, not something every run should rewrite.
// Loaded by helpers.js. Unless WRITE_ARTIFACTS=1 (or WRITE_METRICS=1 for the json only) is set, every write the test process makes to
// game/design/ftue-metrics.json or game/design/beta/img/** is redirected to <os.tmpdir()>/pixeltown-test-artifacts/<same relative path>.
// Covers fs.writeFileSync / writeFile / promises.writeFile / createWriteStream (what Playwright's page.screenshot({path}) uses).
const fs = require('fs');
const os = require('os');
const path = require('path');
if (!global.__pixeltownArtifactGuard) {
  global.__pixeltownArtifactGuard = true;
  const DESIGN = path.resolve(__dirname, '..', '..', 'design');
  const OUT = path.join(os.tmpdir(), 'pixeltown-test-artifacts');
  const all = process.env.WRITE_ARTIFACTS === '1';
  const metrics = all || process.env.WRITE_METRICS === '1';
  const map = (p) => {
    if (typeof p !== 'string' && !(p instanceof URL)) return p;
    const abs = path.resolve(String(p instanceof URL ? p.pathname : p));
    const rel = path.relative(DESIGN, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel)) return p;
    const isMetrics = rel === 'ftue-metrics.json';
    const isImg = rel.split(path.sep).slice(0, 2).join('/') === 'beta/img';
    if (!(isMetrics ? !metrics : isImg && !all)) return p;
    const to = path.join(OUT, rel);
    try { fs.mkdirSync(path.dirname(to), { recursive: true }); } catch (e) { /* the write will report it */ }
    return to;
  };
  const wrap = (obj, name) => { const orig = obj[name]; if (typeof orig !== 'function') return; obj[name] = function (p, ...rest) { return orig.call(this, map(p), ...rest); }; };
  ['writeFileSync', 'writeFile', 'appendFileSync', 'appendFile', 'createWriteStream'].forEach((n) => wrap(fs, n));
  ['writeFile', 'appendFile'].forEach((n) => wrap(fs.promises, n));
}
