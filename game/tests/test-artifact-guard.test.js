// Test hygiene: a test run must not dirty tracked evidence files. game/tests/lib/artifact-guard.js (loaded by helpers.js) sends writes to
// game/design/ftue-metrics.json and game/design/beta/img/** to the OS temp dir unless WRITE_ARTIFACTS=1 / WRITE_METRICS=1. Pure Node.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { check, done } = require('./helpers');
const DESIGN = path.join(__dirname, '..', 'design');
const OUT = path.join(os.tmpdir(), 'pixeltown-test-artifacts');
// a child process loads helpers.js (which loads the guard) and writes the same file twice: sync (screenshots of old tests) and promises (Playwright)
const probe = (env, rel) => spawnSync('node', ['-e', `
  require(${JSON.stringify(path.join(__dirname, 'helpers.js'))});
  const fs = require('fs'), path = require('path');
  const f = path.join(${JSON.stringify(DESIGN)}, ${JSON.stringify(rel)});
  fs.writeFileSync(f, 'probe');
  fs.promises.writeFile(f, 'probe2').then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
`], { env: Object.assign({}, process.env, { WRITE_ARTIFACTS: '', WRITE_METRICS: '' }, env), encoding: 'utf8' });

const rel = 'beta/img/zz-artifact-guard-probe.jpg';
const real = path.join(DESIGN, rel); const tmp = path.join(OUT, rel);
try { fs.rmSync(tmp, { force: true }); } catch (e) { /* none */ }
let r = probe({}, rel);
check('a screenshot-style write under design/beta/img is redirected to the temp dir', r.status === 0 && fs.existsSync(tmp) && fs.readFileSync(tmp, 'utf8') === 'probe2', r.stderr);
check('... and the tracked tree gets nothing', !fs.existsSync(real));
const relM = 'ftue-metrics.json'; const realM = path.join(DESIGN, relM); const before = fs.readFileSync(realM, 'utf8');
r = probe({}, relM);
check('ftue-metrics.json writes are redirected too and the committed file is byte-identical', r.status === 0 && fs.readFileSync(realM, 'utf8') === before && fs.readFileSync(path.join(OUT, relM), 'utf8') === 'probe2', r.stderr);
r = probe({ WRITE_ARTIFACTS: '1' }, rel); // opt-in: writes for real (a probe image only; removed right away)
check('WRITE_ARTIFACTS=1 lets the write through to the real path', r.status === 0 && fs.existsSync(real), r.stderr);
try { fs.rmSync(real, { force: true }); } catch (e) { /* none */ }
check('the probe left no file behind in the tracked tree', !fs.existsSync(real));
done();
