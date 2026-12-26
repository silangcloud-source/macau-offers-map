"""Which offers the site recommends: things residents really use, or savings that are really big. Everything else stays in search and the lists.

Used by tools/build_site_data.py. Run it alone to review the result:  python -I -X utf8 tools/rank.py [--all]

Two numbers for each offer, both 0-100:
  interest  how often a resident meets this kind of thing (KINDS below, 1-5, times 20). Food is the largest thing a Macau household pays for after
            housing: 24.7% of MOP38,115 a month (DSEC, Household Income and Expenditure Survey 2023/2024). The other weights are our own judgement:
            the site collects nothing about its visitors.
  force     what one ordinary visit saves: half for the share of the bill, half for the money itself, so that 5折 on a CNY2 bus ride is not
            taken for a big offer. A cap (最多減10) counts, and a saving that is not certain (低至, 指定, 隨機, a voucher for next time) counts for less.
  rk = the average of the two, plus a little when any UnionPay card will do or there are many branches, less for resident benefits that need no
       UnionPay card: they stay, after the UnionPay offers.
       Offers the sheet ticks in 重點 are placed high by hand.

rc says whether to recommend it. A saving under MOP5 a visit is never recommended, nor anything that means paying more than MOP1,500 at once.
  2  a big saving (force 75) on something people do buy (interest 2 and up): marked HOT, also when it is not one of the everyday situations
  1  an everyday thing (interest 4-5) with force 35 (30 when any UnionPay card will do), or force 55 on something bought now and then (2-3)
  0  the rest: only found by search, in the lists and under 其餘
Shops merged into one card (合併) share the best of their scores."""
import json, math, os, re, sys

# kind, interest 1-5, what an ordinary visit costs in MOP (our estimate), the words that tell it. The first line that fits wins.
KINDS = [
    ('anyshop', 5, 100, r'^全澳掃碼付款'),
    ('subsidy', 3, 700, r'^醫療券'),
    ('cash', 2, 3000, r'提款|取錢'),
    ('campaign', 1, 6000, r'簽賬|消費賞|消費享|大抽獎|迎新|購物賞|轎車接送|海外消費'),
    ('jewel', 1, 3000, r'珠寶|玉器|翡翠|首飾|鐘錶|錶款|黃金|Jewelry|鑽|水晶|礦物|中古'),
    ('spa', 1, 800, r'水療|美容|按摩|美肌|美甲|護膚|抗衰|個人護理|繆斯美容|身體護理'),
    ('health', 2, 1000, r'體檢|醫院|醫療中心|物理治療'),
    ('gym', 1, 5000, r'健身'),
    ('fuel', 3, 300, r'入油|加油|油站'),
    ('taxi', 3, 40, r'的士|叫車'),
    ('parking', 4, 12, r'停車'),
    ('ride', 5, 12, r'公巴|公交|搭車|地鐵|輕軌|乘車碼'),  # there and back
    ('ferry', 3, 200, r'飛航|船票'),
    ('topup', 3, 500, r'增值'),
    ('electronics', 2, 1500, r'家電|數碼|電器|電腦|相機|攝影|豐澤'),
    ('stay', 1, 1000, r'住宿|客房|套票'),
    ('trip', 2, 800, r'^Klook|免稅'),
    ('online', 4, 80, r'拼多多'),
    ('snack', 5, 20, r'便利店|輕食'),
    ('hotpot', 4, 300, r'火鍋|麻辣鍋|無老鍋|壽喜燒'),
    ('drink', 5, 35, r'喜茶|奈雪|茶飲|水果茶|茶聊|咖啡(?!廳|及酒廊)|鮮芋仙|雪糕|哈根達斯|許留山|飲品9折|星巴克'),
    ('bakery', 4, 60, r'餅店|餅家|烘焙|好利來|蛋糕|蛋撻|牛油糕|曲奇'),
    ('super', 5, 200, r'超市|食品市場|大潤發|Emart|凍肉'),
    ('baby', 4, 250, r'BABY HOUSE|母嬰|奶粉|好媽咪'),
    ('pharmacy', 4, 150, r'藥房'),
    ('museum', 3, 40, r'博物館'),
    ('event', 3, 60, r'免費入場'),
    ('ticket', 3, 300, r'門票|樂園|空間|高空|水舞間'),
    ('sport', 3, 400, r'運動|GigaSports|SPORTS'),
    ('variety', 4, 60, r'名創優品|雜貨|生活百貨'),
    ('department', 4, 400, r'百貨|新八佰伴|三越|SOGO|唐吉訶德|購物'),
]
MEAL = {'eat': (5, 120), 'resort': (3, 500), 'dine': (4, 250)}
CN = dict(zip('一二三四五六七八九', range(1, 10)))
num = lambda s: int(s.replace(',', ''))

def kind_of(o):
    t = o['n'] + ' ' + o['v'] + ' ' + o['b']
    food = o['cat'] == '美食'
    if o.get('sc') == 'meal': return ('resort', *MEAL['resort'])
    for k, i, spend, words in KINDS:
        if food and k in ('campaign', 'jewel', 'spa', 'health', 'stay', 'cash', 'department', 'ticket', 'baby', 'variety', 'sport'): continue
        if re.search(words, o['n'] if k in ('anyshop', 'subsidy', 'trip', 'baby', 'drink') and not food else t): return k, i, spend
    if food:
        k = 'resort' if o['resorts'] or o.get('sc') == 'meal' or re.search(r'酒店|酒廊|扒房', t) else 'eat' if o.get('sc') == 'eat' or not o['x'] else 'dine'
        return (k, *MEAL[k])
    return ('shop', 2, 300) if o['cat'] == '購物' else ('other', 1, 300)

