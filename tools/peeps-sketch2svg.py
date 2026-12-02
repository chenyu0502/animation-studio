# 用法：python3 tools/peeps-sketch2svg.py <解開 open-peeps.sketch 後 pages/ 裡 Symbols 頁的 JSON> <輸出資料夾>
# vendor/openpeeps/ 的 SVG 由這支程式轉出，再挑選需要的頭與臉、把數字取到小數一位。
# Sketch 元件（symbolMaster）→ SVG。只處理 Open Peeps 用到的：group、shapeGroup、shapePath、oval、rectangle、symbolInstance。
import json, sys, re, math, os
SRC, OUT = sys.argv[1], sys.argv[2]
page = json.load(open(SRC))
masters = {l['symbolID']: l for l in page['layers'] if l['_class'] == 'symbolMaster'}
P = lambda s: tuple(float(v) for v in re.findall(r'-?[\d.e+-]+', s))
def color(c): return '#%02x%02x%02x' % tuple(round(c[k] * 255) for k in ('red', 'green', 'blue')), c.get('alpha', 1)
def style_attr(l):
    st = l.get('style', {}) or {}
    fills = [f for f in st.get('fills', []) if f.get('isEnabled') and f.get('fillType', 0) == 0]
    borders = [b for b in st.get('borders', []) if b.get('isEnabled')]
    a = []
    if fills: c, al = color(fills[-1]['color']); a.append(f'fill="{c}"' + (f' fill-opacity="{al:.3g}"' if al < 1 else ''))
    else: a.append('fill="none"')
    if borders: c, al = color(borders[-1]['color']); a.append(f'stroke="{c}" stroke-width="{borders[-1].get("thickness",1)}"')
    return ' '.join(a), bool(fills or borders)
def path_d(l):
    f = l['frame']; w, h = f['width'], f['height']; pts = l.get('points', [])
    if not pts: return ''
    q = lambda s: (P(s)[0] * w, P(s)[1] * h)
    d = 'M%.2f %.2f' % q(pts[0]['point']); n = len(pts)
    segs = n if l.get('isClosed') else n - 1
    for i in range(segs):
        a, b = pts[i], pts[(i + 1) % n]
        c1, c2, e = q(a['curveFrom']), q(b['curveTo']), q(b['point'])
        d += ' C%.2f %.2f %.2f %.2f %.2f %.2f' % (*c1, *c2, *e)
    return d + (' Z' if l.get('isClosed') else '')
def xf(l):
    f = l['frame']; t = 'translate(%.2f %.2f)' % (f['x'], f['y'])
    w, h = f['width'], f['height']; r = l.get('rotation', 0)
    fh, fv = l.get('isFlippedHorizontal'), l.get('isFlippedVertical')
    if r or fh or fv:
        t += ' translate(%.2f %.2f)' % (w / 2, h / 2)
        if r: t += ' rotate(%.3f)' % (-r)
        if fh or fv: t += ' scale(%d %d)' % (-1 if fh else 1, -1 if fv else 1)
        t += ' translate(%.2f %.2f)' % (-w / 2, -h / 2)
    return t
def render(l, depth=0):
    if not l.get('isVisible', True): return ''
    c = l['_class']
    if c in ('shapePath', 'oval', 'rectangle', 'triangle', 'star', 'polygon'):
        sa, vis = style_attr(l); d = path_d(l)
        return f'<path transform="{xf(l)}" d="{d}" {sa}/>' if vis and d else ''
    if c == 'shapeGroup':
        sa, vis = style_attr(l)
        if not vis: return ''
        parts = []
        for s in l.get('layers', []):
            if not s.get('isVisible', True): continue
            if s.get('booleanOperation', -1) not in (-1, 0): sys.stderr.write('布林運算 %s in %s\n' % (s.get('booleanOperation'), l.get('name')))
            parts.append(f'<path transform="{xf(s)}" d="{path_d(s)}"/>')
        rule = ' fill-rule="evenodd"' if (l.get('style') or {}).get('windingRule') == 1 else ''
        return f'<g transform="{xf(l)}" {sa}{rule}>' + ''.join(parts) + '</g>'
    if c in ('group', 'symbolMaster', 'artboard'):
        inner = ''.join(render(s, depth + 1) for s in l.get('layers', []))
        return inner if c != 'group' else f'<g transform="{xf(l)}">{inner}</g>'
    if c == 'symbolInstance':
        m = masters.get(l['symbolID'])
        if not m: return ''
        mf, f = m['frame'], l['frame']
        sx, sy = f['width'] / mf['width'], f['height'] / mf['height']
        return f'<g transform="{xf(l)} scale({sx:.4f} {sy:.4f})">' + render(m, depth + 1) + '</g>'
    return ''
os.makedirs(OUT, exist_ok=True)
index = {}
for m in masters.values():
    name = m['name']
    if not re.match(r'(face|head|body|pose|facial-hair|accessories|a person)/', name): continue
    f = m['frame']
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f["width"]:.0f} {f["height"]:.0f}" width="{f["width"]:.0f}" height="{f["height"]:.0f}">' + render(m) + '</svg>'
    fn = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
    open(f'{OUT}/{fn}.svg', 'w').write(svg)
    index[fn] = {'name': name, 'w': f['width'], 'h': f['height']}
json.dump(index, open(f'{OUT}/index.json', 'w'), indent=0, ensure_ascii=False)
print(len(index), '個元件')
