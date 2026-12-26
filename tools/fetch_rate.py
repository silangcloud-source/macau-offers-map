"""What foreign money is worth in MOP at UnionPay's daily rate, for the 「約 MOP」 beside offers abroad.

Run:  python -I -X utf8 tools/fetch_rate.py        (standard library only; at most seven small requests)

Reads the day's file behind https://www.unionpayintl.com/cn/rate/ (none is made on some days: then the last one before it).
No terms for passing the table on were found, so only six rounded figures are kept, the page says 約 and links to the official page.
Anything unexpected -> message on stderr, exit 1, nothing written.
"""
import datetime, json, os, sys, urllib.error, urllib.request

PAGE = 'https://www.unionpayintl.com/cn/rate/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'private', 'life', 'rate.json')
SANE = {'CNY': (.9, 1.6), 'HKD': (1, 1.07), 'TWD': (.15, .4), 'JPY': (.03, .1), 'KRW': (.003, .012), 'THB': (.15, .4)}

def main():
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date()
    for back in range(7):
        day = today - datetime.timedelta(back)
        req = urllib.request.Request(f'https://www.unionpayintl.com/upload/jfimg/{day:%Y%m%d}.json', headers={'User-Agent': 'Mozilla/5.0 (compatible; price-reader/1.0)'})
        try:
            with urllib.request.urlopen(req, timeout=30) as r: d = json.loads(r.read()); break
        except urllib.error.HTTPError as e:
            if e.code != 404: raise
    else: sys.exit('no rates in the last seven days')
    mop = {x['transCur']: float(f'{float(x["rateData"]):.4g}') for x in d['exchangeRateJson'] if x['baseCur'] == 'MOP' and x['transCur'] in SANE}
    odd = [c for c, (a, b) in SANE.items() if not a < mop.get(c, 0) < b]
    if odd: sys.exit(f'rates missing or far off: {odd} {mop}')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({'date': d['curDate'], 'url': PAGE, 'mop': mop}, open(OUT, 'w', encoding='utf-8'))
    print('rate:', d['curDate'], mop)

main()
