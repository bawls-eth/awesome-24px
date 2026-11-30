// Cycle 27 beta tester 2 (gear power user): thin wrapper over the cyc26 lib. Offline: blockDb + all WebSockets closed + Town/hub stubbed.
// Run: BASE=http://localhost:9202/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-beta2-<name>.js
process.env.BASE = process.env.BASE || 'http://localhost:9202/game/index.html';
const path = require('path');
const L = require('./cyc26-beta-lib');
const shot = (page, name) => page.screenshot({ path: path.join(L.IMG, 'cyc27-beta2-' + name + '.jpg'), type: 'jpeg', quality: 70 });
const wopen = (browser, vp, cls, lv, realmO, query) => L.open(browser, { vp, query: query || '?test=1&offline=1&mode=world&seed=12345', storage: L.seeded(cls || 'ranger', lv || 20, realmO) });
const log = (k, v) => console.log(k + ' ' + JSON.stringify(v));
module.exports = Object.assign({}, L, { shot, wopen, log });
