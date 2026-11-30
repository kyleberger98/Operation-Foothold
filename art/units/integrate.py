"""Write units.json (from units.py) into the game sources.

usage: python3 art/units/integrate.py [units.json]

Rewrites the two generated lines of src/game/*-unit-models.js, `const UNIT_MODELS=...;` (the packed models) and
`const UNIT_TOP=...;` (each model's height, which keeps the HP label clear of it). The code around them is
edited by hand like the rest of the game. Then run `npm run build` to rebuild gridline-command.html.
Running it on an unchanged units.json leaves every file as it was.
"""
import sys, json, base64, struct, re, glob, os

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
json_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art', 'units', 'units.json')
models = json.load(open(json_path, encoding='utf-8'))

def top(pieces):
    t = 0
    for p in pieces.values():
        for b in p['m'].values():
            raw = base64.b64decode(b)
            a = struct.unpack(f'<{len(raw)//2}h', raw)
            t = max(t, max(a[k]/8192 + p['p'][1] for k in range(1, len(a), 3)))
    return round(t, 3)
tops = {k: top(v) for k, v in models.items()}

def compact(v):
    return json.dumps(v, separators=(',', ':'))

# each generated line, by the pattern that finds it and the text that replaces the matched part
LINES = [
    (r'^const UNIT_MODELS=\{.*\};$', 'const UNIT_MODELS=' + compact(models) + ';'),
    (r'^const UNIT_TOP=\{.*?\};', 'const UNIT_TOP=' + compact(tops) + ';'),
]

files = sorted(glob.glob(os.path.join(ROOT, 'src', 'game', '*.js')))
for pattern, new in LINES:
    rx = re.compile(pattern, re.M)
    hits = [f for f in files if rx.search(open(f, encoding='utf-8', newline='').read())]
    if len(hits) != 1:
        sys.exit(f'expected one src/game file with a line matching {pattern}, found {len(hits)}')
    path = hits[0]
    src = open(path, encoding='utf-8', newline='').read()
    out, n = rx.subn(lambda m: new, src)
    assert n == 1, (path, pattern)
    if out != src:
        open(path, 'w', encoding='utf-8', newline='').write(out)
    print(('updated ' if out != src else 'unchanged ') + os.path.relpath(path, ROOT) + ': ' + pattern.split('=')[0][1:])
print('now run npm run build')
