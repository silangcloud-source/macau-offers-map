"""Build the site's data from source/offers.csv (one row per offer) and the map shapes in tools/geo.
Usage, from the repository folder: python tools/build_site_data.py [offers.csv] [site folder]
Checks every row first and stops, changing nothing, if any row has a problem.
Writes data/offers.json, data/geo.json and icons.js. Offers outside their dates are kept; the page hides them by the phone's date.
Map positions come from source/places.csv (made by tools/geocode.py); an address missing there is listed but has no map dot."""
import collections, csv, datetime, json, math, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rank
from shapely.geometry import shape, mapping, box, LineString, Polygon
from shapely.ops import unary_union, polylabel

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); GEO_DIR = f'{HERE}/geo'
SRC = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/source/offers.csv'
SITE = sys.argv[2] if len(sys.argv) > 2 else ROOT
# ---------- geography ----------
G = {k: shape(v) for k, v in json.load(open(f'{GEO_DIR}/districts.geojson', encoding='utf-8')).items()}
PEN = list(G)[:8]
EN = {'筷子基·青洲': 'Fai Chi Kei', '黑沙環·祐漢·關閘': 'Areia Preta', '新橋·三盞燈·沙梨頭': 'San Kio',
      '高士德·雅廉訪·提督': 'Horta e Costa', '荷蘭園·東望洋·水坑尾': 'Tap Seac', '新馬路·大三巴': 'Senado',
      '新口岸·皇朝': 'NAPE', '南灣·西灣·下環': 'Nam Van', '氹仔': 'Taipa', '路氹城': 'Cotai', '路環': 'Coloane'}
AREAS = [('澳門半島', 'Peninsula', PEN), ('氹仔', 'Taipa', ['氹仔']), ('路氹城', 'Cotai', ['路氹城']), ('路環', 'Coloane', ['路環'])]
PLACES = json.load(open(f'{GEO_DIR}/places.json', encoding='utf-8'))
r5 = lambda v: round(v, 5)

def anchor(g):
    big = max(getattr(g, 'geoms', [g]), key=lambda p: p.area); p = polylabel(big, 0.0002); return [r5(p.x), r5(p.y)]
def bnds(g):
    a, b, c, d = g.bounds; return [[r5(a), r5(b)], [r5(c), r5(d)]]

# ---------- check the offers before writing anything ----------
KINDS = {'銀聯活動', '銀行優惠·可用銀聯付款', '銀行優惠·未寫明銀聯', '日常優惠·不限付款'}  # the last: shops, museums, government schemes that need no particular card; never another payment company's offer
RIVALS = re.compile(r'visa|master\s?card|萬事達|支付寶|alipay|微信支付|wechat pay|mpay|澳門通錢包|豐付寶錢包|太平洋|JCB|american express|美國運通', re.I)
AWAY = ['內地', '香港', '台灣', '海外']  # offers used outside Macau: listed in their own section, never on the map
# 場景: which part of a resident's week an offer belongs to; empty = not on the home page (still found by search). 合併: offers with the same words here
# and the same saving become one card. The rules for choosing are in README.md, 「精選」.
SCENES = {'每天': 'day', '食飯': 'eat', '日用': 'buy', '過關': 'go', '週末': 'fun', '聚餐': 'meal'}
BANKS = ['中銀', '工銀', '大豐', '大西洋', '國際', '滙豐']  # the short names the page uses; 「限銀行」 takes them, for an offer that several banks' cards can use but not all
# 不適用: when an offer does not run, parts joined with 、: 公眾假期 | 公眾假期及前夕 | 星期一 … 星期日 | 2027-02-05~2027-02-14 | 2026-12-31. 時段: from-to in whole hours, 21-24.
# words that make a reader guess: what is 指定? how much is 最高? The official page usually says; if it does not, tell people to ask the shop
VAGUE, vague = re.compile(r'尊享|獲享|獲贈|禮遇|低至.{1,3}折優惠|^(?!.*(滿|隨機)).*最高立減|指定(產品|商品|飲品|小食|甜品|服務)(?!.*先問)(?!優惠價)'), []
OFF = re.compile(r'公眾假期(及前夕)?|星期[日一二三四五六]|\d{4}-\d{2}-\d{2}(~\d{4}-\d{2}-\d{2})?')
ZONES = set(G) | {'全澳', '綫上', '待核', '筷子基·青洲·台山'} | set(AWAY)
def is_date(v):
    try: return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}', v)) and bool(datetime.date.fromisoformat(v))
    except ValueError: return False
