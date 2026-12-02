#!/usr/bin/env node
/* Builds gridline-command.html, the published single-file game, from the sources in src/.

   usage: node tools/build.js           write gridline-command.html
          node tools/build.js --check   exit 1 if gridline-command.html differs from what src/ produces

   src/index.html is the page skeleton. A line that holds only an include marker,
       <!-- @include style/*.css -->
   is replaced by the named file (a path relative to src/), or by every matching file in name order when the
   last part has a *. Files are pasted as they are, so the build is plain text concatenation: no minifying,
   no modules, no changes to the code. The game script stays one classic <script>, and its files share
   top-level names exactly as they did in the single file.

   Every .js and .css file under src/ must be included exactly once, so a new file cannot be left out by mistake.

   Inlined libraries, kept untouched in src/vendor/:
     three.r128.min.js  three.js r128 (MIT)
     peerjs.min.js      PeerJS 1.5.5 (MIT)
   No dependencies: Node.js only. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'gridline-command.html');
const MARKER = /^<!-- @include (\S+) -->$/;

function fail(msg) {
  console.error('build: ' + msg);
  process.exit(2);
}

function expand(spec) {
  const dir = path.posix.dirname(spec), base = path.posix.basename(spec);
  if (!base.includes('*')) return [spec];
  if (dir.includes('*')) fail('a * is only allowed in the file name: ' + spec);
  const re = new RegExp('^' + base.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  const abs = path.join(SRC, dir);
  if (!fs.existsSync(abs)) fail('no folder src/' + dir + ' for ' + spec);
  const names = fs.readdirSync(abs).filter(n => re.test(n) && fs.statSync(path.join(abs, n)).isFile()).sort();
  if (!names.length) fail('nothing matches ' + spec);
  return names.map(n => dir === '.' ? n : dir + '/' + n);
}

function build() {
  const lines = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').split('\n');
  const used = new Map();
  const out = lines.map((line, i) => {
    const m = MARKER.exec(line);
    if (!m) return line;
    if (i === lines.length - 1) fail('an include marker must end with a newline');
    let text = '';
    for (const rel of expand(m[1])) {
      const abs = path.join(SRC, rel);
      if (!fs.existsSync(abs)) fail('missing src/' + rel + ' (index.html line ' + (i + 1) + ')');
      if (used.has(rel)) fail('src/' + rel + ' is included twice');
      used.set(rel, true);
      const body = fs.readFileSync(abs, 'utf8');
      if (!body) fail('src/' + rel + ' is empty');
      if (body.charCodeAt(0) === 0xfeff) fail('src/' + rel + ' starts with a byte order mark; save it as UTF-8 without one');
      if (!body.endsWith('\n')) fail('src/' + rel + ' must end with a newline');
      if (body.split('\n').some(l => MARKER.test(l))) fail('src/' + rel + ' holds an include marker; only src/index.html may');
      text += body;
    }
    return text.slice(0, -1);   // the marker line's own newline follows
  });
  // every source file must be used, so a new file is never silently dropped
  (function walk(dir) {
    for (const n of fs.readdirSync(path.join(SRC, dir))) {
      const rel = dir ? dir + '/' + n : n;
      if (fs.statSync(path.join(SRC, rel)).isDirectory()) walk(rel);
      else if (/\.(js|css)$/.test(n) && !used.has(rel)) fail('src/' + rel + ' is not included by src/index.html');
    }
  })('');
  return { html: out.join('\n'), count: used.size };
}

const check = process.argv.includes('--check');
const { html, count } = build();
const bytes = Buffer.from(html, 'utf8');
const old = fs.existsSync(OUT) ? fs.readFileSync(OUT) : null;
const same = old !== null && old.equals(bytes);

if (check) {
  if (same) {
    console.log('gridline-command.html matches src/ (' + count + ' files).');
    process.exit(0);
  }
  if (old === null) {
    console.error('gridline-command.html is missing. Run npm run build and commit it.');
  } else {
    const a = old.toString('utf8').split('\n'), b = html.split('\n');
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    console.error('gridline-command.html does not match src/ (first difference at line ' + (i + 1) + ').');
    console.error('Edit the files in src/, run npm run build, and commit both.');
  }
  process.exit(1);
}

if (same) {
  console.log('gridline-command.html is up to date (' + count + ' files).');
} else {
  fs.writeFileSync(OUT, bytes);
  console.log('wrote gridline-command.html (' + count + ' files, ' + bytes.length + ' bytes).');
}
