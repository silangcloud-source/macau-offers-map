"""Macau fuel prices (petrol, diesel) from the Consumer Council's 7-day bar charts.

Run:  python -I -X utf8 fetch_fuel.py        (standard library only)

The Council publishes each table as a one-page PDF made of vector bars. The date, brands and
axis are text; the prices themselves are NOT printed. This script measures the height of the
newest bar against the axis, so a figure is good to one decimal place (error about 0.02 MOP),
and is rounded to one decimal. Anything unexpected -> message on stderr, exit 1, nothing written.
"""
import json, os, re, sys, urllib.parse, urllib.request, zlib

BASE = 'https://consumer.dsedt.gov.mo/commodity/'
PAGES = [('無鉛汽油', BASE + 'fuel_petrol_subsidy.aspx?lang=zh'),
         ('低硫柴油', BASE + 'fuel_subsidy.aspx?lang=zh')]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'private', 'life', 'fuel.json')
N = r'(-?\d*\.?\d+)'

class Layout(Exception):
    pass

def need(ok, msg):
    if not ok: raise Layout(msg)

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; price-reader/1.0)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

# ---- small PDF reader (one page, FlateDecode, simple and Type0 fonts) ----

def objects(d):
    out = {}
    for m in re.finditer(rb'(?<!\d)(\d+) 0 obj\b(.*?)endobj', d, re.S):
        out[int(m.group(1))] = m.group(2)
    # compressed object streams
    for n, b in list(out.items()):
        if b'/ObjStm' in b.split(b'stream')[0]:
            s = stream(b, out); first = int(re.search(rb'/First (\d+)', b).group(1))
            nums = list(map(int, s[:first].split()))
            offs = nums[1::2] + [len(s) - first]
            for i, num in enumerate(nums[0::2]):
                out.setdefault(num, s[first + offs[i]: first + offs[i + 1]])
    return out

def stream(b, objs):
    i = b.index(b'stream') + 6
    if b[i:i+2] == b'\r\n': i += 2
    elif b[i:i+1] in b'\r\n': i += 1
    j = b.rindex(b'endstream')
    raw = b[i:j]
    return zlib.decompressobj().decompress(raw) if b'/FlateDecode' in b[:i] else raw

def cmap(s):
    m = {}
    u = lambda h: bytes.fromhex(h.decode()).decode('utf-16-be', 'replace')
    for blk in re.findall(rb'beginbfchar(.*?)endbfchar', s, re.S):
        for a, b in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk):
            m[int(a, 16)] = u(b)
    for blk in re.findall(rb'beginbfrange(.*?)endbfrange', s, re.S):
        for a, b, c in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[.*?\])', blk, re.S):
            lo, hi = int(a, 16), int(b, 16)
            if c[:1] == b'[':
                for k, h in enumerate(re.findall(rb'<([0-9A-Fa-f]+)>', c)): m[lo + k] = u(h)
            else:
                base = u(c[1:-1])
                for k in range(hi - lo + 1): m[lo + k] = base[:-1] + chr(ord(base[-1]) + k)
    return m

def mul(a, b):
    return (a[0]*b[0]+a[1]*b[2], a[0]*b[1]+a[1]*b[3], a[2]*b[0]+a[3]*b[2], a[2]*b[1]+a[3]*b[3],
            a[4]*b[0]+a[5]*b[2]+b[4], a[4]*b[1]+a[5]*b[3]+b[5])

TOK = re.compile(rb'\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>|\[|\]|/[^\s/\[\]()<>]+|[-+]?\d*\.?\d+|[A-Za-z\'"*]+[0-9*]?|<<|>>', re.S)
ESC = {b'n': b'\n', b'r': b'\r', b't': b'\t', b'b': b'\b', b'f': b'\f'}

def unesc(s):
    def r(m):
        g = m.group(1)
        return bytes([int(g, 8) & 255]) if g[:1].isdigit() else ESC.get(g, g)
    return re.sub(rb'\\([0-7]{1,3}|.)', r, s, flags=re.S)