D = list(csv.DictReader(open(SRC, encoding='utf-8-sig', newline='')))
updated = open(os.path.join(os.path.dirname(SRC), 'updated.txt'), encoding='utf-8').read().strip()
bad, seen = [], set()
if not is_date(updated): bad.append(f'updated.txt: "{updated}" is not a YYYY-MM-DD date')
for i, d in enumerate(D, start=2):  # row 1 is the header
    d = {k: (v or '').strip() for k, v in d.items()}; D[i - 2] = d
    at = f'row {i} ({d.get("活動名", "")[:24]})'
    for c in ['類別', '發起方', '活動名', '結束', '一句話簡介', '適用方式', '片區', '官方鏈接']:
        if not d.get(c) and not (c == '結束' and (d.get('類別') == '日常優惠·不限付款' or d.get('備註', '').startswith('長期安排'))): bad.append(f'{at}: 「{c}」 is empty')  # a museum's free entry has no end date
    if RIVALS.search(' '.join(d.get(c, '') for c in ('活動名', '一句話簡介', '適用方式'))): bad.append(f'{at}: names another payment company')
    if (d.get('類別') == '日常優惠·不限付款') != bool(re.match('任何付款方式|毋須付款', d.get('適用方式', ''))): bad.append(f'{at}: 日常優惠·不限付款 goes with 「任何付款方式」 or 「毋須付款」 in 「適用方式」, and only with them')
    if d.get('類別') == '銀行優惠·未寫明銀聯' and '銀聯' in d.get('適用方式', ''): bad.append(f'{at}: 「適用方式」 names 銀聯, so 「類別」 is 銀行優惠·可用銀聯付款')
    if d.get('類別') and d['類別'] not in KINDS: bad.append(f'{at}: 「類別」 must be one of {sorted(KINDS)}')
    for c in ['開始', '結束']:
        if d.get(c) and not is_date(d[c]): bad.append(f'{at}: 「{c}」 "{d[c]}" is not a YYYY-MM-DD date')
    if is_date(d.get('開始', '')) and is_date(d.get('結束', '')) and d['開始'] > d['結束']: bad.append(f'{at}: starts after it ends')
    for z in filter(None, d.get('片區', '').split('、')):
        if z not in ZONES: bad.append(f'{at}: unknown 片區 "{z}" (use 、 between several)')
    if d.get('場景') and d['場景'] not in SCENES: bad.append(f'{at}: 「場景」 must be empty or one of {list(SCENES)}')
    zs = set(filter(None, d.get('片區', '').split('、')))
    if zs & set(AWAY) and zs - set(AWAY): bad.append(f'{at}: 「片區」 mixes Macau and {"/".join(AWAY)}; an offer is either in Macau or outside it')
    for u in [d.get('官方鏈接', '')] + re.split(r'[\s；;、,]+', d.get('其他官方鏈接', '')):
        if u and not u.startswith(('https://', 'http://')): bad.append(f'{at}: link "{u[:40]}" is not a web address')
    if d.get('登記') and not d['登記'].startswith('https://'): bad.append(f'{at}: 「登記」 must be a web address (https://)')
    for t in filter(None, d.get('不適用', '').split('、')):
        if not OFF.fullmatch(t): bad.append(f'{at}: 「不適用」 "{t}" is not one of the forms in tools/build_site_data.py')
    if d.get('時段') and not re.fullmatch(r'\d{1,2}-\d{1,2}', d['時段']): bad.append(f'{at}: 「時段」 must look like 21-24')
    if set(filter(None, d.get('限銀行', '').split('、'))) - set(BANKS): bad.append(f'{at}: 「限銀行」 takes {"、".join(BANKS)}')
    for k, n in (('一句話簡介', 90), ('怎樣拿', 60), ('留意', 45)):  # one glance each; longer ones belong on the official page
        if len(d.get(k) or '') > n: bad.append(f'{at}: 「{k}」 is {len(d[k])} characters, at most {n}')
    if VAGUE.search(d.get('一句話簡介', '')): vague.append(f'{d.get("來源ID")} {d.get("活動名")}: {d["一句話簡介"]}')
    key = (d.get('官方鏈接'), d.get('活動名'), d.get('地點／地址'))
    if key in seen: bad.append(f'{at}: same offer as an earlier row')
    seen.add(key)
# 過關: shops near the three land ports that take part in an offer. 「名單核對」 is the day tools/fetch_ports.py last found the shop on the official list;
# 「到店核實」 is only for a day someone really paid there and the saving came off.
PORTS, PSRC = ['關閘', '青茂', '橫琴'], os.path.join(os.path.dirname(os.path.abspath(SRC)), 'ports.csv')
PR = list(csv.DictReader(open(PSRC, encoding='utf-8-sig', newline=''))) if os.path.exists(PSRC) else []
for i, r in enumerate(PR, start=2):
    at = f'ports.csv row {i} ({r["商戶"]})'
    if r['口岸'] not in PORTS: bad.append(f'{at}: 「口岸」 must be one of {PORTS}')
    if r['優惠來源ID'] not in {d['來源ID'] for d in D}: bad.append(f'{at}: no offer {r["優惠來源ID"]}')
    if not is_date(r['名單核對']) or r['到店核實'] and not is_date(r['到店核實']): bad.append(f'{at}: dates are YYYY-MM-DD')
if bad:
    print(f'{len(bad)} problem(s) in {SRC}; nothing was written:'); print('\n'.join('  ' + b for b in bad)); sys.exit(1)
os.makedirs(f'{SITE}/data', exist_ok=True)

