"""Place each offer address on the map.

Usage, from the repository folder:
    python -I tools/geocode.py <osm.json> [--nominatim N]

<osm.json> is an OpenStreetMap extract of Macau from the Overpass API (names, addresses and streets, `out center tags`).
Reads source/offers.csv and source/places.csv, and writes source/places.csv again with every address that is not
in it yet. Rows already there are kept as they are, so a hand correction stays. A row the script cannot place is
written with no position and 精度 = 未定位, for a person to fill in or leave off the map.

With --nominatim N, up to N addresses still unplaced are looked up on OpenStreetMap's Nominatim search, one per second
(its usage policy), sending only the address text.

精度 (precision) in places.csv:
    門牌   the building at that street number, or the named building or shop
    場所   a hotel, resort or mall the address names (the shop is somewhere inside)
    街道   only the street is known; the point is the middle of that street near the offer's districts
    未定位 not placed
"""
import csv, json, math, os, re, sys, time, urllib.parse, urllib.request
from shapely.geometry import Point, shape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OFFERS = os.path.join(ROOT, 'source', 'offers.csv')
PLACES = os.path.join(ROOT, 'source', 'places.csv')
GEO_DIR = os.path.join(ROOT, 'tools', 'geo')
FIELDS = ['地址', '緯度', '經度', '精度', '依據']

VAR = str.maketrans({'舖': '鋪', '綫': '線', '匯': '滙', '臺': '台', '裏': '里', '裡': '里', '峯': '峰', '麪': '麵', '着': '著', '宫': '宮', '恒': '恆', '邨': '村', '禦': '御',
                     '（': '(', '）': ')', '：': ':', '，': ',', '　': ' ', '－': '-', '—': '-', '–': '-'})
def norm(s):
    s = str(s or '').translate(VAR)
    return re.sub(r'[\s·．.,、\'"’()（）\[\]-]', '', s).lower()

# ---------- the OpenStreetMap extract ----------
SKIP = ('highway', 'place', 'boundary', 'landuse', 'natural', 'railway', 'waterway', 'route', 'public_transport', 'admin_level')
BIG = re.compile(r'酒店|渡假村|度假村|娛樂場|廣場|中心|名匯|購物|商場|天地|影滙|美高梅|葡京|新濠|銀河|金沙|威尼斯人|倫敦人|巴黎人|百老滙|回力|海立方|機場|碼頭')
def cjk(v):  # Macau names are "中文 Português": keep the Chinese part too
    m = re.match(r'^[^A-Za-z]+', v.strip())
    return m.group(0).strip() if m else ''

def latin(v):
    m = re.search(r'[A-Za-z].*$', v.strip())
    return m.group(0) if m else ''

def short(n):  # 澳門凱旋門酒店 -> 凱旋門: how addresses usually name a venue
    m = re.sub(r'^澳門', '', n); m = re.sub(r'(酒店|娛樂場|購物廊|購物中心)$', '', m)
    return m if len(m) >= 3 else n

# Venues that addresses name in a way the map's names do not contain: address text -> a name in the map data
ALIAS = {'金沙': '澳門金沙', '十三酒店': '十三皇宮', '回力海立方': '海立方娛樂場', '海立方': '海立方娛樂場', '天鑽': '天鑽', 'palazzoversace': '澳門范思哲酒店',
         '美高梅金殿': '澳門美高梅娛樂場', '聖地牙哥酒店': '聖地牙哥古堡酒店', '澳門美高梅': '澳門美高梅娛樂場', '天幕廣場': '澳門美高梅娛樂場', '美高梅大螢幕': '澳門美高梅娛樂場'}

