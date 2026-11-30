// Cycle 27 beta 3 (art, UI, combat feel): helpers. Offline (blockDb + all WebSockets closed + town/hub stubbed). Port 9203.
// Run: BASE=http://localhost:9203/game/index.html NODE_PATH=$(npm root -g) /tmp/bt.sh node game/design/beta/tools/cyc27-b3-<name>.js
const path = require('path');
const L = require('./cyc26-beta-lib');
const IMG = path.join(__dirname, '..', 'img');
const shot = (page, name, clip) => page.screenshot({ path: path.join(IMG, 'cyc27-beta3-' + name + '.jpg'), type: 'jpeg', quality: 70, clip: clip || undefined });
module.exports = Object.assign({}, L, { shot, IMG });
