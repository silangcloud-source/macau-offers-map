"""Pack a Macau extract of the OpenFreeMap vector tiles (OpenMapTiles schema, OSM data ODbL) into the site,
so the map works where outside map services are blocked (a Claude page) and needs no third-party requests.
Usage, from the repository folder: python tools/bundle_tiles.py [site folder] [--fonts-only]
Writes map/style.json, one file per tile (map/tiles/z/x/y.pbf, so a phone loads only the tiles on screen) and the
Latin glyph ranges (map/glyphs/<font>/<range>.pbf; Chinese is drawn with the phone's own font)."""
import gzip, json, math, os, shutil, sys, time, urllib.parse, urllib.request

SITE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repository folder
OUT = os.path.join(SITE, 'map'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'offers-map-build/1.0', 'Accept-Encoding': 'gzip'}

# Tiles are packed for this box plus a phone screen around it; app.js keeps the map on Macau, well inside it.
CLAMP = (113.524, 22.095, 113.604, 22.222)
VIEW_W, VIEW_H = 440, 1000          # biggest phone viewport we plan for, in CSS px
DROP = {'poi', 'housenumber', 'aerodrome_label', 'mountain_peak', 'water_name', 'place'}

def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                b = r.read()
                return gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
        except Exception as e:
            if getattr(e, 'code', None) == 404: return b''
            if i == 3: raise
            time.sleep(1 + i)

def varint(b, i):
    s = v = 0
    while True:
        c = b[i]; i += 1; v |= (c & 0x7f) << s; s += 7
        if c < 0x80: return v, i

def strip(pbf):
    """Drop whole layers we never draw, without decoding features."""
    out, i = bytearray(), 0
    while i < len(pbf):
        start = i
        key, i = varint(pbf, i)
        field, wire = key >> 3, key & 7
        if wire != 2: raise ValueError('unexpected wire type')
        n, i = varint(pbf, i); body = pbf[i:i + n]; i += n
        if field == 3:
            j, name = 0, ''
            while j < len(body):
                k, j = varint(body, j)
                if k & 7 == 2:
                    m, j = varint(body, j)
                    if k >> 3 == 1: name = body[j:j + m].decode(); break
                    j += m
                elif k & 7 == 0: _, j = varint(body, j)
                elif k & 7 == 5: j += 4
                elif k & 7 == 1: j += 8
            if name in DROP: continue
        out += pbf[start:i]
    return bytes(out)

def tile_range(z):
    pxlon = 512 * 2 ** z / 360                       # css px per degree of longitude at this zoom
    dlon = VIEW_W / 2 / pxlon
    dlat = VIEW_H * 0.75 / (pxlon / math.cos(math.radians(22.15)))
    w, s, e, n = CLAMP[0] - dlon, CLAMP[1] - dlat, CLAMP[2] + dlon, CLAMP[3] + dlat
    tx = lambda lon: int((lon + 180) / 360 * 2 ** z)
    ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z)
    return [(x, y) for x in range(tx(w), tx(e) + 1) for y in range(ty(n), ty(s) + 1)]

tj = json.loads(get('https://tiles.openfreemap.org/planet'))
tmpl = tj['tiles'][0]
print('tiles from', tmpl)
def put(path, b):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(b)
    return len(b)

total = 0
if '--fonts-only' not in sys.argv:
    shutil.rmtree(os.path.join(OUT, 'tiles'), ignore_errors=True)
    for z in range(10, 15):
        n = size = 0
        for x, y in tile_range(z):
            b = get(tmpl.replace('{z}', str(z)).replace('{x}', str(x)).replace('{y}', str(y)))
            if b: n += 1; size += put(os.path.join(OUT, 'tiles', str(z), str(x), f'{y}.pbf'), strip(b))
        total += size
        print(f'z{z}: {n} tiles, {size / 1e6:.2f} MB')

# style: keep the vector layers we restyle, point sources and fonts at the page's own bundle
st = json.loads(get('https://tiles.openfreemap.org/styles/liberty'))
glyph_tmpl = st['glyphs']
layers, stacks = [], set()
for l in st['layers']:
    if l['type'] != 'background' and l.get('source') != 'openmaptiles': continue
    if l.get('source-layer') in DROP or 'shield' in l['id'] or 'oneway' in l['id']: continue
    lay = l.get('layout', {})
    if l['type'] == 'symbol':
        if 'text-field' not in lay: continue
        for k in [k for k in lay if k.startswith('icon-')]: del lay[k]
        stacks.add(','.join(lay.get('text-font', ['Noto Sans Regular'])))
    layers.append(l)
st['layers'] = layers
st['sources'] = {'openmaptiles': {'type': 'vector', 'tiles': ['mo://t/{z}/{x}/{y}'], 'minzoom': 10, 'maxzoom': 14,
                                  'attribution': '© OpenMapTiles © OpenStreetMap contributors'}}
st['glyphs'] = 'mo://g/{fontstack}/{range}'
st.pop('sprite', None)
json.dump(st, open(os.path.join(OUT, 'style.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

shutil.rmtree(os.path.join(OUT, 'glyphs'), ignore_errors=True)
n = 0
for fs in sorted(stacks):
    for r in ['0-255', '256-511', '8192-8447', '65024-65279', '65280-65535']:
        b = get(glyph_tmpl.replace('{fontstack}', urllib.parse.quote(fs)).replace('{range}', r))
        if b: n += 1; total += put(os.path.join(OUT, 'glyphs', fs.replace(' ', '-').replace(',', '_'), f'{r}.pbf'), b)
print('fonts', sorted(stacks), n, 'ranges')
print(f'total {total / 1e6:.2f} MB, style layers {len(layers)}')