macau = unary_union(list(G.values()))
# Macau's own area (land, its sea and the University of Macau campus): lit on the map; everything else is shaded.
# The official boundary lines come from the packed map (sar_boundary.json); the coast and the land border come from the district shapes.
_B = json.load(open(f'{GEO_DIR}/sar_boundary.json', encoding='utf-8'))['lines']
_ring = unary_union([LineString(l) for l in _B]).buffer(0.00015)  # closes the small gaps where tile pieces meet
_faces = [Polygon(i) for g in getattr(_ring, 'geoms', [_ring]) for i in g.interiors]
_faces = [f for f in _faces if f.area > 1e-5]  # keep the UM campus; the Hengqin port's Macau zone is a jagged piece inside one building, so it stays shaded
sar = unary_union(_faces).buffer(0.00015)
enclaves = unary_union(sorted(_faces, key=lambda f: f.area)[:-1]).buffer(0.00015)
_land = shape(json.load(open(f'{GEO_DIR}/land.geojson', encoding='utf-8')))
_rest = _land.difference(macau.buffer(0.00002))
zhuhai = max(getattr(_rest, 'geoms', [_rest]), key=lambda g: g.area).difference(enclaves)  # Zhuhai and Hengqin, minus Macau's enclaves
lit = unary_union([sar.difference(zhuhai), macau]).buffer(0).simplify(0.00002)
geo = {
    'districts': {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'properties': {'name': k, 'short': k.split('·')[0], 'en': EN[k], 'area': '澳門半島' if k in PEN else k},
         'geometry': mapping(G[k].simplify(0.00005))} for k in G]},
    'dAnchor': {k: anchor(G[k]) for k in G},
    'dBounds': {k: bnds(G[k]) for k in G},
    'areas': [{'name': n, 'en': en, 'districts': ds, 'anchor': anchor(unary_union([G[d] for d in ds])),
               'bounds': bnds(unary_union([G[d] for d in ds]))} for n, en, ds in AREAS],
    'borders': {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {}, 'geometry': mapping(
        unary_union([G[k].boundary.intersection(unary_union([G[j] for j in G if j != k]).buffer(0.00002)) for k in G]).simplify(0.00003))}]},
    'land': mapping(macau.simplify(0.00005)),
    'macau': bnds(macau),
    'mask': {'type': 'FeatureCollection', 'features': []},  # empty: only for pages still running the version that shaded outside Macau
    'lit': mapping(lit),
    'resorts': {k: [r5(v[0]), r5(v[1])] for k, v in PLACES.items() if k in
                ['上葡京', '新濠影滙', '新濠天地', '威尼斯人', '倫敦人', '巴黎人', '美獅美高梅', '銀河', '葡京人']},
}
json.dump(geo, open(f'{SITE}/data/geo.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------- offers ----------
DFIX = {'筷子基·青洲·台山': '筷子基·青洲'}
ORG = {'中國銀行澳門': '中銀', '大豐銀行': '大豐', '大西洋銀行': '大西洋', '工銀澳門': '工銀', '澳門國際銀行': '國際', '滙豐銀行澳門分行': '滙豐', '銀聯': '銀聯'}
RESORTS = [('上葡京', ['上葡京']), ('新濠影滙', ['新濠影滙', '新濠影匯', '影滙W', 'W酒店']), ('新濠天地', ['新濠天地', '摩珀斯', '頤居', '蘇濠']),
           ('威尼斯人', ['威尼斯人']), ('倫敦人', ['倫敦人']), ('巴黎人', ['巴黎人']), ('葡京人', ['葡京人']), ('美獅美高梅', ['美獅美高梅']),
           ('銀河', ['銀河']), ('百老匯', ['百老匯']), ('金沙度假區', ['金沙度假區'])]
def away_group(s):  # (group in the 澳門以外 section, icon)
    if re.search(r'留學|學費|繳費|交稅', s): return '留學·繳費', 'graduation-cap' if re.search(r'留學|學費', s) else 'receipt'
    if re.search(r'提款|取現|取款|提現|ATM', s): return '外地取錢', 'banknote'
    if re.search(r'貴賓室|保險', s): return '其他', 'plane'
    return '境外消費', 'fuel' if '加油' in s else ''
def kind_of(s):  # (category chip, icon)
    if re.search(r'藥房|藥行|藥業|醫院|醫療|體檢|牙科|診所', s): return '娛樂' if re.search(r'美容|美肌|抗衰', s) and not re.search(r'藥', s) else '購物', 'sparkles' if re.search(r'醫|體檢', s) else 'shopping-bag'
    if re.search(r'百貨|八佰伴|超市|超級市場|商場券|券包', s): return '購物', 'shopping-bag'
    if re.search(r'乘車|搭車|停車|公巴|巴士|的士|機票|航空|船票', s): return '出行', 'bus-front'
    if re.search(r'住宿|酒店套票|客房', s): return '出行', 'bed-double'
    if re.search(r'門票|樂園|劇|表演|演出|戲院|電影|影滙之星|蒲點|躍薈', s): return '娛樂', 'ticket'
    if re.search(r'水療|SPA|Spa|美容|護理|按摩|Beauty|健身|抗衰|美甲|髮|攝影館|藝術|工作室', s): return '娛樂', 'sparkles'
    if re.search(r'珠寶|鐘錶|首飾', s): return '購物', 'gem'
    if re.search(r'^泰|泰式|泰國菜|許留山', s): return '美食', 'utensils'  # Thai places and dessert chains with no food word in the name
    if re.search(r'餐|菜|食|飲|咖啡|[Cc]af[eé]|CAFE|茶|酒廊|酒吧|\b[Bb]ar\b|\bBAR\b|麵|餃|燒鵝|甜品|自助|火鍋|點心|廚|宴|軒|苑|閣|樓|坊|酒家|Lounge|LOUNGE|雪糕|蛋糕|麵包|餅|燒烤|排檔|飯|粥|海鮮|料理|烘焙|朱古力|咖喱|鍋|(?<!奶)粉(?!底)|牛肉|越南|拉麵|壽司|串燒|鴨|雞', s): return '美食', 'utensils'
    if re.search(r'商品|零售|購物|藥房|電器|超市|百貨|服飾|產品|商店|店|Sports|運動|數碼|攝影器材|時装|時裝|玉器|電腦|礦物|鞋|眼鏡|化妝|純露|護膚|玩具|BABY|Baby|行$', s): return '購物', 'shopping-bag'
    return '其他', 'credit-card'

# ---------- map places: one dot per building or venue (addresses within 25 m share it) ----------
PL_SRC = os.path.join(os.path.dirname(os.path.abspath(SRC)), 'places.csv')
PL = {}
if os.path.exists(PL_SRC):
    for r in csv.DictReader(open(PL_SRC, encoding='utf-8-sig')):
        if r['緯度'] and r['經度']: PL[r['地址']] = (float(r['經度']), float(r['緯度']), {'門牌': 'b', '場所': 'v', '街道': 's'}[r['精度']], re.sub(r'（.*?）$', '', r['依據']))
def metres(a, b): return math.hypot((a[0] - b[0]) * 103200, (a[1] - b[1]) * 110540)
def merchant_of(a):
    m = re.match(r'^(.{1,40}?)[：:]', a); n = m.group(1) if m else ''
    return re.sub(r'\s*[（(][^）)]{1,16}[）)]\s*$', '', n).strip()
def venue_name(n):
    m = re.sub(r'^澳門', '', n); m = re.sub(r'\s*[（(][^）)]*[）)]$', '', m); m = re.sub(r'(綜合度假村|娛樂場|酒店|購物廊)$', '', m)
    return m if len(m) >= 2 else n
CAT_NAMES = {'美食': 'utensils', '購物': 'shopping-bag', '娛樂': 'ticket', '出行': 'bus-front', '其他': 'credit-card'}  # optional 「類型」 column overrides the guess
CN = dict(zip('一二三四五六七八九', '123456789'))
def subject_of(n):
    """the merchant or venue an offer is about, used to match its photo (新八佰伴銀聯券包 -> 新八佰伴)"""
    n = re.sub(r'^\s*[「『]?', '', n); n = re.sub(r'(20\d\d年?)', '', n)
    n = re.split(r'(優惠|活動|賞味|消費|抽獎|立減|回贈|禮遇|計劃|體檢|迎新|專享|限時|折扣|套餐|指定|會員|雙倍|滿額|賞|·|•|\s-\s)', n)[0]
    n = re.sub(r'[（(][^）)]*[）)]', '', n).strip(' -–—「」『』')
    m = re.sub(r'銀聯.*$', '', n).strip()
    return m if len(m) >= 2 else n

def tag_of(s, name=''):
    """A short label for what the offer gives (88折, 滿100減20, 送100券...) and, where it can be compared, the most it saves in %."""
    if '抽獎' in name: return '抽獎', None
    cur = next((u for w, u in (('韓圜', '韓圜'), ('日圓', '日圓'), ('新台幣', '台幣')) if w in s), '')
    if cur:  # 5,000 won is not MOP5,000: the label carries the currency
        g, p = tag_of(s.replace('新台幣', '').replace('韓圜', '').replace('日圓', ''), name)
        m = re.search(r'減(\d+)$', g); return (f'減{int(m.group(1)):,}{cur}' if m else g), p
    t = re.sub(r'(等值)?(MOP|澳門元|HK\$|HKD|港幣|CNY|人民幣|RMB|\$)\s*|等值(?=\d)', '', s).replace(',', '')
    m = re.search(r'(\d+)[，,、\s]*原價\s*(\d+)', t)  # 套餐MOP62，原價MOP78: a set price, and how much it takes off
    if m and int(m.group(2)) > int(m.group(1)):
        a_, b_ = int(m.group(1)), int(m.group(2)); return f'{a_}元', round(100 - 100 * a_ / b_)
    m = re.search(r'買([一二三四五])送([一二])', t)
    if m: return m.group(0), None
    m = re.search(r'(低至)?\s*(\d{1,2}(?:\.\d)?|[一二三四五六七八九])\s*折', t)
    if m:
        n = CN.get(m.group(2), m.group(2)); v = float(n); v = v / 10 if v >= 10 else v
        return (m.group(1) or '') + f'{n}折', round(100 - v * 10)
    m = re.search(r'滿\s*(\d+)\D{0,5}?減\s*(\d+)', t)
    if m:
        a, b = int(m.group(1)), int(m.group(2)); return f'滿{a}減{b}', round(100 * b / a)
    if '隨機' in t and '減' in t:
        m = re.search(r'最高\s*(\d+)', t); return (f'最高減{m.group(1)}' if m else '隨機立減'), None
    if '免費入場' in t: return '免費', None
    if '半價' in t: return '半價', None
    m = re.search(r'最多\s*(\d+)\s*資助', t)
    if m: return f'資助{m.group(1)}', None
    if re.search(r'(免收|豁免)一成服務費', t): return '免服務費', None
    m = re.search(r'減\s*(\d+)', t) or re.search(r'(\d+)\s*立減', t)
    if m: return f'減{m.group(1)}', None
    m = re.search(r'(\d+(?:\.\d+)?)\s*%\D{0,4}回贈', t)  # 1.5%即時回贈: a share of the bill, not an amount
    if m: return f'回贈{m.group(1)}%', round(float(m.group(1)))
    m = re.search(r'回贈\D{0,6}?(\d+)', t) or re.search(r'(\d+)\D{0,4}回贈', t)
    if m: return ('回贈' if '最高' in t else f'回贈{m.group(1)}'), None
    if '回贈' in t: return '回贈', None
    m = re.search(r'(\d+)\D{0,3}(?:餐飲)?(?:消費|現金|購物)?(?:券|禮券)', t)
    if m and re.search(r'送|享|獲|贈|領', t):
        th = re.search(r'滿\s*(\d+)', t)
        again = re.search(r'再滿\s*(\d+)', t)  # the voucher needs a second bill: count both
        if th and again: return f'送{m.group(1)}券', round(100 * int(m.group(1)) / (int(th.group(1)) + int(again.group(1))))
        return f'送{m.group(1)}券', (round(100 * int(m.group(1)) / int(th.group(1))) if th and int(th.group(1)) > int(m.group(1)) else None)
    m = re.search(r'送\s*(\d+)[^，；。\d]{0,10}?(券|推廣錢)', t)  # 送200銀河度假餐飲券, 送300推廣錢
    if m: return f'送{m.group(1)}' + ('券' if m.group(2) == '券' else ''), None
    if re.search(r'券', t): return '送券', None
    if '抽獎' in t: return '抽獎', None
    if '迎新' in t: return '迎新禮', None
    if '獎賞' in t: return '獎賞', None
    if re.search(r'免(費|佣|工費|手續費)', t): return '免費', None
    if re.search(r'送|贈|獲享', t): return '送禮', None
    if re.search(r'特價|優惠價|套餐', t): return '優惠價', None
    return '優惠', None
WD = {c: i for i, c in enumerate('日一二三四五六')}
def days_of(s):
    """The weekdays an offer runs on (0 = Sunday), or None for every day: 逢週五至日, 逢週三、四休息, 週末除外."""
    m = re.search(r'逢(?:週|星期)([日一二三四五六])至(?:週|星期)?([日一二三四五六])', s)
    if m:
        a, b = WD[m.group(1)], WD[m.group(2)]; return sorted((a + i) % 7 for i in range((b - a) % 7 + 1))
    m = re.search(r'逢(?:週|星期)([日一二三四五六、]+)休息', s)
    if m: return sorted(set(range(7)) - {WD[c] for c in m.group(1) if c in WD})
    if re.search(r'週末[^；]*除外', s): return [1, 2, 3, 4, 5]
    return None
def off_of(t, wd):
    """「不適用」 → wd (weekdays it runs on), nh (1: not on public holidays, 2: nor the day before), bo (dates it stops)"""
    T = [x for x in t.split('、') if x]; out = {}
    no = {WD[x[2]] for x in T if x.startswith('星期')}
    if no or wd: out['wd'] = sorted(set(wd or range(7)) - no)
    if '公眾假期及前夕' in T: out['nh'] = 2
    elif '公眾假期' in T: out['nh'] = 1
    bo = [(x.split('~') * 2)[:2] for x in T if x[:2] == '20']
    if bo: out['bo'] = bo
    return out
def last_day(r):
    """an offer that is off on its last days really ends before them: 「至12月31日，12月31日除外」 would only confuse"""
    import datetime as D
    while r.get('bo') and any(a <= r['e'] <= b for a, b in r['bo']):
        a = next(a for a, b in r['bo'] if a <= r['e'] <= b); r['bo'] = [x for x in r['bo'] if x[0] != a]
        r['e'] = str(D.date.fromisoformat(a) - D.timedelta(1))
    if r.get('bo') == []: del r['bo']
def limits_of(t):
    """how many times one person can use it: d a day, w a week, m a month, t in all; from 每日2次, 每週限1次, 每月最多2次, 期內4次"""
    out = {}
    for k, w in (('d', '每日'), ('w', '每週'), ('m', '每月'), ('t', '期內')):
        m = re.search(w + r'(?:每人|每卡)?(?:最多|限)?\s*(\d+)\s*次', t)
        if m: out[k] = int(m.group(1))
    return out
def pay_of(p):
    """Who can pay this way: boc (needs Bank of China Macau), bank (another named bank's card) or any (any UnionPay card); and a short label."""
    if '任何付款方式' in p: return 'any', '不限付款方式'
    if p.startswith('毋須付款'): return 'any', '毋須用卡'
    if '銀聯' not in p and '中銀' not in p:  # the bank's terms name its own cards, not UnionPay
        m = re.search(r'大豐|大西洋|工銀|國際銀行|滙豐', p)
        if m: return 'bank', m.group(0) + ('信用卡' if '信用卡' in p else '卡')
    if '中銀' in p and kind_needed(p) == 'c': return 'boc', '中銀信用卡'
    if '中銀' in p:
        return 'boc', '中銀二維碼或卡' if '二維碼' in p and '卡' in p.replace('二維碼', '') and '用銀聯二維碼' not in p else '中銀卡' if '二維碼' not in p else '中銀二維碼'
    if re.search(r'大豐|豐付寶', p): return 'bank', '新申請大豐卡' if '新申請' in p else '大豐銀聯卡'
    if re.search(r'BNU|大西洋', p): return 'bank', '大西洋銀聯卡'
    if '工銀' in p: return 'bank', '工銀銀聯卡'
    if '國際銀行' in p: return 'bank', '國際銀行銀聯卡'
    if '滙豐' in p: return 'bank', '滙豐銀聯卡'
    if p.startswith(('澳門發行', '境外（含澳門）')): return 'any', '澳門發行的銀聯卡'  # cards issued in the mainland are left out, and many people here hold one
    if '乘車碼' in p and '拍卡' not in p: return 'any', '銀聯乘車碼'
    return 'any', '任何銀聯卡'
def kind_needed(p):  # c: a credit card, d: an ATM card, n: only for people who do not have one yet
    if '新申請' in p: return 'n'
    if '借記卡' in p and '信用卡' not in p: return 'd'
    if re.match(r'中銀銀聯信用卡', p) or '信用卡' in p and not re.search(r'二維碼|手機銀行|借記卡|BNU Pay|銀聯卡|銀行卡|中銀卡', p): return 'c'
    return ''
SPOTS, NOPLACE = [], set()
def spot(a):
    if a not in PL:
        if not re.match(r'^(網上|線上|綫上|全澳)', a): NOPLACE.add(a)
        return -1
    x, y, p, why = PL[a]
    for i, s_ in enumerate(SPOTS):  # one dot per building; one per venue (a resort's names within 300 m)
        same_venue = p == 'v' and any(q == 'v' and venue_name(w) == venue_name(why) for _, q, w in s_['m'])
        if metres(s_['ll'], (x, y)) < (300 if same_venue else 25):
            s_['m'].append((a, p, why)); return i
    SPOTS.append({'ll': (x, y), 'm': [(a, p, why)]}); return len(SPOTS) - 1
def spot_out(s_):
    m = s_['m']; ps = {p for _, p, _ in m}
    p = 'v' if 'v' in ps else 'b' if 'b' in ps else 's'
    shops = list(dict.fromkeys(merchant_of(a) for a, _, _ in m if merchant_of(a)))
    if p == 'v': name = venue_name(next(w for _, q, w in m if q == 'v'))
    elif len(shops) == 1: name = shops[0]
    else:
        bld = next((w for _, q, w in m if q == 'b' and not re.search(r'\d號$', w)), '')
        name = bld or (f'{shops[0]}（{len(shops)} 間）' if shops else '')
    name = re.sub(r'\s*[（(][^）)]*[）)]$', '', name) if not name.endswith('間）') else name  # 美景花園 (第一座 美麗閣) -> 美景花園
    # on the map every shop at a building is named, one per line (a resort keeps its own name: it has dozens)
    lab = '\n'.join(shops[:3]) + (f'\n+{len(shops) - 3} 間' if len(shops) > 3 else '') if p != 'v' and len(shops) > 1 else name
    return [round(s_['ll'][0], 6), round(s_['ll'][1], 6), p, name, lab]

# A row's title is the shop, never the campaign or the company form: 麗斯數碼有限公司 → 麗斯數碼, 景福珠寶優惠 → 景福珠寶,
# 新中央酒店（澳門） → 新中央酒店; a hotel's restaurant is named on its own, with the hotel as its venue.
def title_of(name, venue):
    t = re.sub(r'^[-－\s]+', '', name)
    t = re.sub(r'\s*[（(]澳門[）)]$', '', t)
    t = re.sub(r'有限公司$', '', t)
    t = t.replace('賞味之旅', '餐廳')
    if t.endswith('優惠'): t = subject_of(t) or t[:-2]
    m = re.match(r'^(?:澳門)?(.{2,6}?酒店)(.{2,})$', t)
    if not venue and m and '酒店' not in m.group(2): venue, t = m.group(1), m.group(2)
    return t.strip(), venue
rows = []
for d in D:
    if True:
        name = str(d['活動名']).strip(); venue = ''
        if ' - ' in name: name = name.split(' - ')[-1].strip()
        elif re.match(r'^[^\s-]{2,12}-\s*[^\s]', name) and not name.startswith('Z '):
            venue, name = name.split('-', 1)
        name, venue = title_of(name.strip(), venue.strip())
        name = re.sub(r'^銀聯[•·]', '', name)
        summ = str(d['一句話簡介'] or '').strip()
        dist = [DFIX.get(x, x) for x in str(d['片區'] or '').split('、') if x]
        addr = str(d['地點／地址'] or '').strip()
        hay = ' '.join([str(d['活動名']), addr, summ])
        # what the shop is comes from its name and the offer; addresses only as a last resort (菜園, 大樓 and 套餐 misled it)
        if d.get('類型') in CAT_NAMES: cat, icon = d['類型'], CAT_NAMES[d['類型']]
        elif '全澳' in dist and re.search(r'信用卡.*賞', str(d['活動名'])): cat, icon = '其他', 'credit-card'  # spend anywhere; the gift (a dining voucher) is not what it is about
        else:
            cat, icon = kind_of(' '.join([str(d['活動名']), summ]) + (' 行' if re.search(r'行$', name) else ''))
            if cat == '其他': cat, icon = kind_of(re.sub(r'樓|閣|苑|坊|軒|宴', '', hay))
        tag, pct = tag_of(summ, str(d['活動名']))
        el, pt = pay_of(str(d['適用方式']))
        if d.get('限銀行'): pt = d['限銀行'] + '銀聯卡'
        if '全澳' in dist and '二維碼' in str(d['適用方式']): icon = 'qr-code'
        if '綫上' in dist or '網上' in str(d['適用方式']): icon = 'globe'
        resorts = [n for n, keys in RESORTS if any(k in hay for k in keys)] if '路氹城' in dist else []
        branches = [b.strip() for b in re.split(r'[；;]', addr) if b.strip()]
        away = [z for z in AWAY if z in dist]
        grp, gicon = away_group(hay) if away else ('', '')
        if gicon: icon = gicon
        others = [u for u in re.split(r'[\s；;、,]+', str(d.get('其他官方鏈接') or '')) if u.startswith('http')]
        # a missing start date means the offer is already running
        rows.append({
            'id': str(d.get('來源ID') or len(rows)), 'k': {'銀聯活動': 'up', '日常優惠·不限付款': 'free'}.get(d['類別'], 'bank'),
            'org': ORG.get(d['發起方'], d['發起方']), 'orgFull': d['發起方'], 'n': name, 'v': venue.strip(), 'b': summ,
            's': str(d['開始'])[:10] if d['開始'] else '', 'e': str(d['結束'])[:10] if d['結束'] else '9999-12-31', 'pay': d['適用方式'], 'addr': branches,
            'd': [x for x in dist if x in G], 'all': '全澳' in dist, 'web': '綫上' in dist, 'tbc': '待核' in dist,
            'cat': cat, 'icon': icon, 'resorts': resorts, 'url': d['官方鏈接'], 'more': others,
            'pk': [] if away else [spot(b) for b in branches], 'x': away, 'g': grp,
            **({'sc': SCENES[d['場景']]} if d.get('場景') else {}), **({'mg': d['合併']} if d.get('場景') and d.get('合併') else {}),
            **off_of(str(d.get('不適用') or ''), days_of(summ)), **({'hr': [int(x) for x in d['時段'].split('-')]} if d.get('時段') else {}),
            **({'lim': limits_of(summ + '；' + str(d['備註']))} if d['類別'] != '日常優惠·不限付款' and limits_of(summ + '；' + str(d['備註'])) else {}),
            **({'hw': d['怎樣拿']} if d.get('怎樣拿') else {}), **({'nb': d['留意']} if d.get('留意') else {}),
            **({'rg': d['登記']} if d.get('登記') else {}), **({'bk': d['限銀行'].split('、')} if d.get('限銀行') else {}),
            't': tag, 'p': pct, 'el': el, 'pt': pt, 'sj': subject_of(name), **({'na': 1} if d['類別'] == '銀行優惠·未寫明銀聯' else {}),
            # offers for the holders of one card only (ids in data/cards.json)
            **({'cd': 'boc-sands'} if re.search(r'金沙卡|金沙旅享卡|金沙旅享信用卡', str(d['活動名']) + str(d.get('備註') or '')) else {}),
            **({'cd': 'tfb-ctm'} if '大豐CTM' in str(d['適用方式']) else {}), **({'cd': 'icbc-chimelong'} if '工銀長隆' in str(d['適用方式']) else {}), **({'kd': kind_needed(str(d['適用方式']))} if el != 'any' and kind_needed(str(d['適用方式'])) else {}),
            # HOT: ticked in the sheet's 重點 column (big draws, cash back on withdrawals…); rank.apply below adds the really big savings
            'hot': 2 if str(d.get('重點') or '').strip() in ('是', 'Y', 'y', '1') else 0,
        })
for r in rows: last_day(r)
rank.apply(rows)  # what to recommend: tools/rank.py
# one card for a venue's shops that share an offer (新濠天地's 11 restaurants, all 88折), so the list is not 11 identical rows
VG = collections.defaultdict(list)
for r in rows:
    if r['v'] and not r['x']: VG[(r['v'], r['b'], r['pay'], r['e'])].append(r)
for i, g in enumerate(x for x in VG.values() if len(x) >= 3):
    for r in g: r['vg'] = i

# ---------- share pages and calendar files ----------
# A chat app reads a link's preview from the page itself and runs no script, so each offer has a tiny page of its own:
# s/<id>.html shows the shop and the saving in the preview, then opens the offer in the site. s/<id>.ics is a phone reminder
# three days before the end. Offers merged into one card share s/g-<code>. All rebuilt each time; 404.html catches ended ones.
import html, zlib, datetime
BASE, OUT_S = 'https://silangcloud-source.github.io/macau-offers-map/', f'{SITE}/s'
def md(iso): return f'{int(iso[5:7])}月{int(iso[8:10])}日'
def short(n): return re.sub(r'(?<=..)(火鍋|餐廳|超自然空間)$', '', n)
def page(slug, title, desc, query):
    e = html.escape
    return f'''<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="澳門著數地圖（非官方）"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{BASE}img/share.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<script>location.replace('../?{query}')</script></head>
<body style="font:17px/1.6 system-ui;padding:24px"><p>{e(title)}</p><p><a href="../?{query}">打開優惠</a></p></body></html>
'''
def fold(line):  # calendar lines are at most 75 bytes
    out, cur = [], ''
    for c in line:
        if len((cur + c).encode()) > 73: out.append(cur); cur = ' '
        cur += c
    return '\r\n'.join(out + [cur])
def ics(slug, name, r):
    one = r['s'] == r['e']; d = datetime.date.fromisoformat(r['e']) - datetime.timedelta(0 if one else 3)  # a single evening: on the day itself
    title = name if one else f'{name}{"" if r["t"] == "免費" else "優惠"}{md(r["e"])}結束'
    q = lambda t: re.sub(r'([,;\\])', r'\\\1', t)
    return '\r\n'.join(map(fold, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//macau-offers-map//ZH', 'BEGIN:VEVENT', f'UID:{slug}-{r["e"]}@macau-offers-map',
        f'DTSTAMP:{d:%Y%m%d}T000000Z', f'DTSTART:{d:%Y%m%d}T100000', f'DTEND:{d:%Y%m%d}T101500', f'SUMMARY:{q(title)}', f'DESCRIPTION:{q(r["b"])}',
        f'URL:{BASE}s/{slug}.html', 'BEGIN:VALARM', 'ACTION:DISPLAY', f'DESCRIPTION:{q(title)}', 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'])) + '\r\n'
os.makedirs(OUT_S, exist_ok=True)
made = {}
def share(slug, name, r, query):
    deal = '' if r['t'] in ('', '優惠') else f'｜{r["t"]}'
    made[f'{slug}.html'] = page(slug, f'{name}{deal}', f'{r["b"]}。{"至" + md(r["e"]) if r["e"] < "9999" else "長期"}，{r["pt"] or r["pay"]}{"" if r["k"] == "free" else "可用"}。非官方整理，以官方條款為準。', query)
    if r['e'] < '9999': made[f'{slug}.ics'] = ics(slug, name, r)
MG = collections.defaultdict(list)
for r in rows:
    assert re.fullmatch(r'[A-Za-z0-9_-]+', r['id']), f'來源ID {r["id"]}: letters, digits, _ and - only'
    share(r['id'], r['n'], r, f'o={r["id"]}')
    if r.get('mg'): MG[(r['mg'], r['t'])].append(r)
for (mg, t), g in MG.items():
    if len(g) < 2: continue
    code = f'g-{zlib.crc32(f"{mg}|{t}".encode()):08x}'; names = list(dict.fromkeys(short(r['n']) for r in g))
    for r in g: r['gs'] = code
    share(code, '、'.join(names) if len(names) <= 4 else f'{"、".join(names[:2])}等 {len(names)} 間' if g[0]['x'] else mg, min(g, key=lambda r: r['e']), f'o={g[0]["id"]}&g=1')
# 過關前，看一眼: the crossing list has a page of its own to share, and a reminder every Friday at six
made['port.html'] = page('port', '過關前，看一眼', '去珠海之前，先看口岸附近哪些店用銀聯卡有減。每週更新，非官方整理，以官方條款為準。', 'go=port')
made['friday.ics'] = '\r\n'.join(map(fold, ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//macau-offers-map//ZH', 'BEGIN:VEVENT', 'UID:friday@macau-offers-map', 'DTSTAMP:20270101T000000Z',
    'DTSTART:20270101T180000', 'DTEND:20270101T181500', 'RRULE:FREQ=WEEKLY;BYDAY=FR', 'SUMMARY:過關前，看一眼', 'DESCRIPTION:週末去珠海之前，看看口岸附近哪些店用銀聯卡有減。',
    f'URL:{BASE}s/port.html', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:過關前，看一眼', 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'])) + '\r\n'
for f in os.listdir(OUT_S):
    if f not in made and re.fullmatch(r'[A-Za-z0-9_-]+\.(html|ics)', f): os.remove(f'{OUT_S}/{f}')
for f, t in made.items(): open(f'{OUT_S}/{f}', 'w', encoding='utf-8', newline='').write(t)
if vague: print(f'{len(vague)} unclear texts (say what, how much, or 「先問店員」):'); print('\n'.join('  ' + v for v in vague))
print('share pages', sum(f.endswith('.html') for f in made), 'calendar files', sum(f.endswith('.ics') for f in made))

# ---------- 最新活動: the day an offer became news (it began, or it was first listed here while still fresh) ----------
# source/added.csv keeps the day each offer was first listed; new ones are added to it here. The first import (2026-12-15) was not news in itself.
ADDED = os.path.join(os.path.dirname(os.path.abspath(SRC)), 'added.csv')
added = {r['來源ID']: r['首次收錄'] for r in csv.DictReader(open(ADDED, encoding='utf-8-sig'))} if os.path.exists(ADDED) else {}
day = datetime.date.fromisoformat
fresh = [r for r in rows if r['id'] not in added]
for r in fresh: added[r['id']] = datetime.date.today().isoformat()
if fresh:
    with open(ADDED, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f, lineterminator='\r\n'); w.writerow(['來源ID', '首次收錄']); w.writerows(added.items())
for r in rows:
    if r['s'] and (day(added[r['id']]) - day(r['s'])).days <= 30:
        r['nw'] = r['s'] if added[r['id']] <= '2026-12-15' else max(added[r['id']], r['s'])
print('listed for the first time', len(fresh), '| news today', sum('nw' in r and 0 <= (datetime.date.today() - day(r['nw'])).days < 14 for r in rows))

# ---------- 信用卡: every UnionPay card in source/unionpay_cards.csv; those introduced in data/cards.json keep their facts there ----------
SHORT = {'中國銀行澳門': '中銀', '工銀澳門': '工銀', '大豐銀行': '大豐', '大西洋銀行': '大西洋', '澳門國際銀行': '國際', '滙豐銀行澳門分行': '滙豐'}
bare = lambda s: re.sub(r'（[^）]*）|信用卡|卡$', '', s)
told = json.load(open(f'{SITE}/data/cards.json', encoding='utf-8'))['cards']
CL, found = [], set()
for r in csv.DictReader(open(os.path.join(os.path.dirname(os.path.abspath(SRC)), 'unionpay_cards.csv'), encoding='utf-8-sig')):
    m = next((c for c in told if c['bank'] == r['銀行'] and c['n'] == r['卡名']), None) or next((c for c in told if c['bank'] == r['銀行'] and '舊版' not in r['卡名'] and bare(c['n']) == bare(r['卡名'])), None)
    if m: found.add(m['id'])
    CL.append({'id': m['id'] if m else 'k' + format(zlib.crc32(f"{r['銀行']}|{r['卡名']}".encode()), '08x'), 'org': SHORT.get(r['銀行'], ''), 'bank': r['銀行'], 'n': r['卡名'], 'kind': r['類型'],
               'lv': r['等級'], 'cur': r['貨幣'], 'who': r['聯名／對象'], 'ok': r['申請'] == '可申請', 'url': r['官方頁'], 'at': r['核對日期']})
json.dump(CL, open(f'{SITE}/data/cardlist.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for g in json.load(open(f'{SITE}/data/cards.json', encoding='utf-8')).get('scenes', []): # the guide on the 信用卡 tab
    lost = [x['c'] for x in g['cards'] if x['c'] not in found] + [i for i in g['offers'] if i not in {r['id'] for r in rows}]
    over = [x['c'] for x in g['cards'] if x.get('e') and day(x['e']) < datetime.date.today()]
    if lost or over: print('guide', g['l'], '| not on the site:', lost, '| ended:', over)
print('cards', len(CL), 'with details', len(found), '| details with no row in the list:', [c['id'] for c in told if c['id'] not in found])

ports = [{'p': r['口岸'], 'n': r['商戶'], 'o': r['優惠來源ID'], 'b': r['分店'], 'w': r['位置'], 'a': r['地址（簡體，供複製）'], 'c': r['名單核對'], **({'v': r['到店核實']} if r['到店核實'] else {})} for r in PR]
hol = [l.split()[0] for l in open(os.path.join(os.path.dirname(os.path.abspath(SRC)), 'holidays.txt'), encoding='utf-8') if re.match(r'\d{4}-\d{2}-\d{2}', l)]
if hol and max(hol) < (datetime.date.today() + datetime.timedelta(60)).isoformat(): print('!! source/holidays.txt ends soon: add next year\'s public holidays')
live = {r['id'] for r in rows if (r['s'] or '') <= datetime.date.today().isoformat() <= r['e']}
print('port shops', len(ports), collections.Counter(x['p'] for x in ports), '| of offers running today', sum(x['o'] in live for x in ports))
json.dump({'updated': updated, 'offers': rows, 'places': [spot_out(x) for x in SPOTS], 'ports': ports, 'hol': hol}, open(f'{SITE}/data/offers.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

# ---------- icons (Lucide, ISC) ----------
NEED = ['search', 'refresh-cw', 'sliders-horizontal', 'navigation', 'info', 'chevron-left', 'chevron-right', 'x', 'clock', 'map-pin', 'arrow-up-right',
        'utensils', 'shopping-bag', 'ticket', 'bus-front', 'bed-double', 'sparkles', 'gem', 'qr-code', 'globe', 'credit-card', 'landmark',
        'hotel', 'wifi-off', 'search-x', 'locate-off', 'calendar-x', 'plane', 'banknote', 'graduation-cap', 'receipt', 'fuel', 'navigation-2', 'share',
        'house', 'map', 'list', 'user', 'bookmark', 'ellipsis', 'check', 'chevron-down', 'copy', 'calendar-plus', 'phone', 'compass']  # every name needs a file in tools/lucide
def inner(n):
    s = open(f'{HERE}/lucide/{n}.svg', encoding='utf-8').read()
    return s[s.index('>', s.index('<svg')) + 1: s.rindex('</svg>')].strip()
open(f'{SITE}/icons.js', 'w', encoding='utf-8').write('/* Lucide icons (ISC) */\nwindow.ICONS=' + json.dumps({n: inner(n) for n in NEED}, ensure_ascii=False) + ';\n')

import collections
print('map dots', len(SPOTS), collections.Counter(spot_out(x)[2] for x in SPOTS), '| addresses with no map position:', len(NOPLACE))
if NOPLACE and not os.path.exists(PL_SRC): print('  (no source/places.csv: run tools/geocode.py first)')
print('outside Macau', sum(1 for r in rows if r['x']), collections.Counter(r['g'] for r in rows if r['x']))
print('offers', len(rows), collections.Counter(r['k'] for r in rows), collections.Counter(r['cat'] for r in rows))
cot = [r for r in rows if '路氹城' in r['d']]
print('cotai', len(cot), collections.Counter(x for r in cot for x in (r['resorts'] or ['（無）'])))
print('no-resort sample', [r['n'] for r in cot if not r['resorts']][:12])
print('其他 sample', [r['n'] for r in rows if r['cat'] == '其他'][:20])
print('tags', collections.Counter(re.sub(r'\d+', 'N', r['t']) for r in rows).most_common(), '| comparable', sum(r['p'] is not None for r in rows))
print('pay', collections.Counter((r['el'], r['pt']) for r in rows).most_common())
print('venue cards', len({r['vg'] for r in rows if 'vg' in r}), 'holding', sum('vg' in r for r in rows), 'offers')
