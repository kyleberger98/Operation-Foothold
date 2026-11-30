// Where the game under test lives and the local address the tests open it at.
// GAME=/path/to/gridline-command.html runs the suite against another copy. Each copy gets its own port, so suites for
// two checkouts can run at the same time without opening each other's game.
const path = require('path');

const GAME = path.resolve(process.env.GAME || path.join(__dirname, '..', '..', 'gridline-command.html'));
let h = 0;
for (const ch of GAME) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
const PORT = +process.env.TEST_PORT || 4100 + (h % 800);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const GAME_URL = `${ORIGIN}/${encodeURIComponent(path.basename(GAME))}`;

module.exports = { GAME, PORT, ORIGIN, GAME_URL };
