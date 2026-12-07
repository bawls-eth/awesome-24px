// Live-DB safety AUDIT (static, node, no browser, cycle 29 A15). The Firebase RTDB is LIVE with real players (AGENTS.md): no script,
// tool or test may ever write, delete or chat there, and nothing but the Town join may even talk to it. live-safety.test.js scans the
// Town-URL patterns; this file closes the remaining holes with stricter, source-level rules:
//  1. EVERY non-live browser test blocks the DB for EVERY context it creates: each `X = await b.newContext(...)` / `X = await b.newPage(...)`
//     site is followed (within 8 lines) by blockDb / offlineStub / twoTabs, or the test blocks through a DB-host route + routeWebSocket.
//     (Old rule: only Town-URL tests. A sub-game page links back to the Town, and a new page can grow a Firebase call.)
//  2. every non-live test that really loads the Town (BASE un-rewritten, an explicit /game/index.html goto) and does not stub the Town page
//     away asserts the literal `.attempts() === 0` (or `.count() === 0`) on its block record.
//  3. tools (game/tools, game/design/beta/tools, tools/, the repo root): every script that launches a browser blocks the DB (blockDb /
//     offlineStub / DB-host route + routeWebSocket / a lib that does); none sends PUT/POST/PATCH/DELETE to a DB host; the one script that
//     talks to the live DB on purpose (game/tools/activity-snapshot.js) is pinned to https.get on counts only.
//  4. product code: only game/index.html loads the Firebase SDK / firebase-config.js; only game/net.js touches `firebase.`; no product
//     file opens a WebSocket / sendBeacon / XHR; every fetch() in product code is a relative (same-origin) URL.
//  5. no net / Firebase reference in the feature modules of the last cycles (dust faucet, multi-select salvage, hero levels, per-hero gear,
//     co-op local party, duel mocks): only main.js (Town) may call this.net.* and realm-team.js is link-based (no firebase global).
//  6. no secrets are committed: private keys, tokens, service accounts, .env files; the only Google API key is the public web config.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { check, done } = require('./helpers');

