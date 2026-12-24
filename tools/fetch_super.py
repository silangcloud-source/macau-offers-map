#!/usr/bin/env python3
"""每週讀取消費者委員會公開物價資料，寫出 super.json。

用法：python -I -X utf8 fetch_super.py [--cache DIR]
  --cache DIR  開發用：先讀 DIR 內已存的原始回應，沒有才向網站讀取並存入 DIR。
貨品清單在同一資料夾的 staples.csv（id,組別,顯示名,容量），可手動修改。
任何異常都會以代碼 1 結束，不會改動舊的 super.json。
"""
import csv
import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "private", "life", "super.json")
STAPLES = os.path.join(HERE, "..", "source", "staples.csv")
APP = "https://consumer-api03.dsedt.gov.mo/app/supermarket"
PAGE = "https://consumer.dsedt.gov.mo/commodity/price_station_type.aspx?lang=zh&type="
MACAU = dt.timezone(dt.timedelta(hours=8))
MAX_REQUESTS = 45
PAUSE = 1.0
GROUPS = ("米油", "奶類奶粉", "麵食早餐", "調味罐頭", "飲品", "紙品清潔", "個人護理", "嬰兒")
MIN_COMPARE, MIN_CHAINS_PER_ITEM, MIN_SPECIAL_SHOPS = 15, 4, 5
PRICE_MIN, PRICE_MAX = 1, 2000
MAX_AGE_DAYS = 21          # 每週物價若超過三星期沒有更新，視為異常
PER_SHOP, PER_GROUP = 15, 4


class Problem(Exception):
    """資料與預期不符：停止，保留舊檔。"""


def need(ok, message):
    if not ok:
        raise Problem(message)


class Reader:
    def __init__(self, cache=None):
        self.cache, self.requests, self.last = cache, 0, 0.0

    def get(self, url):
        path = None
        if self.cache:
            os.makedirs(self.cache, exist_ok=True)
            path = os.path.join(self.cache, hashlib.sha1(url.encode()).hexdigest()[:16] + ".txt")
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    return f.read()
        need(self.requests < MAX_REQUESTS, f"請求次數超過上限 {MAX_REQUESTS}")
        wait = PAUSE - (time.monotonic() - self.last)
        if self.requests and wait > 0:
            time.sleep(wait)
        self.requests += 1
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            need(r.status == 200, f"HTTP {r.status}: {url}")
            text = r.read().decode("utf-8")
        self.last = time.monotonic()
        if path:
            with open(path, "w", encoding="utf-8") as f:
                f.write(text)
        return text

    def page(self, url):
        """頁面內嵌的資料（__NEXT_DATA__）。"""
        m = re.search(r'id="__NEXT_DATA__"[^>]*>(.*?)</script>', self.get(url), re.S)
        need(m, f"頁面版面已改，找不到內嵌資料：{url}")
        return json.loads(m.group(1))["props"]["pageProps"]


def say(message):
    print(message, file=sys.stderr)


def number(value):
    """純數字才回傳數值；「買2件88折」「11.5/3件」之類回傳 None。"""
    text = str(value).strip()
    if not re.fullmatch(r"\d+(\.\d+)?", text):
        return None
    n = round(float(text), 2)
    return int(n) if n == int(n) else n


def sane(price, where):
    need(PRICE_MIN <= price <= PRICE_MAX, f"價錢超出合理範圍：{where} = {price}")
    return price


# ---------- 同一件貨，邊間平（每週物價調查） ----------

def letters(text):
    return re.sub(r"[\W_]", "", text).lower().replace("公升", "升")


