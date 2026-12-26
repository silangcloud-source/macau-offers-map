"""Everyday prices (supermarkets, wet markets, fuel) and exchange rates -> data/life.json.   python -I -X utf8 tools/build_life.py [--no-fetch]

Runs the four readers side by side (the Consumer Council's public pages, the government's open data, UnionPay's daily rates;
about 45 requests in all) and joins what they wrote.
A reader that fails leaves its last file as it was, so the site keeps the older prices; the page itself hides them once they
are too old (fuel and wet markets 10 days, rates 14, price survey 21, a shop's specials when their month is over)."""
import json, os, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LIFE = os.path.join(ROOT, 'private', 'life')
OUT = os.path.join(ROOT, 'data', 'life.json')

def load(name):
    p = os.path.join(LIFE, name)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None

def main():
    failed = []
    if '--no-fetch' not in sys.argv:
        os.makedirs(LIFE, exist_ok=True)
        jobs = {n: subprocess.Popen([sys.executable, '-I', '-X', 'utf8', os.path.join(ROOT, 'tools', n)], stdout=subprocess.DEVNULL) for n in ('fetch_super.py', 'fetch_fuel.py', 'fetch_market.py', 'fetch_rate.py')}
        failed = [n for n, j in jobs.items() if j.wait()]
    s, f = load('super.json'), load('fuel.json')
    out = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {}
    if s:
        for x in s['specials']['shops']:
            notes = {i.pop('note', None) for i in x['items']}
            if len(notes) == 1 and None not in notes: x['note'] = notes.pop()  # e.g. 會員優惠, said once beside the shop
            elif notes - {None}: x['note'] = '部分為' + '、'.join(sorted(notes - {None}))
            x['items'] = [{k: i[k] for k in ('n', 'u', 'was', 'now')} for i in x['items'][:8]]  # the page shows eight
        out.update(read=s['read'], compare=s['compare'], specials=s['specials'])
    if f:
        rows = {}
        for x in f['rows']:
            n = x['brand']
            if ' - ' in n: n = n.replace(' - ', '（', 1) + '）'
            rows.setdefault(n, {'brand': n})[{'無鉛汽油': 'petrol', '低硫柴油': 'diesel'}[x['type']]] = [x['retail'], x['discount']]
        out['fuel'] = {'date': f['date'], 'url': f['url'], 'rows': [r for r in rows.values() if 'petrol' in r and 'diesel' in r]}
    for k in ('market', 'rate'):
        if load(k + '.json'): out[k] = load(k + '.json')
    if not out: sys.exit('nothing to write')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as h: json.dump(out, h, ensure_ascii=False, separators=(',', ':'))
    print('life.json:', len(out.get('compare', {}).get('items', [])), 'items', out.get('compare', {}).get('date'), '|', len(out.get('specials', {}).get('shops', [])), 'shops |', len(out.get('fuel', {}).get('rows', [])), 'fuel brands', out.get('fuel', {}).get('date'))
    print('market', out.get('market', {}).get('date'), '| rate', out.get('rate', {}).get('date'))
    if failed: sys.exit('not refreshed: ' + ', '.join(failed))

main()