const dir = __dirname;
const root = path.resolve(dir, '..', '..');
const table = JSON.parse(fs.readFileSync(path.join(dir, 'test-tiers.json'), 'utf8'));
// Conservative comment stripper (live-safety.test.js's greedy one swallows code after a `/*` inside a glob like '**/*.js' or a regex):
// only whole-line // comments, whole-line /* ... */ blocks and trailing ` // text` comments (preceded by whitespace or `;`) go.
const strip = (s) => s.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*$/gm, '').replace(/^[ \t]*\/\/[^\n]*/gm, '').replace(/([;{}]\s+)\/\/ [^\n'"`]*$/gm, '$1');
const BLOCK_CALL = /\bblockDb\s*\(|\b(?:offlineStub|twoTabs)\s*\(/;
const isBlocked = (s) => BLOCK_CALL.test(s) || (/routeWebSocket\s*\(/.test(s) && /\.route\(\s*(DB_HOSTS?|DB_HOST|BLOCK|\/[^/\n]*firebaseio)/.test(s));
const SITE = /(?:const|let|var)?\s*([A-Za-z_$][\w$]*)\s*=\s*(?:[A-Za-z_$][\w$.]*\s*\|\|\s*)?await\s+([A-Za-z_$][\w$.]*)\.(newContext|newPage)\(/;
const LAUNCHES = /chromium\.launch\s*\(|[^.\w]launch\s*\(/;

// ---- rule 1: every context creation site is blocked
// A site is blocked when blockDb / offlineStub / twoTabs (or the test's own DB-host route AND routeWebSocket) follows within 12 lines.
// A factory `const F = (...) => browser.newContext(...)` is blocked when every `X = await F(...)` call site is.
const OWN_DB = /\.route\(\s*\/[^/\n]*firebaseio/;
const blockedWithin = (txt) => BLOCK_CALL.test(txt) || (OWN_DB.test(txt) && /routeWebSocket\s*\(/.test(txt));
function unblockedSites(src) {
  const s = strip(src);
  const lines = s.split('\n');
  const bad = [];
  const ctxVars = new Set((s.match(/([A-Za-z_$][\w$]*)\s*=\s*(?:[\w$.]+\s*\|\|\s*)?await\s+[\w.]+\.newContext\(/g) || []).map((x) => x.split(/\s*=/)[0]));
  const factories = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const fm = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>[^\n]*\b(?:browser|b|br)\.newContext\(/.exec(l);
    if (fm && !/=\s*await\s+[\w.]+\.newContext\(/.test(l)) { factories.push(fm[1]); continue; }
    const m = SITE.exec(l);
    if (m) {
      const owner = m[2], kind = m[3];
      if (kind === 'newPage' && (ctxVars.has(owner) || /^(ctx|context|c|ctx\d|[A-Za-z]*[cC]tx[A-Za-z0-9]*|[A-Za-z]\.ctx|reuse)$/.test(owner))) continue; // a page of a context (checked as a context)
      if (!blockedWithin(lines.slice(i, i + 13).join('\n'))) bad.push(i + 1);
      continue;
    }
    // inline / unassigned creations: `openIn(await browser.newContext(...))`, `browser.newPage()` used directly
    if (/\b(?:browser|b|br)\.(newPage|newContext)\(/.test(l) && !blockedWithin(l)) bad.push(i + 1);
  }
  factories.forEach((f) => {
    const call = new RegExp('=\\s*(?:[\\w$.]+\\s*\\|\\|\\s*)?await\\s+' + f + '\\(');
    lines.forEach((l, i) => { if (call.test(l) && !blockedWithin(lines.slice(i, i + 9).join('\n'))) bad.push(i + 1); });
  });
  return bad;
}

const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.js') && f !== path.basename(__filename)).sort();
const rule1 = [], rule2 = [];
const TOWN_STUBBED = /route\(\s*['"`]\*\*\/game\/index\.html/; // the Town page itself is answered by a stub: it is never really loaded
for (const f of files) {
  const info = table[f]; const raw = fs.readFileSync(path.join(dir, f), 'utf8'); const s = strip(raw);
  const live = !info || info.class === 'live';
  if (live || !/require\(\s*['"]playwright['"]\s*\)/.test(s) || !LAUNCHES.test(s)) continue;
  if (f === 'town-offline.test.js') continue; // the one named exemption (run-all-tiers JOIN_EXEMPT): it is the test OF an unreachable DB; pinned by the check below
  if (!/\bnewContext\(|\bnewPage\(/.test(s)) continue;
  const sites = unblockedSites(raw);
  if (sites.length || !isBlocked(s)) rule1.push(f + (sites.length ? ' (line ' + sites.slice(0, 3).join(',') + ')' : ' (no block at all)'));
  // rule 2
  const realTown = (/const BASE\s*=\s*process\.env\.BASE\b/.test(s) && /\bBASE\b(?!\s*\.replace)/.test(s.replace(/process\.env\.BASE/g, 'PEB').replace(/const BASE\s*=[^\n]*/, '')) && /goto\(\s*BASE|\bmk\(|open\([^)]*BASE|BASE\s*\+/.test(s)) || /goto\([^\n)]*['"`][^'"`\n]*\/game\/index\.html/.test(s);
  if (realTown && isBlocked(s) && !TOWN_STUBBED.test(s) && !/\.(attempts|count)\(\)\s*===\s*0/.test(s) && !/attempts\s*===\s*0|dbAttempts\s*===\s*0|db\w*\s*===\s*0/.test(s)) rule2.push(f);
}
check('1. every non-live browser test blocks the DB for every context it creates (blockDb / offlineStub / twoTabs right at the creation site)', rule1.length === 0, rule1.join(', '));
check('2. every non-live test that really loads the Town asserts a literal zero DB attempts', rule2.length === 0, rule2.join(', '));

const to = strip(fs.readFileSync(path.join(dir, 'town-offline.test.js'), 'utf8'));
check('1b. the exempt town-offline.test.js blocks every DB host itself (HTTP route + socket route, nothing is ever answered) and sends no write verb', /ctx\.route\(DB_HOST/.test(to) && /ctx\.routeWebSocket\(DB_HOST/.test(to) && /firebaseio/.test(to) && !/method\s*:\s*['"`](PUT|POST|PATCH|DELETE)/.test(to) && !/firebase\.database\(/.test(to));
// self-tests of rule 1 / 2 detection
const T = (src) => unblockedSites(src).length;
check('self-test: an unblocked newContext is caught', T("const ctx = await browser.newContext({});\nconst page = await ctx.newPage();\nawait page.goto(U);") === 1);
check('self-test: a blocked newContext passes', T("const ctx = await browser.newContext({});\nawait blockDb(ctx);\nconst page = await ctx.newPage();") === 0);
check('self-test: offlineStub / twoTabs count as blocking', T("const ctx = await b.newContext();\nconst db = await offlineStub(ctx);") === 0);
check('self-test: an unblocked browser.newPage() is caught (no context to block)', T("const page = await browser.newPage();\nawait page.goto(U);") === 1);
check('self-test: browser.newPage() then blockDb(page.context()) passes', T("const page = await browser.newPage();\nawait blockDb(page.context());") === 0);
check('self-test: a commented-out block is not counted', T("const ctx = await browser.newContext();\n// await blockDb(ctx);\nconst p = await ctx.newPage();") === 1);
check('self-test: a context whose block is 20 lines away is caught', T("const ctx = await browser.newContext();\n" + 'x;\n'.repeat(20) + 'await blockDb(ctx);') === 1);

// ---- rule 3: tools
function walk(d, acc) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc); else if (/\.(js|mjs|cjs|py|sh)$/.test(e.name)) acc.push(p);
  }
  return acc;
}
const toolFiles = [];
['game/tools', 'game/design/beta/tools', 'tools'].forEach((d) => { if (fs.existsSync(path.join(root, d))) walk(path.join(root, d), toolFiles); });
fs.readdirSync(root).filter((f) => /\.(js|py|sh)$/.test(f)).forEach((f) => toolFiles.push(path.join(root, f)));
const rel = (p) => path.relative(root, p).split(path.sep).join('/');
const toolSrc = {}; toolFiles.forEach((p) => { toolSrc[rel(p)] = strip(fs.readFileSync(p, 'utf8')); });
// browser-launching tools block themselves, or require a sibling lib that blocks (the lib is checked as a tool itself)
const LIB_BLOCKS = (name) => /blockDb|offlineStub/.test(toolSrc[name] || '');
const toolBad = [];
const liveTalkers = [];
for (const [name, s] of Object.entries(toolSrc)) {
  const launches = /chromium\.launch\s*\(|puppeteer|launchPersistentContext/.test(s) || (/require\(\s*['"]playwright['"]\s*\)/.test(s) && /newPage\(|newContext\(/.test(s));
  if (launches) {
    const requires = (s.match(/require\(\s*['"]([^'"]+)['"]\s*\)/g) || []).map((r) => /['"]([^'"]+)['"]/.exec(r)[1]);
    const viaLib = requires.some((r) => { if (!r.startsWith('.')) return false; const cand = path.posix.normalize(path.posix.join(path.posix.dirname(name), r)); return [cand, cand + '.js'].some(LIB_BLOCKS); });
    const own = isBlocked(s) || /ctx\.routeWebSocket\([^)]*\/\.\*\/|routeWebSocket\(\s*\/\.\*\//.test(s);
    // a script that only builds static content in a page (setContent / file:// / a local manifest) never reaches a network page
    const staticOnly = !/goto\(\s*(?:[A-Za-z_$][\w$.]*\s*[+,)]|['"`]http)/.test(s) || (/goto\(BASE\s*\+\s*['"`]\/game\/manifest\.json/.test(s) && !/index\.html/.test(s));
    if (!own && !viaLib && !staticOnly) toolBad.push(name);
  }
  if (/firebaseio\.com|firebasedatabase\.app/.test(s) && /\b(https?\.request|method\s*:\s*['"`](PUT|POST|PATCH|DELETE)|\.(put|post|patch|delete)\()/i.test(s)) toolBad.push(name + ' (REST write)');
  if (/https?\.get\(|fetch\(|urllib|requests\.|http\.request|https\.request/.test(s) && /firebaseio\.com|firebasedatabase\.app/.test(s)) liveTalkers.push(name);
}
check('3a. every tool / bot script that opens a browser page blocks the DB (blockDb, offlineStub, DB-host route + socket close, or a lib that does)', toolBad.length === 0, toolBad.join(', '));
check('3b. the only tool that talks to the live DB on purpose is game/tools/activity-snapshot.js (read-only GET counts)', JSON.stringify(liveTalkers.filter((n) => n !== 'game/tools/activity-snapshot.js')) === '[]', liveTalkers.join(', '));
const snap = toolSrc['game/tools/activity-snapshot.js'] || '';
check('3c. activity-snapshot.js uses https.get only, reads counts (shallow / playerCount) and has no write verb, no auth and no body', /https\.get\(/.test(snap) && !/https\.request|\.write\(|\.end\(|method\s*:|Authorization|auth=|PUT|POST|PATCH|DELETE/.test(snap) && /shallow=true/.test(snap));
check('3d. no tool or script requires net.js or firebase-config.js, or constructs TownNet', !Object.entries(toolSrc).some(([, s]) => /require\([^)]*(net\.js|firebase-config)|new\s+TownNet\s*\(/.test(s)));

// ---- rule 4: product code
const git = (args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter(Boolean); } catch (e) { return null; } };
let tracked = git(['ls-files']);
if (!tracked) { tracked = []; const w = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).forEach((e) => { if (e.name === 'node_modules' || e.name === '.git') return; const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) w(p); else tracked.push(p); }); w(''); }
const isProduct = (f) => /^game\/.*\.(js|html)$/.test(f) && !/^game\/(tests|design|tools)\//.test(f) && f !== 'game/firebase-config.js';
const product = tracked.filter(isProduct);
const sdkPages = product.filter((f) => f.endsWith('.html') && /gstatic\.com\/firebasejs|firebase-config\.js/.test(fs.readFileSync(path.join(root, f), 'utf8')));
check('4a. only game/index.html (the Town) loads the Firebase SDK or firebase-config.js', JSON.stringify(sdkPages) === JSON.stringify(['game/index.html']), sdkPages.join(', '));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
check('4a2. the site root page does not load Firebase', !/firebase/i.test(html));
const fbUsers = product.filter((f) => /\bfirebase\s*\./.test(strip(fs.readFileSync(path.join(root, f), 'utf8'))));
check('4b. only game/net.js and the Town bootstrap (main.js join preflight) reference the firebase global', fbUsers.every((f) => ['game/net.js', 'game/main.js'].includes(f)), fbUsers.join(', '));
const sockets = product.filter((f) => /new\s+WebSocket\s*\(|sendBeacon\s*\(|new\s+XMLHttpRequest|new\s+EventSource\s*\(|navigator\.sendBeacon/.test(strip(fs.readFileSync(path.join(root, f), 'utf8'))));
check('4c. no product file opens a WebSocket / EventSource / XHR or sends a beacon', sockets.length === 0, sockets.join(', '));
const badFetch = [];
product.filter((f) => f.endsWith('.js')).forEach((f) => {
  strip(fs.readFileSync(path.join(root, f), 'utf8')).split('\n').forEach((l, i) => { if (/(^|[^.\w])fetch\(\s*['"`]https?:|(^|[^.\w])fetch\(\s*['"`]\/\//.test(l)) badFetch.push(f + ':' + (i + 1)); });
});
check('4d. product code only fetch()es relative (same-origin) URLs', badFetch.length === 0, badFetch.join(', '));
const netCallers = product.filter((f) => /\bnet\.(send[A-Z]\w*|place\w*|remove\w*|leave\w*|submit\w*|claim\w*|add\w*|update\w*|emote|move|realm[A-Z]\w*)\(/.test(strip(fs.readFileSync(path.join(root, f), 'utf8'))));
check('4e. only the Town (main.js) calls the net write API; realm-team.js and every game page never do', JSON.stringify(netCallers) === JSON.stringify(['game/main.js']), netCallers.join(', '));

// ---- rule 5: last-cycle features never reach the DB or chat
const FEATURE = product.filter((f) => /^game\/(shared|games|hub)\//.test(f) || ['game/realm.js', 'game/realm-team.js', 'game/underground.js'].includes(f));
const featureNet = FEATURE.filter((f) => /\bTownNet\b|\bthis\.net\b|\bwindow\.net\b|\bfirebaseConfig\b|sendChat|sendWalkie|leaveGuestbookNote|claimScavengerSpot|submitTournamentCatch|\.chatRef|\.playersRef/.test(strip(fs.readFileSync(path.join(root, f), 'utf8'))));
check('5a. no shared / game-page / hub / realm module references the net layer, chat, walkie, guestbook, scavenger or tournament writers', featureNet.length === 0, featureNet.join(', '));
const mainSrc = strip(fs.readFileSync(path.join(root, 'game/main.js'), 'utf8'));
const featureInMain = [];
mainSrc.split('\n').forEach((l, i) => { if (/\bnet\.(sendChat|sendWalkie|leaveGuestbookNote)\(/.test(l)) featureInMain.push(i + 1); });
check('5b. main.js has exactly one sendChat, one sendWalkie and one leaveGuestbookNote call site (the typed chat box / walkie / guestbook; no feature adds a second)', featureInMain.length === 3, featureInMain.join(','));
const realmTeam = strip(fs.readFileSync(path.join(root, 'game/realm-team.js'), 'utf8'));
check('5c. the co-op / duel local link (realm-team.js) is a plain in-memory link: no firebase, no socket, no fetch, no XHR', !/firebase|WebSocket|fetch\(|XMLHttpRequest|sendBeacon/.test(realmTeam));

// ---- rule 6: secrets
const SECRET = [
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/],
  ['Slack token', /\bxox[abprs]-[0-9A-Za-z-]{10,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['OpenAI / Anthropic style key', /\bsk-(?:ant-)?[A-Za-z0-9_-]{30,}/],
  ['service account json', /"private_key"\s*:|"client_email"\s*:\s*"[^"]*iam\.gserviceaccount/],
  ['database secret / auth query', /firebaseio\.com\/[^\s'"`]*[?&]auth=[A-Za-z0-9_.-]{10,}/],
];
const secretHits = [];
const textFile = (f) => /\.(js|mjs|cjs|json|html|css|md|txt|py|sh|yml|yaml|toml)$/.test(f) && !/(^|\/)package-lock\.json$/.test(f);
for (const f of tracked.filter(textFile)) {
  let s; try { const st = fs.statSync(path.join(root, f)); if (st.size > 3e6) continue; s = fs.readFileSync(path.join(root, f), 'utf8'); } catch (e) { continue; }
  if (f === 'game/tests/db-safety-audit.test.js') continue; // the patterns above
  for (const [what, re] of SECRET) if (re.test(s)) secretHits.push(f + ' (' + what + ')');
  const g = s.match(/AIza[0-9A-Za-z_-]{35}/g);
  if (g && f !== 'game/firebase-config.js') secretHits.push(f + ' (Google API key outside firebase-config.js)');
}
check('6a. no private key, token, service account or database secret is committed', secretHits.length === 0, secretHits.join(', '));
const badNames = tracked.filter((f) => /(^|\/)\.env(\..*)?$|\.pem$|\.p12$|\.pfx$|id_rsa|serviceAccount[^/]*\.json$|credentials\.json$|\.keystore$/i.test(f));
check('6b. no .env / key / credentials file is tracked', badNames.length === 0, badNames.join(', '));
const cfg = fs.readFileSync(path.join(root, 'game/firebase-config.js'), 'utf8');
check('6c. game/firebase-config.js holds only the public web config (apiKey, authDomain, databaseURL, projectId, appId; no secret / token / service account)', !/secret|private|token|service|password/i.test(strip(cfg).replace(/PASTE YOUR FIREBASE[\s\S]*$/m, '')) && /apiKey/.test(cfg));
done();
