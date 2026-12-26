"""Prices in the eight wet markets, from the government's open data (市政署「街市貨品價格」, updated every day).

Run:  python -I -X utf8 tools/fetch_market.py        (standard library only; three small requests)

The dataset is 完全開放: free to use and pass on, as long as the page names 澳門特別行政區政府數據開放平台 and the date.
The portal hands every visitor the access code that its price feed asks for; it is read from there each time, so nothing is kept here.
Anything unexpected -> message on stderr, exit 1, nothing written.
"""
import json, os, sys, urllib.request

ID = '85c45d4a-0d00-409b-bf4d-a66f75827ab1'
PAGE = 'https://data.gov.mo/Detail?id=' + ID
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'private', 'life', 'market.json')
KINDS = {'7': '蔬菜', '5': '豬肉', '6': '牛肉', '1': '魚', '2': '魚', '4': '海鮮'}
SHORT = {'提督街市(紅街市)': '紅街市', '雀仔園街市': '雀仔園'}
ENOUGH = 4  # a thing sold in fewer markets than this has no "cheapest" worth saying

def get(url, head={}):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; price-reader/1.0)', **head})
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read())

def price(p):
    """per 司馬斤 (or per piece): the unit people buy in"""
    for u in (p.get('unitPrice2'), p.get('unitPrice1')):
        if u and u.get('price') not in (None, '') and u['unitId'] in ('1', '4'): return float(u['price']), {'1': '斤', '4': '隻'}[u['unitId']]

def main():
    d = get('https://api.data.gov.mo/datadir/detail/' + ID)['data']
    if d['info']['openType'] != 0: sys.exit('the dataset is no longer 完全開放: read its terms before using it')
    feed = get('https://api.data.gov.mo/api/' + str(d['apis'][0]['apiId']))['data']['apiPath']
    if not feed.startswith('https://iam.apigateway.data.gov.mo/'): sys.exit('the feed has moved: ' + feed)
    m = get(feed, {'Authorization': 'APPCODE ' + d['appCode']})
    names = {x['id']: SHORT.get(x['nameTc'], x['nameTc'].replace('街市', '')) for x in m['markets']}
    rows = {}
    for p in m['priceList']:
        v = price(p)
        if v and 0 < v[0] < 2000: rows.setdefault(p['goodsId'], []).append((v[0], names[p['marketId']], v[1]))
    items = []
    for g in m['goods']:
        l = sorted(rows.get(g['id'], [])); units = {x[2] for x in l}
        if g['categoryId'] not in KINDS or len(l) < ENOUGH or len(units) != 1: continue
        items.append({'id': g['id'], 'g': KINDS[g['categoryId']], 'n': g['nameTc'].replace('(', '（').replace(')', '）'), 'u': units.pop(), 'shops': [[n, v] for v, n, _ in l]})
    if len(items) < 25 or len(names) < 6: sys.exit(f'only {len(items)} goods in {len(names)} markets: the feed has changed')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({'date': m['date'], 'url': PAGE, 'items': items}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
    print('market:', m['date'], len(items), 'goods,', len(names), 'markets')

main()
