"""Write env.json (from env.py) into the game sources.

usage: python3 art/env/integrate_env.py [env.json]

Rewrites the two generated lines of src/game/*-env-models.js, `const ENV_MODELS=...;` (the packed models) and
`const ENV_PAL=...;` (their palette). The code around them is edited by hand like the rest of the game.
Then run `npm run build` to rebuild gridline-command.html.
Running it on an unchanged env.json leaves every file as it was.
"""
import sys, json, re, glob, os

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
json_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art', 'env', 'env.json')
data = json.load(open(json_path, encoding='utf-8'))

def compact(v):
    return json.dumps(v, separators=(',', ':'))

# each generated line, by the pattern that finds it and the line that replaces it
LINES = [
    (r'^const ENV_MODELS=\{.*\};$', 'const ENV_MODELS=' + compact(data['models']) + ';'),
    (r'^const ENV_PAL=\{.*\};$', 'const ENV_PAL=' + compact(data['palette']) + ';'),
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