def page_text(d):
    """[(x, y, text)] and the raw drawing commands of the single page."""
    objs = objects(d)
    pages = [b for b in objs.values() if re.search(rb'/Type\s*/Page\b(?!s)', b)]
    need(len(pages) == 1, 'PDF 頁數不是 1')
    page = pages[0]
    fonts = {}
    fd = re.search(rb'/Font\s*<<(.*?)>>', page, re.S)
    if not fd:
        ref = re.search(rb'/Resources (\d+) 0 R', page)
        fd = re.search(rb'/Font\s*<<(.*?)>>', objs[int(ref.group(1))], re.S)
    for name, num in re.findall(rb'/(\S+?) (\d+) 0 R', fd.group(1)):
        fb = objs[int(num)]; tu = re.search(rb'/ToUnicode (\d+) 0 R', fb)
        fonts[name] = (b'/Type0' in fb, cmap(stream(objs[int(tu.group(1))], objs)) if tu else None)
    c = re.search(rb'/Contents\s*(\[[^\]]*\]|\d+ 0 R)', page).group(1)
    data = b'\n'.join(stream(objs[int(n)], objs) for n in re.findall(rb'(\d+) 0 R', c))
    out, st, ctm, stack = [], [], (1, 0, 0, 1, 0, 0), []
    tm = lm = (1, 0, 0, 1, 0, 0); font = None; lead = 0
    def show(s):
        two, cm = fonts.get(font, (False, None))
        if two: codes = [s[i] << 8 | s[i+1] for i in range(0, len(s) - 1, 2)]
        else: codes = list(s)
        t = ''.join((cm.get(x, '\ufffd') if cm else (bytes([x]).decode('cp1252', 'replace'))) for x in codes)
        m = mul(tm, ctm); out.append((round(m[4], 1), round(m[5], 1), t))
    arr = None
    for m in TOK.finditer(data):
        t = m.group(0); ch = t[:1]
        if ch == b'(' or (ch == b'<' and t != b'<<'):
            v = unesc(t[1:-1]) if ch == b'(' else bytes.fromhex(re.sub(rb'\s', b'', t[1:-1]).decode())
            (arr if arr is not None else st).append(v); continue
        if t == b'[': arr = []; continue
        if t == b']': st.append(arr or []); arr = None; continue
        if re.fullmatch(rb'[-+]?\d*\.?\d+', t):
            if arr is None: st.append(float(t))
            continue
        if ch == b'/': st.append(t[1:]); continue
        if t == b'q': stack.append(ctm)
        elif t == b'Q': ctm = stack.pop() if stack else ctm
        elif t == b'cm' and len(st) >= 6: ctm = mul(tuple(st[-6:]), ctm)
        elif t == b'BT': tm = lm = (1, 0, 0, 1, 0, 0)
        elif t == b'Tf': font = st[-2]
        elif t == b'TL': lead = st[-1]
        elif t in (b'Td', b'TD'):
            if t == b'TD': lead = -st[-1]
            lm = tm = mul((1, 0, 0, 1, st[-2], st[-1]), lm)
        elif t == b'Tm': lm = tm = tuple(st[-6:])
        elif t == b'T*': lm = tm = mul((1, 0, 0, 1, 0, -lead), lm)
        elif t == b'Tj': show(st[-1])
        elif t == b'TJ': show(b''.join(st[-1]))
        st = []
    return out, data.decode('latin1').replace('\r\n', '\n').replace('\r', '\n')

# ---- reading the chart ----

