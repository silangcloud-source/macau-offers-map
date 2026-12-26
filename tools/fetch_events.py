"""Free things to do, from the government's events site 享澳門 (https://www.enjoymacao.mo). It only prints; the rows are written by hand.

Run:  python -I -X utf8 tools/fetch_events.py        (standard library only; one request)

First: the free events already in source/offers.csv (來源ID ev_<number>), with what changed or disappeared.
Then: other events of the next 30 days whose official page says 免費入場, for someone to pick from.
No terms for reuse were found: write only the facts (what, when, where) in our own words, link to the page, take no picture or text.
"""
import csv, datetime, html, json, os, re, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PAGE = 'https://www.enjoymacao.mo/zh/detail?id='
FREE = re.compile(r'免費入場|免費開放|免費對外開放|收費：免費|免費')

def main():
    a = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date(); b = a + datetime.timedelta(30)
    url = f'https://www.enjoymacao.mo/api/activities/list?page=1&pageSize=100&fromDate={a}&toDate={b}'
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; event-reader/1.0)'}), timeout=30) as r: L = json.loads(r.read())['data']['list']
    if len(L) < 5: sys.exit(f'only {len(L)} events: the feed has changed')
    text = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()
    ev = {}
    for e in L:
        s = e['sessions'] or [{}]; t = ' '.join(text(e.get(k)) for k in ('ticketDescription', 'ticketPrices', 'summary', 'content')) + ' ' + ' '.join(text(x.get('time')) for x in s)
        ends = [x.get('endDate') for x in s]
        ev[str(e['id'])] = {'n': text(e['title']), 'from': min((x.get('fromDate') or '' for x in s), default=''), 'to': '' if None in ends else max(ends), 'at': text(s[0].get('locationName')), 'day': text(str(e.get('date') or '')),
                            'll': (s[0].get('latitude'), s[0].get('longitude')), 'ticket': text(e.get('ticketDescription') or e.get('ticketPrices')), 'free': bool(FREE.search(t)), 't': t}
    rows = {r['來源ID'][3:]: r for r in csv.DictReader(open(os.path.join(ROOT, 'source', 'offers.csv'), encoding='utf-8-sig', newline='')) if r['來源ID'].startswith('ev_')}
    print('== 已收錄')
    for i, r in rows.items():
        if r['結束'] and r['結束'] < str(a): continue
        e = ev.get(i); end = r['結束'] or ''
        print(i, r['活動名'], '|', 'GONE from the feed: open the page and check' if not e else 'ok' if e['free'] and e['to'] == end else f'CHECK: the feed says to {e["to"] or "no end"}, free {e["free"]}; the row says {end or "no end"}')
    print('== 可以考慮（免費）')
    for i, e in ev.items():
        if e['free'] and i not in rows: print(f'{i} {e["n"]} | {e["from"]} – {e["to"] or "長期"} | {e["day"]} | {e["at"]} | {e["ll"][0]},{e["ll"][1]} | {e["ticket"] or "免費寫在內文"} | {PAGE}{i}\n    {e["t"][:160]}')

main()
