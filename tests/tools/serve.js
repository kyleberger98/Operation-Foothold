// Tiny static file server for the tests: serves the folder that holds the game, on 127.0.0.1 only.
// The game is opened over HTTP, as on the live site, because Chromium does not reliably keep localStorage for a
// file:// page across a reload, which made the online rejoin test fail now and then.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { GAME, PORT } = require('../helpers/where');

const ROOT = path.dirname(GAME);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.css': 'text/css', '.ico': 'image/x-icon' };

http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split(/[?#]/)[0]);
  const file = path.join(ROOT, rel === '/' ? path.basename(GAME) : rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} at http://127.0.0.1:${PORT}`));
