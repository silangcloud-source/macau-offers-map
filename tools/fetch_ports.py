"""Re-check source/ports.csv against the official lists of shops that take part.

Usage, from the repository folder: python -I -X utf8 tools/fetch_ports.py [--check]
For every row it looks the shop up on the list named in 「名單來源」 and, if it is still there, writes today's date in 「名單核對」
(--check writes nothing). A shop no longer on its list is printed as GONE: take the row out. New shops of the same brands near
a port are printed as NEW, for a person to add. 「到店核實」 is never touched: only a real visit fills it in.

名單來源:  gd:<activity>:<brand>  the Guangdong list UnionPay's mainland offers link to (「點擊查看詳情」 on the offer page)
          up:<offer code>         the list on the offer's own page at unionpayintl.com
Both answer a plain request, need no account and are read a few pages a week."""
import csv, datetime, json, os, re, sys, time, urllib.parse, urllib.request

F = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'source', 'ports.csv')
UA = {'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'}
def read(req):
    for n in range(3):
        try: return json.loads(urllib.request.urlopen(req, timeout=20).read())
        except Exception as e:
            if n == 2: raise
            time.sleep(2 * (n + 1))
def gd(act, brand):  # the city is written 珠海 for some brands and 珠海市 for others
    u = 'https://gd-hlg.chinaums.com/benefits/web-plat/customizeGdhlgMarketActvMerdtl/listMerdtlByActvID?appId=&deptId=1037626&originType=UNIONPAY'
    out = {}
    for area in ('珠海', '珠海市'):
        for page in range(1, 9):
            b = {'scene': '', 'brandName': brand, 'area': area, 'page': page, 'limit': 10, 'actvId': act, 'storeName': '', 'exgFld1': '', 'exgFld2': ''}
            p = read(urllib.request.Request(u, json.dumps(b).encode(), {**UA, 'Content-Type': 'application/json'})).get('page') or {}
            for m in p.get('list') or []: out[m['merAddress']] = m['storeName']
            time.sleep(.2)
            if not p.get('hasNextPage'): break
    return out
def up(code):
    out = {}
    for n in range(1, 9):
        q = urllib.parse.urlencode({'offerCode': code, 'languageId': 'cn', 'pageNumber': n, 'pageSize': 100})
        d = read(urllib.request.Request('https://www.unionpayintl.com/cardholderServ/serviceCenter/getStoreContents?' + q, headers=UA)).get('data') or []
        for m in d: out[m['sourceAddress'] or ''] = m['storeName']
        time.sleep(.2)
        if len(d) < 100: break
    return out
def key(a):  # street and number are what both spellings of an address share: 昌盛路72号
    m = re.search(r'([\u4e00-\u9fff]{2,6}(?:路|道|街))(\d+)号', re.sub(r'^.*?(?:香洲区|横琴新区|拱北口岸|拱北|合作区)', '', a)) or re.search(r'([\u4e00-\u9fff]{2,6}(?:路|道|街))(\d+)号', a)
    return m.group(1)[-3:] + m.group(2) if m else a
NEAR = re.compile(r'口岸|青茂|拱北|昌盛路|迎宾南路1\d{3}号|横琴')

def main():
    with open(F, encoding='utf-8-sig', newline='') as h: rd = csv.DictReader(h); rows, cols = list(rd), rd.fieldnames
    today, lists, gone = datetime.date.today().isoformat(), {}, 0
    for r in rows:
        src = r['名單來源']
        if src not in lists:
            kind, rest = src.split(':', 1)
            try: lists[src] = gd(*rest.split(':')) if kind == 'gd' else up(rest)
            except Exception as e: lists[src] = None; print('could not read', src, str(e)[:120])
        L = lists[src]
        if L is None: continue
        if key(r['地址（簡體，供複製）']) in {key(a) for a in L}: r['名單核對'] = today
        else: gone += 1; print('GONE', r['口岸'], r['商戶'], r['分店'], r['地址（簡體，供複製）'])
    have = {key(r['地址（簡體，供複製）']) for r in rows}
    for src, L in lists.items():
        for a, n in (L or {}).items():
            if '珠海' in a and NEAR.search(a) and key(a) not in have: print('NEW ', src.split(':')[-1], n, a)
    print(len(rows), 'rows,', gone, 'gone;', {s.split(':')[-1]: None if L is None else len(L) for s, L in lists.items()})
    if '--check' not in sys.argv:
        with open(F, 'w', encoding='utf-8-sig', newline='') as h: w = csv.DictWriter(h, cols, lineterminator='\r\n'); w.writeheader(); w.writerows(rows)
main()
