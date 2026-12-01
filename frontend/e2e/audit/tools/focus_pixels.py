"""UI-UX audit — the focus ring of every saved focus crop, measured from its PIXELS.

For each shots/focus/<page>~<vp>/<id>.png (a crop of a focused control, taken
when its ring was not clearly visible by computed style): walk the middle row
from the left and from the right, and the middle column from the top; the
first run of non-background pixels is the ring. Its colour against the crop's
background colour (the corner pixel) is the ring's real contrast.

    python frontend/e2e/audit/tools/focus_pixels.py
writes data/inter/focus-pixels.json
"""
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'screenshots', 'ui-audit'))


def lum(rgb):
    def f(v):
        s = v / 255
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2])


def contrast(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def far(p, q):
    return abs(p[0] - q[0]) + abs(p[1] - q[1]) + abs(p[2] - q[2]) > 24


def first_run(line, bg):
    """the first run of >= 1 pixels that differ from the background: (start, length, colour)"""
    i = 0
    n = len(line)
    while i < n and not far(line[i], bg):
        i += 1
    if i >= n:
        return None
    j = i
    while j < n and far(line[j], bg):
        j += 1
    run = line[i:j]
    colour = run[len(run) // 2]
    return i, j - i, colour


try:
    from PIL import Image
except ImportError:  # pragma: no cover
    raise SystemExit('Pillow is required: pip install pillow')

result = {}
for folder in sorted(glob.glob(os.path.join(OUT, 'shots', 'focus', '*'))):
    key = os.path.basename(folder)
    for file in sorted(glob.glob(os.path.join(folder, '*.png'))):
        im = Image.open(file).convert('RGB')
        w, h = im.size
        if w < 8 or h < 8:
            continue
        px = im.load()
        # the background: the median of the four corners (the crop's margin is the page around the control)
        corners = sorted([px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]], key=lum)
        bg = corners[1]
        found = []
        y = h // 2
        x = w // 2
        for name, line in (('left', [px[i, y] for i in range(w)]), ('right', [px[i, y] for i in range(w - 1, -1, -1)]), ('top', [px[x, j] for j in range(h)]), ('bottom', [px[x, j] for j in range(h - 1, -1, -1)])):
            r = first_run(line, bg)
            if r and r[0] <= 3:
                found.append((name, r))
        if not found:
            result[f'{key}/{os.path.basename(file)}'] = {'bg': bg, 'ring': None, 'ratio': None, 'width': 0, 'note': 'no ring pixel within 3px of the crop margin'}
            continue
        # the widest run wins (a 2px ring beats a hairline)
        name, (start, length, colour) = max(found, key=lambda f: f[1][1])
        ratio = contrast(colour, bg)
        result[f'{key}/{os.path.basename(file)}'] = {'bg': bg, 'ring': colour, 'ratio': round(ratio, 2), 'width': length, 'side': name}

os.makedirs(os.path.join(OUT, 'data', 'inter'), exist_ok=True)
with open(os.path.join(OUT, 'data', 'inter', 'focus-pixels.json'), 'w', encoding='utf-8') as fh:
    json.dump(result, fh, indent=1)
ratios = sorted((v['ratio'] for v in result.values() if v['ratio'] is not None))
print(f'focus crops measured from pixels: {len(result)}; ring contrast < 3:1 on {sum(1 for r in ratios if r < 3)}; min {ratios[0] if ratios else "—"}, max {ratios[-1] if ratios else "—"}')
