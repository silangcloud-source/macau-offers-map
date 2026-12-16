"""Pre-drawn Chinese characters for the map's labels, so a phone does not draw them itself while zooming.

Collects every CJK character the packed map tiles, the offer data and the map dots' names use, downloads the
'Noto Sans Regular' glyph ranges that hold them from OpenFreeMap (cached in private/glyph-cache/, which is not
committed), keeps only the characters needed, and writes map/glyphs/Noto-Sans-Regular/<start>-<end>.pbf.
Latin ranges already in map/glyphs are left alone. Safe to run again: it only fetches ranges it has not cached.

Run from the repository folder after tools/build_site_data.py:  python -I -X utf8 tools/bundle_glyphs.py
"""
import csv, gzip, json, os, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = 'Noto Sans Regular'
OUT = os.path.join(ROOT, 'map', 'glyphs', FONT.replace(' ', '-'))
CACHE = os.path.join(ROOT, 'private', 'glyph-cache')
URL = 'https://tiles.openfreemap.org/fonts/{font}/{start}-{end}.pbf'

def cjk(ch):
    o = ord(ch)
    return 0x2E80 <= o <= 0x9FFF or 0xF900 <= o <= 0xFAFF or 0x3000 <= o <= 0x303F or 0x20000 <= o <= 0x2FFFF

# ---------- the characters the site can show on the map ----------
need = set()
for root, _, files in os.walk(os.path.join(ROOT, 'map', 'tiles')):
    for f in files:
        b = open(os.path.join(root, f), 'rb').read()
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        need.update(ch for ch in b.decode('utf-8', 'ignore') if cjk(ch))
texts = []
offers = json.load(open(os.path.join(ROOT, 'data', 'offers.json'), encoding='utf-8'))
texts += [p[3] for p in offers.get('places', [])] + ['低至']
for r in csv.DictReader(open(os.path.join(ROOT, 'source', 'offers.csv'), encoding='utf-8-sig')):
    texts += [r.get('活動名', ''), r.get('地點／地址', ''), r.get('一句話簡介', '')]  # summaries: dot labels show their saving (88折, 滿100減20)
pl = os.path.join(ROOT, 'source', 'places.csv')
if os.path.exists(pl):
    texts += [r.get('依據', '') for r in csv.DictReader(open(pl, encoding='utf-8-sig'))]
need.update(ch for t in texts for ch in t if cjk(ch))

# ---------- glyph protobuf: glyphs{ stacks=1: fontstack{ name=1, range=2, glyphs=3: glyph{ id=1, ... } } } ----------
def varint(b, i):
    v = s = 0
    while True:
        c = b[i]; i += 1; v |= (c & 0x7F) << s; s += 7
        if c < 0x80: return v, i
def fields(b):
    i = 0
    while i < len(b):
        key, i = varint(b, i); f, w = key >> 3, key & 7
        if w == 0: v, i = varint(b, i); yield f, w, v
        elif w == 2: n, i = varint(b, i); yield f, w, b[i:i + n]; i += n
        elif w == 5: yield f, w, b[i:i + 4]; i += 4
        elif w == 1: yield f, w, b[i:i + 8]; i += 8
        else: raise ValueError('unexpected wire type')
def enc_varint(v):
    out = bytearray()
    while True:
        c = v & 0x7F; v >>= 7
        out.append(c | (0x80 if v else 0))
        if not v: return bytes(out)
def enc_bytes(f, data): return enc_varint(f << 3 | 2) + enc_varint(len(data)) + data
def glyphs_of(pbf):  # {id: raw glyph message}, name, range
    out, name, rng = {}, FONT, ''
    for f, _, stack in fields(pbf):
        if f != 1: continue
        for g, _, v in fields(stack):
            if g == 1: name = v.decode()
            elif g == 2: rng = v.decode()
            elif g == 3: out[next(x for k, _, x in fields(v) if k == 1)] = v
    return out, name, rng
def pack(name, rng, glyphs):
    stack = enc_bytes(1, name.encode()) + enc_bytes(2, rng.encode()) + b''.join(enc_bytes(3, glyphs[k]) for k in sorted(glyphs))
    return enc_bytes(1, stack)

def fetch(start):
    end = start + 255
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, f'{start}-{end}.pbf')
    if not os.path.exists(p):
        url = URL.format(font=FONT.replace(' ', '%20'), start=start, end=end)
        for wait in [0, 5, 20, 60]:
            time.sleep(wait)
            try:
                b = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'offers-map-build/1.0'}), timeout=60).read()
                break
            except Exception as e:
                print('  retry', start, e)
        else:
            sys.exit(f'could not download {url}')
        if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
        open(p, 'wb').write(b)
    return open(p, 'rb').read()

os.makedirs(OUT, exist_ok=True)
rare = {c for c in need if ord(c) > 0xFFFF}; need -= rare  # glyph files stop at U+FFFF, and so does the map engine
ranges = sorted({ord(c) >> 8 << 8 for c in need})
written = total = missing = 0
for start in ranges:
    src, name, rng = glyphs_of(fetch(start))
    keep = {o: src[o] for o in (ord(c) for c in need) if start <= o <= start + 255 and o in src}
    missing += sum(1 for c in need if start <= ord(c) <= start + 255 and ord(c) not in src)
    data = pack(name, rng or f'{start}-{start + 255}', keep)
    open(os.path.join(OUT, f'{start}-{start + 255}.pbf'), 'wb').write(data)
    written += 1; total += len(data)
print(f'{len(need)} characters in {written} ranges, {total / 1e6:.2f} MB written to {os.path.relpath(OUT, ROOT)}; not in the font: {missing}; beyond U+FFFF (cannot be shown): {len(rare)}')