def load_staples():
    with open(STAPLES, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    need(rows, "staples.csv 沒有內容")
    for r in rows:
        need(set(r) == {"id", "組別", "顯示名", "容量"} and all(r.values()), f"staples.csv 有欄位不對：{r}")
        need(r["組別"] in GROUPS, f"staples.csv 組別不對：{r['組別']}")
    need(len({r["id"] for r in rows}) == len(rows), "staples.csv 有重複的 id")
    return rows


def chain_prices(groups, label):
    """每間超市一行。[名稱, 最低價, 是否特價, (分店不同價時加「起」)]"""
    chains = []
    for g in groups:
        branches = []
        for b in g["supermarkets"]:
            if b["price"] in (None, "", 0, "---"):      # 調查當刻缺貨
                continue
            price = number(b["price"])
            need(price is not None, f"{label} 出現非數字價錢：{b['price']}")
            flag = b.get("flag") or ""
            need(set(flag) <= set("*#+"), f"{label} 出現未知標記：{flag}")
            branches.append((sane(price, label), flag))
        if branches:
            chains.append((g["group_name_cn"].strip(), branches))
    # 「#」加大裝、「+」附贈品：與其他店不是同一份量，只保留多數超市的那一種。
    kind = lambda flag: "".join(sorted(set(flag) - {"*"}))
    votes = [kind(min(bs)[1]) for _, bs in chains]
    usual = max(sorted(set(votes)), key=votes.count) if votes else ""
    shops = []
    for name, branches in chains:
        same = [(p, f) for p, f in branches if kind(f) == usual]
        if not same:
            say(f"  略去 {label}／{name}：包裝標記與其他超市不同")
            continue
        low = min(p for p, _ in same)
        row = [name, low, int(any(p == low and "*" in f for p, f in same))]
        if any(p != low for p, _ in same):
            row.append("起")
        shops.append(row)
    return sorted(shops, key=lambda r: r[1])


def build_compare(reader, today):
    found = []
    for r in load_staples():
        label = f"{r['id']} {r['顯示名']}"
        page = reader.page(f"{APP}/supermarketlist_pricerange?item={r['id']}&lang=cn")
        item = page["item"]
        if not item:
            say(f"  略去 {label}：消委會已沒有這件貨")
            continue
        official = letters(item["name_cn"] + item["quantity_cn"])
        if letters(item["quantity_cn"]) != letters(r["容量"]) or not set(letters(r["顯示名"])) <= set(official):
            say(f"  略去 {label}：與消委會現時的「{item['name_cn']} {item['quantity_cn']}」不符，請更新 staples.csv")
            continue
        shops = chain_prices(page["groups"], label)
        if len(shops) < MIN_CHAINS_PER_ITEM:
            say(f"  略去 {label}：只有 {len(shops)} 間超市有價")
            continue
        if shops[-1][1] > shops[0][1] * 4:
            say(f"  略去 {label}：最貴與最平相差逾四倍，疑似資料錯誤")
            continue
        found.append((page["updateDate"][:10], {"id": int(r["id"]), "g": r["組別"], "n": r["顯示名"],
                                                "u": r["容量"], "shops": shops}))
    need(found, "沒有任何可比較的貨品")
    latest = max(d for d, _ in found)
    age = (today - dt.date.fromisoformat(latest)).days
    need(0 <= age <= MAX_AGE_DAYS, f"物價調查日期不合理：{latest}")
    items = [i for d, i in found if d == latest]
    need(len(items) >= MIN_COMPARE, f"可比較的貨品只有 {len(items)} 件，少於 {MIN_COMPARE}")
    return {"date": latest, "url": PAGE + "t1", "items": items}


# ---------- 當月優惠（優惠情報站） ----------

WAS_MAX = 180              # 原價高過這個數的不當作日常用品
# 不展示：酒、煙、初生嬰兒奶粉、送禮及貴價補品、寵物、保健品，以及貨名有錯字、件數不明的。
SKIP = re.compile(
    r"酒|啤|煙|菸|雪茄|白蘭地|威士忌|伏特加|香檳|力嬌|微醺|Alc|vodka|beer|\d度|1664|雪花|勇闖|嘉士伯|喜力|百威|藍妹|"
    r"生力|麒麟|朝日|獅威|海珠|好卡頓|哈爾濱|健力士|"
    r"初生|[1一]號.*奶粉|[1一]段|嬰兒配方|"
    r"鮑|花膠|海參|刺參|燕窩|魚翅|陳皮|普洱|古樹|七子|餅茶|圓茶|熟茶|生茶|蟲草|人參|禮盒|禮籃|禮包|福袋|蛋白粉|膠原|維他命|"
    r"寵物|貓|狗|犬|濕疹|鍋$|煲$|壺|鑊|多件裝|幹撈|舊裝|朱牛奶|Orhari|CottEatp|[<>。]", re.I)
# 由上而下，第一個符合的組別為準；不符合任何一組的不展示。
KINDS = [
    ("嬰兒", r"嬰兒|紙尿|尿片|學習褲|拉拉褲"),
    ("紙品清潔", r"衛生紙|衛生卷紙|卷紙|面巾|紙巾|廚紙|廚房紙|抹手紙|萬用紙|洗衣|洗潔精|漂白|潔廁|柔順劑|留香珠|消毒液|垃圾袋|地板清潔|去污"),
    ("個人護理", r"洗髮|護髮|沐浴|牙膏|牙刷|漱口|衛生巾|睡褲|日用|夜用|護墊|洗手液|潔手液|香皂|潤膚"),
    ("急凍食品", r"水餃|餃子|雲吞|湯圓|魚蛋|肉丸|牛丸|香腸|雞翼|雞塊|急凍|蝦仁|包點|流沙包"),
    ("零食", r"餅|窩夫|喉糖|薯片|薯條|朱古力(?!飲品|奶)|巧克力|糖果(?!醬)|橡皮糖|[軟薄荷鹽]糖|紫菜(?!湯)|果仁|堅果|腰果|杏仁|開心果|核桃|曲奇|威化|脆脆鯊|蝦條|脆片|香脆|米卷|米果|雪糕|雪條|魚肉腸"),
    ("麵食早餐", r"麵(?!粉|豉)|出前一丁|米粉|粉絲|意粉|意大利粉|通心粉|烏冬|河粉|麥片|麥皮|玉米片|果醬|花生醬|穀類"),
    ("米油", r"香米|珍珠米|絲苗|糯米|糙米|米$|粟米油|玉米油|花生油|芥花|橄欖油|食油|食用油|生油|葵花|調和油|米糠油"),
    ("奶類奶粉", r"牛奶(?!味|.*咖啡)|鮮奶(?!茶)|純奶|脂奶|奶粉|淡奶|煉奶|芝士(?!味)|牛油(?![果味])|乳酪|酸奶|乳酸"),
    ("飲品", r"咖啡|(?<!沙)茶|果汁|汁飲|豆奶|燕麥奶|豆漿|可樂|汽水|礦泉水|蒸餾水|椰子水|電解質|麥芽|美祿|阿華田|飲品"),
    ("調味罐頭", r"蠔油|生抽|老抽|頭抽|豉油|醬油|醋|雞粉|醬|砂糖|冰糖|黃糖|食鹽|罐頭|午餐肉|餐肉|鯪魚|吞拿魚|沙甸魚|豆豉|火腿豬肉|茄汁|湯底|底料|焗豆|麻油|蜜糖|麵粉"),
]
KINDS = [(g, re.compile(p)) for g, p in KINDS]
# 揀選時輪流由每組取一項，次序即家庭日用的優先次序。
ORDER = ("米油", "紙品清潔", "奶類奶粉", "麵食早餐", "調味罐頭", "個人護理", "嬰兒", "飲品", "急凍食品", "零食")
# 較多家庭認識的牌子排先（可手動增減）。
KNOWN = re.compile(
    r"獅球嘜|刀嘜|駱駝嘜|萬歲|金象|金兔|金馬|御品皇|蓮花牌|馬莎特|維達|潔柔|得寶|Tempo|唯潔雅|潔霸|碧浪|威露士|威潔|滴露|斧頭|高樂氏|花王|威寶|獅王|"
    r"雀巢|三花|安怡|維他|維記|牛奶公司|安佳|蒙牛|伊利|安慕希|純甄|德運|子母|卡夫|出前一丁|公仔|壽桃|農心|福字|合味道|日清|康師傅|家樂|桂格|金味|營多|"
    r"李錦記|淘大|海天|珠江橋|廚邦|史雲生|地捫|甘竹|梅林|長城牌|古龍|Spam|太古|好侍|能多益|寶礦力|可口可樂|立頓|Lipton|車仔|麥斯威爾|舊街場|G7|美祿|"
    r"阿華田|道地|屈臣氏|美粒果|益力多|星巴克|潘婷|海倫仙度絲|飄柔|沙宣|多芬|麗仕|強生|高露潔|DARLIE|舒適達|李施德林|高潔絲|護舒寶|樂而雅|好奇|幫寶適|"
    r"CJ|灣仔碼頭|中華牌|四洲|樂事|卡樂B|嘉頓|麥提莎|OREO|哈根達斯", re.I)
PACK = r"片裝?|包裝?|卷裝?|粒裝?|支裝?|罐裝?|盒裝?|條裝?|個裝?|隻裝?|樽裝?|排|抽|張|枚|瓶|對|食入|pcs?|pc|s"
UNIT = rf"(?:kg|g|ml|l|公斤|千克|克|毫升|公升|升|安士|{PACK})(?![a-wyz])"
NUM = r"\d+(?:\.\d+)?"
SIZE = rf"(?:{NUM}\s*[*x×]\s*)?{NUM}\s*{UNIT}(?:\s*[*x×/+]\s*(?:{NUM}\s*(?:{UNIT})?|{UNIT}|[桶袋箱套筒]))*"
TAIL = re.compile(rf"(?:[\s(\[,/*x×-]*{SIZE}[)\]]*)+$", re.I)
SIZE = re.compile(SIZE, re.I)


def tidy(name):
    name = unicodedata.normalize("NFKC", name)
    return re.sub(r"\s+", " ", name).strip()


def shown(name):
    """只整理標點、代號及重複的字，不改貨名內容。"""
    name = re.sub(r"\(\s*\)|\[\s*\]|\(FC\)|\bPKS\b|[“”]", " ", name)
    name = re.sub(r"\s+", " ", name).strip(" -–/*,")
    name = re.sub(r"(?<=[^\x00-\x7f]) (?=[^\x00-\x7f])", "", name)
    name = re.sub(r"\s*[-–]\s*(?=[^\x00-\x7f])|\s+[-–]\s*", " ", name)
    name = re.sub(r"^(.{2,4})\1", r"\1", name)
    name = re.sub(r"\s+(?=[(\[])", "", name)
    return name.replace("(", "（").replace(")", "）").replace("[", "（").replace("]", "）")


def kind_of(name):
    bare = shown(SIZE.sub(" ", name))
    return next((g for g, p in KINDS if p.search(bare)), None)


def split_size(name):
    """由貨名分出容量；分不清楚時容量為空，該項不展示。"""
    m = TAIL.search(name)
    if not m:
        sizes = list(SIZE.finditer(name))
        if len(sizes) != 1:
            return shown(name), ""
        m = sizes[0]
    rest = shown(name[:m.start()] + " " + name[m.end():])
    size = re.sub(r"^[\s(\[,/*x×-]+", "", m.group(), flags=re.I)
    size = re.sub(r"[()\[\]]+", " ", size)
    size = re.sub(r"(?<=\d)(?:pcs?|s)(?![a-wyz])", "件", size, flags=re.I)
    return (rest, "") if SIZE.search(rest) else (rest, re.sub(r"\s+", " ", size).strip())


def readable(name):
    """略去夾雜簡體字（不在 Big5 內）或貨號的名稱。"""
    try:
        name.encode("big5")
    except UnicodeEncodeError:
        return False
    return not re.search(r"[A-Za-z]-?\d{3,}|\d{5,}|^\d{4}|^\d+S(?=[^\x00-\x7f])", name)


def pack_missing(group, name, size, now):
    """單支細份量卻賣得貴，多數是店方漏寫「x6」，不展示以免誤導。"""
    if re.search(r"\d\s*[Pp]\b", name):
        return False
    m = re.fullmatch(rf"({NUM})\s*(ml|毫升|g|克)", size, re.I)
    if not m:
        return False
    amount, liquid = float(m.group(1)), m.group(2).lower() in ("ml", "毫升") or "果汁" in name
    if group in ("飲品", "奶類奶粉") and liquid:
        return amount <= 350 and now >= 12
    return amount <= 50 and now >= 15 and group in ("零食", "麵食早餐", "急凍食品")


def pick_specials(offers, shop):
    good, odd, unclear = {}, 0, 0
    for o in offers:
        was, now, name = number(o["price"]), number(o["discount"]), tidy(str(o["name"]))
        terms = o.get("discount_desp") or ""
        if was is None or now is None or re.search(r"[件買贈送]", terms):
            continue
        if now >= was or now < was * 0.25:
            say(f"  疑似資料錯誤，略去 {shop}／{name}：{was} → {now}")
            odd += 1
            continue
        if was > WAS_MAX or SKIP.search(name) or not readable(name):
            continue
        group = kind_of(name)
        label, size = split_size(name)
        if group is None or not size or len(label) < 3:
            continue
        if pack_missing(group, label, size, now):
            unclear += 1
            continue
        sane(was, f"{shop} {name}"), sane(now, f"{shop} {name}")
        entry = {"n": label, "u": size, "g": group, "was": was, "now": now}
        if "會員" in terms:
            entry["note"] = "會員優惠"
        good.setdefault(group, []).append(entry)
    if unclear:
        say(f"  {shop}：{unclear} 項份量與價錢不相稱（疑似漏寫件數），不展示")
    need(odd <= max(3, len(offers) * 0.05), f"{shop} 有 {odd} 項疑似資料錯誤，太多")
    for entries in good.values():
        entries.sort(key=lambda e: (not KNOWN.search(e["n"]), e["now"] - e["was"], e["n"]))
    chosen, per_brand, seen = [], {}, set()
    for _ in range(PER_GROUP):
        for group in ORDER:
            for e in good.get(group, []):
                known = KNOWN.search(e["n"])
                brand = known.group().lower() if known else e["n"][:2]
                twin = (brand, e["was"], e["now"])      # 同價不同口味只列一項
                if e in chosen or twin in seen or per_brand.get(brand, 0) >= 2:
                    continue
                if len(chosen) < PER_SHOP:
                    chosen.append(e)
                    seen.add(twin)
                    per_brand[brand] = per_brand.get(brand, 0) + 1
                break
    return sorted(chosen, key=lambda e: (ORDER.index(e["g"]), e["now"] - e["was"]))


def build_specials(reader, today):
    page = reader.page(f"{APP}/ds/main?lang=cn&plt=web")
    dates = {d["scode"]: d["sync_date"][:10] for d in page["ds_sp_sync_date"]}
    need(page["ds_supermarket_groups"], "優惠情報站沒有超市名單")
    shops = []
    for g in page["ds_supermarket_groups"]:
        code, name = g["code"], g["mark"].strip()
        date = dates.get(code, "")
        if date[:7] != today.isoformat()[:7]:
            say(f"  略去 {name}：更新日期 {date or '不明'} 不在本月")
            continue
        query = urllib.parse.urlencode({"cond": json.dumps({"scode": code}, separators=(",", ":"))})
        answer = json.loads(reader.get(f"{APP}/api/ds/discount_price?{query}"))
        need(answer.get("success") == 1 and isinstance(answer.get("data"), list), f"{name} 的優惠資料格式已改")
        offers = answer["data"]
        need(all(o["scode"] == code for o in offers), f"{name} 的優惠混入其他超市")
        items = pick_specials(offers, name)
        if not items:
            say(f"  略去 {name}：沒有合適的優惠")
            continue
        shops.append({"n": name, "date": date, "count": len(offers), "items": items})
    need(len(shops) >= MIN_SPECIAL_SHOPS, f"有當月優惠的超市只有 {len(shops)} 間，少於 {MIN_SPECIAL_SHOPS}")
    shops.sort(key=lambda s: -s["count"])
    return {"url": PAGE + "t11", "shops": shops}


def main(argv):
    if argv and (len(argv) != 2 or argv[0] != "--cache"):
        say("用法：fetch_super.py [--cache DIR]")
        return 1
    reader = Reader(argv[1] if argv else None)
    today = dt.datetime.now(MACAU).date()
    try:
        result = {"source": "消費者委員會", "read": today.isoformat(),
                  "compare": build_compare(reader, today), "specials": build_specials(reader, today)}
        text = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
        with open(OUT + ".tmp", "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        os.replace(OUT + ".tmp", OUT)
    except Exception as e:      # 任何異常都保留舊檔
        say(f"失敗，super.json 沒有改動：{type(e).__name__}: {e}")
        return 1
    finally:
        say(f"本次向網站發出 {reader.requests} 次請求")
    print(f"已寫出 {OUT}：比價 {len(result['compare']['items'])} 件，優惠 {len(result['specials']['shops'])} 間超市")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