def load_osm(path):
    els = json.load(open(path, encoding='utf-8'))['elements']
    places, by_addr, streets = [], {}, {}
    for e in els:
        t = e.get('tags', {})
        ll = (e['lon'], e['lat']) if 'lat' in e else ((e['center']['lon'], e['center']['lat']) if 'center' in e else None)
        if not ll: continue
        vals = [t[k] for k in t if k == 'name' or k.startswith('name:') or k in ('alt_name', 'official_name', 'old_name', 'short_name', 'brand')]
        names = {norm(v) for v in vals} | {norm(cjk(v)) for v in vals} | {norm(latin(v)) for v in vals}
        names |= {short(n) for n in names}
        names |= {norm(cjk(x)) for v in vals for x in re.split(r'[()（）]', v)}  # 威龍花園(第一座) is also 威龍花園
        names = {n for n in names if len(n) >= 2}
        if 'highway' in t:  # "高尾巷(高尾街)" also answers to 高尾街
            parts = {norm(cjk(x)) for v in vals for x in re.split(r'[()（）/]', v)}
            for n in names | {x for x in parts if len(x) >= 2}: streets.setdefault(n, []).append(ll)
            continue
        st, hn = t.get('addr:street', ''), t.get('addr:housenumber', '')
        if st and hn:
            keys = {norm(h) for h in re.split(r'[;,]', hn)}
            keys |= {norm(m.group(0)) for m in [re.match(r'\d+[A-Za-z]?', hn)] if m}
            for sn in {norm(st), norm(cjk(st))} - {''}:
                streets.setdefault(sn, []).append(ll)  # addressed buildings also show where a street runs
                for k in keys: by_addr.setdefault((sn, k), []).append(ll)
        if names and not any(k in t for k in SKIP):
            big = bool(BIG.search(' '.join(vals))) or t.get('tourism') == 'hotel' or t.get('shop') == 'mall' or t.get('amenity') == 'casino'
            places.append((names, ll, big, cjk(t.get('name', '')) or t.get('name', '')))
    return places, by_addr, streets


# ---------- parsing an address ----------
PREFIX = re.compile(r'^(中國)?(澳門)?(特別行政區)?(氹仔|路氹城|路氹|路環|新口岸區?|外港新?填海區|新填海區|南灣|澳門半島)?')
NUM = re.compile(r'^\s*(\d+[A-Za-z]?(?:\s*[-至及,]\s*\d*[A-Za-z]?)*)\s*號')
FLOOR = re.compile(r'(地下|地面層|地庫|\d+\s*樓|[一二三四五六七八九十]+樓|\d+層|[一二三四五六七八九十]+層|[A-Z]?\d+號|G\d|L\d|B\d|鋪|座|室|閣樓|大堂|內|側|入口|東翼|西翼|酒店大樓|餐廳大樓|主樓).*$')

def parse(addr, known):
    """-> merchant, branch, location text, street, number, building"""
    a = str(addr).strip()
    m = re.match(r'^(.{1,40}?)[：:]\s*(.+)$', a)
    merchant, loc = (m.group(1), m.group(2)) if m else ('', a)
    branch = ''
    b = re.search(r'[（(]([^）)]{1,16})[）)]\s*$', merchant)
    if b: branch = b.group(1); merchant = merchant[:b.start()].strip()
    loc = loc.translate(VAR).replace(' ', '')
    loc = re.sub(r',?中國澳門$', '', loc)
    loc = re.sub(r'^(中國)?(澳門)?(特別行政區)?', '', loc)
    street = num = ''; at = 0; cands = []
    for o in range(0, min(9, len(loc))):  # street names the map knows, at the start or after a district name
        for i in range(min(len(loc), o + 14), o + 2, -1):
            if not re.search(r'[()（）]', loc[o:i]) and norm(loc[o:i]) in known: cands.append((o, loc[o:i])); break
    if cands:  # "新馬路福隆新街10號" is at 福隆新街: prefer the street a number follows
        at, street = next((c for c in cands if NUM.match(loc[c[0] + len(c[1]):])), cands[0])
    rest = loc[at + len(street):] if street else PREFIX.sub('', loc)
    rest = re.sub(r'^[(（][^)）]{1,8}[)）]', '', rest)
    n = NUM.match(rest)
    if n: num = n.group(1).replace(' ', ''); rest = rest[n.end():]
    building = FLOOR.sub('', PREFIX.sub('', rest)).strip(',')
    return merchant, branch, loc, street, num, building