def saving_of(o, spend):
    """→ (money off one ordinary visit in MOP, what it takes to get that, what the visit would cost without the offer). Foreign money is close enough to MOP for ranking, except yen, won, NT$."""
    b, t = re.sub(r'\s', '', o['b']), o.get('t') or ''
    rate = 1 / 18 if '日圓' in b else 1 / 170 if '韓圜' in b else 1 / 4 if '新台幣' in b else 1
    first = re.split(r'[；;]', b)[0]
    m = re.search(r'滿(?:等值)?(?:MOP|HK\$|CNY|RMB|新台幣)?([\d,]+)', first); need = num(m.group(1)) * rate if m else 0
    m = re.search(r'最(?:多|高)減(?:MOP|HK\$|CNY)?([\d,.]+)|最高(?:MOP|HK\$|CNY)([\d,.]+)', b); cap = float((m.group(1) or m.group(2)).replace(',', '').rstrip('.')) * rate if m else None
    pay = max(spend, need)
    m = re.search(r'(\d+)[，,、]?原價(?:MOP)?([\d,]+)', b.replace('MOP', '').replace(',', ''))
    bill = 0
    if m: pay = num(m.group(1)); bill = num(m.group(2)); off = bill - pay            # a set price beside the usual one
    elif re.match(r'買([一二三四五])送([一二])', t):
        m = re.search(r'原價每位(?:MOP)?([\d.]+)', b); x, y = CN[t[1]], CN[t[3]]; bill = (float(m.group(1)) if m else spend / 2) * (x + y); off = bill * y / (x + y); pay = bill - off
    elif t == '半價': off = pay * .5
    elif t == '免費' and '入場' in b: off = pay
    elif re.search(r'折$', t): off = pay * (o['p'] or 0) / 100
    elif re.match(r'最高減', t): off = (cap or 0) * .4                             # 隨機減: nobody gets the top every time
    elif re.match(r'滿[\d,]+減', t): off = num(re.search(r'減([\d,]+)', t).group(1)) * rate
    elif re.match(r'送[\d,]+券', t): off = num(re.search(r'\d[\d,]*', t).group(0)) * (1 if o['k'] == 'free' else .6)  # only worth it to those who come back
    elif re.match(r'(減|回贈|送)[\d,]+', t) and '%' not in t: off = num(re.search(r'\d[\d,]*', t).group(0)) * rate
    elif '%' in t: off = pay * (o['p'] or 0) / 100
    elif t == '送券': off = pay * .08
    elif t in ('送禮', '優惠價', '優惠', '免服務費', '免費'): off = pay * .04
    else: off = 0
    if cap is not None: off = min(off, cap)
    if t.startswith('低至'): off *= .7
    if re.search(r'指定(產品|商品|飲品|醫療)|精選|點心類', b): off *= .8
    return off, pay, bill or pay

def rank(o):
    kind, interest, spend = kind_of(o)
    off, pay, bill = saving_of(o, spend)
    force = 50 * min(off / bill / .4, 1) + 50 * min(math.log1p(off) / math.log1p(150), 1) if off > 0 else 0
    if pay > spend * 2.5: force *= .7   # has to buy far more than usual to get it
    rk = interest * 10 + force / 2 + (4 if o['el'] == 'any' else 0) + min(len(o['addr']), 6) * .5 - (20 if o['k'] == 'free' else 0)
    rc = 0 if off < 5 or pay > 1500 or interest < 2 else 2 if force >= 75 and o['k'] != 'free' else int(force >= (55 if interest < 4 else 30 if o['el'] == 'any' else 35))
    return {'ki': kind, 'rk': round(rk), 'fs': round(force), 'rc': rc}, off, bill

def apply(rows):
    """adds ki, rk, fs and rc to every row, and the HOT mark: 2 = ticked by hand, 1 = at least a quarter off and MOP50 a visit, whatever it is on"""
    G = {}
    for o in rows:
        r, off, bill = rank(o); hand = o['hot'] == 2
        if hand: r['rk'], r['rc'] = max(r['rk'], 75), 2
        o.update(r); o['hot'] = 2 if hand else int(off >= 50 and off / bill >= .25 and o['k'] != 'free')
        if o.get('mg'): G.setdefault((o['mg'], o['t']), []).append(o)
    for l in G.values():
        rk, rc = max(o['rk'] for o in l), max(o['rc'] for o in l)
        for o in l: o['rk'], o['rc'] = rk, rc

if __name__ == '__main__':
    F = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'offers.json')
    L = json.load(open(F, encoding='utf-8'))['offers']
    R = sorted(((rank(o), o) for o in L), key=lambda x: (-x[0][0]['rc'], -x[0][0]['rk']))
    n = sum(r[0]['rc'] > 0 for r, _ in R); print(f'{len(L)} offers, {n} recommended')
    seen = set()
    for (r, off, bill), o in R:
        if r['rc'] < 2 and not o.get('sc') and '--all' not in sys.argv: continue
        k = (o.get('mg') or o['n'], o.get('t'));
        if k in seen: continue
        seen.add(k)
        print(f"{r['rc']} {r['rk']:3} 力度{r['fs']:3} {r['ki']:10} {o.get('sc') or '':4} 省{off:6.1f}/{bill:<6.0f} {o.get('mg') or o['n'][:18]} | {o.get('t')} | {o['b'][:40]} | {o['el']}")