def read_chart(kind, page_url):
    html = get(page_url).decode('utf-8')
    m = re.search(r"<iframe\s+src='([^']*viewer\.html)\?file=([^'&]+\.pdf)'", html)
    need(m, kind + '：頁面內找不到 PDF')
    pdf_url = urllib.parse.urljoin(urllib.parse.urljoin(page_url, m.group(1)), m.group(2))
    need(pdf_url.startswith(BASE), kind + '：PDF 網址不在消委會網站')
    pdf = get(pdf_url)
    need(pdf[:5] == b'%PDF-', kind + '：下載到的不是 PDF')
    items, draw = page_text(pdf)

    lines = {}                                   # join text pieces on one line, column by column
    for x, y, t in sorted(items, key=lambda i: (-i[1], i[0])): lines.setdefault(y, []).append((x, t))
    whole = ''.join(t for row in lines.values() for _, t in row)
    need('零售價與優惠價' in whole and kind in whole, kind + '：標題不符')
    d = [m for row in lines.values() for _, t in row for m in re.findall(r'^(\d{2})/(\d{2})/(\d{4})$', t.strip())]
    need('更新日期' in whole and len(d) == 1, kind + '：更新日期不符')
    date = '-'.join(reversed(d[0]))

    # legend: which fill colour means retail, which means discount
    colour = {}
    for rgb, x, y, _, _ in re.findall(rf'([\d.]+ [\d.]+ [\d.]+) rg\n{N} {N} {N} {N} re\nf\*', draw):
        x, y = float(x), float(y)
        for ty, row in lines.items():
            for tx, t in row:
                if 0 <= ty - y <= 8 and 0 < tx - x < 60 and t in ('零售價', '優惠價'): colour[t] = rgb
    need(set(colour) == {'零售價', '優惠價'} and colour['零售價'] != colour['優惠價'], kind + '：圖例不符')

    # bar groups: fill colour, then closed rectangles
    quad = rf'{N} {N} m\n{N} {N} l\n{N} {N} l\n{N} {N} l\nh\n'
    groups = {'零售價': [], '優惠價': []}
    for g in re.finditer(rf'([\d.]+ [\d.]+ [\d.]+) rg\n((?:{quad})+)f\n', draw):
        name = next((k for k, v in colour.items() if v == g.group(1)), None)
        if not name: continue
        q = [tuple(map(float, b)) for b in re.findall(quad, g.group(2))]
        groups[name].append([(b[0], b[2], b[1], b[5]) for b in q])       # left, right, top, bottom

    areas = [tuple(map(float, a)) for a in re.findall(rf'{N} {N} {N} {N} re\nf\*', draw)]
    rows = []
    for retail, disc in zip(groups['零售價'], groups['優惠價']):
        need(len(retail) == len(disc) == 7, kind + '：不是 7 天的柱')
        base = retail[0][3]
        need(all(b[3] == base for b in retail + disc), kind + '：柱底不齊')
        plot = [a for a in areas if a[1] == base and a[0] < retail[0][0] and a[0] + a[2] > disc[-1][1]]
        need(len(plot) == 1, kind + '：找不到圖表範圍')
        x, y, w, h = plot[0]
        ticks = sorted((ty, float(t)) for ty, row in lines.items() for tx, t in row
                       if x - 30 < tx < x and y - 5 < ty < y + h + 5 and re.fullmatch(r'\d+\.00', t))
        need(len(ticks) >= 5 and ticks[0][1] == 0, kind + '：座標軸不符')
        top = ticks[-1][1]
        need(abs((ticks[-1][0] - ticks[0][0]) / h - 1) < 0.01, kind + '：座標軸比例不符')
        need(all(abs((ty - ticks[0][0]) / h * top - v) < 0.1 for ty, v in ticks), kind + '：座標軸不等距')
        title = [''.join(t for tx, t in row if x < tx < x + w) for ty, row in sorted(lines.items())
                 if y + h < ty < y + h + 60 and any(x < tx < x + w and kind in t for tx, t in row)]
        need(len(title) == 1 and title[0].endswith('(' + kind + ')'), kind + '：品牌標題不符')
        price = lambda b: round((b[2] - base) / h * top, 1)
        r, s = price(retail[-1]), price(disc[-1])
        need(5 < s <= r < 40, f'{kind}：{title[0]} 數值不合理 {r}/{s}')
        rows.append({'brand': re.sub(r'\s*-\s*', ' - ', title[0][:-len(kind) - 2]), 'type': kind, 'retail': r, 'discount': s})
    need(len(groups['零售價']) == len(groups['優惠價']) >= 4, kind + '：圖表數目不符')
    need(len({r['brand'] for r in rows}) == len(rows), kind + '：品牌重複')
    return date, pdf_url, rows

def main():
    dates, rows = {}, []
    for kind, url in PAGES:
        dates[kind], _, r = read_chart(kind, url)
        rows += r
    data = {'source': '消費者委員會', 'url': PAGES[0][1], 'date': min(dates.values()), 'dates': dates, 'unit': '澳門元/升',
            'note': '按消費者委員會圖表柱高量度，取至小數點後一位；優惠價為計算折扣後之最低價格，條件以油站為準。', 'rows': rows}
    text = json.dumps(data, ensure_ascii=False, indent=1)
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f: f.write(text + '\n')
    os.replace(tmp, OUT)
    print(text)

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        sys.exit(f'未更新 fuel.json：{type(e).__name__}: {e}')