def dist_m(a, b):
    dx = (a[0] - b[0]) * 111320 * math.cos(math.radians(22.17)); dy = (a[1] - b[1]) * 110540
    return math.hypot(dx, dy)

def spread(lls): return max((dist_m(a, b) for a in lls for b in lls), default=0)
def mean(lls): return (sum(p[0] for p in lls) / len(lls), sum(p[1] for p in lls) / len(lls))


def main():
    osm_path = sys.argv[1]
    nomi = int(sys.argv[sys.argv.index('--nominatim') + 1]) if '--nominatim' in sys.argv else 0
    places, by_addr, streets = load_osm(osm_path)
    D = list(csv.DictReader(open(OFFERS, encoding='utf-8-sig')))
    have = {}
    if os.path.exists(PLACES):
        for r in csv.DictReader(open(PLACES, encoding='utf-8-sig')): have[r['地址']] = r
    gj = json.load(open(os.path.join(GEO_DIR, 'districts.geojson'), encoding='utf-8'))
    DIST = {k: shape(v).buffer(0.003) for k, v in gj.items()}
    DIST['筷子基·青洲·台山'] = DIST['筷子基·青洲']  # the old name
    VENUE = json.load(open(os.path.join(GEO_DIR, 'places.json'), encoding='utf-8'))

    todo = {}  # address -> the districts its offers list
    for d in D:
        if re.search(r'內地|香港|台灣|海外', d['片區']): continue  # outside Macau: not on the map
        zones = [z for z in re.split(r'[、,，]', d['片區']) if z in DIST]
        for a in re.split(r'[；;]', d['地點／地址'] or ''):
            a = a.strip()
            if a and a not in have and not re.match(r'^(網上|線上|綫上|全澳)', a): todo.setdefault(a, set()).update(zones)

    def inside(ll, zones):
        return not zones or any(DIST[z].contains(Point(ll)) for z in zones)

    def cluster(pts):  # the biggest group of points within 150 m of each other, if it holds most of them
        if not pts: return None
        best = max(pts, key=lambda p: sum(dist_m(p, q) < 150 for q in pts))
        grp = [q for q in pts if dist_m(best, q) < 150]
        return mean(grp) if len(grp) * 10 >= len(pts) * 6 else None

    def close(ll, near):  # near: the points of the address's street, if known
        return not near or min(dist_m(ll, q) for q in near) < 300

    def named_in(text, zones, near=None):
        """the longest map name (3+ characters) found in the address text, if its matches agree (within 150 m)"""
        t = norm(text); best = None
        for names, ll, big, _ in places:
            for n in names:
                if len(n) >= 3 and n in t and (not best or len(n) > len(best[0])) and inside(ll, zones) and close(ll, near):
                    best = (n, [], big)
        if not best: return None
        return by_exact(best[0], zones, near)

    def by_exact(n, zones, near=None):
        hits = [(ll, big, disp) for names, ll, big, disp in places if n in names and inside(ll, zones) and close(ll, near)]
        c = cluster([h[0] for h in hits])
        disp = min((h[2] for h in hits if h[2]), key=len, default=n)  # the map's own spelling, for the dot's label
        return (c, any(h[1] for h in hits), disp) if c else None

    def street_mid(st, zones):
        pts = [ll for ll in streets.get(norm(st), []) if inside(ll, zones)]
        return mean(pts) if pts else None

    def place(a, zones):
        merchant, branch, loc, st, num, bld = parse(a, streets)
        ll = prec = why = None
        smid = street_mid(st, zones) if st else None
        spts = [q for q in streets.get(norm(st), []) if inside(q, zones)] if st else []
        if st and num:
            first = re.match(r'\d+[A-Za-z]?', num)
            for key in [norm(num)] + ([norm(first.group(0)), re.match(r'\d+', num).group(0)] if first else []):
                c = cluster([p for p in by_addr.get((norm(st), key), []) if inside(p, zones)])
                if c: ll, prec, why = c, '門牌', f'{st}{num}號'; break
        if not ll:
            r = named_in(bld or loc, zones, spts) or (named_in(loc, zones, spts) if bld else None)
            if not r and spts and merchant:  # the shop itself on the map, on the address's street
                r = by_exact(norm(merchant + branch), zones, spts) or by_exact(norm(merchant), zones, spts)
            if not r:  # a distinctive building name (4+ characters) a little off the street the address names
                r = named_in(bld or loc, zones)
                if r and len(r[2]) < 4: r = None
            if r: ll, prec, why = r[0], '場所' if r[1] else '門牌', r[2]
        if not ll:
            for k, v in ALIAS.items():
                if norm(k) in norm(loc):
                    r = by_exact(norm(v), zones)
                    if r: ll, prec, why = r[0], '場所', v; break
        if not ll:
            for k, v in VENUE.items():
                if norm(k) in norm(a) and inside(v, zones): ll, prec, why = tuple(v), '場所', k; break
        if not ll and smid: ll, prec, why = smid, '街道', st
        return ll, prec or '未定位', why or '', (merchant, branch, st, num, bld)

    out = {}
    for a, zones in todo.items():
        zones = sorted(zones)
        ll, prec, why, parts = place(a, zones)
        if prec in ('未定位', '街道') and zones:  # the offer's district list may miss this branch: try all of Macau
            ll2, prec2, why2, _ = place(a, sorted(DIST))
            if prec2 != '未定位' and (prec == '未定位' or prec2 != '街道'): ll, prec, why = ll2, prec2, why2 + '（不在所列片區）'
        out[a] = (ll, prec, why, zones, parts)

    # Nominatim for what is left, one request a second, only the address text
    left = [a for a, v in out.items() if v[1] in ('未定位', '街道')]
    for a in left[:nomi]:
        merchant, branch, st, num, bld = out[a][4]
        q = '澳門 ' + (f'{st}{num}號' if st and num else bld or st)
        if len(q) < 5: continue
        url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(
            {'q': q, 'format': 'jsonv2', 'limit': 3, 'countrycodes': 'mo', 'accept-language': 'zh-Hant'})
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'offers-map-build/1.0'}), timeout=20) as r:
                res = json.loads(r.read())
        except Exception as e:
            print('nominatim', e); res = []
        time.sleep(1.1)
        for h in res:
            p = (float(h['lon']), float(h['lat']))
            print('  nominatim', q, '->', h.get('addresstype'), h.get('name'), round(p[0], 5), round(p[1], 5))
            if inside(p, out[a][3] or sorted(DIST)) and h.get('addresstype') not in ('road', 'suburb', 'city', 'city_district', 'neighbourhood', 'quarter', 'island', 'state', 'country'):
                out[a] = (p, '門牌', 'Nominatim: ' + q, out[a][3], out[a][4]); break

    rows = list(have.values())
    for a, (ll, prec, why, zones, _) in out.items():
        rows.append({'地址': a, '緯度': f'{ll[1]:.6f}' if ll else '', '經度': f'{ll[0]:.6f}' if ll else '', '精度': prec, '依據': why})
    rows.sort(key=lambda r: r['地址'])
    with open(PLACES, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, FIELDS); w.writeheader(); w.writerows(rows)
    from collections import Counter
    print('new addresses', len(out), Counter(v[1] for v in out.values()))
    print('all rows', len(rows), Counter(r['精度'] for r in rows))


if __name__ == '__main__':
    main()
