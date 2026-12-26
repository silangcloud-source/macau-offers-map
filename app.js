/* 澳門著數地圖 — prototype. MapLibre GL JS (BSD-3), OpenFreeMap tiles (OpenMapTiles, OSM data ODbL), Lucide icons (ISC), Microsoft Fluent Emoji 3D (MIT, img/cat). */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const Q = new URLSearchParams(location.search);
const ICONS = window.ICONS || {};
const ic = (n, s = 16, w = 2, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hydrate = (root = document) => root.querySelectorAll('i[data-ic]').forEach(i => { i.outerHTML = ic(i.dataset.ic, +(i.dataset.s || 16), +(i.dataset.w || 2)); });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FRAMED = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
hydrate();

/* ---------- dates: everything is judged by the phone's own date ---------- */
const pad = n => String(n).padStart(2, '0');
const NOW = new Date();
const TODAY = /^\d{4}-\d{2}-\d{2}$/.test(Q.get('today') || '') ? Q.get('today') : `${NOW.getFullYear()}-${pad(NOW.getMonth() + 1)}-${pad(NOW.getDate())}`;
const YEAR = +TODAY.slice(0, 4);
const dayN = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const fmt = iso => (+iso.slice(0, 4) !== YEAR ? `${+iso.slice(0, 4)}年` : '') + `${+iso.slice(5, 7)}月${+iso.slice(8, 10)}日`;
const SOON = 7;
const soonText = n => n <= 0 ? '今日結束' : n === 1 ? '明日結束' : `${n} 日後結束`;
const leftText = (o, n) => o.s && (o.s === o.e || o.s > TODAY) ? (m => m <= 0 ? '就在今日' : m === 1 ? '就在明日' : `還有 ${m} 日`)(o.s === o.e ? n : dayN(o.s) - dayN(TODAY)) : soonText(n);
const isEvent = o => o.id.startsWith('ev_'); // from the government's events site, not an offer anyone makes

/* ---------- state ---------- */
const CATS = [['美食', 'utensils'], ['購物', 'shopping-bag'], ['娛樂', 'ticket'], ['出行', 'bus-front']];
// One colour per category, used for its chip, its map dots, its price tags and its list headings.
const KEY = { 美食: 'f', 購物: 's', 娛樂: 'e', 出行: 't' };
const kOf = o => KEY[o.cat] || 'o';
const PINPIC = { f: 'food', s: 'shop', e: 'fun', t: 'travel', o: 'cash' }; // the picture on a pin and on its chip
const KCOL = { f: ['#E5483F', '#B42318'], s: ['#8B5CF6', '#6D28D9'], e: ['#0E9F8E', '#0B6E63'], t: ['#D97706', '#8F4A06'], o: ['#8E8E93', '#545458'] };
const S = { sel: null, place: null, near: null, q: '', cat: 'all', src: 'all', orgs: new Set(), pay: 'all', me: null, byMe: false, every: false };
// near: the map dots the visitor asked to list (列出這一帶), with the centre they were around; me: where 我附近 found them
let DATA, GEO, ALL = [], DIST = {}, AREA = {}, AREA_OF = {}, BY_SLUG = {}, PL = [], BY_ID = {};
let map = null, lite = false, detent = 'peek';
const GROUPS = {};

const SC = { 门: '門', 银: '銀', 联: '聯', 优: '優', 场: '場', 广: '廣', 东: '東', 汤: '湯', 饭: '飯', 鸡: '雞', 鱼: '魚', 馆: '館', 湾: '灣', 区: '區', 乐: '樂', 华: '華', 发: '發', 万: '萬', 宝: '寶', 丽: '麗', 线: '線', 网: '網', 车: '車', 码: '碼', 国: '國', 际: '際', 戏: '戲', 剧: '劇', 点: '點', 烧: '燒', 药: '藥', 电: '電', 买: '買', 费: '費', 时: '時', 间: '間', 酱: '醬', 汇: '滙', 滙: '滙', 匯: '滙', 环: '環', 桥: '橋', 岛: '島', 游: '遊', 厅: '廳', 汉: '漢', 记: '記', 粤: '粵', 厨: '廚', 面: '麵', 葡: '葡', 澳: '澳', 凼: '氹', 医: '醫', 体: '體', 检: '檢', 寿: '壽', 镜: '鏡', 书: '書', 话: '話', 学: '學', 宠: '寵', 饮: '飲', 腊: '臘', 亲: '親', 儿: '兒', 机: '機', 购: '購', 换: '換', 钱: '錢', 级: '級', 来: '來', 韩: '韓', 礼: '禮', 护: '護', 肤: '膚', 妆: '妝', 运: '運', 动: '動', 奖: '獎', 补: '補', 内: '內', 饼: '餅', 龙: '龍', 虾: '蝦', 剂: '劑', 楼: '樓', 铁: '鐵', 轻: '輕', 飞: '飛', 单: '單', 满: '滿', 减: '減', 让: '讓', 订: '訂', 团: '團', 险: '險', 气: '氣', 税: '稅', 罚: '罰', 码: '碼', 扫: '掃', 样: '樣', 么: '麼', 数: '數', 积: '積', 关: '關', 闸: '閘', 横: '橫', 过: '過', 贵: '貴', 宾: '賓', 缴: '繳', 宽: '寬', 频: '頻', 兑: '兌', 会: '會', 岁: '歲', 请: '請', 办: '辦', 户: '戶', 绑: '綁', 开: '開', 闪: '閃', 终: '終', 业: '業', 丰: '豐', 钻: '鑽', 双: '雙', 币: '幣', 轨: '軌', 疗: '療', 诊: '診', 预: '預', 约: '約', 婴: '嬰', 冻: '凍', 钟: '鐘', 图: '圖', 览: '覽', 圣: '聖', 诞: '誕', 节: '節', 库: '庫', 处: '處', 实: '實', 头: '頭', 绿: '綠', 红: '紅', 页: '頁', 灯: '燈', 绳: '繩', 无: '無', 张: '張', 项: '項', 资: '資', 讯: '訊', 纪: '紀', 阳: '陽', 阴: '陰', 龟: '龜', 凤: '鳳', 鸟: '鳥', 鹅: '鵝', 鸭: '鴨', 蚝: '蠔', 贝: '貝', 馅: '餡', 饺: '餃', 锅: '鍋', 卤: '滷', 盐: '鹽', 粮: '糧', 调: '調', 湿: '濕', 饿: '餓', 饱: '飽', 块: '塊', 账: '賬', 证: '證', 赠: '贈', 领: '領', 纸: '紙', 笔: '筆', 录: '錄', 脑: '腦', 摄: '攝', 听: '聽', 声: '聲', 针: '針', 伤: '傷', 产: '產', 妇: '婦', 兴: '興', 爱: '愛', 队: '隊', 员: '員', 习: '習', 师: '師', 课: '課', 选: '選', 择: '擇', 随: '隨', 价: '價', 额: '額', 赏: '賞', 续: '續', 维: '維', 权: '權', 经: '經', 济: '濟' };
const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[一-鿿]/g, c => SC[c] || c);
const terms = () => S.q.trim().split(/\s+/).map(norm).filter(Boolean);
/* People type everyday words, the offers use the shops' own. SAME: words for one thing, any of them finds the others.
   NEAR: things nobody has an offer for just now, and what comes closest (shown only when nothing matches, and said so). */
const SAME = `停車 泊車 車位 停車場|公巴 巴士 公車 搭車|提款 取錢 撳錢 取款 取現 櫃員機|入油 加油 油站 汽油|超市 超級市場 大潤發 食品市場|藥房 藥店 藥局 買藥 成藥|奶茶 珍珠奶茶 手搖 手搖飲 茶飲 水果茶 茶聊 飲品店|咖啡 coffee cafe 咖啡店|日本菜 日料 日本料理 日式料理 居酒屋 壽司 刺身 魚生|火鍋 打邊爐 麻辣鍋|點心 早茶 飲茶 茶樓 茶市|自助餐 放題 buffet 任食|麵包 蛋糕 餅店 餅廊 烘焙 西餅|雪糕 冰淇淋 gelato|甜品 糖水 鮮芋仙 許留山|葡國菜 葡國餐 葡餐 葡菜 葡式|燒味 燒臘 燒鵝 叉燒 燒肉飯|茶餐廳 冰室|酒吧 酒廊 飲酒 happyhour|宵夜 夜宵 消夜|牛扒 扒房 牛排 西餐|餃子 水餃 餃子王|手信 伴手禮 餅家|尿片 紙尿褲 母嬰 bb用品 嬰兒用品 babyhouse|奶粉 嬰兒奶粉|體檢 身體檢查 驗身 醫院|物理治療 醫療中心|水療 spa 按摩 做臉 美容|電影 戲院 睇戲 影院|親子 小朋友 帶小朋友 兒童 樂園|水上樂園 玩水 游泳|船票 船飛 搭船 金光飛航|運動用品 球鞋 波鞋 運動鞋 健身|珠寶 首飾 金飾 黃金 買金 鑽石|電器 家電 數碼 電腦 相機|手機殼 手機配件|眼鏡 配鏡 隱形眼鏡|酒店 住宿 訂房 staycation|旅行 旅遊 旅行團 klook 行程|海外消費 境外消費 外幣簽賬|百貨 新八佰伴 商場|抽獎 大抽獎`.split('|').map(g => g.split(' ').map(norm));
const NEAR = `的士 taxi 打車 → 公巴 停車|街市 買餸 百佳 來來 新苗 新花城 便利店 7-11 711 ok便利店 → 食品市場 大潤發|牙醫 診所 睇醫生 西醫 中醫 → 醫院 物理治療 醫療中心|剪髮 剪頭髮 理髮 髮型 美甲 → 水療 美容|麥當勞 kfc 漢堡 薄餅 pizza → shakeshack 冰室|機票 飛機 訂機票 → klook|換錢 找換 匯款 → 提款|文具 書店 禮物 → 名創優品|韓國菜 韓燒 泰國菜 越南菜 → 火鍋 越南`.split('|').map(l => l.split(' → ').map(g => g.split(' ').map(norm)));
const WAYS = {};
const waysOf = t => WAYS[t] || (WAYS[t] = (() => {
  const c = t.replace(/(優惠券|優惠|折扣|著數|門店|店舖|店鋪|店|舖|鋪)$/, ''), w = c.length > 1 && c !== t ? [t, c] : [t];
  return [...new Set([...w, ...SAME.filter(g => g.some(x => w.includes(x))).flat()])];
})());
const finds = (o, t) => waysOf(t).some(w => o.hay.includes(w));
const matchQ = o => { const t = terms(); return !t.length || t.every(x => finds(o, x)); };
// 澳門以外 is a list of its own: its offers never mix into Macau's areas, and Macau's never into it.
const AWAY = { type: 'away', name: '澳門以外' }, AWAY_G = [['留學·繳費', 'graduation-cap'], ['外地取錢', 'banknote'], ['境外消費', 'plane'], ['其他', 'credit-card']];
const isAway = sel => !!(sel && sel.type === 'away');
const isList = sel => !!(sel && sel.type === 'list');
const isColl = sel => isAway(sel) || isList(sel);
const MS = () => (isColl(S.sel) ? null : S.sel); // the selection as the map sees it
// The visitor's cards, kept only in this browser. b: banks chosen without saying which card; c: cards, as "id|bank".
// Offers none of them can use leave the home page and fade elsewhere.
const BANKS = ['中銀', '工銀', '大豐', '大西洋', '國際', '滙豐'], MINE_KEY = 'mm-mine', OTHER = '其他';
let MY = { b: [], c: [] }, MM = null;
try { // earlier versions kept one bank (mm-bank), and before that a card id or 有沒有中銀卡
  const v = JSON.parse(localStorage.getItem(MINE_KEY) || 'null');
  if (v) MY = { b: [].concat(v.b || []), c: [].concat(v.c || []) };
  else { const old = localStorage.getItem('mm-bank') ?? (({ boc: '中銀', icbc: '工銀', tfb: '大豐', bnu: '大西洋', luso: '國際' })[(localStorage.getItem('mm-card') || '').split('-')[0]] || ({ boc: '中銀', other: 'any' })[localStorage.getItem('macau-offers-pay')] || ''); if (old) MY.b = [old === 'any' ? OTHER : old]; }
} catch (e) { /* private mode */ }
const orgOf = c => c.org || OTHER, isMine = c => MY.c.some(s => s.split('|')[0] === c.id), myN = () => MY.b.length + MY.c.length;
const okFor = (o, c) => (!o.cd || o.cd === c.id) && (o.kd === 'c' ? c.kind === '信用卡' : o.kd === 'd' ? c.kind !== '信用卡' : o.kd !== 'n');
function mine() { // bank → the cards chosen from it, or null when any of its cards counts (a card no longer on the list counts as its bank)
  if (MM) return MM;
  const m = new Map(MY.b.map(b => [b, null]));
  for (const s of MY.c) { const [id, org] = s.split('|'), c = CLIST.find(x => x.id === id); if (!c || !m.has(org)) m.set(org, c ? [c] : null); else if (m.get(org)) m.get(org).push(c); }
  return MM = m;
}
// bk: an offer for several banks' cards, not for every bank's
const usable = o => { const m = mine(); return !m.size || (o.el === 'any' ? !o.bk || o.bk.some(b => m.has(b)) : m.has(o.org) && (!m.get(o.org) || m.get(o.org).some(c => okFor(o, c)))); };
const ownOnly = o => o.el !== 'any' && mine().has(o.org) && (o.org !== '中銀' || !!o.cd) && usable(o); // for holders of your card, and few others would find it
let PICKN = 0; // how many 精選 cards are live; between two batches of offers there may be none, and then everything shows
// recommended (tools/rank.py): an everyday thing with a saving worth the trouble, or a really big saving
const isRec = o => o.rc === 2 || (!!o.sc && o.rc > 0), isPick = o => isRec(o) || PICKN < 8 || (LEAN && o.rk >= OKRK);
// Most offers end together, on 31 December. Until the new ones are out few are live: then everything worth having (rank 45 and up) is shown, not
// only the recommended, and an offer that was not chosen for a situation in the crowded weeks gets the one it belongs to.
let LEAN = false; const OKRK = 45;
const autoScene = o => o.sc || o.all || o.rk < OKRK || o.ki === 'campaign' ? o.sc : o.x.length ? 'go' : o.cat === '美食' ? (o.ki === 'resort' ? 'meal' : 'eat') : o.cat === '娛樂' ? 'fun' : 'buy';
const onMap = o => usable(o) && (isPick(o) || ownOnly(o)); // what the map shows unless asked for everything
let BATCH = ''; // the end date most offers share: rows leave it out and one line says it instead
const LISTS = {
  hot: { name: 'HOT 大著數', en: 'Hot', test: o => !!o.hot, note: '' },
  best: { name: '折扣最多', en: 'Biggest savings', test: o => o.p != null, note: '按可換算的最大折扣排列，只供參考：滿減和送券按門檻計算，「低至」按最低折扣計算。' },
  free: { name: '不限中銀卡', en: 'No Bank of China card needed', test: o => o.el !== 'boc', note: '用任何銀聯卡，或中銀以外指定銀行的銀聯卡即可參加。' },
  soon: { name: '快將結束', en: 'Ending soon', test: o => o.left <= SOON && o.e !== BATCH, note: '' },
};
const inSel = (o, sel = S.sel) => isAway(sel) ? o.x.length > 0 : isList(sel) ? !o.x.length && LISTS[sel.name].test(o) : !o.x.length && (!sel || (sel.type === 'area' ? o.ar.includes(sel.name) : o.d.includes(sel.name)));
const where = o => o.x.length >= 3 ? '澳門以外' : o.x.map(z => z === '內地' ? '中國內地' : z).join('、');
const inPlace = o => S.place !== null ? o.pl.includes(S.place) : S.near ? o.pl.some(i => S.near.ids.has(i)) : true;
const narrowed = () => S.place !== null || !!S.near;
function passF(o, f = S) {
  if (TAB === 'map' && !S.every && !S.q.trim() && !onMap(o)) return false; // the map shows 精選; a search looks everywhere
  if (f.src !== 'all' && o.k !== f.src) return false;
  if (f.orgs.size && !f.orgs.has(o.org)) return false;
  if (f.pay === 'qr' && !o.qr) return false;
  if (f.pay === 'card' && !o.card) return false;
  return true;
}
const passCat = o => S.cat === 'all' || o.cat === S.cat;
const filtersOn = () => S.src !== 'all' || S.orgs.size > 0 || S.pay !== 'all';
const nameOf = sel => sel.name;
const slug = s => s.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

/* ---------- boot ---------- */
// Photos (Wikimedia Commons or Openverse, freely licensed; credits in 關於本網站), keyed by the merchant or venue they show.
// A photo appears only on its own subject: a venue's card shows the venue, a shop shows the shop, and a shop
// inside a resort never borrows the resort's photo.
let PHOTOS = {};
let LIFE = {}; // data/life.json: supermarket and fuel prices from the Consumer Council, with their dates
let CARDS = { cards: [] }, CLIST = []; // data/cards.json (facts of some cards), data/cardlist.json (every card)
const photoKey = x => { const o = x.members ? x.members[0] : x; return x.members ? (PHOTOS[o.v] && o.v) : [o.sj, o.v && o.sj === o.v ? o.v : ''].find(k => k && PHOTOS[k]); };
const PHOTOS_ON = false; // photos and colour bands are off for now
const photoHTML = (x, cls) => {
  const k = PHOTOS_ON && photoKey(x); if (!k) return '';
  const img = `<img src="${esc(PHOTOS[k].src)}" alt="" loading="lazy" decoding="async">`;
  return cls === 'vph' || cls === 'oph' ? img.replace('<img', `<img class="${cls}"`) : `<span class="hph">${img}<em>${esc(k.replace(/^澳門(?=..)/, '').replace(/酒店$/, ''))}</em></span>`;
};
async function getJSON(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
async function boot() {
  setDetent('peek', false);
  try { [DATA, GEO] = await Promise.all([getJSON('data/offers.json'), getJSON('data/geo.json')]); [LIFE, PHOTOS, CARDS, CLIST] = await Promise.all([getJSON('data/life.json').catch(() => ({})), getJSON('data/photos.json').catch(() => ({})), getJSON('data/cards.json').catch(() => ({ cards: [] })), getJSON('data/cardlist.json').catch(() => [])]); MM = null; }
  catch (e) { console.warn(e); renderFatal(); return; }
  for (const f of GEO.districts.features) { DIST[f.properties.name] = f.properties; BY_SLUG[slug(f.properties.en)] = { type: 'district', name: f.properties.name }; }
  for (const a of GEO.areas) { AREA[a.name] = a; a.districts.forEach(d => AREA_OF[d] = a.name); if (a.districts.length > 1) BY_SLUG[slug(a.en)] = { type: 'area', name: a.name }; }
  HOL = new Set(DATA.hol || []); PORTS = DATA.ports || [];
  ALL = DATA.offers.filter(o => TODAY <= o.e && (!o.s || o.s <= TODAY || (o.k === 'free' && dayN(o.s) - dayN(TODAY) <= 14))).map(o => ({ // something free to go to is worth knowing two weeks ahead
    ...o, b: o.id.startsWith('ev_') ? o.b.replace(/^免費入場：/, '') : o.b, x: o.x || [], g: o.g || '', left: dayN(o.e) - dayN(TODAY), qr: /二維碼|乘車碼/.test(o.pay), card: /卡/.test(o.pay),
    ar: [...new Set(o.d.map(d => AREA_OF[d]))], pl: [...new Set((o.pk || []).filter(i => i >= 0))],
    hay: norm([o.n, o.v, o.b, o.orgFull, o.pay, o.cat, ...o.addr, ...o.d, ...o.d.map(d => DIST[d].en), ...o.resorts,
      o.all ? '全澳' : '', o.web ? '網上 線上 綫上' : '', o.k === 'up' ? '銀聯活動' : o.k === 'free' ? '不限付款方式' : '銀行優惠',
      o.mg || '', ...(o.x || []), ...PORTS.filter(r => r.o === o.id).flatMap(r => [r.p, r.n, r.b, r.w, '口岸 過關']), o.x && o.x.length ? `澳門以外 境外 外地 ${o.g} ${o.x.includes('內地') ? '中國內地 大陸 國內' : ''} ${/韓國/.test(o.n + o.b) ? '首爾 釜山' : /日本|成田/.test(o.n + o.b) ? '東京 大阪' : /泰國/.test(o.n + o.b) ? '曼谷' : ''}` : ''].join(' ')),
  }));
  LEAN = ALL.length > 0 && ALL.length < 90;
  if (LEAN) ALL.forEach(o => { o.sc = autoScene(o); });
  PICKN = bundle(ALL.filter(isRec)).length;
  PL = (DATA.places || []).map(([x, y, p, name, lab], i) => ({ i, ll: [x, y], p, name, lab: lab || name }));
  ALL.forEach(o => BY_ID[o.id] = o); LIKED = liked();
  BY_SLUG.away = AWAY;
  for (const k in LISTS) BY_SLUG[k] = { type: 'list', name: k };
  const ends = {}; ALL.forEach(o => { if (!o.x.length) ends[o.e] = (ends[o.e] || 0) + 1; });
  const top = Object.entries(ends).sort((a, b) => b[1] - a[1])[0];
  BATCH = top && top[1] >= 10 && top[1] >= 0.4 * ALL.length ? top[0] : '';
  S.sel = selFromHash();
  if (isColl(S.sel)) setDetent('full', false); // opened straight at #away or a list
  initTabs();
  openShared();
  if (!welSeen() && !Q.get('o') && !Q.get('go') && !S.sel && TAB === 'home' && $('#page').hidden && !searching) openGuide();
  else if (history.state && history.state.wl) try { const { wl, ...rest } = history.state; history.replaceState(rest, ''); } catch (e) {}
  prefetchMap();
}

/* ---------- rendering ---------- */
function render() { if (S.cat === '全澳' && !wideOn()) S.cat = 'all'; renderHeader(); renderChips(); renderList(); renderStrip(); updateMarkers(); updatePlaces(); syncSelLayer(); syncTop(); }

// A tapped map dot narrows the list to that place, wherever it is; otherwise the list follows the selected area.
// Searching from the start page looks everywhere, 澳門以外 included.
function scopeBase() { const all = !S.sel && S.q.trim(); return ALL.filter(o => (narrowed() ? inPlace(o) : all || inSel(o)) && passF(o) && matchQ(o)); }

function renderHeader() {
  const home = !S.sel;
  $('#b-home').hidden = !home; $('#b-sel').hidden = home;
  if (!home) {
    const L0 = isList(S.sel) && LISTS[S.sel.name];
    const n = L0 ? L0.name : S.sel.name, en = L0 ? L0.en : isAway(S.sel) ? 'Outside Macau' : S.sel.type === 'area' ? AREA[n].en : DIST[n].en;
    const list = ALL.filter(o => inSel(o) && passF(o)), free = list.filter(o => o.el !== 'boc').length;
    $('#b-sel').innerHTML = `<button class="bk" type="button" data-act="close" aria-label="返回全澳">${ic('chevron-left', 22, 2.6)}</button><div class="bt"><b>${S.near ? '地圖這一帶' : esc(n)}</b></div>`;
  }
  renderSum();
}
function renderSum() {
  const wide = S.cat === '全澳', n = wide ? wideList().length : scopeBase().filter(passCat).length, cat = S.cat === 'all' ? '' : S.cat;
  let t;
  if (S.q.trim()) t = `搜尋「${esc(S.q.trim())}」`;
  else if (S.place !== null) t = esc(PL[S.place].name || '這個地點') + (cat ? ` · ${cat}` : '');
  else if (S.near) t = '地圖上這一帶' + (cat ? ` · ${cat}` : '');
  else if (!S.sel) t = cat ? `全澳 · ${cat}` : '可用銀聯付款的澳門優惠';
  else t = cat || '全部優惠';
  if (wide) t = '全澳通用 · 這裡也可用';
  const own = S.q.trim() || S.place !== null || S.near || wide; // lists the chips don't count
  $('#sum').hidden = (!!S.sel && !isColl(S.sel) || !S.sel && !cat) && !own; // an area's own list: its name is in the top bar, its category in the chips
  $('#sum').innerHTML = `<b class="${cat && KEY[cat] ? 'k' + KEY[cat] : ''}">${t}</b>${own ? `<span>${n} 項</span>` : ''}`;
}

function renderChips() {
  const base = scopeBase();
  const cnt = c => base.filter(o => o.cat === c).length;
  let h = `<button class="chip round" type="button" data-act="filters" aria-label="篩選${filtersOn() ? '（已套用）' : ''}">${ic('sliders-horizontal', 17, 2.2)}${filtersOn() ? '<span class="flag"></span>' : ''}</button>`;
  if (S.place !== null) { const n = PL[S.place].name || '此地點'; h += `<button class="chip" type="button" aria-pressed="true" data-act="place-clear" aria-label="取消只看${esc(n)}">${esc(n)}${PL[S.place].p === 's' ? '<small>位置約略</small>' : ''}${ic('x', 14, 2.6)}</button>`; }
  h += `<button class="chip" type="button" data-cat="all" aria-pressed="${S.cat === 'all'}">全部</button>`;
  for (const [c] of CATS) {
    const n = cnt(c);
    if (!n && S.cat !== c) continue;
    h += `<button class="chip ico kc k${KEY[c]}" type="button" data-cat="${c}" aria-pressed="${S.cat === c}">${catImg(PINPIC[KEY[c]], 20)}${c}</button>`;
  }
  $('#chips').innerHTML = h;
}

const dis = () => ic('chevron-right', 16, 2.6, 'dis');
// 澳門南灣大馬路626號地下鋪 → 南灣大馬路; anything that is not a short street name gives way to the district
function street(a) {
  const s = a.replace(/^[^：:]{1,24}[：:]\s*/, '').replace(/^(澳門|氹仔|路環|路氹)\s*/, '').split(/[0-9０-９]/)[0].replace(/[\s,，、（(].*$/, '').trim();
  return s.length >= 2 && s.length <= 10 ? s : '';
}
function placeOf(o) {
  if (o.x.length) return o.addr[0] || where(o);
  if (o.all) return '全澳';
  if (o.web) return '網上';
  if (o.resorts.length) return o.resorts[0];
  if (S.sel && S.sel.type === 'district' && o.addr.length) { const a = street(o.addr[0]); if (a) return a + (o.addr.length > 1 ? ` 等 ${o.addr.length} 處` : ''); }
  const d = o.d.map(x => DIST[x].short);
  return d.length ? d.slice(0, 2).join('、') + (d.length > 2 ? ' 等' : '') : '地點見官方頁';
}
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '#';
// What the offer gives, as a price tag: 88折, 滿100/減20, 送券/100. Vague ones (優惠, 送禮) are grey.
const WEAK = /^(優惠|優惠價|送禮|抽獎|獎賞|迎新禮)$/;
// Apple Maps style: a coloured circle with the category's glyph on the left (the colour of its map dot),
// and what the offer gives in a grey capsule on the right. A bare 優惠 says nothing, so it gets no capsule.
const CATI = { 美食: 'utensils', 購物: 'shopping-bag', 娛樂: 'ticket', 出行: 'bus-front' };
const GLYPH = [[/珠寶|鑽石|金飾|玉器|首飾/, 'gem'], [/油站|加油|入油/, 'fuel'], [/住宿|客房|房價/, 'bed-double']];
function glyphOf(o) {
  if (o.x.length && o.g) { const a = AWAY_G.find(a => a[0] === o.g); if (a) return a[1]; }
  const t = o.n + ' ' + o.b; for (const [re, g] of GLYPH) if (re.test(t)) return g;
  return CATI[o.cat] || 'sparkles';
}
const payNote = o => o.el !== 'boc' || !!o.kd || !usable(o); // 中銀二維碼 is the rule: only exceptions are worth a word
const dateNote = o => o.e < '9999' && (o.left <= SOON || o.e !== BATCH || (o.s && o.s > TODAY));
const band = o => !PHOTOS_ON ? '' : `<span class="hph ph0" aria-hidden="true">${ic(glyphOf(o), 34, 1.8)}</span>`;
const hotB = o => o.hot ? '<i class="hot">HOT</i>' : '';
const iconHTML = (o, s = 34) => `<span class="kic k${kOf(o)}" aria-hidden="true">${ic(glyphOf(o), Math.round(s * 0.5), 2.2)}</span>`;
function tagHTML(o) {
  const t = o.t || '優惠';
  if (t === '優惠') return '';
  const m = t.match(/^低至(.+)$/), n = t.length;
  return `<span class="cap${WEAK.test(t) ? ' w' : ' k' + kOf(o)}${n >= 8 ? ' s' : n >= 6 ? ' m' : ''}" aria-label="${esc(t)}">${m ? `<small>低至</small>${esc(m[1])}` : esc(t)}</span>`;
}
const whenHTML = o => o.left <= SOON && (o.e !== BATCH || o.x.length || o.s === o.e) ? `<span class="soon">${ic('clock', 12, 2.6)}${leftText(o, o.left)}</span>`
  : '';
const payBit = o => payNote(o) ? `<span class="dot">·</span><span class="pay ${o.el}${usable(o) ? '' : ' no'}">${esc(o.pt)}</span>` : '';
function metaHTML(o, place) {
  const w = whenHTML(o), d = S.me && o.pl.length && S.sel && !isColl(S.sel) ? far(o, S.me) : 1e9;
  // no place line in a row: the area is already chosen, and one resort's name misled for chains (鉅記餅家 in 國際機場 said 上葡京); 地點 is in the opened offer
  return (d < 5000 ? `<span class="km">${distText(d)}</span>` : '') + payBit(o).replace('<span class="dot">·</span>', '') + (w ? `<span class="dot">·</span>${w}` : '');
  return `${ic('map-pin', 12, 2.4)}${d < 5000 ? `<span class="km">${distText(d)}</span><span class="dot">·</span>` : ''}<span class="pl">${esc(place)}</span>${payBit(o)}${w ? `<span class="dot">·</span>${w}` : ''}`;
}
// the summary line, when it says more than the tag (單點餐牌88折 says 單點餐牌; 8折優惠 says nothing more)
const says = o => !!o.b && adds(o) && norm(o.b) !== norm(o.v + o.n);
const adds = o => norm(o.b).replace(norm(o.t || ''), '').replace(/優惠|可享|享有|享|折|。|，/g, '').length >= 3 && norm(o.b) !== norm(o.n);
function offerHTML(o, inVenue) {
  const eb = o.x.length ? where(o) : ''; // outside Macau, where it can be used is the point
  const addr = o.x.length ? (o.addr.join('；') || where(o)) : o.all ? (/^全澳(?!參與商戶)/.test(o.addr[0] || '') ? o.addr[0] : '全澳參與商戶') : o.web ? '網上' : o.addr.length ? branch(o) + (o.addr.length > 1 ? ` 等 ${o.addr.length} 處` : '') : (o.d.map(d => DIST[d].short).join('、') || '見官方頁');
  const sub = says(o); // what you actually get, right in the row
  return `<details class="offer${usable(o) ? '' : ' nu'}" data-id="${esc(o.id)}"><summary class="row">${iconHTML(o)}<span class="rt">${eb ? `<span class="eb">${esc(eb)}</span>` : ''}<span class="tt">${hotB(o)}${esc(o.n)}</span>${sub ? `<span class="sb">${esc(o.b)}</span>` : ''}
<span class="mt">${metaHTML(o, placeOf(o))}</span></span>${sub && WEAK.test(o.t || '優惠') ? '' : tagHTML(o)}</summary>
<div class="ob">${photoHTML(o, 'oph')}
<dl>${!sub && o.b ? `<dt>優惠</dt><dd>${esc(o.b)}</dd>` : ''}<dt>地點</dt><dd>${esc(addr)}</dd><dt>活動期</dt><dd>${esc(periodText(o))}</dd><dt>付款</dt><dd${usable(o) ? '' : ' class="no"'}>${esc(payFact(o))}</dd><dt>${isEvent(o) ? '來源' : '發起'}</dt><dd>${esc(runBy(o))}</dd></dl>
${actsHTML(o)}<a class="go" href="${esc(safeUrl(o.url))}" target="_blank" rel="noopener noreferrer">查看官方條款${ic('arrow-up-right', 16, 2.4)}</a></div></details>`;
}

// 帶我去: the phone's own maps app, at the branch nearest to what the visitor is looking at
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/i.test(navigator.userAgent);
function branch(o) { // the branch the map card or 帶我去 points at
  const p = spotOf(o), i = p && o.pk ? o.pk.indexOf(PL.indexOf(p)) : -1;
  return o.addr[i >= 0 ? i : 0];
}
function spotOf(o) {
  if (!o.pl || !o.pl.length) return null;
  if (S.place !== null && o.pl.includes(S.place)) return PL[S.place];
  const ref = S.me || (S.near && S.near.c);
  return PL[ref ? o.pl.reduce((b, i) => metres(PL[i].ll, ref) < metres(PL[b].ll, ref) ? i : b, o.pl[0]) : o.pl[0]];
}
function navLink(o, cls) {
  const p = spotOf(o); if (!p) return '';
  const ll = `${p.ll[1].toFixed(6)},${p.ll[0].toFixed(6)}`, name = o.sj || p.name || o.n;
  const href = IOS ? `https://maps.apple.com/?daddr=${ll}&q=${encodeURIComponent(name)}`
    : ANDROID ? `geo:${ll}?q=${ll}(${encodeURIComponent(name)})` : `https://www.google.com/maps/dir/?api=1&destination=${ll}`;
  return `<a class="${cls}" href="${esc(href)}"${ANDROID ? '' : ' target="_blank" rel="noopener noreferrer"'}>${ic('navigation-2', cls === 'act' ? 17 : 13, 2.4)}帶我去</a>`;
}
const actsHTML = o => `<div class="acts">${navLink(o, 'act')}<button class="act" type="button" data-act="share" data-id="${esc(o.id)}">${ic('share', 17, 2.4)}分享</button></div>`;
async function shareOffer(id, group) { // s/<id>.html carries the preview chat apps show, then opens the offer here
  const o = BY_ID[id]; if (!o) return;
  const g = group && o.gs, x = g ? itemOf(mgKey(o)) : o, name = g ? nameOfItem(x) : o.n;
  const url = new URL(`s/${g || o.id}.html`, location.origin + location.pathname).href;
  const text = `${name}${o.t && !WEAK.test(o.t) ? `｜${o.t}` : ''}\n${g ? textOf(x) : o.b}（至 ${fmt(endOf(x))}）`;
  if (navigator.share) { try { await navigator.share({ title: name, text, url }); } catch (e) { /* closed by the visitor */ } return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast('share', '已複製，可以貼給朋友'); }
  catch (e) { toast('share', url); }
}
// a shared link (?o=id, &g=1 for a merged card) opens that offer's page; going back leads to the home page
function openShared() {
  const id = Q.get('o'), port = Q.get('go') === 'port'; if (!id && !port) return;
  const code = /^g-/.test(id) && ALL.find(o => o.gs === id), o = code || BY_ID[id];
  try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {}
  if (port) { if (portsOn().length) openPage('p:port'); else { PART = 'go'; renderHome(); toast('calendar-x', '口岸的優惠已到期，新的整理好就會放上來。'); } return; }
  if (!o) { toast('calendar-x', '這項優惠已經結束，看看現在有的。'); return; }
  openPage((code || Q.get('g')) && o.mg ? mgKey(o) : 'o:' + o.id);
}

const CHUNK = 12;
function group(key, icon, label, list, open, urgent) {
  GROUPS[key] = list;
  return `<details class="grp" data-g="${key}"${open ? ' open' : ''}><summary class="gh"><span class="gt${urgent ? ' u' : ''}">${ic(icon, 17, 2.2)}</span><b>${label}</b><em>${list.length}</em>${dis()}</summary><div class="gb"></div></details>`;
}
function fillGroup(det, all) {
  const list = GROUPS[det.dataset.g], gb = det.querySelector('.gb');
  if (!list || (gb.dataset.n && !all)) return;
  const n = all ? list.length : Math.min(CHUNK, list.length), inVenue = det.classList.contains('vg');
  gb.innerHTML = (inVenue && !gb.dataset.n ? photoHTML({ members: list }, 'oph') : '') + list.slice(0, n).map(x => inVenue ? offerHTML(x, true) : itemHTML(x)).join('') + (n < list.length ? `<button class="more" type="button" data-act="more">顯示其餘 ${list.length - n} 項</button>` : '');
  gb.dataset.n = n;
}
// A venue's shops sharing one offer become one card (新濠天地 · 11 間餐廳), placed where the first of them sorts.
function arrange(items) {
  const n = {}, at = new Map(), out = [];
  items.forEach(o => { if (o.vg != null) n[o.vg] = (n[o.vg] || 0) + 1; });
  for (const o of items) {
    if (o.vg == null || n[o.vg] < 2) out.push(o);
    else if (at.has(o.vg)) at.get(o.vg).members.push(o);
    else { const g = { members: [o] }; at.set(o.vg, g); out.push(g); }
  }
  return out;
}
let VGN = 0;
function venueHTML(g) {
  const o = g.members[0], key = 'v' + (VGN++);
  GROUPS[key] = g.members;
  const kind = g.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶';
  return `<details class="grp vg${usable(o) ? '' : ' nu'}" data-g="${key}" data-vg="${o.vg}"><summary class="row">${iconHTML(o)}<span class="rt"><span class="tt">${g.members.some(m => m.hot) ? hotB({ hot: 1 }) : ''}${esc(o.v)} · ${g.members.length} ${kind}</span>${says(o) ? `<span class="sb">${esc(o.b)}</span>` : ''}<span class="mt">${metaHTML(o, o.resorts[0] || o.d.map(d => DIST[d].short)[0] || o.v)}</span></span>${tagHTML(o)}</summary><div class="gb"></div></details>`;
}
const itemHTML = x => x.members ? venueHTML(x) : offerHTML(x);
// usable first, then what is recommended, then how useful and how big it is (rk), then the soonest to end
const byValue = (a, b) => usable(b) - usable(a) || isRec(b) - isRec(a) || b.rk - a.rk || byEnd(a, b);
const byEnd = (a, b) => a.left - b.left || (a.v || a.n).localeCompare(b.v || b.n, 'zh-Hant') || a.n.localeCompare(b.n, 'zh-Hant');

function emptyHTML(icon, title, text, btn) {
  return `<div class="empty"><span class="tile">${ic(icon, 22, 2)}</span><b>${title}</b><span>${text}</span>${btn || ''}</div>`;
}
function section(k, l) {
  const top = arrange(l).slice(0, 3);
  return `<section class="sx"><div class="sxh"><h3>${LISTS[k].name}</h3>${l.length > top.length || top.some(x => x.members) ? `<button type="button" data-sel="list:${k}">看全部 ${l.length} 項${ic('chevron-right', 14, 2.6)}</button>` : ''}</div><div class="card">${top.map(itemHTML).join('')}</div></section>`;
}
function areasHTML(items) {
  const rows = GEO.areas.map(a => {
    const l = items.filter(o => o.ar.includes(a.name));
    if (!l.length) return '';
    const best = bestOf(l), hint = best.p == null ? '' : /折$/.test(best.t) ? `低至${best.t.replace('低至', '')}` : best.t;
    return `<button class="row sug" type="button" data-sel="area:${esc(a.name)}"><span class="tile">${ic('map-pin', 18, 2)}</span><span class="rt"><span class="tt">${esc(a.name)}</span><span class="mt"><span>${l.length} 項優惠${hint ? ` · ${esc(hint)}` : ''}</span></span></span>${ic('chevron-right', 16, 2.6, 'dis0')}</button>`;
  }).join('');
  return rows ? `<section class="sx"><div class="sxh"><h3>按地區看</h3></div><div class="card">${rows}</div></section>` : '';
}
// Swipeable cards: a row per category on the start page, and the strip that floats over the map for a tapped dot.
const HROWS = {};
const hcKey = x => x.key ? x.key : x.members ? 'v:' + x.members[0].vg : 'o:' + x.id;
function hcHTML(x) {
  const o = x.members ? x.members[0] : x;
  const name = x.members ? `${o.v} · ${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶'}` : o.n;
  const pl = x.members ? (o.resorts[0] || o.d.map(d => DIST[d].short)[0] || o.v) : placeOf(o);
  const ph = photoHTML(x, 'hph') || band(o);
  return `<button class="hc k${kOf(o)}${usable(o) ? '' : ' nu'}${ph ? ' wp' : ''}" type="button" data-hc="${esc(hcKey(x))}" aria-expanded="false">${ph}<span class="hct">${iconHTML(o, 30)}${tagHTML(o)}</span><b>${esc(name)}</b>${payNote(o) ? `<em class="pay ${o.el}${usable(o) ? '' : ' no'}">${esc(o.pt)}</em>` : ''}</button>`;
}
// The card floating over the map for a tapped dot: enough to decide without opening the list —
// what you get, which card pays, until when, and the official terms.
// Every fact the data holds, said in full: what you get, where, until when, how to pay, and who runs it.
// 「盛焰(包括:盛焰、Bar 58)：澳門…」: the shop name ends at the last full-width colon
const stripAddr = a => a.includes('：') ? a.slice(a.lastIndexOf('：') + 1).trim() : a.replace(/^[^:]{1,24}:\s*/, '');
function sharedAddr(list) { // 美獅美高梅's four restaurants: the street and building they share, not four lines
  const a = list.map(stripAddr);
  let p = a[0] || '';
  for (const s of a) while (p && !s.startsWith(p)) p = p.slice(0, -1);
  return p.length >= 4 ? p.replace(/[，,、\s]+$/, '') : '';
}
function shopsText(members, shared) { // 百話廊（地舖）、盛焰（GM層）: each shop with what is left of its address
  return members.map(m => {
    const rest = shared && m.addr.length === 1 ? stripAddr(m.addr[0]).slice(shared.length).replace(/^[，,、\s]+/, '') : '';
    return m.n + (rest && rest.length <= 12 ? `（${rest}）` : '');
  }).join('、');
}
const bitsOf = m => (m.nb || '').split('；').filter(Boolean);
const sharedNote = l => bitsOf(l[0]).filter(t => l.every(m => bitsOf(m).includes(t))); // the catches that hold for every place; the rest go beside the place itself
const ownNote = (m, shared) => bitsOf(m).filter(t => !shared.includes(t)).join('；');
const periodText = o => o.e >= '9999' ? '長期' : o.s === o.e ? fmt(o.e) : `${o.s && o.s > TODAY ? fmt(o.s) + ' – ' : '至 '}${fmt(o.e)}${o.s && o.s > TODAY ? '（未開始）' : o.left <= SOON ? `（${soonText(o.left)}）` : ''}`;
const runBy = o => isEvent(o) ? '政府活動網「享澳門」' : o.k === 'free' || o.k === 'up' && o.org !== '銀聯' ? o.orgFull || o.org : `${o.orgFull || o.org}・${o.k === 'up' ? '銀聯活動' : '銀行優惠'}`;
const payMine = o => { const l = o.el !== 'any' && usable(o) && mine().get(o.org); return l ? `<span class="okc">${ic('check', 14, 3)}你的${esc(l.find(c => okFor(o, c)).n)}可用</span>` : ''; };
const payFact = o => `${o.pay}${o.na ? '；條款沒有寫明銀聯，付款前先問' : ''}${usable(o) ? '' : '（你可能用不了）'}`;
function stripHTML(x) {
  const o = x.members ? x.members[0] : x;
  const name = x.members ? `${o.v} · ${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶'}` : o.n;
  const ph = photoHTML(x, 'hph') || band(o);
  const shared = x.members ? sharedAddr(x.members.flatMap(m => m.addr)) : '';
  const shops = x.members ? shopsText(x.members, shared) : '';
  const addr = o.all ? (/^全澳(?!參與商戶)/.test(o.addr[0] || '') ? o.addr[0] : '全澳參與商戶') : o.web ? '網上' : x.members ? (shared || stripAddr(branch(o)) + ' 等')
    : o.addr.length ? stripAddr(branch(o)) + (o.addr.length > 1 ? ` 等 ${o.addr.length} 處` : '') : (o.d.map(d => DIST[d].short).join('、') || '見官方頁');
  const facts = [o.b && ['優惠', o.b], shops && ['商戶', shops], addr && ['地點', addr], ['活動期', periodText(o)], ['付款', payFact(o)], [isEvent(o) ? '來源' : '發起', runBy(o)]].filter(Boolean);
  return `<div class="hc sc k${kOf(o)}${usable(o) ? '' : ' nu'}${ph ? ' wp' : ''}">${ph}<span class="hct">${iconHTML(o, 30)}${tagHTML(o)}</span><b>${hotB(o)}${esc(name)}</b><dl class="hcf">${facts.map(([k, v]) => `<dt>${k}</dt><dd${k === '付款' && !usable(o) ? ' class="no"' : ''}>${esc(v)}</dd>`).join('')}</dl>
<div class="hcm">${navLink(o, 'hgo nv')}<a class="hgo" href="${esc(safeUrl(o.url))}" target="_blank" rel="noopener noreferrer">官方條款${ic('arrow-up-right', 13, 2.4)}</a></div></div>`;
}
function hrow(key, title, items, more, k) {
  const all = arrange(items), top = all.slice(0, 8);
  HROWS[key] = top;
  return `<section class="sx hr${k ? ' k' + k : ''}" data-hr="${key}"><div class="sxh"><h3>${k ? '<i class="kd"></i>' : ''}${title}</h3>${more}</div>
<div class="hs hcs">${top.map(hcHTML).join('')}${all.length > top.length ? `<button class="hc all" type="button" ${more.match(/data-(?:sel|cat)="[^"]*"/)[0]}>看全部<br>${items.length} 項</button>` : ''}</div><div class="hd"></div></section>`;
}
const seeAll = (attr, n) => `<button type="button" ${attr}>${n} 項${ic('chevron-right', 14, 2.6)}</button>`;
// The start page answers "what is worth a look" before "where": the best savings, then each kind of offer, then the areas.
// The start page carries only what is worth a look: HOT and the way to 澳門以外 (the card question lives in the filters).
// Categories are the chips at the top, places are the map; rows repeating them were cut.
function startHTML(items) {
  const top = items.filter(o => o.pl.length && !o.mg).sort((a, b) => worth(b) - worth(a)).slice(0, 8);
  const few = !S.every && !S.q.trim() && myN() && !mine().has('中銀');
  return (top.length ? hrow('pick', S.every ? '優惠' : '精選優惠', top, '') : '') + awayCard()
    + (few ? `<div class="mfew"><p>地圖只留下你的卡用得到的優惠。</p><button type="button" data-act="every">看全部 ${ALL.length} 項</button></div>` : '');
}
// A district's list, split by category with a coloured heading for each
function bySections(rest) {
  const kinds = [...CATS.map(c => c[0]), '其他'], has = new Set(rest.map(o => KEY[o.cat] ? o.cat : '其他'));
  if (S.cat !== 'all' || has.size < 2) return `<div class="card">` + group('main', 'list', '', arrange(rest), true) + `</div>`;
  return kinds.filter(c => has.has(c)).map(c => {
    const l = rest.filter(o => (KEY[o.cat] ? o.cat : '其他') === c), k = KEY[c] || 'o';
    return `<h4 class="kh k${k}"><i class="kd"></i>${c}<em>${l.length}</em></h4><div class="card">` + group('m' + k, 'list', '', arrange(l), true) + `</div>`;
  }).join('');
}
function footHTML() {
  return `<p class="note">${BATCH ? `多數優惠至 ${fmt(BATCH)}，用中銀銀聯二維碼付款；不同的會註明 · ` : ''}以官方條款為準 · <button type="button" data-act="about">關於本網站</button> · <button type="button" data-act="guide">帶我走一次</button></p>`;
}

function renderList() {
  const L = $('#list');
  for (const k in GROUPS) delete GROUPS[k];
  for (const k in HROWS) delete HROWS[k];
  VGN = 0;
  if (!ALL.length) { L.innerHTML = emptyHTML('calendar-x', '這一批優惠已全部結束', `資料更新於 ${fmt(DATA.updated)}，請等下次每週更新。`); return; }
  if (S.cat === '全澳' && !wideOn()) S.cat = 'all';
  if (S.cat === '全澳') { // the chip's list: offers usable anywhere in Macau, so here too
    const w = wideList();
    L.innerHTML = (w.length ? `<p class="wideh">${ic('globe', 16, 2.2)}<span>不限地點：全澳分店或網上都可用，在這一區也可以用</span></p>` + rowsOf(w) : emptyHTML('search-x', '沒有符合條件的優惠', '試試放寬篩選。', ''));
    return;
  }
  const base = scopeBase(), items = base.filter(passCat).sort(byEnd);
  let h = '';

  if (S.q.trim()) {
    const t = terms();
    const sug = [...GEO.areas.filter(a => a.districts.length > 1).map(a => ({ type: 'area', name: a.name, en: a.en })),
      ...GEO.districts.features.map(f => ({ type: 'district', name: f.properties.name, en: f.properties.en }))]
      .filter(x => !S.sel && t.every(w => norm(x.name + x.en).includes(w)));
    if (sug.length) {
      h += `<p class="lh">片區</p><div class="card">` + sug.map(x => {
        const n = ALL.filter(o => inSel(o, x) && passF(o)).length;
        return `<button class="row sug" type="button" data-sel="${x.type}:${esc(x.name)}"><span class="tile">${ic('map-pin', 18, 2)}</span><span class="rt"><span class="tt">${esc(x.name)}</span><span class="mt"><span>${esc(x.en)} · ${n} 項優惠</span></span></span>${ic('chevron-right', 16, 2.6, 'dis0')}</button>`;
      }).join('') + `</div>`;
    }
    if (!items.length && !sug.length) {
      L.innerHTML = emptyHTML('search-x', `找不到「${esc(S.q.trim())}」`, filtersOn() || S.cat !== 'all' ? '目前有篩選條件，放寬後或可找到。' : '試試商戶名、酒店名或片區名。',
        `<button class="sec" type="button" data-act="${filtersOn() || S.cat !== 'all' ? 'clear-f' : 'clear-q'}">${filtersOn() || S.cat !== 'all' ? '清除篩選' : '清除搜尋'}</button>`);
      return;
    }
    if (items.length) {
      const q0 = t[0];
      items.sort((a, b) => (norm(b.n + b.v).includes(q0) - norm(a.n + a.v).includes(q0)) || byValue(a, b));
      h += rowsOf(items, null);
    }
    L.innerHTML = h;
    return;
  }

  if (!items.length) {
    const why = filtersOn() || S.cat !== 'all' || S.place !== null;
    L.innerHTML = emptyHTML('search-x', why ? '沒有符合條件的優惠' : isList(S.sel) ? `暫時沒有「${LISTS[S.sel.name].name}」的優惠` : '這裡暫時沒有優惠', why ? '試試放寬篩選，或看看全澳的優惠。' : isAway(S.sel) || isList(S.sel) ? '下次每週更新時會再查看官方頁面。' : '可以看看附近片區，或全澳通用的優惠。',
      `<button class="sec" type="button" data-act="${why ? 'clear-f' : 'close'}">${why ? '清除篩選' : '看全澳'}</button>`);
    return;
  }
  if (isAway(S.sel)) {
    L.innerHTML = AWAY_G.map(([g]) => { const l = items.filter(o => (o.g || '其他') === g); return l.length ? `<h3 class="lgh">${g}</h3>` + rowsOf(l) : ''; }).join('');
    return;
  }
  if (isList(S.sel)) { items.sort(S.sel.name === 'soon' ? (a, b) => usable(b) - usable(a) || byEnd(a, b) : byValue); L.innerHTML = rowsOf(items, null); return; }
  if (S.sel && !narrowed()) {
    h += viewSeg();
    if (VIEW === 'tree') { L.innerHTML = h + treeHTML(items); return; }
  }
  const w = wideOn() ? wideList().length : 0;
  L.innerHTML = h + rowsOf(items) + (w ? `<button class="lmore" type="button" data-cat="全澳">這裡也可用：全澳通用 ${w} 項</button>` : '');
}
let LISTN = 40;
function rowsOf(items, sort) { // 40 at a time; the rest on asking
  const ref = S.near ? S.near.c : S.byMe && S.me ? S.me : null, l = bundle(items);
  const d = x => Math.min(...(x.members || [x]).map(o => far(o, ref)));
  if (sort !== null) l.sort(ref ? (a, b) => d(a) - d(b) : (a, b) => worth(b) - worth(a));
  return `<div class="hcards">${l.slice(0, LISTN).map(cardHTML).join('')}</div>${l.length > LISTN ? `<button class="lmore" type="button" data-act="listmore">再看 ${Math.min(40, l.length - LISTN)} 項</button>` : ''}`;
}
// 總覽: the same offers as a tree, whole to parts — the area, then its resorts (or its categories), then what each offer gives.
// Shops sharing one offer (倫敦人's ten restaurants, 滿500送100券) are one line; opening it lists the shops as ordinary rows.
let VIEW = 'list'; try { VIEW = localStorage.getItem('mm-view') === 'tree' ? 'tree' : 'list'; } catch (e) {}
const viewSeg = () => `<div class="seg vw" role="group" aria-label="顯示方式"><button type="button" data-act="view" data-v="list" aria-pressed="${VIEW === 'list'}">列表</button><button type="button" data-act="view" data-v="tree" aria-pressed="${VIEW === 'tree'}">總覽</button></div>`;
function setView(v) { VIEW = v; try { localStorage.setItem('mm-view', v); } catch (e) {} renderList(); }
const venueOf = o => o.resorts[0] || o.v || '';
const bestOf = l => l.reduce((b, o) => (o.p ?? -1) > (b.p ?? -1) ? o : b, l[0]);
const by = (l, f) => l.reduce((m, o) => { const k = f(o); (m.get(k) || m.set(k, []).get(k)).push(o); return m; }, new Map());
function tnode(label, l, inner, open, cls = '') {
  const b = bestOf(l), t = b.t && b.t !== '優惠' ? b.t : '';
  return `<li><details class="tn${cls}"${open ? ' open' : ''}><summary>${ic('chevron-right', 15, 2.6)}<span class="tx">${label}</span><em>${l.length}</em>${t ? `<span class="tb">最抵 ${esc(t)}</span>` : ''}</summary><ul>${inner}</ul></details></li>`;
}
function tleaves(l) {
  const g = [...by(l, o => norm(o.b) + '|' + (o.t || '')).values()].sort((a, b) => b[0].rk - a[0].rk || b.length - a.length);
  return g.map(m => { const o = m[0];
    return `<li><details class="tl k${kOf(o)}"><summary><span class="tx"><b>${hotB(o)}${esc(o.b || o.t || '優惠')}</b><small>${m.length > 1 ? `${m.length} 間：` : ''}${esc(m.map(x => x.n).join('、'))}</small></span>${tagHTML(o)}</summary><div class="tlb">${m.map(x => offerHTML(x)).join('')}</div></details></li>`; }).join('');
}
function tcats(l, flat) {
  const g = [...by(l, o => KEY[o.cat] ? o.cat : '其他').entries()].sort((a, b) => b[1].length - a[1].length);
  if (g.length < 2 && !flat) return tleaves(l);
  return g.map(([c, m], i) => tnode(`<i class="kd k${KEY[c] || 'o'}"></i>${c}`, m, tleaves(m), flat && i === 0, ' tc')).join('');
}
function treeHTML(items) {
  const name = S.place !== null ? (PL[S.place].name || '這個地點') : S.near ? '地圖上這一帶' : S.sel.name;
  const withV = items.filter(venueOf), byVenue = withV.length >= 0.4 * items.length && new Set(withV.map(venueOf)).size > 1;
  let inner;
  if (byVenue) {
    const g = [...by(withV, venueOf).entries()].sort((a, b) => b[1].length - a[1].length), rest = items.filter(o => !venueOf(o));
    inner = g.map(([v, m], i) => tnode(`<b>${esc(v)}</b>`, m, tcats(m), i === 0)).join('') + (rest.length ? tnode('<b>街上商戶</b>', rest, tcats(rest, true), false) : '');
  } else inner = tcats(items, true);
  return `<div class="tree"><ul class="t0">${tnode(`<b>${esc(name)}</b>`, items, inner, true, ' troot')}</ul></div>`;
}
function awayCard() { // the way into 澳門以外, at the end of the start page
  const g = ALL.filter(o => o.x.length && passF(o) && passCat(o));
  if (!g.length) return '';
  const kinds = AWAY_G.map(a => a[0]).filter(k => g.some(o => (o.g || '其他') === k && k !== '其他'));
  return `<section class="sx"><div class="card away"><button class="row sug" type="button" data-sel="away:澳門以外"><span class="tile">${ic('plane', 18, 2)}</span><span class="rt"><span class="tt">澳門以外 <small>${g.length} 項</small></span><span class="mt"><span>${kinds.map(k => k.replace('·', '')).join('、')}</span></span></span>${ic('chevron-right', 16, 2.6, 'dis0')}</button></div></section>`;
}
// Offers that work anywhere in Macau (or online) also work here: a chip at the top, not a footnote under the list.
const wideOn = () => S.sel && !isColl(S.sel) && !narrowed();
const wideList = () => ALL.filter(o => (o.all || o.web) && !inSel(o) && passF(o) && matchQ(o)).sort(byValue);
function renderFatal() {
  const h = emptyHTML('wifi-off', '未能載入優惠', '請檢查網絡連線，然後再試一次。', '<button class="pri" type="button" data-act="reload">重新載入</button>'), b = $('#boot');
  $('#list').innerHTML = h; if (b) { b.classList.add('err'); b.innerHTML = h; }
}

/* ---------- list interactions ---------- */
const list = $('#list');
list.addEventListener('toggle', e => {
  const d = e.target;
  if (!d.open) {
    const hd = d.parentElement && d.parentElement.closest('.hd');
    if (hd && d.parentElement.parentElement === hd) { hd.innerHTML = ''; const c = hd.parentElement.querySelector('.hc[aria-expanded=true]'); if (c) c.setAttribute('aria-expanded', 'false'); }
    if (d.classList.contains('offer') && !list.querySelector('details.offer[open]')) showOffer(null);
    return;
  }
  if (d.classList.contains('grp')) fillGroup(d);
  if (d.classList.contains('offer')) {
    list.querySelectorAll('details.offer[open]').forEach(x => { if (x !== d) x.open = false; });
    showOffer(BY_ID[d.dataset.id]);
    requestAnimationFrame(() => {
      const r = d.getBoundingClientRect(), Lr = list.getBoundingClientRect();
      if (r.bottom > Lr.bottom - 8) list.scrollBy({ top: Math.min(r.bottom - Lr.bottom + 16, r.top - Lr.top - 8), behavior: REDUCED ? 'auto' : 'smooth' });
    });
  }
}, true);
document.addEventListener('click', e => {
  const out = e.target.closest('a.go, a.hgo');
  if (out) { // leaving the site (官方條款, 帶我去) takes a second tap
    if (!arm('a' + out.href, e.clientX, e.clientY, out.classList.contains('nv') ? '再按一下打開地圖' : '再按一下打開官方頁面', out)) e.preventDefault();
    return;
  }
  if (e.target.closest('a[href]')) return; // other links open on their own
  const b = e.target.closest('[data-act],[data-cat],[data-sel],[data-place],[data-hc]');
  if (!b) return;
  const a = b.dataset.act;
  if (b.dataset.hc) { toggleCard(b); return; }
  if (b.dataset.cat) { S.cat = b.dataset.cat; render(); list.scrollTop = 0; return; }
  if (b.dataset.sel) { const [type, name] = b.dataset.sel.split(':'); clearQ(); navigate({ type, name }); return; }
  if (a === 'more') fillGroup(b.closest('details'), true);
  else if (a === 'close') closeSel();
  else if (a === 'filters') openFilters();
  else if (a === 'view') setView(b.dataset.v);
  else if (a === 'about') openAbout();
  else if (a === 'guide') openGuide();
  else if (a === 'install') openInstall();
  else if (a === 'every') { S.every = true; render(); list.scrollTop = 0; }
  else if (a === 'share') shareOffer(b.dataset.id, b.dataset.g);
  else if (a === 'how') openHow();
  else if (a === 'rate') openRate();
  else if (a === 'shareport') sharePort();
  else if (a === 'used') { $('#toast').hidden = true; openPage('p:used'); }
  else if (a === 'usedcopy') copyUsed();
  else if (a === 'gosearch') { setTab('home'); $('#hq').focus(); }
  else if (a === 'place-clear') selectPlace(null);
  else if (a === 'whole') { S.near = null; S.cat = 'all'; if (S.sel) closeSel(); else { render(); fly(); } }
  else if (a === 'list') setDetent('full');
  else if (a === 'listmore') { LISTN += 40; const y = list.scrollTop; renderList(); list.scrollTop = y; }
  else if (b.dataset.place) { const d = b.closest('details.offer'); if (d) d.open = false; selectPlace(+b.dataset.place); }
  else if (a === 'clear-q') { clearQ(); render(); }
  else if (a === 'clear-f') { S.src = 'all'; S.orgs.clear(); S.pay = 'all'; S.cat = 'all'; S.place = null; render(); }
  else if (a === 'reload') location.reload();
});

function toggleCard(b) {
  const sec = b.closest('[data-hr]'), hd = sec.querySelector('.hd'), was = b.getAttribute('aria-expanded') === 'true';
  list.querySelectorAll('.hc[aria-expanded=true]').forEach(x => x.setAttribute('aria-expanded', 'false'));
  list.querySelectorAll('.hd').forEach(x => { x.innerHTML = ''; });
  if (was) { showOffer(null); return; }
  const x = HROWS[sec.dataset.hr].find(x => hcKey(x) === b.dataset.hc);
  if (!x) return;
  hd.innerHTML = `<div class="card">${itemHTML(x)}</div>`;
  b.setAttribute('aria-expanded', 'true');
  hd.querySelector('details').open = true; // the toggle handler lights the map and fills 附近還有
}
/* Under the map lies one row of cards. The card in the middle and the map move together: swipe to a card and the map goes to its
   shop; tap a shop, or drag the map, and the cards follow. */
const rail = $('#strip'), RAILMAX = 40;
let railL = [], railI = 0, railT = 0, railHt = 130;
const placesOf = x => [...new Set((x.members || [x]).flatMap(o => o.pl))];
const closeIn = () => !!map && map.getZoom() >= DOTZ - 0.4;
function railItems() {
  const l = bundle(scopeBase().filter(o => passCat(o) && o.pl.length)), ref = S.near ? S.near.c : S.byMe && S.me ? S.me : null;
  const d = x => Math.min(...(x.members || [x]).map(o => far(o, ref)));
  return ref ? l.map(x => [x, d(x)]).sort((a, b) => a[1] - b[1]).map(a => a[0])   : l.sort((a, b) => worth(b) - worth(a));
}
function renderStrip() {
  const on = TAB === 'map' && detent === 'peek' && !S.q.trim() && ALL.length > 0;
  if (!on) {
    if (document.body.dataset.strip) { delete document.body.dataset.strip; document.documentElement.style.setProperty('--sh', heights()[detent] + 'px'); }
    rail.hidden = true; hlNow = []; return;
  }
  document.body.dataset.strip = '1'; document.documentElement.style.setProperty('--sh', safe().b + 'px');
  const l = railItems(), key = [S.place, S.cat, JSON.stringify(MY), S.every, S.byMe && S.me, l.map(hcKey).join()].join('|');
  if (rail.dataset.k !== key || !rail.innerHTML) {
    railL = l.slice(0, RAILMAX);
    rail.innerHTML = !l.length ? `<div class="rnone"><b>這裡暫時沒有優惠</b><button type="button" data-act="whole">看全澳</button></div>`
      : railL.map(cardHTML).join('') + (l.length > RAILMAX ? `<button class="mc rall" type="button" data-act="list">看全部 ${l.length} 項</button>` : '');
    rail.dataset.k = key; rail.scrollLeft = 0; railI = 0;
  }
  rail.hidden = false;
  hlNow = S.place !== null ? [S.place] : (closeIn() || (MS() && MS().type === 'district')) && railL[railI] ? placesOf(railL[railI]) : [];
  markRail();
}
function markRail() {
  [...rail.children].forEach((c, i) => c.classList.toggle('on', i === railI));
  const c = rail.children[railI]; if (c && c.offsetHeight) { railHt = c.offsetHeight + 14; document.documentElement.style.setProperty('--rh', railHt + 'px'); }
}
function railAt() { // the card nearest the middle
  const m = rail.scrollLeft + rail.clientWidth / 2; let b = 0, bd = 1e9;
  [...rail.children].forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - m); if (d < bd) { bd = d; b = i; } });
  return b;
}
rail.addEventListener('scroll', () => { clearTimeout(railT); railT = setTimeout(() => { const i = railAt(); if (i !== railI && railL[i]) { railI = i; markRail(); goTo(railL[i]); } }, 110); }, { passive: true });
function goTo(x) { // light up the card's shops and bring one of them into view
  if (S.place !== null) { updatePlaces(); return; }
  hlNow = placesOf(x); if (!map || !map.getSource('pl')) return;
  updatePlaces(); updateMarkers();
  if (!closeIn()) { framePlaces(hlNow); return; }
  if (hlNow.some(i => inView(PL[i].ll))) return;
  const c = map.getCenter(), near = hlNow.reduce((b, i) => metres(PL[i].ll, [c.lng, c.lat]) < metres(PL[b].ll, [c.lng, c.lat]) ? i : b, hlNow[0]);
  showPlace(PL[near].ll);
}
function framePlaces(l) {
  const xs = l.map(i => PL[i].ll[0]), ys = l.map(i => PL[i].ll[1]);
  autoUntil = performance.now() + (REDUCED ? 100 : 1000);
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: pads(), maxZoom: 15.4, linear: true, duration: REDUCED ? 0 : 750, essential: true });
}
function tellOf(i, o) {
  selectPlace(i); const at = railL.findIndex(x => (x.members || [x]).includes(o)); if (at < 1) return;
  railI = at; markRail(); const c = rail.children[at]; rail.scrollLeft = c.offsetLeft + c.offsetWidth / 2 - rail.clientWidth / 2;
}
function tapDot(i) { // a shop with one offer: its card slides to the middle; a place with several: the cards become that place's
  if (S.place === i) return;
  const at = railL.findIndex(x => placesOf(x).includes(i)), many = ALL.filter(o => o.pl.includes(i) && passF(o) && passCat(o)).length > 1;
  if (many || at < 0 || S.place !== null) { selectPlace(i); return; }
  railI = at; markRail(); hlNow = [i]; updatePlaces();
  const c = rail.children[at]; rail.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - rail.clientWidth / 2, behavior: REDUCED ? 'auto' : 'smooth' });
}
// Zoomed in, the cards are what is on screen; zoomed out, they are the best of the area again.
function syncNear() {
  if (!map || S.place !== null) return false;
  const was = S.near;
  if (!closeIn()) S.near = null;
  else {
    const ids = new Set(PL.filter(p => inView(p.ll)).map(p => p.i));
    if (was && ids.size === was.ids.size && [...ids].every(i => was.ids.has(i))) return false;
    const mid = map.unproject([map.getCanvas().clientWidth / 2, (topInset() + sheetTopY()) / 2]);
    S.near = { ids, c: [mid.lng, mid.lat] };
  }
  return !!(was || S.near);
}
let byFinger = false;
function followMap() { // after the visitor's own move has come to rest
  if (!byFinger || !map || map.isMoving() || detent === 'full' || TAB !== 'map' || S.q.trim()) return;
  byFinger = false;
  if (S.place !== null) { if (inView(PL[S.place].ll)) return; S.place = null; }
  if (syncNear()) render(); else renderStrip();
}
const stripOn = () => !$('#strip').hidden;

let mineNew = false; // changed on 我的卡 or a card's page: what lies under it is redrawn once, on the way out
function saveMine() { MM = null; mineNew = true; try { localStorage.setItem(MINE_KEY, JSON.stringify(MY)); ['mm-bank', 'mm-card', 'macau-offers-pay'].forEach(k => localStorage.removeItem(k)); } catch (e) {} }
function applyMine() {
  mineNew = false; EXP.clear(); const y = list.scrollTop; render(); list.scrollTop = y;
  refreshTabs(); if (TAB === 'home') $('#home').scrollTo({ top: 0 }); toast('credit-card', myN() ? '只留下你的卡用得到的優惠' : '現在全部都看');
}
function pickCard(id) { // one card in or out; naming a card replaces 「不分哪張」 of the same bank
  const c = CLIST.find(x => x.id === id); if (!c) return; const s = id + '|' + orgOf(c);
  if (isMine(c)) MY.c = MY.c.filter(x => x !== s); else { MY.c.push(s); MY.b = MY.b.filter(b => b !== orgOf(c)); }
  saveMine();
}
function pickBank(b) { if (MY.b.includes(b)) MY.b = MY.b.filter(x => x !== b); else { MY.b.push(b); MY.c = MY.c.filter(s => s.split('|')[1] !== b); } saveMine(); }

/* ---------- search ---------- */
const qi = $('#q');
let qt = 0;
qi.addEventListener('input', () => {
  $('#qx').hidden = !qi.value;
  clearTimeout(qt); qt = setTimeout(() => { S.q = qi.value; renderChips(); renderList(); list.scrollTop = 0; }, 120);
});
qi.addEventListener('focus', () => { if (detent !== 'full') setDetent('full'); });
qi.addEventListener('keydown', e => { if (e.key === 'Enter') qi.blur(); if (e.key === 'Escape') { clearQ(); render(); qi.blur(); } });
$('#qx').addEventListener('click', () => { clearQ(); render(); qi.focus(); });
function clearQ() { S.q = ''; qi.value = ''; $('#qx').hidden = true; }

/* ---------- sheet: three heights, drag the top part ---------- */
const sheet = $('#sheet'), drag = $('#drag');
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:calc(env(safe-area-inset-bottom,0px) + 52px)'; // the tab bar sits under the sheet's bottom edge
document.body.append(probe);
const safe = () => { const cs = getComputedStyle(probe); return { t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 }; };
// the bottom of the search bar and the category chips: the map's usable top edge
const topInset = () => Math.round($('#top').getBoundingClientRect().bottom) + 6;
const railH = () => railHt;
const sheetTopY = () => detent !== 'full' ? innerHeight - safe().b - railH() - 44 : innerHeight - heights()[detent];
function syncTop() { document.documentElement.style.setProperty('--tb', topInset() + 'px'); }
function heights() {
  const H = innerHeight, s = safe();
  const peek = Math.round(drag.offsetHeight + 4 + s.b), top = topInset();
  return { peek, half: clamp(Math.round(H * 0.5), Math.min(300, H - top - 150), H - top - 150), full: H - top + 2 };
}
function setDetent(d, anim = true) {
  detent = d;
  $('#tolist').innerHTML = d === 'full' ? ic('map', 17, 2.2) + '地圖' : ic('list', 17, 2.2) + '列表';
  const h = heights()[d];
  sheet.classList.toggle('anim', anim && !REDUCED);
  sheet.style.height = h + 'px';
  document.documentElement.style.setProperty('--sh', h + 'px');
  sheet.dataset.detent = d; document.body.dataset.detent = d;
  if (map && fitted && d !== 'full' && prevD !== d && prevD !== 'full') { clearTimeout(refitT); refitT = setTimeout(() => { if (fitted) fly(); }, anim ? 320 : 0); }
  prevD = d;
  renderStrip();
}
let prevD = 'peek', refitT = 0;
let ds = null, swallow = false;
drag.addEventListener('pointerdown', e => { if (e.button) return; ds = { y: e.clientY, h: sheet.offsetHeight, id: e.pointerId, moved: false, v: 0, ly: e.clientY, lt: e.timeStamp }; });
addEventListener('pointermove', e => {
  if (!ds || e.pointerId !== ds.id) return;
  const dy = e.clientY - ds.y;
  if (!ds.moved) { if (Math.abs(dy) < 6) return; ds.moved = true; sheet.classList.remove('anim'); if (document.activeElement === qi) qi.blur(); }
  const H = heights();
  const h = clamp(ds.h - dy, H.peek - 24, H.full + 12);
  sheet.style.height = h + 'px';
  document.documentElement.style.setProperty('--sh', h + 'px');
  const dt = e.timeStamp - ds.lt; if (dt > 0) ds.v = (e.clientY - ds.ly) / dt; ds.ly = e.clientY; ds.lt = e.timeStamp;
});
function endDrag(e) {
  if (!ds || e.pointerId !== ds.id) return;
  const s = ds; ds = null;
  if (!s.moved) return;
  swallow = true; setTimeout(() => swallow = false, 0);
  const H = heights(), proj = sheet.offsetHeight - s.v * 180;
  const order = ['peek', 'full'];
  let best = order.reduce((a, b) => Math.abs(H[b] - proj) < Math.abs(H[a] - proj) ? b : a);
  setDetent(best);
}
addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
drag.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
$('#grab').addEventListener('click', () => setDetent('peek'));
$('#tolist').addEventListener('click', () => { if (detent === 'full') { if (isColl(S.sel)) { closeSel(); return; } clearQ(); setDetent('peek'); render(); } else { setDetent('full'); list.scrollTop = 0; } });
addEventListener('resize', () => { syncTop(); setDetent(detent, false); });

/* ---------- navigation: #cotai style hashes so the phone's back gesture works ---------- */
function selFromHash() { const h = decodeURIComponent(location.hash.slice(1)); return BY_SLUG[h] || null; }
function hashOf(sel) { return !sel ? '' : isAway(sel) ? '#away' : isList(sel) ? '#' + sel.name : '#' + slug(sel.type === 'area' ? AREA[sel.name].en : DIST[sel.name].en); }
function navigate(sel, opt = {}) {
  if (sel.type === 'area' && AREA[sel.name].districts.length === 1) sel = { type: 'district', name: AREA[sel.name].districts[0] };
  const deeper = !S.sel || (S.sel.type === 'area' && sel.type === 'district');  // 澳門以外 sits one level below the start page
  const depth = (history.state && history.state.d) || 0;
  try {
    if (deeper) history.pushState({ d: depth + 1 }, '', hashOf(sel));
    else history.replaceState({ d: depth }, '', hashOf(sel));
  } catch (e) { /* history may be unavailable in some frames */ }
  apply(sel, opt);
}
function closeSel() {
  const depth = (history.state && history.state.d) || 0;
  if (depth > 0) { history.go(-depth); return; }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  apply(null);
}
const onHash = () => { const s = selFromHash(); if (JSON.stringify(s) !== JSON.stringify(S.sel)) apply(s); };
addEventListener('popstate', onHash); addEventListener('hashchange', onHash);
function apply(sel, opt = {}) {
  const same = JSON.stringify(sel) === JSON.stringify(S.sel);
  S.sel = sel; if (!same) { S.place = null; S.near = null; S.byMe = !!opt.byMe; }
  // 澳門以外 and the lists have nothing on the map: give them the whole screen
  if (isColl(sel)) setDetent('full');
  else setDetent('peek');
  render(); list.scrollTop = 0;
  fly(opt.center);
}

/* ---------- map ---------- */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const C = {
  land: '#F4F2EC', urban: '#EFECE5', green: '#CDE7B8', wood: '#C3E1AC', sand: '#F3EBD3',
  water: '#AFD6F3', waterLine: '#9CCBEC', building: '#E7E3DB', buildingLine: '#DBD6CC',
  road: '#FFFFFF', roadCase: '#DCD7CE', major: '#FCE7AE', majorCase: '#E9CC86',
  rail: '#C9C5BD', airport: '#E9E6EE', runway: '#DEDAE5', text: '#5C5C61', halo: '#FFFFFF', tint: '#C8461F', tintT: '#C8461F'
};
const ZD = 12.3; // below: four areas; above: eleven districts
// The map's own files, one per tile, so a phone loads only what is on screen. A tile we did not pack is an empty tile.
function addTileProtocol() {
  maplibregl.addProtocol('mo', async (p, ctl) => {
    const [, kind, key] = p.url.match(/^mo:\/\/(t|g)\/(.+)$/) || [];
    const path = kind === 't' ? `map/tiles/${key}.pbf` : `map/glyphs/${decodeURIComponent(key).replace(/ /g, '-').replace(/,/g, '_')}.pbf`;
    const r = await fetch(path, { signal: ctl && ctl.signal });
    return { data: r.ok ? await r.arrayBuffer() : new ArrayBuffer(0) };
  });
}
function pads() {
  return { top: topInset() + 10, bottom: safe().b + railH() + 62, left: 34, right: 34 };
}
function liteStyle() {
  return { version: 8, sources: { land: { type: 'geojson', data: GEO.land } }, layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': C.water } },
    { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': C.land } },
    { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': C.waterLine, 'line-width': 1 } }] };
}
const ML = 'https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl';
let mapP = null;
function needMap() {
  return mapP || (mapP = (async () => {
    if (!window.maplibregl) await Promise.all([
      new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ML + '.css'; l.onload = l.onerror = ok; document.head.append(l); }),
      new Promise(ok => { const j = document.createElement('script'); j.src = ML + '.js'; j.onload = j.onerror = ok; document.head.append(j); })]);
    await initMap();
    if (map) await new Promise(ok => { map.once('load', ok); setTimeout(ok, 6000); });
    document.body.dataset.map = '1';
    if (map && S.place !== null) showPlace(PL[S.place].ll);
  })());
}
function prefetchMap() {
  const c = navigator.connection; if (mapP || (c && (c.saveData || /2g/.test(c.effectiveType || '')))) return;
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { if (mapP) return; for (const [u, as] of [[ML + '.js', 'script'], [ML + '.css', 'style']]) { const l = document.createElement('link'); l.rel = 'prefetch'; l.as = as; l.href = u; document.head.append(l); } }), 2500);
}
async function initMap() {
  if (!window.maplibregl) { mapProblem(); return; }
  let style = null;
  if (!Q.has('lite')) try { addTileProtocol(); style = await getJSON('map/style.json'); } catch (e) { console.warn('packed map', e); style = null; }
  if (!style && !Q.has('lite')) try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(STYLE_URL, { signal: ctl.signal }); clearTimeout(t);
    if (r.ok) style = await r.json();
  } catch (e) { /* blocked or offline: fall back to the plain outline map */ }
  lite = !style;
  try {
    map = new maplibregl.Map({
      container: 'map', style: style || liteStyle(), bounds: GEO.macau, fitBoundsOptions: { padding: pads() },
      minZoom: lite ? 9.5 : 10, maxZoom: lite ? 15.5 : 18, attributionControl: false,
      pixelRatio: Math.min(window.devicePixelRatio || 1, ANDROID && (navigator.deviceMemory || 8) <= 4 ? 1.5 : 2), // 3x phones would draw 2.25x the pixels for no visible gain; small Android phones draw less still
      dragRotate: false, pitchWithRotate: false, touchPitch: false, fadeDuration: 220, transformConstrain: constrainView, // labels fade in and out as you pinch instead of blinking
      // Chinese labels come pre-drawn with the site (map/glyphs, tools/bundle_glyphs.py): drawing them on the phone froze zooming.
      // The plain outline map has no glyph files, so it keeps the phone's own font.
      localIdeographFontFamily: lite ? "'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif" : false
    });
  } catch (e) { console.warn(e); mapProblem(); return; }
  map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
  lockZoom();
  // a finger (or wheel) on the map: the lock gives a little until the move, inertia included, has ended
  for (const t of ['touchstart', 'mousedown', 'wheel']) map.getCanvasContainer().addEventListener(t, () => { gesture = true; }, { passive: true, capture: true });
  map.on('movestart', e => { if (e.originalEvent) fingerMoved = true; });
  map.on('moveend', () => { gesture = false; if (fingerMoved) { fingerMoved = false; if (springBack()) return; } autoUntil = 0; resetSlack(); }); addEventListener('resize', lockZoom);
  window.__map = map;
  map.on('style.load', () => { if (!lite) restyle(); ownLayers(); placeLayers(); syncSelLayer(); });
  // two quick taps on a dot are the 再按一下, not a double-tap zoom
  { let dzT = 0; const cv = map.getCanvasContainer(); // a finger on a dot turns off double-tap zoom until it lifts off for good
    const onDot = ev => { const t = ev.touches ? ev.touches[0] : ev, r = cv.getBoundingClientRect(); const d = map.getLayer('pl-dot') && nearestDot({ x: t.clientX - r.left, y: t.clientY - r.top }); return d !== null && d !== undefined && d !== false; };
    cv.addEventListener('touchstart', ev => { if (ev.touches.length === 1 && onDot(ev)) { clearTimeout(dzT); map.doubleClickZoom.disable(); } }, { capture: true, passive: true });
    cv.addEventListener('touchend', () => { clearTimeout(dzT); dzT = setTimeout(() => map.doubleClickZoom.enable(), 450); }, { capture: true, passive: true }); }
  map.on('dblclick', e => { const d = map.getLayer('pl-dot') && nearestDot(e.point); if (d !== null && d !== undefined && d !== false) e.preventDefault(); });
  map.on('click', e => {
    const dot = map.getLayer('pl-dot') && nearestDot(e.point);
    if (dot !== null && dot !== undefined && dot !== false) { tapDot(dot); return; }
    if (S.place !== null) { selectPlace(null); return; }
    if (map.getZoom() >= DOTZ) return; // among the shops, a tap beside them does nothing
    const f = map.queryRenderedFeatures(e.point, { layers: ['d-hit'] })[0];
    if (!f) return;
    const p = f.properties;
    navigate(map.getZoom() < ZD ? { type: 'area', name: p.area } : { type: 'district', name: p.name });
  });
  // Markers move with the map by themselves. Re-check which ones show only when the zoom crosses a threshold,
  // and re-place their labels once the map stops: measuring them on every frame made dragging stutter.
  map.on('zoom', () => { if (markerMode() !== shownMode) updateMarkers(); });
  map.on('moveend', () => collide(shown));
  // a move the visitor made (not a flight to a district) stops the automatic re-fitting and may offer 列出這一帶
  map.on('movestart', e => { if (e.originalEvent) { byFinger = true; fitted = false; } });
  map.on('moveend', followMap);
  if (lite) FRAMED ? toast('info', '這是預覽頁面，地圖以簡化版顯示，「我附近」暫不可用。正式上線後會顯示完整地圖。')
    : toast('wifi-off', '地圖服務未能連接，暫時顯示簡化地圖。', 'reload', '重試');
  buildMarkers(); updateMarkers();
  if (S.sel) fly();
}
// The map stays on Macau. The lock is worked out for the half-height list, so moving the list never shifts the map.
// It runs inside the map engine (transformConstrain), so it never interrupts a finger: re-centring the map from a 'move'
// handler stopped the pinch on every frame, which made zooming feel stiff. Under a finger the view may stretch a little past
// the lock (pinching out past Macau's size, dragging past its edge) against a growing resistance, and eases back on release.
let lockV = null, slackX = 0, slackY = 0, autoUntil = 0, gesture = false, fingerMoved = false, lockCam = null, lockMinZ = 9.5;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const mX = lng => (lng + 180) / 360, mY = lat => (180 - 180 / Math.PI * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))) / 360;
const iX = x => x * 360 - 180, iY = y => 360 / Math.PI * Math.atan(Math.exp((180 - y * 360) * Math.PI / 180)) - 90;
const rubber = (o, S) => Math.sign(o) * S * (1 - Math.exp(-Math.abs(o) / S));
const outBy = (v, [lo, hi]) => v < lo ? v - lo : v > hi ? v - hi : 0;
function lockRange(x, y, z) {
  // In Mercator units. The view stays over Macau. Zoomed in, up to 20% of it may show past Macau's edge; that allowance shrinks
  // to nothing as the view grows to Macau's size, and a view wider than Macau keeps Macau centred.
  const ws = 512 * Math.pow(2, z), { W, H, top, bottom } = lockV, sx = W / ws, sy = (bottom - top) / ws;
  const [[x0, y0], [x1, y1]] = GEO.macau;
  const rng = (lo, hi, span) => {
    const B = hi - lo, sl = span * 0.2 * clamp((B - span) / (0.5 * B), 0, 1), m = lo + span / 2 - sl, n = hi - span / 2 + sl;
    return m <= n ? [m, n] : [(lo + hi) / 2, (lo + hi) / 2];
  };
  return { cx: x, cy: y + ((top + bottom) / 2 - H / 2) / ws, rx: rng(mX(x0), mX(x1), sx), ry: rng(mY(y1), mY(y0), sy), sx, sy };
}
// Under a finger the engine hands us the last view we returned plus the finger's move, so the finger's own path is rebuilt
// (raw) and only then pulled back: a rubber band, not a wall that each frame of the pinch pushes against again.
let raw = null, ret = null;
function constrainView(ll, zoom) { // never let the view drift further out than it was; tighten as it comes back in
  if (!lockV || performance.now() < autoUntil) { raw = ret = null; return { center: ll, zoom }; }
  let x = mX(ll.lng), y = mY(ll.lat), z = zoom;
  if (gesture) {
    if (raw && ret && Math.abs(z - ret.z) < 4) { raw.x += x - ret.x; raw.y += y - ret.y; raw.z += z - ret.z; } else raw = { x, y, z };
    ({ x, y, z } = raw);
  } else raw = null;
  const maxZ = map ? map.getMaxZoom() : 18;
  if (z < lockMinZ) z = gesture ? lockMinZ - rubber(lockMinZ - z, 0.4) : lockMinZ;
  else if (z > maxZ) z = gesture ? maxZ + rubber(z - maxZ, 0.4) : maxZ;
  const r = lockRange(x, y, z);
  const fix = (v, sl, S) => { // [move by, new slack]
    if (!v) return [0, 0];
    const same = Math.sign(v) === Math.sign(sl);
    if (same && Math.abs(v) <= Math.abs(sl)) return [0, v];
    const base = same ? sl : 0, o = v - base;
    return [gesture ? rubber(o, S) - o : -o, base];
  };
  const [dx, nx] = fix(outBy(r.cx, r.rx), slackX, r.sx * 0.14), [dy, ny] = fix(outBy(r.cy, r.ry), slackY, r.sy * 0.14);
  slackX = nx; slackY = ny;
  x += dx; y += dy;
  ret = gesture ? { x, y, z } : null;
  return { center: Math.abs(x - mX(ll.lng)) + Math.abs(y - mY(ll.lat)) > 1e-12 ? new maplibregl.LngLat(iX(x), iY(y)) : ll, zoom: z };
}
function resetSlack() { // accept where the map is now (a flight to a district at Macau's edge may end a little past the range)
  if (!map || !lockV) return;
  const c = map.getCenter(), r = lockRange(mX(c.lng), mY(c.lat), map.getZoom());
  slackX = outBy(r.cx, r.rx); slackY = outBy(r.cy, r.ry);
}
function springBack() { // a finger let go past the lock: ease back inside it
  if (!map || !lockV) return false;
  const z = map.getZoom(), c = map.getCenter();
  if (z > map.getMaxZoom() + 0.005) { autoUntil = performance.now() + 460; map.easeTo({ zoom: map.getMaxZoom(), duration: 360, easing: easeOut }); return true; }
  if (z < lockMinZ - 0.005 && lockCam) {
    autoUntil = performance.now() + 560;
    map.easeTo({ center: lockCam.center, zoom: lockMinZ, duration: 460, easing: easeOut }); return true;
  }
  const x = mX(c.lng), y = mY(c.lat), r = lockRange(x, y, z);
  const over = (v, sl) => { const same = Math.sign(v) === Math.sign(sl); return !v || (same && Math.abs(v) <= Math.abs(sl)) ? 0 : v - (same ? sl : 0); };
  const ox = over(outBy(r.cx, r.rx), slackX), oy = over(outBy(r.cy, r.ry), slackY);
  if (Math.abs(ox) < 1e-9 && Math.abs(oy) < 1e-9) return false;
  autoUntil = performance.now() + 480;
  map.easeTo({ center: [iX(x - ox), iY(y - oy)], duration: 380, easing: easeOut }); return true;
}
function lockZoom() {
  const top = topInset(), bottom = Math.max(innerHeight - safe().b - 200, top + 120);
  const cv = map.getCanvas();
  lockV = { top, bottom, W: cv.clientWidth || innerWidth, H: cv.clientHeight || innerHeight };
  const c = map.cameraForBounds(GEO.macau, { padding: { top, bottom: innerHeight - bottom, left: 28, right: 28 } });
  if (c) { lockCam = c; const lo = lite ? 9.5 : 10; lockMinZ = Math.max(lo, c.zoom - 0.02); map.setMinZoom(Math.max(lo, lockMinZ - 0.8)); } // the whole of Macau, with some give
  resetSlack();
}
function set(id, prop, val) { try { map.setPaintProperty(id, prop, val); } catch (e) { /* layer lacks this property */ } }
function hide(id) { map.setLayoutProperty(id, 'visibility', 'none'); }
function restyle() {
  for (const l of map.getStyle().layers) {
    const id = l.id, t = l.type, sl = l['source-layer'] || '';
    if (t === 'background') set(id, 'background-color', C.land);
    if (t === 'fill-extrusion') { hide(id); continue; }
    // decoration nobody misses at Macau's scale; each drawn layer costs time on every frame
    if (/hatching|^tunnel_|^boundary|aeroway_taxiway|park_outline|waterway_tunnel/.test(id)) { hide(id); continue; }
    if (t === 'symbol') {
      if (['poi', 'aerodrome_label', 'housenumber', 'water_name', 'mountain_peak', 'place'].includes(sl) || /poi|housenum/.test(id)) { hide(id); continue; }
      map.setLayoutProperty(id, 'text-field', ['coalesce', ['get', 'name:zh-Hant'], ['get', 'name:zh'], ['get', 'name']]);
      map.setLayoutProperty(id, 'text-font', ['Noto Sans Regular']); // the one font whose Chinese characters are bundled
      set(id, 'text-color', C.text); set(id, 'text-halo-color', C.halo); set(id, 'text-halo-width', 1.4);
      map.setLayerZoomRange(id, Math.max(l.minzoom || 0, 14.5), 24); // map text only at street level
      const inMacau = ['case', ['within', GEO.lit], 1, 0]; // no map text outside Macau
      set(id, 'text-opacity', sl === 'transportation_name' ? ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15, inMacau] : inMacau);
      continue;
    }
    if (sl === 'water' && t === 'fill') set(id, 'fill-color', C.water);
    if (sl === 'waterway' && t === 'line') set(id, 'line-color', C.waterLine);
    if (sl === 'landcover' && t === 'fill') { set(id, 'fill-color', /wood|forest/.test(id) ? C.wood : /sand|beach/.test(id) ? C.sand : C.green); set(id, 'fill-opacity', 1); }
    if (sl === 'park' && t === 'fill') { set(id, 'fill-color', C.green); set(id, 'fill-opacity', 1); }
    if (sl === 'landuse' && t === 'fill') set(id, 'fill-color', /park|cemetery|grass|pitch|stadium/.test(id) ? C.green : C.urban);
    if (sl === 'building' && t === 'fill') { set(id, 'fill-color', C.building); set(id, 'fill-outline-color', C.buildingLine); }
    if (sl === 'aeroway') { if (t === 'fill') set(id, 'fill-color', C.airport); if (t === 'line') set(id, 'line-color', C.runway); }
    if (sl === 'boundary') { set(id, 'line-color', '#B9B4AA'); set(id, 'line-opacity', 0.6); }
    if (sl === 'transportation' && t === 'line') {
      const major = /motorway|trunk|primary/.test(id), casing = /casing/.test(id);
      if (/rail|transit/.test(id)) set(id, 'line-color', C.rail);
      else if (/path|pedestrian|track/.test(id)) set(id, 'line-color', '#E6E2DA');
      else set(id, 'line-color', casing ? (major ? C.majorCase : C.roadCase) : (major ? C.major : C.road));
      if (/^bridge_/.test(id) && /motorway|trunk|primary|secondary/.test(id) && !/link/.test(id)) { // the bridges across the water, easy to see at every zoom
        set(id, 'line-color', casing ? '#B8B0A2' : '#FFFFFF');
        set(id, 'line-width', casing ? ['interpolate', ['exponential', 1.4], ['zoom'], 10, 2.4, 13, 4.5, 16, 15, 18, 32]
                                     : ['interpolate', ['exponential', 1.4], ['zoom'], 10, 1.2, 13, 2.8, 16, 12, 18, 27]);
        map.setLayerZoomRange(id, 9, 24);
      }
    }
  }
}
function ownLayers() {
  const sym = map.getStyle().layers.find(l => l.type === 'symbol');
  const before = sym ? sym.id : undefined;
  map.addSource('dist', { type: 'geojson', data: GEO.districts });
  map.addSource('borders', { type: 'geojson', data: GEO.borders });
  map.addLayer({ id: 'd-hit', type: 'fill', source: 'dist', paint: { 'fill-color': '#000', 'fill-opacity': 0 } }, before);
  map.addLayer({ id: 'd-sel-fill', type: 'fill', source: 'dist', filter: ['==', ['get', 'name'], ''], paint: { 'fill-color': '#C8461F', 'fill-opacity': 0 } }, before);
  map.addLayer({ id: 'd-border', type: 'line', source: 'borders', minzoom: 11.6,
    paint: { 'line-color': '#8E8E93', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.6, 0, 12.4, 0.55], 'line-width': 1.1, 'line-dasharray': [2, 2] } }, before);
  map.addLayer({ id: 'd-sel', type: 'line', source: 'dist', filter: ['==', ['get', 'name'], ''], paint: { 'line-color': '#C8461F', 'line-width': 1.6, 'line-opacity': 0.55 } }, before);
}
function syncSelLayer() {
  if (!map || !map.getLayer('d-sel')) return;
  const f = MS() && MS().type === 'district' && !S.near ? ['==', ['get', 'name'], MS().name] : ['==', ['get', 'name'], ''];
  map.setFilter('d-sel', f); map.setFilter('d-sel-fill', f);
}
function fly(center) {
  if (!map) return;
  fitted = !center; byFinger = false;
  syncSelLayer();
  const p = pads(), o = { duration: REDUCED ? 0 : 650, essential: true };
  autoUntil = performance.now() + (REDUCED ? 100 : 1000); // the lock waits for the flight to land
  // a padding option would stay on the map and add to later fitBounds padding, so centre with an offset instead
  if (center) { map.easeTo({ ...o, center, zoom: 15, offset: [0, (p.top - p.bottom) / 2] }); return; }
  o.padding = p; o.linear = true;
  let b = !MS() ? GEO.macau : MS().type === 'area' ? AREA[MS().name].bounds : GEO.dBounds[MS().name];
  if (MS() && MS().name === '路氹城') { // the resort strip, not the whole reclaimed land
    const ll = Object.values(GEO.resorts), xs = ll.map(p => p[0]), ys = ll.map(p => p[1]);
    b = [[Math.min(...xs) - 0.002, Math.min(...ys) - 0.0015], [Math.max(...xs) + 0.002, Math.max(...ys) + 0.0015]];
  }
  map.fitBounds(b, { ...o, maxZoom: 15.2 });
}

/* ---------- map badges: four areas when far, eleven districts when near (offer places are map dots, below) ---------- */
const MK = { area: [], dist: [] };
function badge(kind, name, en, onClick) {
  const w = document.createElement('div'); w.className = 'mkw';
  // the name sits inside the badge with its count, so a number can never be read as a neighbour's
  w.innerHTML = `<button class="mk" type="button" aria-pressed="false"><span class="pill"><b></b><span class="nm">${esc(name)}</span></span></button>`;
  const btn = w.firstElementChild;
  btn.addEventListener('click', e => { e.stopPropagation(); onClick(); });
  return { w, btn, name, num: btn.querySelector('.pill'), cnt: btn.querySelector('.pill b') };
}
function buildMarkers() {
  for (const a of GEO.areas) {
    const m = badge('area', a.name, a.en, () => navigate({ type: 'area', name: a.name }));
    m.mk = new maplibregl.Marker({ element: m.w, anchor: 'center' }).setLngLat(a.anchor).addTo(map); MK.area.push(m);
  }
  for (const f of GEO.districts.features) {
    const p = f.properties;
    const m = badge('dist', p.short, p.en, () => navigate({ type: 'district', name: p.name }));
    m.full = p.name;
    m.mk = new maplibregl.Marker({ element: m.w, anchor: 'center' }).setLngLat(GEO.dAnchor[p.name]).addTo(map); MK.dist.push(m);
  }
}
let shown = [], shownMode = '';
function markerMode() {
  const z = map.getZoom();
  return [z < ZD && !MS(), z >= DOTZ || !!(MS() && MS().type === 'district'), z >= DOTZ - 0.3 || hlNow.length > 0].join();
}
function updateMarkers() {
  if (!map || !MK.area.length) return;
  const base = ALL.filter(o => passF(o) && passCat(o));
  shownMode = markerMode();
  const [far, dots, quiet] = shownMode.split(',').map(v => v === 'true');
  const show = shown = [];
  for (const m of MK.area) {
    const n = bundle(base.filter(o => o.ar.includes(m.name))).length;
    const on = far && !quiet && (n > 0 || (MS() && MS().name === m.name));
    vis(m, on, n, MS() && MS().type === 'area' && MS().name === m.name); if (on) show.push(m);
  }
  for (const m of MK.dist) {
    const n = bundle(base.filter(o => o.d.includes(m.full))).length;
    const sel = !!(MS() && MS().name === m.full);
    const on = !far && !quiet && !(dots && sel) && (n > 0 || sel); // the selected district's own badge would sit on its dots
    vis(m, on, n, sel); if (on) show.push(m);
  }
  collide(show);
}
function vis(m, on, n, pressed) {
  m.w.classList.toggle('gone', !on); // fades, so pinching past a threshold does not make badges pop
  if (!on) return;
  m.n = n;
  if (m.cnt.textContent !== String(n)) m.cnt.textContent = n;
  m.btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  m.btn.setAttribute('aria-label', `${m.full || m.name}，${n} 項優惠`);
  m.w.style.zIndex = pressed ? 3 : 1;
}
// Badges that would overlap drop their name (most offers and the pressed one keep theirs); a badge under the brand or 我附近 hides.
function collide(items) {
  const kept = [];
  const ui = ['#top', '#attr', '#tolist', '#strip'].map(s => $(s).getBoundingClientRect()).filter(r => r.width);
  const sheetTop = sheet.getBoundingClientRect().top;
  const hit = r => kept.some(k => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top) || ui.some(k => r.left < k.right + 4 && r.right > k.left - 4 && r.top < k.bottom + 4 && r.bottom > k.top - 4) || r.bottom > sheetTop - 2;
  items.sort((a, b) => (b.btn.getAttribute('aria-pressed') === 'true') - (a.btn.getAttribute('aria-pressed') === 'true') || b.n - a.n);
  for (const it of items) {
    it.btn.className = 'mk';
    let r = it.num.getBoundingClientRect();
    it.btn.style.visibility = ui.slice(0, 1).some(k => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top) ? 'hidden' : '';
    if (hit(r)) { it.btn.className = 'mk nl'; r = it.num.getBoundingClientRect(); }
    kept.push({ left: r.left - 3, right: r.right + 3, top: r.top - 2, bottom: r.bottom + 2 });
  }
}

/* ---------- offer places: one dot per building or venue, numbered when it has several offers ---------- */
const DOTZ = 13.6; // below this, only a selected district's dots show
let hlNow = [];
function placeLayers() {
  if (PL.length && PL[0].d === undefined) placeDistricts();
  map.addSource('pl', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const big = ['>', ['get', 'n'], 1], on = ['any', ['==', ['get', 'h'], 1], ['==', ['get', 's'], 1]], tapped = ['==', ['get', 's'], 1];
  // Zoomed out, only the selected area's dots show; zoomed in, all do, and those outside the selected area are paler.
  // An opened offer's dots and a tapped dot always show.
  const fade = ['interpolate', ['linear'], ['zoom'], DOTZ - 0.3, ['case', on, 1, ['get', 'lo']], DOTZ + 0.2, ['case', on, 1, ['==', ['get', 'in'], 1], 1, 0.45]];
  const size = ['interpolate', ['linear'], ['zoom'], 11, ['case', on, 0.8, 0.5], DOTZ, ['case', on, 0.95, 0.66], 15.5, ['case', on, 1.15, 0.86]];
  map.addLayer({ id: 'pl-dot', type: 'circle', source: 'pl', paint: { // under the picture: something to tap, and what shows until the pictures are in
    'circle-radius': ['interpolate', ['linear'], ['zoom'], DOTZ, 9, 15.5, 13], 'circle-color': '#FFFFFF', 'circle-stroke-color': 'rgba(0,0,0,.18)', 'circle-stroke-width': 0.5,
    'circle-opacity': fade, 'circle-stroke-opacity': fade } });
  if (lite) { updatePlaces(); return; } // the outline map has no fonts: no names
  pinImages().then(() => { if (map.getLayer('pl-dot') && !map.getLayer('pl-pic')) map.addLayer({ id: 'pl-pic', type: 'symbol', source: 'pl', layout: {
    'icon-image': ['concat', 'pin-', ['get', 'k'], ['case', on, '-on', '']], 'icon-size': size, 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'symbol-sort-key': ['+', ['*', 1000, ['get', 'h']], ['get', 'n']] }, paint: { 'icon-opacity': fade } }, map.getLayer('pl-name-lo') ? 'pl-name-lo' : undefined); });
  // Merchant names are set apart from street names: in their category's colour, larger, with a wide white halo,
  // and the saving on the last line. Street names are toned down to grey so the two never read alike.
  for (const id of ['highway-name-path', 'highway-name-minor', 'highway-name-major']) if (map.getLayer(id)) map.setPaintProperty(id, 'text-color', '#9A9AA0');
  const label = ['case', ['!=', ['get', 'best'], ''], ['format', ['get', 'lab'], {}, '\n', {}, ['get', 'best'], { 'font-scale': 0.95, 'text-color': '#C8461F' }], ['get', 'lab']];
  const name = (minzoom, filter, size) => ({ type: 'symbol', source: 'pl', minzoom, filter, layout: {
    'text-field': label, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 7,
    'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': ['case', on, 1.75, 1.35], 'text-justify': 'auto',
    'symbol-sort-key': ['-', 0, ['get', 'n']], 'text-padding': 3 }, paint: {
    'text-color': '#1D1D1F', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.2, 'text-halo-blur': 0.3 } });
  // Names: venues and places with several offers as soon as their dots show; single shops at street level.
  const named = ['any', big, ['==', ['get', 'p'], 'v']], plain = ['all', ['!', on], ['!', tapped]];
  map.addLayer({ id: 'pl-name-lo', ...name(11, ['all', named, plain, ['==', ['get', 'lo'], 1]], 11.5), maxzoom: DOTZ });
  map.addLayer({ id: 'pl-name-mid', ...name(DOTZ, ['all', named, plain], 12), maxzoom: 14.6 });
  map.addLayer({ id: 'pl-name', ...name(14.6, plain, 13), maxzoom: 16.2 });
  // close in, every shop is named, even where names would touch
  const all = name(16.2, plain, 13.5); all.layout['text-allow-overlap'] = true; all.layout['text-variable-anchor'] = ['top', 'bottom', 'right', 'left', 'top-right', 'top-left', 'bottom-right', 'bottom-left'];
  map.addLayer({ id: 'pl-name-all', ...all });
  map.addLayer({ id: 'pl-on', ...name(0, ['any', on, tapped], 13) }); // the opened offer's places are named at any zoom
  updatePlaces();
}
// a pin: a white disc with the category's picture; the one that belongs to the middle card has a ring in the site's colour
async function pinImages() {
  await Promise.all(Object.entries(PINPIC).map(([k, f]) => new Promise(ok => {
    const im = new Image(); im.onerror = ok; im.src = `img/cat/${f}.png`;
    im.onload = () => {
      for (const on of [false, true]) {
        const c = document.createElement('canvas'), R = 2.5, W = 44 * R; c.width = c.height = W; const g = c.getContext('2d');
        g.shadowColor = 'rgba(0,0,0,.32)'; g.shadowBlur = 4 * R; g.shadowOffsetY = 1.2 * R; g.fillStyle = on ? '#C8461F' : '#FFFFFF';
        g.beginPath(); g.arc(W / 2, W / 2, 17 * R, 0, 7); g.fill(); g.shadowColor = 'transparent';
        if (on) { g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(W / 2, W / 2, 14.4 * R, 0, 7); g.fill(); }
        g.imageSmoothingQuality = 'high'; const q = 22 * R; g.drawImage(im, W / 2 - q / 2, W / 2 - q / 2, q, q);
        const n = `pin-${k}${on ? '-on' : ''}`; if (!map.hasImage(n)) map.addImage(n, g.getImageData(0, 0, W, W), { pixelRatio: R });
      }
      ok();
    };
  })));
}
function updatePlaces() {
  if (!map || !map.getSource('pl')) return;
  const n = {}, inn = {}, hl = new Set(hlNow);
  const here = i => S.near || !MS() || (MS().type === 'area' ? AREA_OF[PL[i].d] === MS().name : PL[i].d === MS().name);
  const best = {}, kc = {};
  for (const o of ALL) if (passF(o) && passCat(o) && matchQ(o)) for (const i of o.pl) {
    n[i] = (n[i] || 0) + 1; if ((S.near || inSel(o)) && here(i)) inn[i] = 1;
    const k = kc[i] || (kc[i] = {}); k[kOf(o)] = (k[kOf(o)] || 0) + 1;
    if (!best[i] || byValue(o, best[i]) < 0) best[i] = o;
  }
  for (const i of [...hl, S.place]) if (i !== null && !n[i]) n[i] = 0;
  const lit = S.place === null && hl.size && railL[railI] && !railL[railI].members ? railL[railI] : null;
  map.getSource('pl').setData({ type: 'FeatureCollection', features: Object.keys(n).map(k => {
    const p = PL[k], i = p.i, ks = kc[k] || { o: 1 }, kk = Object.keys(ks).sort((a, b) => ks[b] - ks[a] || (a === 'o') - (b === 'o'))[0];
    return { type: 'Feature', geometry: { type: 'Point', coordinates: p.ll }, properties: {
      i, n: n[k], k: kk, lab: lit && hl.has(i) ? lit.n : p.lab, best: lit && hl.has(i) ? (WEAK.test(lit.t) ? '' : lit.t) : n[k] > 1 ? `${n[k]} 項` : best[k] && !WEAK.test(best[k].t) ? best[k].t : '', in: inn[k] ? 1 : 0, lo: MS() && MS().type === 'district' && inn[k] ? 1 : 0, h: hl.has(i) ? 1 : 0, s: i === S.place ? 1 : 0 } };
  }) });
}
function placeDistricts() { PL.forEach(p => p.d = districtAt(p.ll[0], p.ll[1])); }
function nearestDot(pt) { // fingers are wide: take the closest dot within 16 px
  const r = 16, fs = map.queryRenderedFeatures([[pt.x - r, pt.y - r], [pt.x + r, pt.y + r]], { layers: ['pl-dot'] });
  let best = null, bd = 1e9;
  for (const f of fs) { const q = map.project(f.geometry.coordinates), d = (q.x - pt.x) ** 2 + (q.y - pt.y) ** 2; if (d < bd) { bd = d; best = f.properties.i; } }
  return best;
}
function inView(ll) { // on the part of the map the list does not cover
  const q = map.project(ll), top = topInset(), bottom = sheetTopY() - 24;
  return q.x > 20 && q.x < map.getCanvas().clientWidth - 20 && q.y > top && q.y < bottom;
}
function showPlace(ll, zoom) {
  if (!map) return;
  if (inView(ll) && (!zoom || map.getZoom() >= zoom - 0.01)) return;
  const top = topInset(), bottom = innerHeight - sheetTopY() + 24;
  autoUntil = performance.now() + (REDUCED ? 100 : 1000);
  map.easeTo({ center: ll, zoom: Math.max(map.getZoom(), zoom || 0), offset: [0, (top - bottom) / 2], duration: REDUCED ? 0 : 600, essential: true });
}
let armed = null, armTimer = 0;
const armHint = document.createElement('div'); armHint.id = 'armhint'; armHint.hidden = true; armHint.setAttribute('role', 'status'); document.body.append(armHint);
function disarm() { armed = null; armHint.hidden = true; clearTimeout(armTimer); document.querySelectorAll('.armed').forEach(e => e.classList.remove('armed')); }
function arm(key, x, y, text, el) { // true on the second tap of the same thing within 3 s
  if (armed === key) { disarm(); return true; }
  disarm(); armed = key; if (el) el.classList.add('armed');
  armHint.textContent = text; armHint.hidden = false;
  armHint.style.left = clamp(x, 70, innerWidth - 70) + 'px'; armHint.style.top = Math.max(y - 14, 60) + 'px';
  armTimer = setTimeout(disarm, 3000); return false;
}
function selectPlace(i) {
  S.place = i; if (i !== null) { S.near = null; fitted = false; }
  if (i !== null && detent !== 'peek') setDetent('peek');
  if (i === null) syncNear();
  render(); list.scrollTop = 0;
  if (i !== null) showPlace(PL[i].ll);
}
function showOffer(o) { // an opened offer lights up and names its dots, and the map moves to one if none is in view
  hlNow = o ? o.pl.slice() : [];
  if (!map || !map.getSource('pl')) return;
  updatePlaces();
  if (!hlNow.length || detent === 'full') return;
  const far = map.getZoom() < DOTZ && !(MS() && MS().type === 'district');
  if (far) { // zoomed out: frame all of the offer's places
    const xs = hlNow.map(i => PL[i].ll[0]), ys = hlNow.map(i => PL[i].ll[1]);
    autoUntil = performance.now() + (REDUCED ? 100 : 1000);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { ...pads(), bottom: innerHeight - sheetTopY() + 40 }, maxZoom: 15.5, duration: REDUCED ? 0 : 650, essential: true });
  } else if (!hlNow.some(i => inView(PL[i].ll))) showPlace(PL[hlNow[0]].ll, Math.max(DOTZ, map.getZoom()));
}

/* ---------- distances: 附近還有, 列出這一帶, 我附近 ---------- */
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 103200, (a[1] - b[1]) * 110540);
const far = (o, ref) => o.pl.length ? Math.min(...o.pl.map(i => metres(PL[i].ll, ref))) : 1e9;
const distText = m => m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} 米` : `${(m / 1000).toFixed(1)} 公里`;
// under an opened offer: up to three other offers within a short walk, so one that does not suit leads to one that might
function nearHTML(o) {
  if (!o.pl.length) return '';
  const ref = PL[o.pl[0]].ll, seen = new Set([o.id]);
  const c = ALL.filter(x => !seen.has(x.id) && x.pl.length && !x.x.length && passF(x) && !(o.vg != null && x.vg === o.vg))
    .map(x => ({ x, m: far(x, ref) })).filter(r => r.m <= 600)
    .sort((a, b) => usable(b.x) - usable(a.x) || a.m - b.m || b.x.rk - a.x.rk);
  const pick = [], names = new Set();
  for (const r of c) { const k = r.x.v || r.x.n; if (names.has(k)) continue; names.add(k); pick.push(r); if (pick.length === 3) break; }
  if (!pick.length) return '';
  return `<div class="near"><p>附近還有</p>${pick.map(({ x, m }) => {
    const i = x.pl.reduce((b, j) => metres(PL[j].ll, ref) < metres(PL[b].ll, ref) ? j : b, x.pl[0]);
    return `<button type="button" class="nr${usable(x) ? '' : ' nu'}" data-place="${i}">${iconHTML(x, 30)}<span class="rt"><span class="tt">${esc(x.v && x.vg != null ? x.v : x.n)}</span><span class="mt"><span>${distText(m)}</span>${payBit(x)}</span></span>${tagHTML(x)}</button>`;
  }).join('')}</div>`;
}
let fitted = true;

/* ---------- 我附近 ---------- */
let me = null;
function inPoly(x, y, rings) {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function districtAt(x, y) {
  for (const f of GEO.districts.features) {
    const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    if (polys.some(p => inPoly(x, y, p))) return f.properties.name;
  }
  const [[a, b], [c, d]] = GEO.macau;
  if (x < a - 0.01 || x > c + 0.01 || y < b - 0.01 || y > d + 0.01) return null;
  let best = null, bd = 1e9;
  for (const [n, [ax, ay]] of Object.entries(GEO.dAnchor)) { const dd = (ax - x) ** 2 + (ay - y) ** 2; if (dd < bd) { bd = dd; best = n; } }
  return best;
}
function located(x, y) {
  $('#locate').classList.remove('busy');
  if (!GEO) return;
  if (map) {
    if (!me) { const el = document.createElement('div'); el.className = 'me'; el.setAttribute('aria-label', '你的位置'); me = new maplibregl.Marker({ element: el }).setLngLat([x, y]).addTo(map); }
    else me.setLngLat([x, y]);
  }
  const d = districtAt(x, y);
  if (!d) { S.me = null; toast('locate-off', '你目前不在澳門範圍內，先為你顯示全澳優惠。'); if (S.sel) closeSel(); else fly(); return; }
  S.me = [x, y];
  clearQ();
  navigate({ type: 'district', name: d }, { center: [x, y], byMe: true });
  if (S.sel && S.sel.name === d) { S.byMe = true; render(); }
}
$('#locate').addEventListener('click', () => {
  const at = (Q.get('at') || '').split(',').map(Number);
  if (at.length === 2 && at.every(isFinite)) { located(at[0], at[1]); return; }
  if (!('geolocation' in navigator) || !window.isSecureContext) { toast('locate-off', '這個瀏覽器未能使用定位，請直接點選地圖上的片區。'); return; }
  $('#locate').classList.add('busy');
  navigator.geolocation.getCurrentPosition(p => located(p.coords.longitude, p.coords.latitude), err => {
    $('#locate').classList.remove('busy');
    toast('locate-off', err.code === 1 ? (FRAMED ? '這個預覽頁面不能使用定位，請直接點選地圖上的片區。' : '未獲准取得位置。可在瀏覽器設定中允許，或直接點選地圖上的片區。') : '暫時未能定位，請稍後再試。');
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
});

/* ---------- toast, offline ---------- */
let tt = 0;
function toast(icon, text, act, label) {
  const t = $('#toast');
  t.innerHTML = `${ic(icon, 18, 2.2)}<span>${esc(text)}</span>${act ? `<button type="button" data-act="${act}">${esc(label)}</button>` : ''}`;
  t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, act ? 8000 : 5000);
}
function netState() {
  const o = $('#offline');
  if (navigator.onLine) { o.hidden = true; return; }
  o.innerHTML = `${ic('wifi-off', 16, 2.4)}<span>已離線 · 列表仍可查看，地圖可能不完整</span>`;
  o.hidden = false;
}
addEventListener('online', netState); addEventListener('offline', netState); netState();
function mapProblem() { toast('wifi-off', '地圖未能載入，列表仍可正常使用。', 'reload', '重試'); }

/* ---------- dialogs: 篩選 and 關於 ---------- */
const dlg = $('#dlg');
let lastFocus = null;
function openDlg(html) {
  lastFocus = document.activeElement;
  dlg.innerHTML = `<div class="dc" role="dialog" aria-modal="true" aria-labelledby="dt"><div class="bar"></div>${html}</div>`;
  dlg.hidden = false; veil(); pushLayer();
  const f = dlg.querySelector('[data-close]'); if (f) f.focus();
}
function closeDlg(keep) { dlg.hidden = true; dlg.innerHTML = ''; veil(); if (lastFocus && lastFocus.focus) lastFocus.focus(); if (!keep) popLayer(); }
let skipPop = 0; // a window over the page is one step in the phone's history: back closes it, and closing it takes the step away
function pushLayer() { try { if (!(history.state && history.state.dl)) history.pushState({ ...(history.state || {}), dl: 1 }, ''); } catch (e) {} }
function popLayer() { if (history.state && history.state.dl) { skipPop++; history.back(); } }
dlg.addEventListener('click', e => {
  if (e.target === dlg || e.target.closest('[data-close]')) closeDlg();
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!dlg.hidden) { e.preventDefault(); closeDlg(); } else if (TAB === 'map' && S.sel && document.activeElement !== qi && ($('#page') || {}).hidden) closeSel();
});
const xBtn = `<button class="x" type="button" data-close aria-label="關閉"><span>${ic('x', 16, 2.6)}</span></button>`;

const fp = document.createElement('div');
fp.id = 'fpanel'; fp.hidden = true; fp.setAttribute('role', 'dialog'); fp.setAttribute('aria-label', '篩選');
$('#top').append(fp);
function openFilters() {
  if (!fp.hidden) { closeFilters(); return; }
  fp.hidden = false; drawFilters();
}
function closeFilters() { fp.hidden = true; fp.innerHTML = ''; }
document.addEventListener('pointerdown', e => { if (!fp.hidden && !e.target.closest('#fpanel,[data-act=filters]')) closeFilters(); }, true);
function drawFilters() {
  if (fp.hidden) return;
  const scope = TAB === 'map' ? ALL.filter(o => (narrowed() ? inPlace(o) : (!S.sel && S.q.trim()) || inSel(o)) && matchQ(o) && passCat(o)) : homeList(true); // what the list shows, before the filters
  const n = scope.filter(o => passF(o)).length;
  const seg = (k, opts, cur, attr = 'data-f') => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" ${attr}="${attr === 'data-f' ? k : v}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  fp.innerHTML = `${TAB === 'map' ? `<h3>顯示</h3>${seg('every', [['0', '精選'], ['1', '全部優惠']], S.every ? '1' : '0')}` : ''}
<h3>付款</h3>${seg('pay', [['all', '全部'], ['qr', '二維碼'], ['card', '實體卡']], S.pay)}
<div class="foot">${filtersOn() || S.every ? '<button class="sec" type="button" data-f="reset">重設</button>' : ''}<button class="pri" type="button" data-f="done">${n ? `看 ${n} 項` : '沒有符合的優惠'}</button></div>`;
}
fp.addEventListener('click', e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  const f = b.dataset.f, v = b.dataset.v;
  if (f === 'done') { closeFilters(); return; }
  if (f === 'pay') S.pay = v;
  else if (f === 'every') S.every = v === '1';
  else if (f === 'reset') { S.src = 'all'; S.orgs.clear(); S.pay = 'all'; S.every = false; }
  render(); list.scrollTop = 0; drawFilters(); refreshTabs();
});
function openAbout() {
  const up = DATA ? fmt(DATA.updated) : '';
  openDlg(`<header><h2 id="dt">關於本網站</h2>${xBtn}</header>
<button class="retour" type="button" data-act="guide">${ic('info', 18, 2.2)}再帶我走一次</button>
<p>由個人整理，不是任何銀行、卡組織或商戶的官方網站，與它們沒有關聯，也沒有收取任何費用。</p>
<p>優惠可能提前結束，名額、時段和細則以官方條款為準。資料每週更新${up ? `，最近一次是 ${up}` : ''}。</p>
<p>不設帳戶、不放廣告、不收集個人資料。你選的卡、收藏、省錢記錄和位置只留在你的手機。</p>
${foldHTML('ab:how', '內容怎樣來', `<p>簡介是自行改寫的要點，以可用銀聯付款的優惠為主；少數條款沒有寫明銀聯，優惠頁會註明，居民福利不需要用卡。首頁和地圖只推薦兩種：平時常用而且真的省到錢的，和力度特別大的。力度按一次普通消費估算，連上限和門檻一起算；你收藏或用過的種類會排前一點。沒有收費排名。「折扣最多」按可換算的最大折扣排列，只供參考。</p>
<p>地圖圓點按地址自動對到 OpenStreetMap 的門牌和建築，可能有偏差；空心圓點只知道街道。地圖資料隨網站一併提供，只有地圖程式庫從公共程式庫網站載入。</p>`)}
${foldHTML('ab:src', '商標、相片和地圖來源', `<p>文中的機構、商戶及酒店名稱只用作說明優惠所在，相關商標屬各自擁有人。</p>
${Object.keys(PHOTOS).length ? `<p class="small">商戶及場館相片來自 Wikimedia Commons 及 Openverse（多為 Flickr），已縮小及裁切，按原授權使用（以相同方式分享的相片，裁切後版本亦以同一授權提供）：${Object.entries(PHOTOS).map(([v, p]) => `${esc(v)}：<a href="${esc(p.page)}" target="_blank" rel="noopener noreferrer">${esc(p.author)}</a>，${p.licenseUrl ? `<a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.license)}</a>` : esc(p.license)}`).join('；')}。</p>` : ''}
<p class="small">地圖資料 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap 貢獻者</a>、<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>；地圖圖塊取自 <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>；地圖引擎 <a href="https://maplibre.org/" target="_blank" rel="noopener noreferrer">MapLibre</a>；圖示 <a href="https://lucide.dev/" target="_blank" rel="noopener noreferrer">Lucide</a>；類別立體圖示 <a href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noopener noreferrer">Microsoft Fluent Emoji</a>（MIT）。</p>`)}`);
}
$('#brand').addEventListener('click', e => { e.preventDefault(); openAbout(); });

/* ---------- 帶路: what this site is for, in the order someone needs it. What do you want to do, whose card do you have, then one shop to go to and
   the steps to get the saving there. It opens by itself on the first visit only (not over a shared link), each step can be left at once, and what is
   answered stays: the home page opens on that situation and shows what those cards can use. Later the bubble on the home page and the row under
   each list lead straight to the last step. */
const WEL_KEY = 'mm-wel', SCSAY = { go: '去珠海前，看口岸附近哪些店有減', eat: '餐廳、咖啡店、小食', buy: '超市、藥房、日常買的東西', fun: '玩樂、酒店、帶小朋友', meal: '一班人食餐好的' };
const wel = document.createElement('div');
wel.id = 'wel'; wel.hidden = true; wel.setAttribute('role', 'dialog'); wel.setAttribute('aria-modal', 'true'); wel.setAttribute('aria-labelledby', 'wl-h');
document.body.append(wel);
const GD = { s: 1, s0: 1, k: '', i: 0, q: '', none: false, from: null };
let welOff = null; // what to do once the guide's own history step is gone
const welSeen = () => { try { return !!localStorage.getItem(WEL_KEY); } catch (e) { return false; } };
const welPush = () => { try { if (!(history.state && history.state.wl)) history.pushState({ ...(history.state || {}), wl: 1 }, ''); } catch (e) {} };
function openGuide(k = '', q = '') { // k: a situation is known already, so it goes straight to the answer
  if (!ALL.length) return;
  Object.assign(GD, { s: k ? 3 : 1, s0: k ? 3 : 1, k, i: 0, q, none: false, from: document.activeElement });
  const go = () => { welPush(); wel.hidden = false; veil(); tintBar(); drawGuide(); };
  if (!dlg.hidden) closeDlg(true); // its history step is replaced below
  if (history.state && history.state.dl) { try { const { dl, ...rest } = history.state; history.replaceState(rest, ''); } catch (e) {} }
  if ($('#page').hidden) go(); else closePage(false, go);
}
function closeGuide(then, fromPop) {
  wel.hidden = true; wel.innerHTML = ''; veil(); tintBar(); try { localStorage.setItem(WEL_KEY, '1'); } catch (e) { /* private mode */ }
  if (mineNew) { mineNew = false; EXP.clear(); render(); }
  if (GD.s0 === 1 && GD.k && sceneList(GD.k).length) PART = GD.k;
  if (GD.s0 === 1) { heroSig = ''; refreshTabs(); }
  const f = () => { if (then) then(); else refocus(GD.from); };
  if (!fromPop && history.state && history.state.wl) { welOff = f; history.back(); } else f();
}
function guideBack() { if (GD.s > GD.s0) { GD.s = GD.s === 3 && myN() && !GD.asked ? 1 : GD.s - 1; drawGuide(); return true; } return false; }
// what the answer is drawn from: today's offers for that situation that these cards can use, the best first
function guideList() {
  const it = (x, r) => { const o = head(x); return { x, o, r, key: r ? `r:${o.id}|${r.n}` : hcKey(x), n: r ? r.n : nameOfItem(x) }; };
  const ok = ({ o }) => onToday(o) && usable(o) && !(o.hr && hourNow() < o.hr[0]);
  let L = [];
  if (GD.k === 'go' && portNow()) { const g = goParts(); L = [...g.shops.map(r => it(BY_ID[r.o], r)), ...g.town.slice(0, 3).map(x => it(x))]; }
  else L = sceneList(GD.k).map(x => it(x));
  L = L.filter(ok);
  if (/飲杯/.test(GD.q)) { // asked for a drink: any café or tea shop, those with drinks off first
    const wet = o => /飲品/.test(o.b), d = ALL.filter(o => !o.x.length && /咖啡|奶茶|水果茶|果汁|caf[eé]/i.test(o.n) && !/零售|酒廊/.test(o.n + o.b) && o.t && !WEAK.test(o.t)).map(o => it(o)).filter(ok);
    if (d.length) L = d.sort((a, b) => wet(b.o) - wet(a.o) || worth(b.x) - worth(a.x));
  }
  if (GD.none && GD.k === 'eat' && !L.some(({ o }) => o.el === 'any')) L = [...sceneList('meal').map(x => it(x)).filter(i => ok(i) && i.o.el === 'any'), ...L]; // someone without a card: first what any bank's card can use
  if (GD.none) L = [...L.filter(({ o }) => o.el === 'any'), ...L.filter(({ o }) => o.el !== 'any')];
  if (H.near && S.me && GD.k !== 'go') L.sort((a, b) => nearOf(a.x) - nearOf(b.x));
  return L.slice(0, 10);
}
const mapHref = a => IOS ? `https://maps.apple.com/?q=${encodeURIComponent(a)}` : ANDROID ? `geo:0,0?q=${encodeURIComponent(a)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const outTo = ANDROID ? '' : ' target="_blank" rel="noopener noreferrer"';
/* How an offer is used, as steps to follow: sign up or book if it asks for it, where to go, how to pay, what to look at before leaving.
   b: the step; s: what helps with it; a: the button that does it. Everything comes from the offer's own data. */
const hwStep = t => { // 怎樣拿 in the data is one sentence: its first words are the step, unless they only say where
  const m = t.match(/^([^，；（]{2,16})(?:[，；](.*))?$/); if (m && !/^[在到]/.test(t)) return { b: m[1], s: m[2] || '' };
  const b = [[/領券/, '先領券'], [/買票|卡買/, '買票'], [/預訂/, '在官方連結預訂'], [/提款/, '用中銀手機銀行掃碼提款']].find(([re]) => re.test(t)); return b ? { b: b[1], s: t } : { b: t, s: '' };
};
function placeStep(x, r) {
  const o = head(x), n = x.members ? x.members.length : o.addr.length, near = PORTS.filter(p => p.o === o.id), nav = navLink(o, 'sta'), a = o.addr.length ? stripAddr(o.addr[0]) : '';
  const at = q => `<a class="sta" href="${esc(mapHref(q.a))}"${outTo}>${ic('map-pin', 13, 2.4)}地圖</a>`;
  if (r) return { b: `去${shopName(r, o) || r.n}`, s: r.w, a: at(r) };
  if (o.kd === 'n' || o.web && !o.pl.length) return null;
  if (x.members) return { b: '揀一間店', s: x.members.slice(0, 3).map(m => m.n).join('、') + (n > 3 ? ` 等 ${n} 間` : '') };
  if (near.length) { const k = uniq(near.map(q => q.a)).length; return k > 1 ? { b: '去口岸附近的店', s: `${k} 間，地址在下面` } : { b: `去${shopName(near[0], o) || near[0].n}`, s: `${near[0].w}，或其他參與門店`, a: at(near[0]) }; }
  if (o.all) return { b: /^全澳(?!參與商戶)/.test(a) ? (a === '全澳' ? '全澳都可以用' : /公巴/.test(a) ? '搭公巴' : `去${a.split('，')[0].replace(/^全澳/, '')}`) : '去任何一間參與商戶', s: /^全澳.*，/.test(a) ? a.split('，').slice(1).join('，') : '' };
  if (o.x.length) {
    if (/^iPhone|App|網站/.test(a)) return { b: `打開${a.split('（')[0]}`, s: '' };
    const c = uniq((o.n + a).match(/韓國|日本|泰國/g) || []), w = where(o);
    return { b: /接送/.test(o.n) ? '這些行程可以用' : w === '澳門以外' ? '在澳門以外消費' : `去${w === '海外' && c.length === 1 ? c[0] : w}`, s: o.addr.map(stripAddr).slice(0, 3).join('、') + (n > 3 ? ` 等 ${n} 處` : '') };
  }
  if (n > 1 && o.pl.length) { const b = stripAddr(branch(o)), u = /、/.test(b) ? '處' : '間分店'; return { b: `去${S.me ? '最近的' : '其中'}一${u}`, s: `${b}，共 ${n} ${u[0]}`, a: nav }; }
  const name = isEvent(o) ? o.addr[0].split('：')[0] : /[賞獎]|簽賬/.test(o.n) ? '參與地點' : o.sj || o.n;
  return { b: `去${name}`, s: (n > 1 ? o.addr.map(stripAddr).join('、') : a) || o.d.map(d => DIST[d].short).join('、') || '地點看官方條款', a: nav };
}
function payStep(o) {
  const app = [...mine().keys()].filter(b => o.el === 'any' || b === o.org).map(b => APPS[b] || '雲閃付')[0] || (o.el === 'any' ? '' : APPS[o.org]) || '銀行 App 或雲閃付';
  const no = !usable(o), join = p => [no ? '你選的卡可能用不了' : '', p, o.na ? '條款沒有寫明銀聯，付款前先問' : ''].filter(Boolean).join('。');
  const how = '<button class="sta" type="button" data-act="how">怎樣用</button>', p = o.pay.replace(o.rg ? /，須先報名$/ : /^$/, '');
  if (/^毋須付款/.test(p)) return { b: '不用付款', s: join(p.replace(/^毋須付款|[（）]/g, '')), no };
  if (/^任何付款方式/.test(p)) return { b: '付款方式不限', s: join(''), no };
  if (/^中銀銀聯二維碼$|銀聯二維碼付款$/.test(p)) return { b: `打開${app}，出示銀聯二維碼`, s: join(/^中銀/.test(p) || (myN() && !no && /^境外（含澳門）/.test(p)) ? '' : p), no, a: how };
  const q = p.replace(/^中銀信用卡（實體卡或手機內的信用卡）$/, '實體卡或手機內的卡都可以').replace(/^境外（含澳門）發行的(62開頭)?銀聯卡：/, (m, k) => k ? '62 開頭的卡，' : '');
  return { b: o.kd === 'n' ? '申請大豐銀聯卡' : /提款|乘車碼/.test(p + o.pt) ? `用${o.pt}` : `用${o.pt}付款`, s: join(q === o.pt || o.kd === 'n' || /^(所有)?銀聯卡$|^中銀銀聯二維碼、中銀銀聯卡$/.test(q) ? '' : q), no, a: o.qr && !/乘車碼|未支援二維碼/.test(p + o.pt) ? how : '' };
}
function stepsOf(x, r) {
  const o = head(x), L = [], hw = o.hw || '', late = /換券/.test(hw), there = /^現場|提款/.test(hw), whole = /卡買|提款/.test(hw), buy = /買票|卡買/.test(hw);
  if (GD.none && !wel.hidden && !/^(毋須|任何付款)/.test(o.pay)) L.push({ b: o.el === 'any' ? '先有一張銀聯卡' : `先有一張${bankName(o.org).replace(/（.*?）|澳門分行$|股份有限公司/g, '')}的卡`, s: o.el === 'any' ? `澳門 ${uniq(CLIST.map(c => c.bank)).length} 間銀行有發，先看看有哪些` : '這項只限這間銀行的卡', a: '<button class="sta" type="button" data-gd="cards">看卡</button>' });
  if (o.rg) { const w = /領券/.test(o.b) ? '領券' : '報名'; L.push({ b: '先' + w, s: '', a: `<a class="sta" href="${esc(safeUrl(o.rg))}" target="_blank" rel="noopener noreferrer">去${w}</a>` }); }
  const p = placeStep(x, r);
  if (hw && !late && !there) L.push({ ...hwStep(hw), a: buy && p ? p.a : '' });
  if (p && !buy) L.push(p);
  if (there) L.push(hwStep(hw));
  if (!whole) L.push(payStep(o));
  if (late) L.push({ b: '付款後換券', s: hw });
  else if (/折$|^滿.*減|^減|^半價$|^買.送一$|^隨機/.test(o.t || '')) L.push({ b: '看看金額有沒有減', s: '' });
  else if (/^\d+元$/.test(o.t || '')) L.push({ b: `看看是不是收 ${o.t}`, s: '' });
  return L;
}
const stepsHTML = L => `<ol class="stp">${L.map((t, i) => `<li><i>${i + 1}</i><span><b${t.no ? ' class="no"' : ''}>${esc(t.b)}</b>${t.s ? `<small>${esc(t.s)}</small>` : ''}</span>${t.a || ''}</li>`).join('')}</ol>`;
function drawGuide() {
  const sc = SCENES.filter(([k]) => sceneList(k).length), top = (b, skip) => `<header class="wl-t">${b ? `<button class="wl-b" type="button" data-gd="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button>` : '<span class="wl-m">澳門<b>著數</b><small>非官方</small></span>'}<button class="wl-x" type="button" data-gd="close">${skip}</button></header>`;
  const first = GD.s0 === 1; let h = '';
  if (GD.s === 1) h = `<div class="wl-p"><img src="img/welcome.webp" alt="">${top(false, '先逛逛')}</div>
<div class="wl-c"><h1 id="wl-h" tabindex="-1">用銀聯卡，哪裡有得減？</h1><p>${LEAN ? '' : `整理了 ${ALL.length} 項居民用得到的優惠，每週更新。<br>`}${myN() ? '揀一樣，就告訴你去哪間、怎樣付。' : '答兩條，就告訴你去哪間、怎樣付。'}</p>
<h2>現在想做甚麼？</h2><div class="wl-o">${sc.map(([k, , i]) => `<button type="button" data-gk="${k}">${catImg(i, 34)}<span><b>${sceneName(k)}</b><small>${k === 'go' && !portNow() ? '去香港、台灣和其他地方' : SCSAY[k]}</small></span>${ic('chevron-right', 16, 2.6)}</button>`).join('')}</div></div>`;
  else if (GD.s === 2) h = `${top(true, '跳過')}<div class="wl-c"><h1 id="wl-h" tabindex="-1">你有哪間銀行的銀聯卡？</h1><p>可以揀幾間。不用輸入卡號，只記在這部手機。</p>
<div class="wl-k">${[...BANKS, OTHER].map(b => { const on = mine().has(b); return `<button type="button" role="checkbox" aria-checked="${on}" data-gb="${b}">${esc(b === OTHER ? '其他銀行' : bankName(b).replace(/（.*?）|澳門分行$|股份有限公司/g, ''))}<i>${on ? ic('check', 14, 3) : ''}</i></button>`; }).join('')}<button class="non" type="button" data-gd="none">還沒有銀聯卡</button></div></div>
<footer class="wl-f"><button class="pri" type="button" data-gd="next"${myN() ? '' : ' disabled'}>看去哪間</button></footer>`;
  else {
    const L = guideList(), g = L[GD.i % (L.length || 1)], near = GD.k !== 'go', rest = L.map((v, i) => [v, i]).filter(([v]) => v !== g).slice(0, 3);
    if (!g) h = `${top(first, first ? '去首頁' : '關閉')}<div class="wl-c">${emptyHTML('calendar-x', '這一類今日沒有你的卡用得到的', '可以換一類，或者看看全部優惠。')}</div><footer class="wl-f">${first ? '<button class="sec" type="button" data-gd="again">換一類</button>' : ''}<button class="pri" type="button" data-gd="close">看其他優惠</button></footer>`;
    else h = `${top(first, first ? '去首頁' : '關閉')}<div class="wl-c wl-a"><p class="wl-q">${catImg(SCENES.find(s => s[0] === GD.k)[2], 26)}${esc(GD.q || `${sceneName(GD.k)}，先看這間`)}${near ? `<button class="nearb" type="button" data-gd="near" aria-pressed="${H.near}">${ic('navigation', 14, 2.4)}離我近</button>` : ''}</p>
<div class="wl-d"><h1 id="wl-h" tabindex="-1">${esc(g.n)}</h1>${dealOf(g.o)}<p>${esc(g.r ? offText(g.o) : textOf(g.x))}</p>${endBit(g.o)}</div>
${stepsHTML(stepsOf(g.x, g.r))}${rest.length ? `<h2>也可以去</h2><div class="wl-r">${rest.map(([v, i]) => `<button type="button" data-gi="${i}"><b>${esc(v.n)}</b>${dealOf(v.o)}</button>`).join('')}</div>` : ''}</div><footer class="wl-f"><button class="pri" type="button" data-gd="open">看這項詳情</button></footer>`;
  }
  wel.className = 's' + GD.s; wel.innerHTML = h; wel.scrollTop = 0; const c = wel.querySelector('.wl-c'); if (c) c.scrollTop = 0;
  const t = $('#wl-h'); if (t) t.focus({ preventScroll: true });
}
wel.addEventListener('click', e => {
  const b = e.target.closest('[data-gk],[data-gb],[data-gd],[data-gi]'); if (!b) return;
  const { gk, gb, gd, gi } = b.dataset;
  if (gk) { GD.k = gk; GD.i = 0; GD.asked = !myN(); GD.s = myN() ? 3 : 2; drawGuide(); }
  else if (gi) { GD.i = +gi; drawGuide(); }
  else if (gb) { pickBank(gb); const y = wel.querySelector('.wl-c').scrollTop; drawGuide(); wel.querySelector('.wl-c').scrollTop = y; const n = wel.querySelector(`[data-gb="${gb}"]`); if (n) n.focus({ preventScroll: true }); }
  else if (gd === 'next') { GD.none = false; GD.s = 3; drawGuide(); }
  else if (gd === 'none') { if (myN()) { MY = { b: [], c: [] }; saveMine(); } GD.none = true; GD.s = 3; drawGuide(); }
  else if (gd === 'back') { if (!guideBack()) closeGuide(); }
  else if (gd === 'again') { GD.s = 1; drawGuide(); }
  else if (gd === 'near') { if (H.near) { H.near = false; GD.i = 0; drawGuide(); } else wantNear(() => { H.near = true; GD.i = 0; if (!wel.hidden) drawGuide(); }); }
  else if (gd === 'cards') closeGuide(() => setTab('card'));
  else if (gd === 'open') { const L = guideList(), g = L[GD.i % L.length]; closeGuide(() => openPage(g.key)); }
  else if (gd === 'close') { const say = GD.s0 === 1 && GD.s === 3 && myN(); closeGuide(() => { if (say) toast('credit-card', '已按你的卡整理。要改可按右上角「我的」'); }); }
});
addEventListener('keydown', e => {
  if (wel.hidden || !dlg.hidden) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeGuide(); }
  else if (e.key === 'Tab') { // keep the focus inside
    const bs = [...wel.querySelectorAll('button:not([disabled]),a')], i = bs.indexOf(document.activeElement); if (!bs.length) return;
    e.preventDefault(); bs[(i + (e.shiftKey ? bs.length - 1 : 1) + bs.length) % bs.length].focus();
  }
}, true);

/* ---------- 首頁: every offer findable from one page, like a deals app; the map is one tab of four ---------- */
const RE_SPA = /水療|SPA|Spa|美容|護理|按摩|Beauty|美甲|髮型|抗衰|護膚/, RE_CASH = /提款|取現|取款|繳費|學費|ATM/;
// a restaurant's 「鑽石卡」 or a spa voucher is not jewellery: the shop's own name (or what it sells) decides
const isJewel = o => o.cat !== '美食' && (/珠寶|鐘錶|首飾|金飾|鑽石|玉器|金行/.test(o.n + o.v) || /首飾|金飾|珠寶/.test(o.b));
const isSpa = o => o.cat !== '美食' && RE_SPA.test(o.n + o.v + o.b);
const isCash = o => RE_CASH.test(o.n + o.b) || o.g === '外地取錢' || o.g === '留學·繳費';
// kinds of offer, used by search and by the shop page
const TILES = [
  ['food', '美食', o => o.cat === '美食'], ['shop', '購物', o => o.cat === '購物'], ['fun', '娛樂', o => o.cat === '娛樂'], ['travel', '出行', o => o.cat === '出行'],
  ['spa', '水療美容', isSpa], ['jewel', '珠寶', isJewel],
  ['hotel', '酒店餐廳', o => o.cat === '美食' && !!(o.v || o.resorts.length || o.addr.some(a => /酒店/.test(a)))], ['cash', '取錢繳費', isCash],
];
const TILE = Object.fromEntries(TILES.map(t => [t[0], t]));
const tileOf = o => o.k === 'free' && /醫療/.test(o.n) ? 'pill' : isJewel(o) ? 'jewel' : isSpa(o) ? 'spa' : isCash(o) ? 'cash' : ({ 美食: 'food', 購物: 'shop', 娛樂: 'fun', 出行: 'travel' })[o.cat] || 'all';
const catImg = (k, s) => `<img class="c3d" src="img/cat/${k}.png" width="${s}" height="${s}" alt="" decoding="async">`;
const H_AREAS = [['all', '全部片區', () => true], ['澳門半島', '澳門半島'], ['氹仔', '氹仔'], ['路氹城', '路氹城'], ['路環', '路環'],
  ['wide', '全澳通用', o => o.all], ['web', '網上', o => o.web], ['away', '澳門以外', o => o.x.length > 0]]
  .map(([k, l, f]) => [k, l, f || (o => o.ar.includes(k))]);
const nearOf = x => S.me ? Math.min(...(x.members || [x]).map(o => o.pl.length ? far(o, S.me) : 1e9)) : 1e9;
const H_SORTS = [['rec', '推薦', byValue], ['best', '折扣最多', (a, b) => usable(b) - usable(a) || (b.p ?? -1) - (a.p ?? -1) || byValue(a, b)], ['soon', '快將結束', byEnd], ['near', '離我最近', (a, b) => nearOf(a) - nearOf(b) || byValue(a, b)]];
const H = { q: '', area: 'all', cat: 'all', sort: 'rec', near: false }; // q, area, cat and sort belong to search; near orders the home page by distance
let TAB = 'map', FEEDN = 20, dropOpen = '';
const hterms = () => H.q.trim().split(/\s+/).map(norm).filter(Boolean);
function homeList(beforeFilters) { // search looks through every live offer, 精選 or not
  const t = hterms(), a = H_AREAS.find(x => x[0] === H.area), c = TILE[H.cat];
  return ALL.filter(o => (!t.length || t.every(x => finds(o, x))) && a[2](o) && (!c || c[2](o)) && (beforeFilters || passF(o)));
}
const areaText = o => {
  if (o.x.length) return where(o); if (o.all) return '全澳'; if (o.web) return '網上';
  if (S.me && (H.near || H.sort === 'near') && o.pl.length > 1) { const p = spotOf(o), d = p && DIST[p.d]; if (d) return '最近：' + d.short; }
  if (o.addr.length > 1 && !o.vg) return `${o.addr.length} 間分店`;
  return o.resorts[0] || (o.d[0] && DIST[o.d[0]] ? DIST[o.d[0]].short : '');
};

/* 精選: the home page and the map show only what residents would really use; everything else is found by search.
   The choice is made in source/offers.csv (場景, 合併) by the rules in README.md. */
const SCENES = [['go', '過關', 'bag', 'Border'], ['eat', '食飯', 'food', 'Eat'], ['buy', '日用', 'shop', 'Daily'], ['fun', '週末', 'fun', 'Weekend'], ['meal', '聚餐', 'hotel', 'Gather']];
const DOW = new Date(dayN(TODAY) * 864e5).getUTCDay(), DAYC = '日一二三四五六';
const TMRW = new Date((dayN(TODAY) + 1) * 864e5).toISOString().slice(0, 10);
let HOL = new Set(), PORTS = []; // public holidays (source/holidays.txt); shops near the three land ports (source/ports.csv)
// why an offer does not run today, '' when it does. fu: it has not begun; wd: its weekdays; bo: dates it stops; nh: not on public holidays (2: nor on the day before)
const offToday = o => o.s > TODAY ? 'fu' : o.wd && !o.wd.includes(DOW) ? 'wd' : (o.bo || []).some(([a, b]) => TODAY >= a && TODAY <= b) ? 'bo' : o.nh && (HOL.has(TODAY) || o.nh === 2 && HOL.has(TMRW)) ? 'nh' : '';
const onToday = o => !offToday(o);
const hourText = h => `${h < 12 ? '早上' : h < 18 ? '下午' : '晚上'} ${h > 12 ? h - 12 : h} 時`;
const dayBit = o => { // the part of a row about when: said only when it matters today
  const w = offToday(o), said = /逢/.test(o.b);
  if (w === 'fu') return `<b class="soon">${leftText(o, o.left)}</b>`;
  if (w === 'wd') return `<b class="soon">今日不適用${said ? '' : `，${daysText(o)}`}</b>`;
  if (w) return `<b class="soon">${w === 'nh' ? '今日假期，未必適用' : '今日不適用'}</b>`;
  if (o.hr && hourNow() < o.hr[0]) return `<b class="soon">${hourText(o.hr[0])}起</b>`;
  return o.wd && !said ? daysText(o) : '';
};
const exceptText = o => { // the days it stops, unless the summary says so already
  const l = [o.nh && !/假期/.test(o.b) ? `公眾假期${o.nh === 2 ? '及前夕' : ''}除外` : '', ...(o.bo || []).filter(([, b]) => b >= TODAY && b <= o.e).slice(0, 1).map(([a, b]) => `${fmt(a)}${a === b ? '' : `至${fmt(b)}`}除外`)].filter(Boolean);
  return l.length ? `，${l.join('，')}` : '';
};
const daysText = o => { // [5,6,0] → 星期五至日; [0,1,2,5,6] → 星期三、四休息
  const off = [1, 2, 3, 4, 5, 6, 0].filter(d => !o.wd.includes(d));
  if (off.length <= 2 && !(off[0] === 6 && off[1] === 0)) return `星期${off.map(d => DAYC[d]).join('、')}休息`;
  const s = o.wd.find(d => !o.wd.includes((d + 6) % 7)); return `星期${DAYC[s]}至${DAYC[(s + o.wd.length - 1) % 7]}`;
};
const sameWords = (b, t) => b.replace(/MOP|CNY|HK\$|澳門元|優惠|單筆|消費|[，,。\s]/g, '').replace(/立減/g, '減') === (t || '').replace(/\s/g, '');
const uniq = l => [...new Set(l.filter(Boolean))];
const mgKey = o => `g:${o.mg}|${o.t}`;
function bundle(items) { // offers with the same 合併 and the same saving are one card
  const at = new Map(), out = [];
  for (const o of items) {
    if (!o.mg) { out.push(o); continue; }
    const k = mgKey(o);
    if (at.has(k)) at.get(k).members.push(o); else { const g = { members: [o], mg: o.mg, key: k }; at.set(k, g); out.push(g); }
  }
  return out.map(x => x.members && x.members.length < 2 ? x.members[0] : x);
}
const head = x => x.members ? x.members[0] : x;
const branches = x => (x.members || [x]).reduce((n, o) => n + Math.max(1, o.addr.length), 0);
// what is worth showing first: its score, a little more for the kinds this visitor saved or used before (known on this phone only), last if not today
let LIKED = new Set(); // read once when the page opens, so that rows never jump while someone is looking at them
const liked = () => new Set([...Object.keys(FAV).flatMap(k => { const x = itemOf(k); return x ? [head(x)] : []; }), ...USED.map(u => BY_ID[u.i]).filter(Boolean)].map(o => o.ki));
const worth = x => { const o = head(x); return o.rk + Math.min(branches(x), 8) * .5 + (LIKED.has(o.ki) ? 6 : 0) - (onToday(o) ? 0 : 40); };
const byWorth = (a, b) => (H.near && S.me ? nearOf(a) - nearOf(b) : 0) || worth(b) - worth(a);
// 最新活動: for two weeks from the day it began or was first listed (nw, set by tools/build_site_data.py)
const NEWDAYS = 14, isNew = o => !!o.nw && dayN(TODAY) - dayN(o.nw) >= 0 && dayN(TODAY) - dayN(o.nw) < NEWDAYS;
const minSpend = o => { // in patacas, roughly: 2,500 Taiwan dollars is not a big spend
  const m = o.b.match(/滿\s*(?:等值)?(?:MOP|HK\$|HKD|CNY|RMB|新台幣)?\s*([\d,]+)/); return m ? +m[1].replace(/,/g, '') / (/新台幣/.test(o.b) ? 4 : /日圓/.test(o.b) ? 18 : /韓圜/.test(o.b) ? 170 : 1) : 0; };
const newItems = () => ALL.filter(o => isNew(o) && usable(o)).sort((a, b) => b.nw.localeCompare(a.nw) || minSpend(a) - minSpend(b) || byValue(a, b));
const EVERYDAY = 1000, newMain = () => { const L = newItems(), m = L.filter(o => minSpend(o) < EVERYDAY); return m.length ? m : [...L].sort((a, b) => minSpend(a) - minSpend(b)).slice(0, 2); };
const newsDay = o => `${fmt(o.nw)}${o.nw === o.s ? '開始' : '收錄'}`;
/* They live in a window at the side, opened by a button beside 今日用得著.
   The window slides in over the page and closes with a tap beside it, a swipe to the right, the × or the phone's own back. */
const SEEN_KEY = 'mm-new';
const seenNew = () => { try { return (localStorage.getItem(SEEN_KEY) || '').split(','); } catch (e) { return []; } };
let sideOn = false;
function newBtn() {
  const L = ALL.length ? newMain() : [], seen = seenNew(); if (!L.length) return '';
  return `<button class="nearb nwb${L.some(o => !seen.includes(o.id)) ? ' fresh' : ''}" type="button" data-side="on" aria-haspopup="dialog" aria-label="最新活動，${L.length} 項">最新 ${L.length}${ic('chevron-right', 14, 2.6)}</button>`;
}
const newsRows = L => [...by(L, newsDay)].map(([d, l]) => `<h3>${d}</h3><div class="hcards">${l.map(cardHTML).join('')}</div>`).join('');
function sideHTML() {
  return `<header><h2>最新活動<em lang="en">New</em></h2><button type="button" data-side="off" aria-label="關閉">${ic('x', 18, 2.6)}</button></header><div class="sdl">${newsRows(newMain())}${newItems().length > newMain().length ? foldHTML('new', '簽賬較多才有的', newsRows(newItems().filter(o => !newMain().includes(o)))) : ''}</div>`;
}
function openSide(push = true) {
  if (sideOn || !newItems().length) return; sideOn = true; hideTip();
  const el = $('#side'), pn = el.lastElementChild; pn.innerHTML = sideHTML(); pn.style.transform = ''; el.hidden = false; el.classList.remove('off');
  try { localStorage.setItem(SEEN_KEY, newItems().map(o => o.id).join()); if (push) history.pushState({ ...(history.state || {}), sd: 1 }, ''); } catch (e) {}
  sideFrom = document.activeElement; veil();
  const nb = $('.nwb'); if (nb) nb.classList.remove('fresh'); pn.querySelector('[data-side]').focus({ preventScroll: true });
}
function closeSide(fromPop) {
  if (!sideOn) return;
  if (!fromPop && history.state && history.state.sd) { history.back(); return; } // popstate finishes it
  sideOn = false; veil(); refocus(sideFrom); sideFrom = null; const el = $('#side'), done = () => { if (!sideOn) { el.hidden = true; el.lastElementChild.innerHTML = ''; } };
  el.lastElementChild.style.transform = ''; el.classList.add('off'); setTimeout(done, REDUCED ? 0 : 260);
}
function initSide() {
  const d = document.createElement('div'); d.id = 'side'; d.hidden = true; d.innerHTML = '<div class="sdm" data-side="off"></div><aside role="dialog" aria-modal="true" aria-label="最新活動"></aside>'; document.body.append(d);
  let x0 = 0, dx = 0, on = false; const pn = d.lastElementChild;
  d.addEventListener('click', v => { if (v.target.closest('[data-side]')) closeSide(); });
  // a swipe to the right takes the window with it; up and down still scrolls (touch-action: pan-y)
  pn.addEventListener('pointerdown', v => { x0 = v.clientX; dx = 0; on = v.pointerType !== 'mouse'; });
  pn.addEventListener('pointermove', v => { if (!on) return; dx = Math.max(0, v.clientX - x0); if (dx > 8) { pn.style.transition = 'none'; pn.style.transform = `translateX(${dx}px)`; } });
  const end = v => { if (!on) return; on = false; pn.style.transition = ''; if (v.type === 'pointerup' && dx > 70) { pn.addEventListener('click', q => q.stopPropagation(), { capture: true, once: true }); closeSide(); } else pn.style.transform = ''; };
  pn.addEventListener('pointerup', end); pn.addEventListener('pointercancel', end);
  addEventListener('keydown', v => { if (v.key === 'Escape' && sideOn && $('#page').hidden && !v.defaultPrevented) closeSide(); });
  if (history.state && (history.state.sd || history.state.dl)) try { const { sd, dl, ...rest } = history.state; history.replaceState(rest, ''); } catch (q) {}
}
const allIn = k => bundle(ALL.filter(o => o.sc === k && usable(o))).sort(byWorth);
// a situation lists what is recommended; with fewer than three of those (few offers live, or few for your card) the next best make it three
const picksIn = k => { const l = allIn(k), r = l.filter(x => isRec(head(x))); if (LEAN && k !== 'day') return l.filter(x => head(x).rk >= OKRK); return r.length >= 3 || k === 'day' ? r : [...r, ...l.filter(x => !r.includes(x) && head(x).rk >= 45).slice(0, 3 - r.length)]; };
const itemOf = key => {
  if (key.startsWith('r:')) return BY_ID[key.slice(2).split('|')[0]]; // a shop near a port: its offer
  if (key.startsWith('g:')) { const m = ALL.filter(o => o.mg && mgKey(o) === key); return m.length > 1 ? { members: m, mg: m[0].mg, key } : m[0]; }
  if (key.startsWith('v:')) { const m = ALL.filter(o => String(o.vg) === key.slice(2)); return m.length > 1 ? { members: m } : m[0]; }
  return BY_ID[key.slice(2)];
};
const shortName = n => n.replace(/(?<=..)(火鍋|餐廳|超自然空間)$/, '').replace(/^澳門(?=team)/, '');
const nameOfItem = x => {
  if (x.mg && x.members) { const n = uniq((x.members[0].x.length ? [...x.members].sort((a, b) => ALL.indexOf(a) - ALL.indexOf(b)) : x.members).map(m => shortName(m.n))); // the sheet's order: best-known first, the same on every page
    return n.length <= 4 ? n.join('、') : x.members[0].x.length ? `${n.slice(0, 2).join('、')}等 ${n.length} 間` : x.mg; }
  return x.members ? `${x.members[0].v} · ${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶'}` : x.n;
};
const venuesOf = x => uniq(x.members.map(m => (m.resorts[0] || m.v).replace(/酒店$/, '')));
function textOf(x) { // a merged card says what its members share: 內地門店單筆滿CNY300減CNY50
  const o = head(x); if (!x.mg || !x.members) return o.b || o.n;
  const tails = uniq(x.members.map(m => (m.b.match(/單筆.*$/) || [''])[0]));
  if (tails.length === 1 && uniq(x.members.map(m => m.b)).length > 1) return x.mg + tails[0];
  const n = by(x.members, m => m.b), most = [...n].sort((a, b) => b[1].length - a[1].length)[0][0], v = venuesOf(x);
  return most + (v.length > 1 && v.length <= 4 ? `：${v.join('、')}` : '');
}
// 38折, 送100券, 1,288元: the figure large, the words around it small
const dealHTML = t => esc(t).replace(/\d[\d.]*/g, n => `<b>${+n >= 1000 ? (+n).toLocaleString('en-US') : n}</b>`);
const dealOf = o => o.t && !WEAK.test(o.t) ? `<span class="md">${/\d/.test(o.t) ? dealHTML(o.t) : `<b class="w">${esc(o.t)}</b>`}</span>` : '';
// one line under each offer: where, until when, how to pay; the date turns amber only when it ends before most others do
const spotText = (x, long) => {
  const o = head(x);
  if (x.mg && x.members) return o.x.length ? where(o) : venuesOf(x).length ? `${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '個項目'}` : `${x.members.length} 個商戶，${branches(x)} 間分店`;
  if (x.members) return o.d[0] ? DIST[o.d[0]].short : ''; // the name already says which hotel
  const a = o.x.length || o.all || o.web || o.addr.length > 1 || o.resorts[0] || !o.addr[0] ? '' : stripAddr(o.addr[0]).replace(/^(中國)?澳門(特別行政區)?(?=.{4})/, '').replace(/^嘉模堂區|，(餐廳|酒店)大樓$|[（(][^）)]*[）)]$/g, '');
  return long && a && a.length <= 16 ? a : areaText(o);
};
// (with cards from two banks the bank is still written, or it would not be clear which one to take out; the offer's own page always says how to pay)
const plainPay = o => !!myN() && usable(o) && !o.kd && !o.cd && (/^(任何|澳門發行的)銀聯卡$/.test(o.pt) || !!o.bk || /^中銀二維碼(或卡)?$/.test(o.pt) && mine().size === 1);
const payBitOf = o => plainPay(o) || (o.k === 'free' && o.t === '免費') ? '' : usable(o) ? (o.el === 'any' ? `<b class="ok">${esc(o.pt)}</b>` : esc(o.pt)) : `<b class="no">${esc(o.pt)}，你可能用不了</b>`;
function lineHTML(x) {
  const o = head(x), d = S.me && (TAB === 'map' ? S.byMe : H.near || H.sort === 'near') ? nearOf(x) : 1e9;
  return [d < 1e8 ? distText(d) : '', esc(spotText(x)), dayBit(o),
    endBit(o), payBitOf(o)].filter(Boolean).map(t => `<span>${t}</span>`).join('');
}
// A row answers four questions in reading order: who, how much, what exactly, and where / until when / with which card. The rest is one tap away.
const rowHTML = (key, o, name, text, line) => `<button class="mc${usable(o) ? '' : ' nu'}" type="button" data-open="${esc(key)}">
<span class="mh"><span class="mn">${esc(name)}</span>${dealOf(o)}</span>${sameWords(text, o.t) ? '' : `<span class="mb">${esc(text)}</span>`}${line ? `<span class="mm">${line}</span>` : ''}</button>`;
const cardHTML = x => rowHTML(hcKey(x), head(x), nameOfItem(x), textOf(x), lineHTML(x));
function homeShell() {
  const home = $('#home');
  home.innerHTML = `<section id="hero" aria-roledescription="carousel" aria-label="精選優惠"><header class="hh"><h1 class="wm">澳門<b>著數</b></h1><button class="hbrand" type="button" data-act="about" aria-label="關於本網站：獨立整理，非官方網站">非官方</button><button class="hbank" type="button" data-open="mine" aria-label="我的：我的卡和收藏">${ic('user', 16, 2.3)}我的</button></header><div class="hs-t"></div><div class="hs-d" aria-hidden="true"></div><button class="hs-p" type="button" hidden></button></section>
<div class="hbody"><div class="hsrow"><label class="hsr" id="hsearch">${ic('search', 18, 2.4)}<input id="hq" type="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋商戶、酒店或片區" aria-label="搜尋商戶、酒店或片區"><button id="hqx" type="button" aria-label="清除搜尋字眼" hidden>${ic('x', 14, 2.6)}</button></label><button id="hcancel" type="button">取消</button></div>
<div id="hmain"><div id="hdue"></div><div id="hgw"><nav id="hgrid" aria-label="生活場景"></nav><button id="htip" type="button" tabindex="-1" aria-hidden="true" hidden></button></div><div id="hsecs"><div id="hscene"></div><div id="hrest"></div></div></div>
<div id="hres" hidden><div id="hbar"></div><div id="hfeed" aria-live="polite"></div></div></div>`;
  const hq = $('#hq'); let t = 0;
  hq.addEventListener('focus', () => enterSearch());
  hq.addEventListener('input', () => { $('#hqx').hidden = !hq.value; clearTimeout(t); t = setTimeout(() => { H.q = hq.value; FEEDN = 20; renderFeed(); }, 140); });
  hq.addEventListener('keydown', e => { if (e.key === 'Enter') hq.blur(); if (e.key === 'Escape') { e.stopPropagation(); leaveSearch(); } });
  $('#hqx').addEventListener('click', () => { hq.value = ''; H.q = ''; $('#hqx').hidden = true; renderFeed(); hq.focus(); });
  $('#hcancel').addEventListener('click', () => leaveSearch());
  const tr = home.querySelector('.hs-t'); let raf = 0, rest = 0;
  tr.addEventListener('scroll', () => {
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)) % Math.max(1, heroN); home.querySelectorAll('.hs-d i').forEach((d, j) => d.classList.toggle('on', i === j)); heroCur(); });
    clearTimeout(rest); rest = setTimeout(() => { if (heroN > 1 && tr.scrollLeft >= heroN * tr.clientWidth - 2) tr.scrollTo({ left: 0, behavior: 'instant' }); }, 140);
  }, { passive: true });
  for (const t of ['pointerdown', 'touchstart', 'wheel', 'keydown']) home.addEventListener(t, () => { touchedAt = Date.now(); }, { passive: true });
  for (const t of ['touchstart', 'pointerdown', 'wheel']) tr.addEventListener(t, () => heroPlay(false), { passive: true });
  home.querySelector('.hs-p').addEventListener('click', () => { heroPlay(heroRest); touchedAt = 0; movedAt = Date.now() - 4400; });
  home.addEventListener('scroll', () => { if (home.scrollTop > 20) hideTip(); tintBar(); }, { passive: true });
}
// The page opens on a real photo of a place, carrying the best offer you can use there today. The names are picked by eye (good pictures
// of that very shop or venue only); the offer, its figure and its terms come from the data, so a photo leaves by itself when nothing is left there.
const HEROES = ['上葡京', '倫敦人美食園', '新濠鋒', '水舞間', '澳門美高梅', '金光飛航']; // those with a recommended offer show
const heroItem = k => {
  if (!PHOTOS[k]) return null;
  const L = ALL.filter(o => isPick(o) && o.t && !WEAK.test(o.t) && usable(o)).sort(byValue), own = L.filter(o => o.sj === k || o.v === k);
  return arrange(own.length ? own : L.filter(o => o.ki === 'resort' && o.k === 'up' && [...o.resorts, ...o.addr].some(a => a.includes(k))))[0]; // an offer at every restaurant of the group counts for each of its hotels
};
const heroText = o => { // the clause that says what the figure on the photo is for
  const n = (o.t.match(/[\d.]+/) || [''])[0], l = o.b.split('；');
  const has = p => n && p.replace(/,/g, '').includes(n), t = l.find(has) || l[0];
  return t.length > 30 ? t.split('，').find(has) || t : t; // two lines on the photo: of a long clause, the part with the figure
};
let heroSig = null, heroN = 0;
/* The banner moves on every 5 seconds, once round, and then rests on the first picture. It waits for 8 seconds after any touch and while
   anything else is open, stops for good once someone swipes it, and does not move at all for people who ask for less motion or less data. */
const CALM = REDUCED || !!(navigator.connection && navigator.connection.saveData);
let touchedAt = 0, movedAt = Date.now(), heroRest = false, heroGone = 0;
function heroPlay(on) {
  heroRest = !on; if (on) heroGone = 0;
  const b = $('.hs-p'); if (!b) return; b.hidden = CALM || heroN < 2; b.setAttribute('aria-label', heroRest ? '播放精選優惠' : '暫停自動播放');
  b.innerHTML = `<svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">${heroRest ? '<path d="M1.5 .4v8.2L8.6 4.5z"/>' : '<path d="M1 .5h2.5v8H1zM5.5 .5H8v8H5.5z"/>'}</svg>`;
}
const homeIdle = () => TAB === 'home' && !sideOn && !searching && !document.hidden && $('#page').hidden && dlg.hidden && wel.hidden;
setInterval(() => {
  const now = Date.now();
  if (CALM || heroRest || heroN < 2) return;
  if (!homeIdle() || $('#home').scrollTop > $('#hero').offsetHeight * .5 || $('.hs-t :focus-visible')) { movedAt = now; return; }
  if (now - movedAt >= 5000 && now - touchedAt >= 8000) { movedAt = now; heroStep(); if (++heroGone >= heroN) heroPlay(false); }
}, 500);
function heroCur() { const tr = $('.hs-t'), i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); [...tr.children].forEach((c, j) => c.classList.toggle('cur', j === i || (heroN > 1 && i % heroN === 0 && j % heroN === 0))); }
// a section rises into place the first time it is reached, once; what is on the first screen is simply there
const RISE = CALM || !window.IntersectionObserver ? null : new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); RISE.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
let risen = false;
function rise() {
  if (risen || !RISE || !ALL.length || TAB !== 'home') return; risen = true;
  const H = innerHeight; document.querySelectorAll('#hrest>.hsec').forEach(e => { if (e.getBoundingClientRect().top > H * .9) { e.classList.add('rv'); RISE.observe(e); } });
}
function heroStep() {
  const tr = $('.hs-t'), w = tr.clientWidth; if (heroN < 2 || !w) return;
  const i = Math.round(tr.scrollLeft / w) % heroN, im = tr.children[i + 2] && tr.children[i + 2].querySelector('img');
  if (im) im.loading = 'eager'; // the next picture is ready before its turn
  tr.scrollTo({ left: (i + 1) * w, behavior: 'smooth' });
}
function renderHero() {
  const el = $('#hero'), A = HEROES.map(k => [k, heroItem(k)]).filter(([, x]) => x), n = dayN(TODAY) * 2, L = A.length > 2 ? [A[n % A.length], A[(n + 1) % A.length]] : A, qr = L.length < 2 ? ALL.find(o => anyShop(o) && usable(o)) : null, sig = L.map(([k, x]) => k + hcKey(x)).join() + (qr ? qr.id : '') + CLIST.length;
  if (sig === heroSig) return;
  heroSig = sig; el.classList.toggle('none', !L.length && !qr);
  const slides = L.map(([k, x], i) => {
    const o = head(x), name = nameOfItem(x);
    return `<button class="hero-s${o.t.length > 6 ? ' lg' : ''}" type="button" data-open="${esc(hcKey(x))}" aria-label="${esc(`${name}，${o.t}，${o.b}`)}"><img src="${esc(PHOTOS[k].hero || PHOTOS[k].src)}" alt="" decoding="async" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} onload="this.className='on'">
<span class="hs-c"><span class="hs-l"><small>${esc([name.includes(k) ? spotText(x) : k, plainPay(o) ? '' : o.pt].filter(Boolean).join(' · '))}</small><b>${esc(name)}</b><em>${esc(heroText(o))}</em></span>${dealOf(o)}</span></button>`;
  });
  if (qr) slides.push(`<button class="hero-s hero-q" type="button" data-open="${esc(hcKey(qr))}" aria-label="${esc(`${qr.n}，${qr.t}，${qr.b}`)}"><img src="img/hero/qr.webp" alt="" decoding="async" ${slides.length ? 'loading="lazy"' : 'fetchpriority="high"'} onload="this.className='on'">
<span class="hs-c"><span class="hs-l"><small>收銀聯二維碼的店都可以</small><b>${esc(qr.n)}</b><em>${esc([(qr.b.match(/逢[^，]+/) || [''])[0], (qr.b.match(/滿MOP[\d,]+/) || ['付款'])[0] + '就有得減'].filter(Boolean).join('，'))}</em></span>${dealOf(qr)}</span></button>`);
  if (slides.length && CLIST.length) slides.splice(1, 0, `<button class="hero-s hero-c" type="button" data-tab="card"><span class="hc-a" aria-hidden="true"><i class="ca ca-au"></i><i class="ca ca-pt"></i><i class="ca ca-di"></i></span>
<span class="hs-c"><span class="hs-l"><small>${uniq(CLIST.map(c => c.bank)).length} 間銀行，${credits().length} 張信用卡</small><b>這一餐，用哪張卡？</b><em>食飯、出行、過關、外遊，按場景看</em></span></span></button>`);
  heroN = slides.length;
  // the first picture again at the end, so that the last one goes on to the first without running back past them all
  el.querySelector('.hs-t').innerHTML = slides.join('') + (heroN > 1 ? slides[0].replace('type="button"', 'type="button" tabindex="-1" aria-hidden="true"').replace('fetchpriority="high"', 'loading="lazy"') : '');
  el.querySelector('.hs-t').scrollLeft = 0; heroCur();
  el.querySelector('.hs-d').innerHTML = heroN > 1 ? slides.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('') : '';
  el.style.setProperty('--dw', (heroN * 10 + 5) / 2 + 'px'); heroPlay(!heroRest);
  tintBar();
}
// the phone's status bar follows what is under it: dark over the photo, light over everything else
const barMeta = document.querySelector('meta[name=theme-color]'), barLight = barMeta.content;
function tintBar() {
  const h = $('#hero'), c = TAB === 'home' && $('#page').hidden && !searching && h && heroSig && $('#home').scrollTop < h.offsetHeight - 44 ? '#1C1C1F' : barLight;
  if (barMeta.content !== c) barMeta.content = c;
}
/* A small bubble now and then, on the icon it is about: mealtimes, holidays, weekends. It has room of its own above the icons, so it covers nothing;
   it leaves after a few seconds or at the first touch, comes at most twice a visit, and says the same thing once a day. */
const TIP_KEY = 'mm-tip', HOLIDAYS = [ // from, to, words; the lunar and Easter ones are written out by year
  ['12-10', '12-24', '準備過聖誕？睇睇北上優惠'], ['12-25', '12-26', '聖誕去邊玩？睇睇北上優惠'], ['12-27', '12-31', '元旦去邊玩？睇睇北上優惠'], ['01-01', '01-03', '新年去邊玩？睇睇北上優惠'], ['04-26', '05-03', '五一去邊玩？'], ['07-10', '08-25', '暑假去邊玩？'], ['09-27', '10-05', '國慶去邊玩？'],
  ['2027-01-20', '2027-02-05', '準備過年？睇睇北上優惠'], ['2027-03-22', '2027-03-29', '復活節去邊玩？'], ['2028-01-10', '2028-01-25', '準備過年？睇睇北上優惠'], ['2028-04-10', '2028-04-17', '復活節去邊玩？']];
const REUNION = [['2027-01-16', '2027-02-05'], ['2028-01-05', '2028-01-25']];
function tips() {
  const h = hourNow();
  const meal = h >= 7 && h < 11 ? '今日食咩好？' : h >= 11 && h < 14 ? '食咗午飯未？' : h >= 14 && h < 17 ? '下晝想飲杯嘢？' : h >= 17 && h < 22 ? '食咗晚飯未？' : '';
  const hol = holiday(), north = portsOn().length > 0, weekend = DOW === 6 || DOW === 0 || (DOW === 5 && h >= 17);
  const rest = [REUNION.some(([a, b]) => TODAY >= a && TODAY <= b) ? ['meal', '團年飯訂咗未？'] : TODAY.slice(5) >= '12-15' ? ['meal', '年尾聚餐約咗未？'] : null, weekend ? ['fun', '週末帶小朋友去邊玩？'] : ['buy', '屋企要補貨？'], weekend && !hol && north ? ['go', '週末過關？先睇一眼'] : null].filter(Boolean);
  const n = dayN(TODAY) % rest.length;
  return [meal && ['eat', meal], hol && ['go', north ? hol[2] : hol[2].replace('北上', '外遊')], ...rest.slice(n), ...rest.slice(0, n)].filter(Boolean);
}
let tipN = 0, tipAt = Date.now(), tipOff = 0;
function hideTip() { const t = $('#htip'); clearTimeout(tipOff); if (!t || t.hidden) return; t.classList.add('out'); tipAt = Date.now(); setTimeout(() => { t.hidden = true; t.classList.remove('out'); }, REDUCED ? 0 : 180); }
function showTip() {
  let seen = {}; try { seen = JSON.parse(localStorage.getItem(TIP_KEY) || '{}') || {}; } catch (e) {}
  if (seen.d !== TODAY) seen = { d: TODAY, l: [] };
  const it = tips().find(([k, w]) => k !== PART && !seen.l.includes(w) && $(`#hgrid [data-jump=${k}]`)); if (!it || $('#hgrid').hidden) { tipN = 9; return; }
  const t = $('#htip'), b = $(`#hgrid [data-jump=${it[0]}]`), W = $('#hgw').clientWidth;
  t.textContent = it[1]; t.dataset.jump = it[0]; t.hidden = false;
  const c = b.offsetLeft + b.offsetWidth / 2, x = Math.max(10, Math.min(W - t.offsetWidth - 10, c - t.offsetWidth / 2));
  b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
  t.style.left = x + 'px'; t.style.setProperty('--tx', c - x + 'px');
  tipN++; seen.l.push(it[1]); try { localStorage.setItem(TIP_KEY, JSON.stringify(seen)); } catch (e) {}
  tipOff = setTimeout(hideTip, 5500);
}
setInterval(() => {
  if (tipN >= 2 || !$('#htip') || !$('#htip').hidden || !ALL.length || !homeIdle() || $('#home').scrollTop > 20) return;
  if (Date.now() - tipAt < (tipN ? 25000 : 6500) || Date.now() - touchedAt < 3000 || Date.now() - movedAt < 1200) return; // not in the same moment as the banner
  showTip();
}, 700);
document.addEventListener('pointerdown', e => { if (!e.target.closest('#htip')) hideTip(); }, { passive: true, capture: true });
/* The other screens have a voice too, one each, and every one leads somewhere: 信用卡 asks about the situation of the hour and opens it; on 地圖 a shop
   calls out its own offer and a tap goes there; an offer's page says once what the bookmark is for. Same manners as on the home page: only when
   nothing has been touched for a while, in a free spot, gone after a few seconds or at the first touch, the same words once a day.
   The page about a lost card stays silent. */
const VO = { k: '', n: {}, at: Date.now(), touch: 0, off: 0, go: null };
function hush() { const t = $('#vtip'); clearTimeout(VO.off); if (!t || t.hidden) return; VO.at = Date.now(); VO.go = null; t.hidden = true; }
function sayAt(x, y, words, go, below) { // x, y: the point the bubble belongs to
  let t = $('#vtip');
  if (!t) { t = document.createElement('button'); t.id = 'vtip'; t.type = 'button'; t.tabIndex = -1; t.setAttribute('aria-hidden', 'true'); document.body.append(t); t.addEventListener('click', () => { const g = VO.go; hush(); if (g) g(); }); }
  t.textContent = words; t.classList.toggle('dn', !!below); t.hidden = false;
  const w = t.offsetWidth, l = Math.max(10, Math.min(innerWidth - w - 10, x - w / 2));
  t.style.left = l + 'px'; t.style.top = (below ? y + 7 : y - t.offsetHeight - 7) + 'px'; t.style.setProperty('--tx', x - l + 'px');
  VO.go = go; VO.off = setTimeout(hush, 6000); return true;
}
const saidToday = () => { try { const v = JSON.parse(localStorage.getItem(TIP_KEY) || '{}'); return v && v.d === TODAY ? v.l : []; } catch (e) { return []; } };
const noteSaid = w => { try { localStorage.setItem(TIP_KEY, JSON.stringify({ d: TODAY, l: [...saidToday(), w] })); } catch (e) {} };
const FAVTIP = 'mm-tipfav';
const VOICE = {
  card: { wait: 5000, say() {
    if ($('#cardp').scrollTop > 10) return false;
    const h = hourNow(), said = saidToday(), L = [(h >= 11 && h < 14) || (h >= 17 && h < 21) ? ['eat', '呢餐用邊張？'] : null, onQr() ? ['scan', '今日掃碼有得減'] : null, holiday() ? ['trip', '去玩用邊張？'] : null, ['buy', '去超市用邊張？'], DOW === 0 || DOW >= 5 ? ['north', '北上用邊張？'] : ['ride', '搭車用邊張？']];
    const it = L.find(x => x && x[0] !== GS && !said.includes(x[1]) && $(`#cardp [data-gs="${x[0]}"]`)); if (!it) return null;
    const r = $(`#cardp [data-gs="${it[0]}"]`).getBoundingClientRect(); noteSaid(it[1]);
    return sayAt(r.left + r.width / 2, r.top + 9, it[1], () => { GS = it[0]; renderCards(); });
  } },
  map: { wait: 6000, say() {
    if (!map || !map.getSource('pl') || map.isMoving() || detent !== 'peek' || S.place !== null || S.q.trim()) return false;
    const said = saidToday(), ui = ['#top', '#attr', '#tolist', '#strip'].map(q => $(q)).filter(Boolean).map(e => e.getBoundingClientRect()).filter(r => r.width).concat(shown.map(m => m.num.getBoundingClientRect()));
    const L = ALL.filter(o => o.pl.length && !o.x.length && o.t && !WEAK.test(o.t) && !hlNow.some(i => o.pl.includes(i)) && onToday(o) && passF(o) && passCat(o) && usable(o)).sort(byValue).slice(0, 24), n = L.length, from = dayN(TODAY) * 3 + (VO.n.map || 0) * 5;
    for (let j = 0; j < n; j++) {
      const o = L[(from + j) % n], name = shortName(o.sj || o.n), words = `${name} ${o.t}`; if (name.length > 9 || said.includes(words)) continue;
      const w = words.length * 13 + 22, free = (x, y, self) => x - w / 2 > 8 && x + w / 2 < innerWidth - 8 && !ui.some(u => u !== self && x - w / 2 < u.right + 4 && x + w / 2 > u.left - 4 && y - 36 < u.bottom + 1 && y > u.top - 2);
      const bg = shown.findIndex(m => o.ar.includes(m.name) || o.d.includes(m.full));
      if (bg >= 0) { const r = ui[ui.length - shown.length + bg], x = r.left + r.width / 2; if (!r.width || !free(x, r.top, r)) continue; noteSaid(words); return sayAt(x, r.top + 3, words, () => tellOf(o.pl[0], o)); }
      const i = o.pl.find(k => { const q = map.project(PL[k].ll); return free(q.x, q.y - 13); });
      if (i === undefined) continue;
      const q = map.project(PL[i].ll); noteSaid(words); return sayAt(q.x, q.y - 13, words, () => tellOf(i, o));
    }
    return false;
  } },
  page: { wait: 3000, say() {
    let done = true; try { done = !!localStorage.getItem(FAVTIP); } catch (e) {}
    const b = $('#page [data-pg=fav]'); if (done || Object.keys(FAV).length || !b) return done ? null : false;
    const r = b.getBoundingClientRect(), h = $('#page h1'), g = document.createRange(); if (h) { g.selectNodeContents(h); const q = g.getBoundingClientRect(); if (q.right > innerWidth - 196 && q.top < r.bottom + 28 && q.bottom > r.bottom) return null; }
    try { localStorage.setItem(FAVTIP, '1'); } catch (e) {}
    return sayAt(r.left + r.width / 2, r.bottom - 4, '撳一下收藏，到期前提你', () => { const f = $('#page [data-pg=fav]'); if (f) f.click(); }, true);
  } },
};
const onQr = () => ALL.some(o => anyShop(o) && usable(o) && onToday(o));
for (const t of ['pointerdown', 'wheel', 'touchmove', 'keydown']) document.addEventListener(t, e => { VO.touch = Date.now(); if (!(e.target.closest && e.target.closest('#vtip'))) hush(); }, { passive: true, capture: true });
setInterval(() => {
  if (!$('#page')) return; // the data is still on its way
  const k = $('#page').hidden ? TAB : 'page', t = $('#vtip');
  if (k !== VO.k) { hush(); VO.k = k; VO.at = Date.now(); return; }
  const v = VOICE[k]; if (!v || (t && !t.hidden) || (VO.n[k] || 0) >= 2 || !ALL.length) return;
  if (document.hidden || searching || sideOn || !dlg.hidden || !wel.hidden) { VO.at = Date.now(); return; }
  if (Date.now() - VO.at < (VO.n[k] ? 25000 : v.wait) || Date.now() - VO.touch < 3000) return;
  const ok = v.say(); if (ok === null) VO.n[k] = 9; else if (ok) VO.n[k] = (VO.n[k] || 0) + 1; else VO.at = Date.now() - v.wait + 2500; // no room just now: look again shortly
}, 700);

/* 幫我揀, on the offers tab: for someone who cannot decide. It runs through a few names and stops at one offer that works today, with the visitor's
   own cards; the better ones come up more often, and none comes twice until all have had a turn. */
let PK = '', PKD = [], pkBusy = 0;
const pkMeal = () => { const h = hourNow(); return h >= 10 && h < 14 ? '午飯食咩好？' : h >= 17 && h < 22 ? '晚飯食咩好？' : ''; };
const pkFit = (ks, meal) => ks.flatMap(picksIn).filter(x => { const o = head(x); return onToday(o) && !o.all && !o.web && !o.x.length && o.t && !WEAK.test(o.t) && !(meal && /餅店|餅屋|餅家|手信|雪糕|甜品/.test(o.n)); });
function pkSet() { // [the question, what it draws from]: a meal at meal times, unless the visitor's cards leave fewer than three to choose from
  const q = pkMeal(), l = q ? pkFit(['eat', 'meal'], true) : []; return l.length > 2 ? [q, l] : ['今日去邊好？', pkFit(['fun', 'buy', 'eat', 'meal'])];
}
function pickHTML() {
  const [q, L] = pkSet(); if (L.length < 3) return '';
  const x = PK && L.find(v => hcKey(v) === PK);
  return `<section class="pk"><div class="pk-h"><b>${q}</b><button type="button" data-pk>${x ? '再揀' : '幫我揀'}</button></div><div class="pk-o" aria-live="polite">${x ? `<div class="hcards">${cardHTML(x)}</div>` : ''}</div></section>`;
}
async function doPick() {
  if (pkBusy) return; const L = pkSet()[1]; if (!L.length) return;
  pkBusy = 1; let P = L.filter(x => !PKD.includes(hcKey(x))); if (!P.length) { PKD = PK ? [PK] : []; P = L.filter(x => hcKey(x) !== PK); }
  const W = P.map(x => Math.max(4, worth(x) - 45)); let r = Math.random() * W.reduce((a, b) => a + b, 0), i = 0; while (i < P.length - 1 && (r -= W[i]) > 0) i++;
  const x = P[i], names = L.map(nameOfItem).filter(n => n !== nameOfItem(x)).sort(() => Math.random() - .5), out = () => $('.pk-o'), b = $('[data-pk]');
  if (!CALM && out()) {
    b.classList.add('on'); out().setAttribute('aria-live', 'off'); out().innerHTML = '<div class="pk-r"><b></b></div>';
    for (let j = 0, d = 60; j < 9 && out(); j++, d *= 1.22) { const e = out().querySelector('.pk-r b'); if (!e) break; e.textContent = names[j % names.length]; e.classList.remove('t'); void e.offsetWidth; e.classList.add('t'); await new Promise(f => setTimeout(f, d)); }
  }
  PK = hcKey(x); PKD.push(PK); pkBusy = 0; const s = $('.pk'); if (!s) return;
  s.outerHTML = pickHTML(); if (!CALM) { $('.pk-o').classList.add('pop'); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {} }
  $('[data-pk]').focus({ preventScroll: true });
}
document.addEventListener('click', e => { if (e.target.closest('[data-pk]')) doPick(); });

// 今日用得著: what runs today first, then one offer from each part of the week, a different one every day
function todayItems() {
  const n = dayN(TODAY), day = picksIn('day'), run = day.filter(x => onToday(head(x))), off = day.filter(x => !onToday(head(x))), shown = new Set(shownKeys());
  const turn = k => { if (k === PART) return null; const l = picksIn(k).filter(x => onToday(head(x))).sort((a, b) => worth(b) - worth(a)).slice(0, 7); return l.length ? l[n % l.length] : null; };
  const weekend = DOW === 0 || DOW >= 5;
  const big = LEAN ? arrange(ALL.filter(o => o.rc === 2 && !o.sc && usable(o))) : [];
  return [...run, ...big, ...uniq([turn('eat'), turn(weekend ? 'fun' : 'buy'), turn('go'), turn(weekend ? 'buy' : 'fun')]), ...off].filter(x => !shown.has(hcKey(x))).slice(0, 4); // never the same row twice on one page
}
// The icons choose what is listed under them, one situation at a time. It opens on the one that suits the hour: 過關 at weekends, on public holidays
// and the evening before; on other days meals at mealtimes, trips before a holiday, otherwise daily needs.
const EXP = new Set(), FIRST = 4;
let PART = '';
const hourNow = () => Q.has('hour') ? +Q.get('hour') : new Date(Date.now() + 288e5).getUTCHours();
const holiday = () => HOLIDAYS.find(([a, b]) => { const d = a.length > 5 ? TODAY : TODAY.slice(5); return d >= a && d <= b; });
const sceneNow = () => {
  const h = hourNow(), eve = (DOW === 5 || HOL.has(TMRW)) && h >= 17;
  if ((DOW === 0 || DOW === 6 || HOL.has(TODAY) || eve) && portsOn().length) return 'go';
  return (h >= 10 && h < 14) || (h >= 17 && h < 21) ? 'eat' : holiday() ? 'go' : DOW === 0 || DOW === 6 ? 'fun' : 'buy';
};
// the QR discount works in any shop that takes a UnionPay code: on the days it runs it comes first under 食飯, so that every bank's card has something there
const anyShop = o => o.all && o.sc === 'day' && o.cat === '其他';
const isFree = x => head(x).k === 'free' && head(x).t === '免費';
const freeRank = x => { const o = head(x); return offToday(o) && !(o.s > TODAY) ? 1e3 : o.left <= 31 ? o.left : 99; }; // what is over soonest comes first
const funList = () => { const l = picksIn('fun'); return [...l.filter(x => !isFree(x)), ...l.filter(isFree).sort((a, b) => freeRank(a) - freeRank(b) || worth(b) - worth(a))]; };
const sceneList = k => k === 'fun' ? funList() : k === 'eat' ? [...ALL.filter(o => anyShop(o) && usable(o) && onToday(o)), ...picksIn('eat')] : picksIn(k);
const sceneName = k => k === 'go' && !portNow() ? '外遊' : SCENES.find(s => s[0] === k)[1]; // no shop near a port has an offer now: only trips are left
const shownKeys = () => { // the rows of the open scene
  if (PART === 'go' && portNow()) { const g = goParts(); return [...g.shops.slice(0, FIRST).map(r => 'o:' + r.o), ...g.town.slice(0, Math.max(0, FIRST - g.shops.length)).map(hcKey)]; }
  const cut = (l, k, cap) => l.slice(0, EXP.has(k) || l.length <= cap + 1 ? l.length : cap), l = PART ? sceneList(PART) : [];
  if (PART === 'fun') { const c = l.filter(x => !isFree(x)); return [...cut(c, 'fun', FIRST), ...cut(l.filter(isFree), c.length ? 'free' : 'fun', c.length ? 3 : FIRST)].map(hcKey); }
  return cut(l, PART, FIRST).map(hcKey);
};
const partHTML = (k, h2, l, cap, btn = '', foot = '') => {
  const all = EXP.has(k) || l.length <= cap + 1;
  return `<section class="hsec" id="sc-${k}"><h2>${h2}${btn}</h2><div class="hcards">${(all ? l : l.slice(0, cap)).map(cardHTML).join('')}</div>${foot}${all ? '' : `<button class="more" type="button" data-expand="${k}">再看 ${l.length - cap} 項</button>`}</section>`;
};
function sceneHTML() {
  const [k, , , en] = SCENES.find(s => s[0] === PART);
  if (k === 'go' && portNow()) return portSecHTML(en);
  if (k === 'fun') {
    const l = sceneList(k), card = l.filter(x => !isFree(x)), free = l.filter(isFree), title = `${sceneName(k)}<em><span lang="en">${en}</span></em>`;
    return (card.length ? partHTML(k, title, card, FIRST, '', guideLine(k)) : '') + (!free.length ? '' : card.length ? partHTML('free', '不用錢的去處<em><span lang="en">Free</span></em>', free, 3) : partHTML(k, title, free, FIRST, '', guideLine(k)));
  }
  return partHTML(k, `${sceneName(k)}<em><span lang="en">${k === 'go' ? 'Travel' : en}</span></em>`, sceneList(k), FIRST,
    ['eat', 'buy'].includes(k) ? `<button class="nearb" type="button" data-near="${k}" aria-pressed="${H.near}">${ic('navigation', 14, 2.4)}離我近</button>` : '', guideLine(k));
}
function renderSecs() {
  const sc = SCENES.filter(([k]) => sceneList(k).length);
  if (!sc.some(s => s[0] === PART)) { const w = sceneNow(); PART = (sc.find(s => s[0] === w) || sc[0] || [''])[0]; }
  $('#hgrid').innerHTML = sc.map(([k, , i]) => `<button type="button" data-jump="${k}" aria-pressed="${k === PART}"><span>${catImg(i, 40)}</span>${sceneName(k)}</button>`).join('');
  $('#hgrid').hidden = sc.length < 2;
  $('#hscene').innerHTML = PART ? sceneHTML() : '';
  $('#hrest').innerHTML = restHTML();
}
function restHTML() { // everything under the open scene
  const placed = new Set([...SCENES.map(s => s[0]), 'day'].flatMap(picksIn).flatMap(x => (x.members || [x]).map(o => o.id)));
  const today = todayItems(), own = arrange(ALL.filter(o => ownOnly(o) && !placed.has(o.id)).sort(byValue));
  const rest = PICKN < 8 ? arrange(ALL.filter(o => !placed.has(o.id) && usable(o) && !ownOnly(o)).sort(byValue)) : []; // between two batches of offers
  return (LEAN ? `<p class="hthin">${TODAY.slice(5) < '02-15' ? '新一年' : '新一批'}的優惠陸續公布，每週更新。</p>` : '') + (today.length ? partHTML('today', `${catImg('cash', 26)}今日用得著<em><span lang="en">Today</span></em>`, today, 4, newBtn()) : '')
    + (own.length ? partHTML('own', `${catImg('jewel', 26)}你的卡專屬<em><span lang="en">For you</span></em>`, own, 3) : '')
    + (rest.length ? partHTML('rest', `${catImg('all', 26)}其他優惠<em><span lang="en">More</span></em>`, rest, 3) : '')
    + (!today.length && !PART && !rest.length ? emptyHTML('calendar-x', '這一批優惠已結束', `資料更新於 ${fmt(DATA.updated)}，新一批整理好就會放上來。`) : '')
    + (myN() && !mine().has('中銀') ? `<div class="hmore"><b>你的卡能用的優惠暫時不多</b><p>現時大部分優惠只限中國銀行澳門的銀聯卡。</p><button type="button" data-open="l:bank:中銀">看看中銀的優惠</button></div>` : '')
    + `<p class="hfoot">個人整理，非官方；以官方條款為準。<button type="button" data-act="about">關於本網站</button></p>`;
}
function pickScene(k) { // the list changes under the icons; on a small screen the icons move up so that the list can be seen
  const home = $('#home'), el = $('#hscene');
  if (k !== PART && SCENES.some(s => s[0] === k) && sceneList(k).length) {
    PART = k; document.querySelectorAll('#hgrid button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.jump === k)));
    el.innerHTML = sceneHTML(); el.classList.remove('sw'); void el.offsetWidth; el.classList.add('sw'); $('#hrest').innerHTML = restHTML();
  }
  const r = home.getBoundingClientRect();
  if (el.getBoundingClientRect().top - r.top > r.height * .45) home.scrollTo({ top: home.scrollTop + $('#hgrid').getBoundingClientRect().top - r.top - 8, behavior: REDUCED ? 'auto' : 'smooth' });
}

/* ---------- 過關: one look before crossing. The shops near the three land ports that take part (source/ports.csv, re-checked every week
   against the official lists by tools/fetch_ports.py), then what works all over Zhuhai, Hong Kong and further away ---------- */
const PORT_KEY = 'mm-port', PORTN = ['關閘', '青茂', '橫琴'];
let PT = ''; try { PT = localStorage.getItem(PORT_KEY) || ''; } catch (e) {}
const portAll = p => PORTS.filter(r => (!p || r.p === p) && BY_ID[r.o] && usable(BY_ID[r.o]));
const portsOn = () => PORTN.filter(p => portAll(p).length);
const portNow = () => { const l = portsOn(); return l.includes(PT) ? PT : l[0] || ''; };
const portShops = p => { const seen = new Set(); return portAll(p).filter(r => !seen.has(r.n) && seen.add(r.n)); }; // one row a merchant: its nearest branch
function goParts() {
  const p = portNow(), shops = p ? portShops(p) : [], ids = new Set(shops.map(r => r.o));
  const not = l => l.filter(x => !(x.members || [x]).some(o => ids.has(o.id))), rest = not(allIn('go')).sort((a, b) => isRec(head(b)) - isRec(head(a))); // the 過關 page has them all
  return { p, shops, rest, town: rest.filter(x => head(x).x.includes('內地')) };
}
const fxBtn = () => rateOf() ? `<button class="fxb" type="button" data-act="rate" aria-label="匯率：${fxLine('CNY', 100)}">CNY100≈MOP${inMop('CNY', 100)}</button>` : '';
const offText = o => { const i = o.b.search(/單筆|滿|[\d.]+折/); return i > 0 ? o.b.slice(i) : o.b; }; // 內地茶飲店單筆滿CNY30減CNY10: the shop is already named
const endBit = o => o.left <= (o.e === BATCH ? 1 : 3) && !(o.s > TODAY) ? `<b class="soon">${leftText(o, o.left)}</b>` : '';
const spans = l => l.filter(Boolean).map(t => `<span>${t}</span>`).join('');
const portRow = r => { const o = BY_ID[r.o]; return rowHTML(`r:${o.id}|${r.n}`, o, r.n, offText(o), spans([esc(r.w), r.v ? `<b class="ok">${fmt(r.v)}實測可用</b>` : '', dayBit(o), endBit(o), o.el === 'any' ? '' : payBitOf(o)])); };
const goRow = x => { const o = head(x); return rowHTML(hcKey(x), o, nameOfItem(x), textOf(x), spans([dayBit(o), endBit(o), o.el === 'any' && o.pt !== '銀聯乘車碼' ? '' : payBitOf(o)])); };
const portSeg = () => { const l = portsOn(), n = portNow(); return l.length < 2 ? '' : `<div class="ckseg ptseg" role="group" aria-label="口岸">${l.map(p => `<button type="button" data-port="${p}" aria-pressed="${p === n}">${p}</button>`).join('')}</div>`; };
function portSecHTML(en) {
  const g = goParts(), n = allIn('go').length;
  return `<section class="hsec" id="sc-go"><h2>過關前，看一眼<em><span lang="en">${en}</span></em>${fxBtn()}</h2>${portSeg()}<div class="hcards">${g.shops.slice(0, FIRST).map(portRow).join('')}${g.town.slice(0, Math.max(0, FIRST - g.shops.length)).map(goRow).join('')}</div>${guideLine('go')}<button class="more" type="button" data-open="p:port">全部 ${n} 項過關優惠</button></section>`;
}
function portHTML() {
  const g = goParts(); if (!g.p && !g.rest.length) return '';
  const cn = g.town, hk = g.rest.filter(x => !cn.includes(x) && (head(x).x.includes('香港') || !head(x).x.length)), far = g.rest.filter(x => !cn.includes(x) && !hk.includes(x));
  const at = PORTS.filter(r => r.p === g.p).map(r => r.c).sort()[0], big = (k, t, l) => l.length ? foldHTML('pt:' + k, `${t}<em>${l.length}</em>`, `<div class="hcards">${l.map(goRow).join('')}</div>`, 'big') : '';
  return `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>${g.p ? '過關前，看一眼' : '外遊優惠'}</b><button type="button" data-act="shareport" aria-label="分享">${ic('share', 19, 2.2)}</button></div>
<div class="pgs"><div class="ptop">${portSeg()}</div>${g.shops.length ? `<section class="hsec"><h2>${esc(g.p)}口岸附近${fxBtn()}</h2><div class="hcards">${g.shops.map(portRow).join('')}</div>${payLine()}</section>` : ''}
${cn.length ? `<section class="hsec"><h2>珠海和內地</h2><div class="hcards">${cn.slice(0, 5).map(goRow).join('')}</div>${cn.length > 5 ? foldHTML('pt:cn', `其餘 ${cn.length - 5} 項`, `<div class="hcards">${cn.slice(5).map(goRow).join('')}</div>`) : ''}</section>` : ''}
${hk.length || far.length ? `<section class="folds">${big('hk', '去香港', hk)}${big('far', '再遠一點', far)}</section>` : ''}
<div class="acts one"><a class="act" href="${esc(friLink())}"${IOS && !standalone ? '' : ' target="_blank" rel="noopener noreferrer"'}>${ic('calendar-plus', 17, 2.3)}每週五提醒我</a></div>
<p class="note">${g.shops.length ? `店舖按官方名單核對，最近一次是 ${fmt(at)}。內地的優惠只限澳門等境外發行的銀聯卡，內地銀行發的卡不適用。` : ''}名額有限，以官方條款為準。</p></div>`;
}
const friLink = () => { // every Friday at six in the phone's own calendar
  if (IOS) return 's/friday.ics';
  const d = new Date((dayN(TODAY) + (5 - DOW + 7) % 7) * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: '過關前，看一眼', dates: `${d}T180000/${d}T181500`, details: `週末去珠海之前，看看口岸附近哪些店用銀聯卡有減。\n${new URL('s/port.html', location.origin + location.pathname).href}`, ctz: 'Asia/Macau', recur: 'RRULE:FREQ=WEEKLY;BYDAY=FR' });
};
async function sharePort() {
  const url = new URL('s/port.html', location.origin + location.pathname).href, l = uniq(PORTN.flatMap(p => portShops(p).map(r => r.n))).slice(0, 4), text = `過關前，看一眼${l.length ? `\n口岸附近用銀聯卡有減：${l.join('、')}` : ''}`;
  if (navigator.share) { try { await navigator.share({ title: '過關前，看一眼', text, url }); } catch (e) { /* closed by the visitor */ } return; }
  copyText(`${text}\n${url}`, '已複製，可以貼給朋友');
}
async function copyText(t, say) { try { await navigator.clipboard.writeText(t); toast('check', say); } catch (e) { toast('copy', t); } }
const shopName = (r, o) => [r.n === o.n && r.b ? '' : r.n, r.b.replace(/店店$/, '店分店')].filter(Boolean).join(' '); // 龍珠達酒店店 is how the list writes the branch in 龍珠達酒店
// on an offer's own page: its shops near the ports, the chosen port first, each with an address the maps used in the mainland understand
function nearPortHTML(o, name) {
  const at = new Map(); for (const r of PORTS.filter(r => r.o === o.id)) { const k = r['a']; at.has(k) ? at.get(k).ps.push(r.p) : at.set(k, { ...r, ps: [r.p] }); }
  const n = portNow(), L = [...at.values()].sort((a, b) => (b.n === name) - (a.n === name) || b.ps.includes(n) - a.ps.includes(n)); if (!L.length) return '';
  return `<section><h2>口岸附近的店<em>${L.length}</em></h2>${L.map(r => `<div class="psh"><span><b>${esc(shopName(r, o))}</b><small>${esc(r.ps.join('、'))} · ${esc(r.w)}</small>${r.v ? `<small class="ok">${fmt(r.v)}實測可用</small>` : ''}</span><button type="button" data-copy="${esc(r.a)}" aria-label="複製地址">${ic('copy', 19, 2.1)}</button><a href="${esc(mapHref(r.a))}"${outTo} aria-label="在地圖打開">${ic('map-pin', 19, 2.1)}</a></div>`).join('')}</section>`;
}

/* ---------- 怎樣付款: for someone who has never shown a UnionPay code. The app is the one of the visitor's own bank ---------- */
const APPS = { 中銀: '澳門中銀手機銀行', 工銀: '工銀澳門手機銀行', 大豐: '豐付寶', 大西洋: 'BNU Pay', 國際: '國際付', 滙豐: '滙豐流動理財' };
const myApps = () => uniq([...mine().keys()].map(b => APPS[b] || '雲閃付'));
const guideLine = k => `<button class="payl" type="button" data-guide="${k}">${ic('compass', 18, 2.2)}<span>不知去哪間？</span><b>帶我去一間</b></button>`;
const payLine = () => { const a = myApps(); return `<button class="payl" type="button" data-act="how">${ic('qr-code', 18, 2.2)}<span>${a.length ? `打開${esc(a[0])}，出示銀聯二維碼` : '付款時出示銀聯二維碼'}</span><b>怎樣用</b></button>`; };
function openHow() {
  const a = myApps(), all = `<dl class="apl">${Object.entries(APPS).map(([b, n]) => `<dt>${esc(b)}</dt><dd>${esc(n)}</dd>`).join('')}<dt>其他</dt><dd>雲閃付</dd></dl>`;
  openDlg(`<header><h2 id="dt">怎樣用銀聯二維碼付款</h2>${xBtn}</header>
<ol class="steps"><li>打開${a.length ? esc(a.join('或')) : '你的銀行 App'}，找「銀聯二維碼」或「付款碼」</li><li>付款前說「用銀聯」，給店員掃碼</li><li>優惠即時扣減，看看金額有沒有減</li></ol>
${a.length ? foldHTML('how:app', '其他銀行用哪個 App', all) : `<h3>用哪個 App</h3>${all}`}
<p>雲閃付在澳門、香港要先打開定位，或在付款碼頁右上角選「非中國大陸支付」。</p><p>把卡綁到其他錢包付款，或用內地銀行發的銀聯卡，多數沒有優惠。</p>
<p class="small">付款有問題，可打銀聯國際（澳門）客戶熱線 <a href="tel:0800801">0800-801</a>。${myN() ? '' : '還沒有銀聯卡，可在「信用卡」分頁看各銀行的卡。'}</p>`);
}

/* ---------- 銀聯卡還能做甚麼: four things a card does besides paying, each one a problem someone has (data/cards.json "services").
   Only what the official pages say, with a link to them; phone numbers come from the banks' own pages. ---------- */
const SVC = () => CARDS.services || [];
const SVCRE = [['cash', /提款|取錢|攞錢|撳錢|撳機|櫃員機|柜员机|現金|atm/], ['tax', /退稅|退税/], ['lost', /唔見|不見|遺失|丟|掉了|報失|掛失|補卡|失卡|盜/], ['app', /雲閃付|綁卡|閃付/]];
function telHTML(s) { // the visitor's own banks first
  const m = mine(), L = [...s.tel].sort((a, b) => m.has(b[0]) - m.has(a[0]));
  return `<ul class="tel">${L.map(([b, l, n, t]) => `<li><a href="${esc(/^http/.test(n) ? safeUrl(n) : `tel:${n}`)}"${/^http/.test(n) ? ' target="_blank" rel="noopener noreferrer"' : ''}><span>${esc(b)}${t ? `<small>${esc(t)}</small>` : ''}</span><b>${esc(l)}</b>${ic(/^http/.test(n) ? 'arrow-up-right' : 'phone', 17, 2.3)}</a></li>`).join('')}</ul>`;
}
function svcHTML(k) {
  const L = SVC(); if (!L.length) return '';
  if (k) FOLD.add('v:' + k);
  const one = s => {
    const o = s.offer && ALL.find(x => x.id === s.offer && usable(x)), out = s.only && mine().size && ![...mine().keys()].some(b => s.only.includes(b));
    return foldHTML('v:' + s.k, `${catImg(s.i, 34)}<span><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span>`, `<div class="svb"><ol class="steps">${s.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>${s.tel ? telHTML(s) : ''}
${out ? `<p class="svn">${esc(s.out)}</p>` : ''}<dl>${s.rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>${s.how ? '<button class="howl" type="button" data-act="how">用銀行 App 付款，怎樣用</button>' : ''}
<a class="svl" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.src)}${ic('arrow-up-right', 15, 2.4)}</a></div>${o ? `<div class="hcards">${cardHTML(o)}</div>` : ''}`, 'big svc');
  };
  return `${pgBar('銀聯卡')}<div class="pgs"><div class="pghead"><h1>銀聯卡還能做甚麼</h1></div><div class="folds">${L.map(one).join('')}</div>
<p class="note">按銀聯國際和各銀行網頁整理（${fmt(CARDS.svcAt)}），步驟和收費以官方最新公布為準。</p></div>`;
}

/* ---------- 我用咗: what the visitor says each offer took off, kept only in this browser ---------- */
const USE_KEY = 'mm-used', UNIT = { MOP: '澳門元', CNY: '人民幣', HKD: '港元', TWD: '新台幣', JPY: '日圓', KRW: '韓圜', THB: '泰銖' };
let USED = []; try { const v = JSON.parse(localStorage.getItem(USE_KEY) || '[]'); if (Array.isArray(v)) USED = v.filter(u => u && u.i && /^\d{4}-\d{2}-\d{2}$/.test(u.d)); } catch (e) {}
const saveUsed = () => { try { localStorage.setItem(USE_KEY, JSON.stringify(USED.slice(-600))); } catch (e) {} };
const unitOf = o => ([[/CNY|人民幣/, 'CNY'], [/HK\$|港幣/, 'HKD'], [/台幣/, 'TWD'], [/日圓/, 'JPY'], [/韓圜/, 'KRW'], [/泰銖/, 'THB']].find(([re]) => re.test(o.b + (o.t || ''))) || [0, 'MOP'])[1];
const fixedOff = o => { const m = /減[A-Z$]*[\d,.]+起|隨機|最多減|最高減/.test(o.b) ? null : (o.t || '').match(/^(?:滿[\d,.]+)?(?:減|回贈)([\d,.]+)(?![\d.,%])/); return m ? +m[1].replace(/,/g, '') : 0; }; // 滿30減10 takes off the same every time
const sumText = l => Object.keys(UNIT).map(u => [u, l.reduce((n, x) => n + (x.u === u ? +x.a || 0 : 0), 0)]).filter(x => x[1]).map(([u, n]) => `${u} ${n.toLocaleString('en-US', Math.abs(n - Math.round(n)) < .005 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join('、');
const thisMonth = () => USED.filter(u => u.d.slice(0, 7) === TODAY.slice(0, 7));
const weekN = d => Math.floor((dayN(d) + 3) / 7); // Monday to Sunday
const LIMS = [['d', '每日', '今日', u => u.d === TODAY], ['w', '每週', '本週', u => weekN(u.d) === weekN(TODAY)], ['m', '每月', '本月', u => u.d.slice(0, 7) === TODAY.slice(0, 7)], ['t', '期內', '已', () => true]];
const limText = o => LIMS.filter(([k, l]) => o.lim && o.lim[k] && !o.b.includes(l)).map(([k, l]) => `${l} ${o.lim[k]} 次`).join('，');
function usedBtn(o) {
  if (o.k === 'free') return '';
  const l = USED.filter(u => u.i === o.id), c = LIMS.find(([k]) => o.lim && o.lim[k]), n = c ? l.filter(c[3]).length : 0;
  return `<button class="usedb" type="button" data-use="${esc(o.id)}">${ic('check', 16, 3)}<span>${l.length ? '再記一次' : '我用咗，記低省了多少'}</span>${l.length ? `<small>${n ? `${c[2]}用 ${n} 次，${c[1]}限 ${o.lim[c[0]]} 次` : `用過 ${l.length} 次`}</small>` : ''}</button>`;
}
let usAt = '';
function openUse(id) {
  const o = BY_ID[id]; if (!o) return;
  const L = uniq(PORTS.filter(r => r.o === id).map(r => shopName(r, o))); usAt = '';
  openDlg(`<header><h2 id="dt">省了多少？</h2>${xBtn}</header><p class="usn">${esc(o.n)}</p>
<label class="usa"><input id="usi" type="text" inputmode="decimal" autocomplete="off" value="${fixedOff(o) || ''}" placeholder="0" aria-label="省了多少，${UNIT[unitOf(o)]}"><span>${UNIT[unitOf(o)]}</span></label>
${L.length > 1 ? `<h3>哪間店（可以不選）</h3><div class="hsug usp">${L.map(n => `<button type="button" data-usp="${esc(n)}" aria-pressed="false">${esc(n)}</button>`).join('')}</div>` : ''}
<button class="usok" type="button" data-uok="${esc(id)}">記低</button><p class="small">只記在這部手機。</p>`);
}
dlg.addEventListener('click', e => {
  const p = e.target.closest('[data-usp]'), k = e.target.closest('[data-uok]');
  if (p) { usAt = usAt === p.dataset.usp ? '' : p.dataset.usp; dlg.querySelectorAll('[data-usp]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.usp === usAt))); return; }
  if (!k) return;
  const o = BY_ID[k.dataset.uok], v = parseFloat(String($('#usi').value).normalize('NFKC').replace(/[^\d.]/g, '')), a = Math.min(1e6, Math.round((isFinite(v) ? v : 0) * 100) / 100);
  USED.push({ i: o.id, n: o.n, d: TODAY, a, u: unitOf(o), ...(usAt ? { p: usAt } : {}) }); saveUsed(); closeDlg();
  if (pageKey) openPage(pageKey, false);
  const t = sumText(thisMonth()); toast('check', t ? `已記低，本月共省 ${t}` : '已記低', 'used', '看記錄');
});
dlg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'usi') { e.preventDefault(); dlg.querySelector('[data-uok]').click(); } });
function usedHTML() {
  const L = USED.map((u, i) => ({ ...u, at: i })).sort((a, b) => b.d.localeCompare(a.d) || b.at - a.at), M = [...by(L, u => u.d.slice(0, 7))], mon = m => `${+m.slice(0, 4) === YEAR ? '' : `${+m.slice(0, 4)}年`}${+m.slice(5)}月`;
  const rows = l => `<div class="crows">${l.map(u => `<div class="crow usr"><span><b>${esc([u.n, u.p].filter(Boolean).join(' · '))}</b><small>${fmt(u.d)}</small></span>${+u.a ? `<em>${esc(sumText([u]))}</em>` : ''}<button type="button" data-urm="${u.at}" aria-label="刪除這筆">${ic('x', 16, 2.4)}</button></div>`).join('')}</div>`;
  return `${pgBar('我省了多少')}<div class="pgs">${M.length ? M.map(([m, l], i) => i ? foldHTML('u:' + m, `${mon(m)}<em>${esc(sumText(l) || `${l.length} 次`)}</em>`, rows(l), 'big') : `<div class="ush"><small>${mon(m)}用了 ${l.length} 次</small><b>${esc(sumText(l) || '未記金額')}</b></div>${rows(l)}`).join('') + `<button class="more ucp" type="button" data-act="usedcopy">複製記錄</button>`
    : emptyHTML('check', '還沒有記錄', '付款後在優惠頁按「我用咗」，記低省了多少。')}<p class="note">只記在這部手機，清除瀏覽器資料就會消失。</p></div>`;
}
const copyUsed = () => copyText([...USED].sort((a, b) => a.d.localeCompare(b.d)).map(u => [u.d, u.n, u.p, +u.a ? `省 ${u.u} ${u.a}` : ''].filter(Boolean).join(' ')).join('\n'), '已複製記錄');

/* ---------- 首頁搜尋: a layer of its own, over every live offer; the phone's back gesture leaves it ---------- */
let searching = false, homeY = 0;
function enterSearch() {
  if (searching) return; hideTip();
  homeY = $('#home').scrollTop; searching = true; FEEDN = 20;
  $('#home').classList.add('sq'); $('#hmain').hidden = true; $('#hres').hidden = false; $('#home').scrollTop = 0;
  try { history.pushState({ ...(history.state || {}), hs: 1 }, ''); } catch (e) {}
  renderFeed(); tintBar();
}
function leaveSearch(fromPop) {
  if (!searching) return;
  searching = false; Object.assign(H, { q: '', area: 'all', cat: 'all', sort: 'rec' }); dropOpen = '';
  $('#hq').value = ''; $('#hqx').hidden = true; $('#hq').blur(); closeFilters();
  $('#home').classList.remove('sq'); $('#hmain').hidden = false; $('#hres').hidden = true; $('#home').scrollTop = homeY; tintBar();
  if (!fromPop && history.state && history.state.hs) history.back();
}
const asked = () => !!(H.q.trim() || H.area !== 'all' || H.cat !== 'all' || filtersOn());
function suggestHTML() { // nothing typed yet: a few names people look for, and ways to browse
  const w = uniq(SCENES.flatMap(([k]) => picksIn(k).slice(0, 3)).map(x => x.members && x.mg && !nameOfItem(x).includes('、') ? x.mg : shortName(head(x).n))).filter(n => n.length <= 8).slice(0, 8);
  const row = (t, l) => l.length ? `<h2>${t}</h2><div class="hsug">${l.join('')}</div>` : '';
  return row('試試搜尋', w.map(n => `<button type="button" data-word="${esc(n)}">${esc(n)}</button>`))
    + row('按類別', TILES.filter(t => ALL.some(t[2])).map(([k, l]) => `<button type="button" data-hset="cat:${k}">${l}</button>`))
    + row('按地區', H_AREAS.slice(1).filter(a => ALL.some(a[2])).map(([k, l]) => `<button type="button" data-hset="area:${k}">${l}</button>`));
}
function barHTML() {
  const a = H_AREAS.find(x => x[0] === H.area), c = TILE[H.cat], so = H_SORTS.find(x => x[0] === H.sort), chev = ic('chevron-down', 12, 2.8);
  return `<div class="hbr"><button class="hst" type="button" data-hdd="sort" aria-label="排序：${esc(so[1])}" aria-expanded="${dropOpen === 'sort'}">${esc(so[1])}${chev}</button><em>${homeList().length} 項</em>
<button type="button" data-hdd="area"${H.area !== 'all' ? ' class="on"' : ''} aria-expanded="${dropOpen === 'area'}">${H.area === 'all' ? '片區' : esc(a[1])}${chev}</button>
<button type="button" data-hdd="cat"${c ? ' class="on"' : ''} aria-expanded="${dropOpen === 'cat'}">${c ? esc(c[1]) : '類別'}${chev}</button>
<button type="button" data-act="filters"${filtersOn() ? ' class="on"' : ''}>篩選</button></div>${dropOpen ? dropHTML(dropOpen) : ''}`;
}
function dropHTML(k) {
  const keep = { ...H }, count = patch => { Object.assign(H, patch); const n = homeList().length; Object.assign(H, keep); return n; };
  const opts = k === 'area' ? H_AREAS.map(([v, l]) => [v, l, count({ area: v })])
    : k === 'cat' ? [['all', '全部類別', count({ cat: 'all' })], ...TILES.map(([v, l]) => [v, l, count({ cat: v })])]
    : H_SORTS.map(([v, l]) => [v, l + (v === 'near' && !S.me ? '（需要位置）' : ''), null]);
  const cur = k === 'area' ? H.area : k === 'cat' ? (TILE[H.cat] ? H.cat : 'all') : H.sort;
  return `<div class="hdrop" role="listbox">${opts.filter(o => o[2] !== 0 || o[0] === cur).map(([v, l, n]) => `<button type="button" role="option" data-hset="${k}:${esc(v)}" aria-selected="${v === cur}">${esc(l)}${n != null ? `<em>${n}</em>` : ''}${v === cur ? ic('check', 16, 2.6) : ''}</button>`).join('')}</div>`;
}
/* Some words are not about a shop. Cards (年費, 里數, a bank's name), how to pay, crossing the border: each gets its own answer above the offers. */
const RE_HOW = /點用|點樣|怎樣用|怎麼用|如何用|付款碼|掃碼|掃一掃|二維碼|雲閃付|綁卡|qr/, RE_GO = /過關|通關|口岸|關口|關閘|拱北|青茂|橫琴|北上|珠海/;
const RE_CARD = /年費|積分|里數|里程|白金|鑽石卡|金卡|信用卡|銀聯卡|提款卡|借記卡|開卡|申請|辦卡|迎新|新客|新用戶|聯名|貴賓室|雙幣/;
const CARDW = [[/迎新|新客|新用戶/, ['迎新']], [/開卡|辦卡|申請/, ['申請', '迎新']], [/里數|里程/, ['里數', '里程']], [/提款卡|借記卡/, ['借記卡']], [/信用卡|銀聯卡/, []]];
const levelIn = q => q.includes('白金') ? '白金' : q.includes('鑽石') ? '鑽石' : q.includes('金卡') ? '金' : '';
// what the QR discount's own terms leave out: suggesting it for these would be wrong
const RE_NOQR = /學費|補習|會籍|會費|月費|年費|保險|保費|繳費|電費|水費|煤氣|水電|電話費|電話卡|上網|寬頻|稅|罰款|政府|匯款|滙款|換錢|找換|兌換|增值|充值|巴士|公交|輕軌|禮券|香煙|啤酒|紅酒|黃金|金粒|分期|租金|房租|供樓|高鐵|火車|動車/;
function cardHits(t) {
  if (!CLIST.length || !t.length) return '';
  const q = t.join(''), ask = RE_CARD.test(q), lv = levelIn(q), words = ask ? CARDW.filter(([re]) => re.test(q)).flatMap(x => x[1]) : [], plain = ask && !words.length && !/年費|積分|聯名|貴賓室|雙幣/.test(q);
  const fact = c => CARDS.cards.find(f => f.id === c.id), promo = f => ((f && f.promo) || []).filter(([, , s, e]) => s <= TODAY && TODAY <= e);
  const hit = c => { // the fact that answers the word, or '' for a match by name; null when the card has nothing to do with it
    if (lv) return (c.lv || '').split('、').includes(lv) ? [`有${c.lv}`, cardLine(c)].filter(Boolean).join('，') : null;
    const f = fact(c), rows = f ? [...promo(f).map(([k, v]) => [k, v]), ...f.rows] : [], name = norm([c.n, c.bank, c.org, c.kind, c.lv, c.who].join(' '));
    if (!ask) return t.every(x => name.includes(x)) ? '' : null;
    const w = words.length ? words : plain ? [] : [(q.match(/年費|積分|聯名|貴賓室|雙幣/) || [''])[0]];
    if (!w.length) return '';
    const r = rows.find(([k, v]) => w.some(x => norm(k).includes(x))) || rows.find(([k, v]) => w.some(x => norm(v).includes(x)));
    return r ? `${r[0]}：${r[1]}` : w.some(x => name.includes(x)) ? '' : null;
  };
  const L = CLIST.map(c => [c, hit(c)]).filter(x => x[1] !== null).sort((a, b) => !!b[1] - !!a[1] || isMine(b[0]) - isMine(a[0]) || cardRank(a[0]) - cardRank(b[0])); if (!L.length) return '';
  const G = [...by(L, x => x[0].bank)].map(x => x[1]), top = []; // the banks take turns, so that one bank does not fill the answer
  for (let i = 0; top.length < Math.min(4, L.length); i++) for (const g of G) if (g[i] && top.length < 4) top.push(g[i]);
  const all = `<button class="cline" type="button" data-open="cardlist">查全部銀聯卡<em>${CLIST.length} 張</em>${ic('chevron-right', 16, 2.6)}</button>`;
  if (!ask && L.length > 3) return all.replace('查全部銀聯卡', `${esc(H.q.trim())}的銀聯卡`).replace(`${CLIST.length} 張`, `${L.length} 張`);
  return `<div class="crows sch">${top.map(([c, f]) => `<button class="crow" type="button" data-open="c:${esc(c.id)}">${artOf(c)}<span><b>${esc(c.n)}</b><small>${esc(f || cardLine(c))}</small></span>${ic('chevron-right', 16, 2.6)}</button>`).join('')}</div>${all}`;
}
function answersHTML(t) {
  const q = t.join(''), line = (attr, l) => `<button class="cline" type="button" ${attr}>${l}<em></em>${ic('chevron-right', 16, 2.6)}</button>`;
  return lifeHits(H.q) + (RE_GO.test(q) && portsOn().length ? line('data-open="p:port"', '過關前，看一眼') : '') + SVCRE.filter(([, re]) => re.test(q)).map(([k]) => SVC().find(x => x.k === k)).filter(Boolean).map(x => line(`data-open="p:svc:${x.k}"`, esc(x.t))).join('') + (RE_HOW.test(q) ? line('data-act="how"', '怎樣用銀聯二維碼付款') : '') + cardHits(t);
}
// nothing by that name: say so, then offer what comes closest, then what works in any shop
function closestHTML(t) {
  const words = NEAR.filter(([a]) => t.some(x => a.some(w => x.includes(w)))).flatMap(n => n[1]);
  const near = w => { const L = ALL.filter(usable), d = L.filter(o => o.hay.includes(w)); return d.length ? d : L.filter(o => finds(o, w)); }; // the word itself first; its other names only when it is nowhere
  const close = arrange(uniq(words.flatMap(near)).sort(byValue)).slice(0, 6);
  const none = RE_NOQR.test(t.join('')), any = none ? [] : ALL.filter(o => anyShop(o) && usable(o));
  return `<div class="nohit"><b>暫時沒有「${esc(H.q.trim())}」的優惠</b><button type="button" data-hclear="all">清除</button></div>
${close.length ? `<h2>相近的有</h2><div class="hcards">${close.map(cardHTML).join('')}</div>` : ''}
${any.length ? `<h2>店裡收銀聯二維碼就能用</h2><div class="hcards">${any.map(cardHTML).join('')}</div>` : ''}
${none && !close.length ? '<p class="kg-n">學費、保險、繳費和政府服務，掃碼優惠的條款列明不計。</p>' : ''}
${close.length ? '' : `<h2>按類別看</h2><div class="hsug">${TILES.filter(x => ALL.some(x[2])).map(([k, l]) => `<button type="button" data-hset="cat:${k}">${l}</button>`).join('')}</div>`}`;
}
function renderFeed() {
  if (!ALL.length || !searching) return;
  if (!asked()) { $('#hbar').innerHTML = ''; $('#hfeed').innerHTML = suggestHTML(); return; }
  const t = hterms(), so = H_SORTS.find(x => x[0] === H.sort), L = homeList().sort(so[2]);
  const near1 = o => norm(o.n + o.v).includes(t[0]) ? 0 : o.hay.includes(t[0]) ? 1 : 2;
  if (t.length && H.sort === 'rec') L.sort((a, b) => near1(a) - near1(b)); // a shop of that name, then a mention of it, then the same thing by another name
  const F = arrange(L), n = Math.min(FEEDN, F.length);
  $('#hbar').innerHTML = barHTML();
  if (!F.length && t.length && H.area === 'all' && H.cat === 'all' && !filtersOn()) { $('#hbar').innerHTML = ''; $('#hfeed').innerHTML = answersHTML(t) || closestHTML(t); return; }
  $('#hfeed').innerHTML = F.length ? `${answersHTML(t)}<div class="hcards">${F.slice(0, n).map(cardHTML).join('')}</div>${n < F.length ? `<button class="more" type="button" data-hmore>再看 ${Math.min(20, F.length - n)} 項</button>` : ''}`
    : emptyHTML('search-x', t.length ? `找不到「${esc(H.q.trim())}」` : '沒有符合的優惠', '試試商戶名、酒店名或片區名，或者放寬條件。', '<button class="pri" type="button" data-hclear="all">清除條件</button>');
}
function renderTop() { renderHero(); renderSecs(); renderDue(); rise(); }
function renderHome() { if (!$('#hq')) homeShell(); if (ALL.length) $('#hq').placeholder = '搜尋商戶、酒店或片區'; renderTop(); renderFeed(); }
function wantNear(then) {
  if (S.me) { then(); return; }
  const at = (Q.get('at') || '').split(',').map(Number);
  if (at.length === 2 && at.every(isFinite)) { S.me = at; then(); return; }
  if (!('geolocation' in navigator) || !window.isSecureContext) { toast('locate-off', '這個瀏覽器未能使用定位，請改按片區查看。'); return; }
  navigator.geolocation.getCurrentPosition(p => { S.me = [p.coords.longitude, p.coords.latitude]; then(); },
    err => toast('locate-off', err.code === 1 ? '未獲准取得位置。可在瀏覽器設定中允許，或改按片區查看。' : '暫時未能定位，請稍後再試。'),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}

/* ---------- 商戶頁 ---------- */
let pageKey = ''; const PGY = {};
function groupPageHTML(x) { // a merged card: what they share, then each place, nearest first when the position is known
  const o = head(x), name = nameOfItem(x), sc = SCENES.find(s => s[0] === o.sc), ends = uniq(x.members.map(m => m.e));
  const all = k => x.members.every(m => m[k] === o[k]) && o[k], note = sharedNote(x.members); // only what holds for every place
  const facts = [['活動期', ends.length === 1 ? periodText({ ...o, s: '' }) : '各店不同'], ...(note.length ? [['留意', note.join('；')]] : [])];
  const row = m => `<button class="crow" type="button" data-open="o:${esc(m.id)}"><span><b>${esc(m.n)}</b><small>${esc([S.me && nearOf(m) < 1e8 ? distText(nearOf(m)) : '', m.x.length ? where(m) : spotText(m, true)].filter(Boolean).join(' · '))}</small></span>${ic('chevron-right', 16, 2.6)}</button>`;
  const v = venuesOf(x), sets = v.length > 1 && !o.x.length ? [...by(x.members, m => (m.resorts[0] || m.v).replace(/酒店$/, ''))] : [[o.x.length ? '適用商戶' : v.length ? '適用項目' : '適用商戶', x.members]];
  if (S.me) sets.forEach(q => q[1].sort((a, b) => nearOf(a) - nearOf(b)));
  return `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>${esc(name)}</b><button type="button" data-pg="fav" aria-pressed="${isFav(x.key)}" aria-label="收藏">${ic('bookmark', 19, 2.2)}</button><button type="button" data-act="share" data-id="${esc(o.id)}" data-g="1" aria-label="分享">${ic('share', 19, 2.2)}</button></div>
<div class="pgs"><div class="pghead"><h1>${esc(name)}</h1><p class="pgsub">${esc([spotText(x), sc && sc[1]].filter(Boolean).join(' · '))}</p></div>
<section class="pgo"><div class="pgoh">${dealOf(o)}<p>${esc(textOf(x))}</p>${payMine(o)}</div>${stepsHTML(stepsOf(all('hw') ? x : { ...x, members: [{ ...o, hw: '' }, ...x.members.slice(1)] }))}<dl>${facts.map(([k, t]) => `<dt>${k}</dt><dd>${esc(t)}</dd>`).join('')}</dl></section>
${sets.length > 1 ? `<section class="folds">${sets.map(([t, l]) => foldHTML(`g:${x.key}:${t}`, `${esc(t)}<em>${l.length}</em>`, `<div class="crows">${l.map(row).join('')}</div>`, 'big')).join('')}</section>`
    : sets.map(([t, l]) => `<section><h2>${esc(t)}<em>${l.length}</em></h2><div class="crows">${l.slice(0, l.length > 7 ? 5 : 7).map(row).join('')}</div>${l.length > 7 ? foldHTML(`g:${x.key}`, `其餘 ${l.length - 5} 間`, `<div class="crows">${l.slice(5).map(row).join('')}</div>`) : ''}</section>`).join('')}
<p class="note">由${esc(o.orgFull || o.org)}發起。點每間可看地址和官方條款；簡介為自行整理的要點，以官方條款為準。</p></div>`;
}
function dayPill(o) {
  const w = offToday(o), d = o.wd ? daysText(o) : '';
  return w === 'fu' ? `<span class="wd">${leftText(o, o.left)}</span>` : w === 'nh' ? '<span class="wd off">今日假期，未必適用</span>' : w ? `<span class="wd off">今日不適用${d ? ` · ${d}` : ''}</span>` : o.hr && hourNow() < o.hr[0] ? `<span class="wd off">${hourText(o.hr[0])}起</span>` : d ? `<span class="wd">今日可用 · ${d}</span>` : '';
}
function pageHTML(x, shop = '') { // shop: opened from a shop near a port, the page carries that shop's name
  if (x.mg && x.members) return groupPageHTML(x);
  const o = head(x), tile = tileOf(o), name = shop || nameOfItem(x);
  const shared = x.members ? sharedAddr(x.members.flatMap(m => m.addr)) : '';
  const note = sharedNote(x.members || [o]);
  const nearPort = nearPortHTML(o, shop), facts = [['活動期', periodText(o) + exceptText(o)], ...(limText(o) ? [['次數', limText(o)]] : []), ...(note.length ? [['留意', note.join('；')]] : [])];
  const li = (t, own) => `<li>${esc(t)}${own ? `<small>${esc(own)}</small>` : ''}</li>`;
  const shops = x.members ? x.members.map(m => [shopsText([m], shared), ownNote(m, note)]).sort((a, b) => !!b[1] - !!a[1]).map(a => li(...a)) : o.addr.length > 1 ? o.addr.map(a => li(stripAddr(a))) : [];
  const mine = m => m !== o && !(x.members || []).includes(m) && isPick(m) && usable(m), hour = m => o.pl.some(i => m.pl.includes(i));
  const near = arrange(ALL.filter(m => mine(m) && !m.x.length && hour(m)).sort(byValue));
  const around = near.length >= 2 ? near : arrange(ALL.filter(m => mine(m) && (o.x.length ? m.x.length && !(o.mg && m.mg === o.mg && m.t === o.t) : m.d.some(d => o.d.includes(d)))).sort(byValue));
  const canMap = o.pl.length || o.d.length;
  return `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>${esc(name)}</b>
<button type="button" data-pg="fav" aria-pressed="${isFav(hcKey(x))}" aria-label="收藏">${ic('bookmark', 19, 2.2)}</button><button type="button" data-act="share" data-id="${esc(o.id)}" aria-label="分享">${ic('share', 19, 2.2)}</button></div>
<div class="pgs"><div class="pghead"><h1>${esc(name)}</h1><p class="pgsub">${esc([areaText(o), TILES.find(t => t[0] === tile)?.[1] || (o.cat === '其他' ? '' : o.cat)].filter(Boolean).join(' · '))}</p></div>
<section class="pgo"><div class="pgoh">${dealOf(o)}<p>${esc(o.b || o.n)}</p>${fxHTML(o)}${dayPill(o)}${payMine(o)}</div>
${stepsHTML(stepsOf(x, shop ? PORTS.find(r => r.o === o.id && r.n === shop) : null))}<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<div class="two">${canMap ? `<button class="go" type="button" data-pg="map">${ic('map-pin', 16, 2.3)}地圖上看</button>` : ''}<a class="go" href="${esc(safeUrl(o.url))}" target="_blank" rel="noopener noreferrer">${isEvent(o) ? '官方活動頁' : '查看官方條款'}${ic('arrow-up-right', 16, 2.4)}</a></div>${usedBtn(o)}</section>
${nearPort}${shops.length ? `<section><h2>${x.members ? '參與店舖' : '分店'}<em>${shops.length}</em></h2><ul class="pgl">${shops.slice(0, shops.length > 4 ? 3 : 4).join('')}</ul>${shops.length > 4 ? foldHTML('b:' + hcKey(x), `其餘 ${shops.length - 3} 間`, `<ul class="pgl">${shops.slice(3).join('')}</ul>`) : ''}</section>` : ''}
${around.length ? `<section><h2>${o.x.length ? '澳門以外還可以用' : near.length >= 2 ? '同一地點還有' : '附近還有'}</h2><div class="hcards">${around.slice(0, 3).map(cardHTML).join('')}</div></section>` : ''}
<p class="note">${isEvent(o) ? '資料來自政府活動網「享澳門」，簡介為自行整理的要點，安排以官方活動頁為準。' : `由${esc(o.orgFull || o.org)}發起。簡介為自行整理的要點，名額、時段和細則以官方條款為準。`}</p></div>`;
}
function openPage(key, push = true) {
  if (push && key.startsWith('l:') && pageKey !== key) delete LS[key];
  const html = key === 'mine' ? mineHTML() : key === 'cards' ? cardsHTML() : key === 'cardlist' ? cardListHTML() : key === 'p:super' ? superHTML() : key === 'p:market' ? marketHTML() : key === 'p:fuel' ? fuelHTML() : key === 'p:port' ? portHTML() : key === 'p:used' ? usedHTML() : key.startsWith('p:svc') ? svcHTML(key.slice(6)) : key.startsWith('l:') ? listHTML(key) : key.startsWith('c:') ? (cardOf(key.slice(2)) ? cardPageHTML(cardOf(key.slice(2))) : '') : itemOf(key) ? pageHTML(itemOf(key), key.startsWith('r:') ? key.split('|')[1] : '') : '';
  if (!html) return;
  const pg = $('#page'), was = !pg.hidden;
  if (was && pageKey) PGY[pageKey] = pg.querySelector('.pgs')?.scrollTop || 0; // going back lands where the reader left
  const keep = pageKey === key || !push ? PGY[key] || 0 : 0;
  pageKey = key; pg.innerHTML = html; pg.setAttribute('aria-label', key === 'mine' ? '我的' : key === 'cards' ? '我的卡' : key === 'cardlist' ? '全部銀聯卡' : key === 'p:port' ? '過關優惠' : key === 'p:used' ? '我省了多少' : key.startsWith('p:svc') ? '銀聯卡還能做甚麼' : key.startsWith('p:') ? '格價' : key.startsWith('c:') ? '信用卡' : key.startsWith('l:') ? '優惠列表' : '商戶'); pg.hidden = false; pg.querySelector('.pgs').scrollTop = keep;
  const cur = pg.querySelector('.lsub [aria-pressed=true]'); if (cur) cur.parentElement.scrollLeft = cur.offsetLeft - 60;
  if (!keep && /^p:svc:/.test(key)) { const d = pg.querySelector(`[data-fold="v:${key.slice(6)}"]`), b = pg.querySelector('.pgs'); if (d) b.scrollTop = d.offsetTop - b.offsetTop - 8; }
  if (!was) pageFrom = document.activeElement;
  document.body.dataset.page = '1'; tintBar(); veil();
  if (push) try { history.pushState({ ...(history.state || {}), pg: key }, ''); } catch (e) {}
  pg.classList.toggle('nomo', !push); // the phone's own swipe-back already moves the page
  if (push && was) pg.querySelector('.pgs').classList.add('next');
  if (!was) pg.querySelector('[data-pg=back]').focus({ preventScroll: true });
}
let afterPop = null; // what to do once the page's own history step is gone (going to the map must not be undone by it)
function closePage(fromPop, then) {
  const pg = $('#page');
  if (!pg || pg.hidden) { if (then) then(); return; }
  if (!fromPop && !REDUCED) { // slide away; leaving with the phone's own gesture has its own motion
    const y = pg.querySelector('.pgs').scrollTop, g = document.createElement('div'); g.className = 'pgghost'; g.inert = true; g.append(...pg.childNodes); document.body.append(g);
    g.querySelector('.pgs').scrollTop = y; g.addEventListener('animationend', () => g.remove()); setTimeout(() => g.remove(), 600);
  }
  pg.hidden = true; pg.innerHTML = ''; pageKey = ''; delete document.body.dataset.page; tintBar(); veil(); refocus(pageFrom); pageFrom = null;
  if (mineNew) applyMine();
  if (!fromPop && history.state && history.state.pg) { afterPop = then || null; history.back(); } else if (then) then();
}
addEventListener('popstate', () => {
  if (skipPop) { skipPop--; return; }
  if (!(history.state && history.state.dl)) { if (!dlg.hidden) { closeDlg(true); return; } }
  if (welOff) { const f = welOff; welOff = null; f(); return; }
  if (!wel.hidden) { if (guideBack()) welPush(); else closeGuide(null, true); return; }
  const k = history.state && history.state.pg, sd = !!(history.state && history.state.sd);
  if ((k || history.state && history.state.hs) && afterPop) { history.back(); return; } // leaving a page opened from another page: step past them all
  if (sd && afterPop) { closeSide(true); history.back(); return; }
  if (sideOn && !sd) closeSide(true); else if (sd && !sideOn && !k) openSide(false);
  if (k) { openPage(k, false); return; }
  const had = !$('#page').hidden; closePage(true); const f = afterPop; afterPop = null; if (f) { f(); return; }
  if (!had && searching && !(history.state && history.state.hs)) leaveSearch(true);
});

/* ---------- 我的卡 and the card pages.
   The cards themselves are in the 信用卡 tab; facts come from each bank's own page ---------- */
const cardOf = id => { const c = CLIST.find(x => x.id === id), f = CARDS.cards.find(x => x.id === id); return c || f ? { ...c, ...f, lv: (c || f).lv, who: c ? c.who : '', ok: c ? c.ok : true, at: c ? c.at : CARDS.checked } : null; };
const credits = () => CLIST.filter(c => c.kind === '信用卡');
// a plain card drawn here, its colour from the level the bank gives it; never a bank's own design
const ART = [[/黑鑽|鑽石/, 'di'], [/白金/, 'pt'], [/金/, 'au'], [/虛擬/, 'vi']];
const artOf = c => `<i class="ca ca-${(ART.find(([re]) => re.test(c.lv || '')) || [0, c.kind === '借記卡' ? 'de' : 'st'])[1]}" aria-hidden="true"></i>`;
const cardLine = c => { const f = c.rows ? c : CARDS.cards.find(x => x.id === c.id), row = k => ((f && f.rows.find(q => q[0] === k)) || [])[1], first = t => t && t.split(/[，；]/)[0];
  return (f && f.say) || first(row('特點')) || first(row('境外簽賬')) || first(row('年費')) || [c.who, c.lv && c.lv.replace(/、/g, '／')].filter(Boolean).join(' · ') || c.cur || ''; };
const FOLD = new Set();
const foldHTML = (key, label, inner, cls = '') => `<details class="fold ${cls}" data-fold="${esc(key)}"${FOLD.has(key) ? ' open' : ''}><summary><span>${label}</span>${ic('chevron-down', 16, 2.6)}</summary>${inner}</details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.fold; if (k) FOLD[e.target.open ? 'add' : 'delete'](k); }, true);
const pgBar = t => `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>${esc(t)}</b><i class="pgsp"></i></div>`;
const forBank = b => ALL.filter(o => o.el === 'any' ? !o.bk || o.bk.includes(b) : o.org === b);
const forCard = c => ALL.filter(o => o.el === 'any' ? !o.bk || o.bk.includes(c.org) : c.org && o.org === c.org && okFor(o, c));
const cardRank = c => (c.ok ? 0 : 4) + (c.kind === '信用卡' ? 0 : 2) + (CARDS.cards.some(f => f.id === c.id) ? 0 : 1);
const bankName = b => b === OTHER ? '其他銀行' : (CLIST.find(c => c.org === b) || {}).bank || b;
const tick = `<i class="tk">${ic('check', 15, 3)}</i>`;
// 我的卡: pick any number of cards, bank by bank. Never a card number, only which cards
function cardsHTML() {
  const sec = b => {
    const l = CLIST.filter(c => orgOf(c) === b).sort((x, y) => cardRank(x) - cardRank(y)), k = l.filter(isMine).length, any = MY.b.includes(b);
    return foldHTML('m:' + b, `${esc(bankName(b))}${k ? `<em class="on">${k} 張</em>` : any ? '<em class="on">已選</em>' : ''}`, `<div class="crows"><button class="crow" type="button" role="checkbox" aria-checked="${any}" data-mb="${b}"><span><b>不確定是哪張</b><small>${b === OTHER ? '看任何銀聯卡都能用的優惠' : `先看${esc(b)}的卡能用的優惠`}</small></span>${tick}</button>
${l.map(c => `<button class="crow" type="button" role="checkbox" aria-checked="${isMine(c)}" data-mc="${esc(c.id)}">${artOf(c)}<span><b>${esc(c.n)}</b>${b === OTHER || c.kind !== '信用卡' ? `<small>${esc([b === OTHER ? c.bank : '', c.kind === '信用卡' ? '' : '提款卡'].filter(Boolean).join(' · '))}</small>` : ''}</span>${tick}</button>`).join('')}</div>`, 'big myk');
  };
  const n = ALL.filter(usable).length, held = CLIST.filter(isMine);
  return `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>我的卡</b>${myN() ? '<button class="pgtx" type="button" data-mb="">清除</button>' : '<i class="pgsp"></i>'}</div>
<div class="pgs"><div class="pghead"><h1>你有哪些銀聯卡？</h1><p class="pgsub">可以選多張，不用輸入卡號，只記在這部手機。</p></div><div class="folds">${[...BANKS, ...(CLIST.some(c => !c.org) || !CLIST.length ? [OTHER] : [])].map(sec).join('')}</div></div>
<div class="mbar">${held.length ? `<span class="mfan" aria-hidden="true">${held.slice(-3).map(artOf).join('')}</span>` : ''}<button type="button" data-pg="done" aria-live="polite">${myN() ? `看用得到的 ${n} 項優惠` : `先不選，看全部 ${n} 項`}</button></div>`;
}
function cardPageHTML(c) {
  const promo = (c.promo || []).filter(([, , s, e]) => s <= TODAY && TODAY <= e), has = !!c.rows, n = forCard(c).length, on = isMine(c);
  const use = (CARDS.scenes || []).flatMap(s => s.cards.filter(x => x.c === c.id && (!x.e || TODAY <= x.e)).map(x => [s.l, [[x.t, x.b].filter(Boolean).join('：'), x.m].filter(Boolean).join('；') + (x.e ? `（至 ${fmt(x.e)}）` : '')]));
  const rows = [...use, ...(c.rows || []).filter(([k]) => !(use.length && k === '特點')), ...promo.map(([k, v, , e]) => [k, `${v}（至 ${fmt(e)}）`]), ...(c.who ? [['聯名／對象', c.who]] : []), ...(c.cur ? [['結算貨幣', c.cur]] : []), ...(c.ok ? [] : [['申請', '官網未寫明現在能否申請']])];
  return `${pgBar(c.n)}<div class="pgs"><div class="pghead chead">${artOf(c)}<div><h1>${esc(c.n)}</h1><p class="pgsub">${esc([c.bank, c.kind === '借記卡' ? '提款卡' : c.kind, (c.lv || '').replace(/、/g, '／')].filter(Boolean).join(' · '))}</p></div></div>
<section class="pgo">${c.say ? `<p class="bsay">${esc(c.say)}</p>` : ''}${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
${has ? '' : '<p class="cnone">年費、積分和申請條件請看銀行官方頁。</p>'}<a class="go" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer">查看銀行官方頁${ic('arrow-up-right', 16, 2.4)}</a></section>
<div class="acts one">${n ? `<button class="act" type="button" data-open="l:card:${esc(c.id)}">用得到的 ${n} 項優惠</button>` : ''}<button class="act have" type="button" data-mc="${esc(c.id)}" aria-pressed="${on}">${on ? `${ic('check', 16, 3)}我有這張` : '我有這張卡'}</button></div>
<p class="note">資料在 ${fmt(c.at)} 按銀行網頁整理，年費、回贈和申請條件以銀行最新公布為準。</p></div>`;
}

/* ---------- 信用卡 tab: first which card does what in everyday situations (data/cards.json "scenes"), then every UnionPay card on the list, bank by bank.
   What each bank publishes, with its limits and last day; no ranking. Once you say which cards you hold, only those are shown and the others are folded away. ---------- */
let CK = '信用卡', GS = 'eat';
const inDate = l => ((l || []).find(([, e]) => !e || TODAY <= e) || [''])[0];
const guideOf = s => {
  const M = mine(), held = c => !M.size || isMine(c) || M.has(orgOf(c)) && !M.get(orgOf(c));
  const L = s.cards.map(x => ({ ...x, card: CLIST.find(c => c.id === x.c) })).filter(x => x.card && (!x.e || TODAY <= x.e));
  return { ...s, cards: L.filter(x => held(x.card)), rest: L.filter(x => !held(x.card)), tip: (s.tip || []).filter(t => !M.size || !t[2] || t[2].some(b => M.has(b))), offers: s.offers.map(id => ALL.find(o => o.id === id)).filter(o => o && usable(o)).slice(0, 3) };
};
const guides = () => (CARDS.scenes || []).map(guideOf).filter(s => s.cards.length || s.rest.length || s.offers.length);
const guideFig = t => t ? `<span class="md">${/\d/.test(t) ? dealHTML(t) : `<b class="w">${esc(t)}</b>`}</span>` : '';
const guideRow = x => {
  const c = x.card, left = x.e ? dayN(x.e) - dayN(TODAY) : 1e9, l = [x.m, c.org && !c.n.includes(c.org) ? c.bank : '', c.ok ? '' : '官網未寫明現在能否申請'].filter(Boolean).map(esc);
  if (left <= 14) l.push(`<b class="soon">${soonText(left)}</b>`); else if (x.e) l.push(`至 ${fmt(x.e)}`);
  return `<button class="mc kg" type="button" data-open="c:${esc(c.id)}">${artOf(c)}<span class="kg-t"><span class="mh"><span class="mn">${esc(c.n)}</span>${guideFig(x.t)}</span><span class="mb">${esc(x.b)}</span>${l.length ? `<span class="kg-m">${l.join('<i>·</i>')}</span>` : ''}</span></button>`;
};
function guideHTML() {
  const G = guides(), s = G.find(x => x.k === GS) || G[0]; if (!s) return emptyHTML('wifi-off', '用卡指南載入不到', '請檢查網絡後重新整理。');
  const say = inDate(s.say), tip = inDate(s.tip);
  return `<nav class="kg-s" aria-label="場景">${G.map(x => `<button type="button" data-gs="${x.k}" aria-pressed="${x === s}">${catImg(x.i, 38)}<span>${esc(x.l)}</span></button>`).join('')}</nav>
<section class="kg-say" aria-live="polite"><h2>${esc(say)}</h2>${tip ? `<p>${esc(tip)}</p>` : ''}</section>
${s.cards.length ? `<div class="hcards">${s.cards.map(guideRow).join('')}</div>` : s.rest.length ? `<p class="kg-n">你的卡在這裡沒有特別回贈${s.offers.length ? '，可以先用下面的優惠' : ''}。</p>` : ''}
${s.offers.length ? `<section class="hsec kg-o"><h2>現在有的優惠</h2><div class="hcards">${s.offers.map(cardHTML).join('')}</div></section>` : ''}
${s.rest.length ? foldHTML('g:' + s.k, `其他有好處的卡<em>${s.rest.length}</em>`, `<div class="hcards">${s.rest.map(guideRow).join('')}</div>`, 'big kg-r') : ''}
${SVC().length ? `<button class="cline" type="button" data-open="p:svc">銀聯卡還能做甚麼<em>提款、退稅</em>${ic('chevron-right', 16, 2.6)}</button>` : ''}
<button class="cline" type="button" data-open="cardlist">查全部銀聯卡<em>${CLIST.length} 張</em>${ic('chevron-right', 16, 2.6)}</button>
<p class="note">按銀行公布的條款整理，次序不是排名。回贈、上限和申請條件以銀行最新公布為準。</p>`;
}
function renderCards() {
  $('#cardp').innerHTML = `<header class="th"><div class="thc"><h1>信用卡<em lang="en">Cards</em></h1><button class="nearb" type="button" data-open="cards">${ic('credit-card', 15, 2.4)}${myN() ? `我的卡 ${myN()}` : '選我的卡'}</button></div></header>
${CLIST.length ? guideHTML() : emptyHTML('wifi-off', '卡片資料載入不到', '請檢查網絡後重新整理。')}`;
}
function cardListHTML() { // every UnionPay card issued in Macau, bank by bank
  if (!CLIST.length) return '';
  const seg = `<div class="lfw"><div class="ckseg lfk" role="group" aria-label="種類">${[['信用卡', '信用卡'], ['借記卡', '提款卡']].map(([k, l]) => `<button type="button" data-ck="${k}" aria-pressed="${k === CK}">${l}</button>`).join('')}</div></div>`;
  const L = CLIST.filter(c => c.kind === CK), B = [...by(L, c => c.bank)], short = b => (L.find(c => c.bank === b).org || b.replace(/^澳門(?=商業|發展)|銀行(澳門分行|澳門)?$|澳門分行$/g, ''));
  const told = c => CARDS.cards.some(f => f.id === c.id), rank = c => (c.ok ? 0 : 2) + (told(c) ? 0 : 1);
  const row = c => `<button class="crow${c.ok ? '' : ' nu'}" type="button" data-open="c:${esc(c.id)}">${artOf(c)}<span><b>${esc(c.n)}</b><small>${esc(c.ok ? cardLine(c) : '官網未寫明現在能否申請')}</small></span>${isMine(c) ? '<em class="on">我的</em>' : ''}${ic('chevron-right', 16, 2.6)}</button>`;
  const rows = (b, l) => { const r = [...l].sort((x, y) => rank(x) - rank(y)).map(row); return r.length > 4 ? `<div class="crows">${r.slice(0, 3).join('')}</div>${foldHTML(`k:${CK}:${b}`, `其餘 ${r.length - 3} 張`, `<div class="crows">${r.slice(3).join('')}</div>`)}` : `<div class="crows">${r.join('')}</div>`; };
  return `${pgBar('全部銀聯卡')}<div class="pgs" id="clist">${seg}<nav class="lsub" aria-label="銀行"><div>${B.map(([b], i) => `<button type="button" data-cb="${i}">${esc(short(b))}</button>`).join('')}</div></nav>
${B.map(([b, l], i) => `<section class="cbank" id="cb-${i}"><h2>${esc(b)}</h2>${rows(b, l)}</section>`).join('')}
<p class="note">次序不是排名，也不代表推薦。卡的顏色按等級畫，不是實際卡面。資料按銀行網頁整理，以銀行最新公布為準。</p></div>`;
}

/* ---------- 格價: what everyone buys anyway. Prices are the Consumer Council's own survey, shown with its date and taken away once they are old ---------- */
const ageOf = d => d ? dayN(TODAY) - dayN(d) : 1e9;
const fuelOf = () => LIFE.fuel && ageOf(LIFE.fuel.date) <= 10 ? LIFE.fuel : null;
const mktOf = () => LIFE.market && ageOf(LIFE.market.date) <= 10 ? LIFE.market : null;
const rateOf = () => LIFE.rate && ageOf(LIFE.rate.date) <= 14 ? LIFE.rate : null;
const cmpOf = () => LIFE.compare && ageOf(LIFE.compare.date) <= 21 ? LIFE.compare : null;
const shopsOf = () => ((LIFE.specials || {}).shops || []).filter(x => x.date.slice(0, 7) === TODAY.slice(0, 7)); // each shop's list only holds for the month of its date
const gapOf = i => i.shops[i.shops.length - 1][1] - i.shops[0][1];
const cheapest = i => { const l = i.shops.filter(x => x[1] === i.shops[0][1]).map(x => x[0]); return l.length > 2 ? `${l.slice(0, 2).join('、')}等${l.length}間` : l.join('、'); };
const money = n => String(+n.toFixed(2));
const lfRow = (open, name, fig, text, line) => `<button class="mc" type="button" data-open="${open}"><span class="mh"><span class="mn">${esc(name)}</span><span class="md">${dealHTML(fig)}</span></span><span class="mb">${esc(text)}</span><span class="mm"><span>${esc(line)}</span></span></button>`;
const superRow = i => lfRow('p:super', i.n.replace(/（.*?）/g, ''), `${money(i.shops[0][1])}元`, `${cheapest(i)}最便宜，最貴的貴${money(gapOf(i))}元`, `超市格價 · ${i.u}`);
const fuelRow = () => { const l = [...fuelOf().rows].sort((a, b) => a.petrol[1] - b.petrol[1])[0]; return lfRow('p:fuel', '汽油', `約${money(l.petrol[1])}元`, `${l.brand}優惠後最低，每升`, `油價 · ${fmt(fuelOf().date)}更新`); };
const byGap = () => [...cmpOf().items].sort((a, b) => gapOf(b) / b.shops[0][1] - gapOf(a) / a.shops[0][1]);
const mktName = s => /街市$/.test(s) ? s : s + '街市';
const marketRow = i => lfRow('p:market', i.n, `${money(i.shops[0][1])}元`, `${/等\d+間$/.test(cheapest(i)) ? cheapest(i) : mktName(cheapest(i))}最便宜${LIKE.has(i.g) && gapOf(i) ? `，最多差${money(gapOf(i))}元` : ''}`, `街市格價 · 每${i.u}`);
const PTABS = [['p:super', '超市', () => cmpOf()], ['p:market', '街市', () => mktOf()], ['p:fuel', '油價', () => fuelOf()]], priceTabs = () => PTABS.filter(t => t[2]()), manyTabs = () => priceTabs().length > 1;
const lifeTiles = tile => priceTabs().length ? [tile(`data-open="${priceTabs()[0][0]}"`, 'cart', '格價')] : [];
// supermarkets, wet markets and petrol are parts of one page; changing over is not a step for the phone's back
const priceTop = k => `${pgBar('格價')}<div class="pgs">${manyTabs() ? `<div class="lfw"><div class="ckseg lfk" role="group" aria-label="格價">${priceTabs().map(([v, l]) => `<button type="button" data-lp="${v}" aria-pressed="${v === k}">${l}</button>`).join('')}</div></div>` : ''}`;
function lifeHits(q) { // what is typed in the search box may be a thing on these two pages
  q = q.trim(); if (!q) return ''; const out = [], nq = norm(q);
  if (mktOf() && !/超市|超級市場/.test(q)) { // the page then opens on the kind that was asked for
    const L = mktOf().items, i = q.length > 1 ? L.find(x => norm(x.n) === nq) || L.find(x => norm(x.n).includes(nq)) : null;
    if (i || /街市|餸|菜價|菜价/.test(q)) { if (i) MKIND = i.g; out.push(marketRow(i || mktList('蔬菜')[0])); }
  }
  if (rateOf()) { // the money that was asked for, or renminbi
    const c = Object.keys(FXQ).find(k => FXQ[k].test(q)); if (c || /匯率|汇率|兌換|兑换|換錢|换钱/.test(q)) out.push(`<button class="payl" type="button" data-act="rate">${ic('refresh-cw', 18, 2.2)}<span>${fxLine(c || 'CNY', FX[c || 'CNY'][1])}</span><b>匯率</b></button>`);
  }
  if (cmpOf()) { const i = q.length > 1 || /[米油奶麵]/.test(q) ? byGap().find(x => norm(x.n + x.g).includes(nq)) : null; if (i || /超市|超級市場|格價|買餸|日用品/.test(q) || cmpOf().items.some(x => x.shops.some(y => y[0] === q))) out.push(superRow(i || byGap()[0])); }
  if (fuelOf() && /油價|汽油|柴油|入油|加油|油站/.test(q)) out.push(fuelRow());
  return out.length ? `<div class="hcards">${out.join('')}</div>` : '';
}
const srcNote = (d, url, t) => `<p class="note">來源：<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer">消費者委員會</a>，${fmt(d)}資料。${t}</p>`;
function superHTML() {
  const c = cmpOf(); if (!c) return '';
  const item = i => `<details class="lf" data-fold="i:${i.id}"${FOLD.has('i:' + i.id) ? ' open' : ''}><summary><span class="mh"><span class="mn">${esc(i.n)}</span><span class="md">${dealHTML(money(i.shops[0][1]) + '元')}</span></span><span class="mm"><span>${esc(i.u)}</span><span>${esc(cheapest(i))}最便宜</span><span>最多差${money(gapOf(i))}元</span></span></summary>
<ul>${i.shops.map(([n, v, sp, up]) => `<li><span>${esc(n)}${sp ? '<i>特價</i>' : ''}</span><b>${money(v)}${up ? '起' : ''}</b></li>`).join('')}</ul></details>`;
  const L = byGap(), S2 = shopsOf();
  const shop = x => foldHTML('s:' + x.n, `${esc(x.n)}${x.note ? `<em>${esc(x.note)}</em>` : ''}`, `<ul class="lsp">${x.items.slice(0, 8).map(y => `<li><span>${esc(y.n)}<small>${esc(y.u)}</small></span><s>${money(y.was)}</s><b>${money(y.now)}</b></li>`).join('')}</ul>`, 'big');
  return `${priceTop('p:super')}<div class="lhead${manyTabs() ? ' vh' : ''}">${catImg('cart', 40)}<h1>超市格價</h1></div><p class="lfsay">同一件貨，哪間最便宜。點開看每間的價錢。</p>
<div class="lfl">${L.slice(0, 6).map(item).join('')}</div>${L.length > 6 ? foldHTML('p:super', `其餘 ${L.length - 6} 件`, `<div class="lfl">${L.slice(6).map(item).join('')}</div>`) : ''}
${payTips('結賬時再省')}
${S2.length ? `<section class="hsec"><h2>本月特價</h2>${S2.slice(0, 5).map(shop).join('')}${S2.length > 5 ? foldHTML('p:shops', `其餘 ${S2.length - 5} 間超市`, S2.slice(5).map(shop).join('')) : ''}</section>` : ''}
${srcNote(c.date, c.url, `比較的是各超市分店中的最低價，「起」表示分店價錢不同；特價為當月較優惠的部分貨品。${fmt(LIFE.read)}整理，以店內標價為準。`)}</div>`;
}
const payTips = h => (l => l.length ? `<section class="hsec"><h2>${h}</h2><div class="hcards">${l.slice(0, 2).map(cardHTML).join('')}</div></section>` : '')(arrange(ALL.filter(o => o.all && o.el === 'any' && usable(o) && o.sc === 'day' && !/巴士|乘車/.test(o.n + o.b))));
/* 街市: the government's daily prices in eight wet markets. Vegetables and meat are alike everywhere, so the difference is said;
   fish and seafood differ in size and kind, so only the lowest price is. */
const LIKE = new Set(['蔬菜', '豬肉', '牛肉']);
let MKIND = '蔬菜';
const mktList = g => mktOf().items.filter(i => i.g === g).sort((a, b) => gapOf(b) / b.shops[0][1] - gapOf(a) / a.shops[0][1]);
function marketHTML() {
  const m = mktOf(); if (!m) return '';
  const kinds = ['蔬菜', '豬肉', '牛肉', '魚', '海鮮'].filter(g => m.items.some(i => i.g === g)); if (!kinds.includes(MKIND)) MKIND = kinds[0];
  const L = mktList(MKIND), n = {}; for (const i of L) for (const [s, v] of i.shops) if (v === i.shops[0][1]) n[s] = (n[s] || 0) + 1;
  const [best, wins] = Object.entries(n).sort((a, b) => b[1] - a[1])[0], clear = wins >= 3 && wins >= L.length * .4 && Object.values(n).filter(v => v === wins).length === 1;
  const item = i => `<details class="lf" data-fold="k:${esc(i.id)}"${FOLD.has('k:' + i.id) ? ' open' : ''}><summary><span class="mh"><span class="mn">${esc(i.n)}</span><span class="md">${dealHTML(money(i.shops[0][1]) + '元')}</span></span><span class="mm"><span>每${esc(i.u)}</span><span>${esc(cheapest(i))}最便宜</span>${LIKE.has(i.g) && gapOf(i) ? `<span>最多差${money(gapOf(i))}元</span>` : ''}</span></summary>
<ul>${i.shops.map(([s, v]) => `<li><span>${esc(s)}</span><b>${money(v)}</b></li>`).join('')}</ul></details>`;
  return `${priceTop('p:market')}<div class="lhead${manyTabs() ? ' vh' : ''}">${catImg('cart', 40)}<h1>街市格價</h1></div><nav class="lsub" aria-label="貨品種類"><div>${kinds.map(k => `<button type="button" data-mk="${k}" aria-pressed="${k === MKIND}">${k}</button>`).join('')}</div></nav>
<p class="lfsay">${clear ? `這 ${L.length} 種之中，<b>${esc(mktName(best))}</b>有 ${wins} 種最便宜。` : '同一種貨，哪個街市最便宜。點開看每個街市的價錢。'}</p>
<div class="lfl">${L.slice(0, L.length > 9 ? 7 : 9).map(item).join('')}</div>${L.length > 9 ? foldHTML('p:mk:' + MKIND, `其餘 ${L.length - 7} 種`, `<div class="lfl">${L.slice(7).map(item).join('')}</div>`) : ''}
${payTips('檔口收銀聯碼的話')}
<p class="note">來源：<a href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener noreferrer">澳門特別行政區政府數據開放平台</a>「街市貨品價格」（市政署），${fmt(m.date)}資料。每斤是司馬斤，約 605 克。${LIKE.has(MKIND) ? '' : '魚和海鮮大小不同，價錢可以差很遠。'}以檔口為準。</p></div>`;
}

/* 匯率: what an offer abroad is worth in MOP, at UnionPay's own daily rate. Always 約, with its date and a link to the official page */
const FX = { CNY: ['人民幣', 100], HKD: ['港元', 100], TWD: ['新台幣', 1000], JPY: ['日圓', 10000], KRW: ['韓圜', 10000], THB: ['泰銖', 1000] };
const FXQ = { CNY: /^(人民幣|人民币|CNY|RMB)/i, HKD: /^(港幣|港币|港元|HKD)/i, TWD: /^(新?[台臺][幣币]|TWD)/i, JPY: /^(日圓|日圆|日元|JPY)/i, KRW: /^(韓圜|韩元|韓元|韓幣|KRW)/i, THB: /^(泰銖|泰铢|THB)/i };
const inMop = (c, n) => { const v = n * rateOf().mop[c]; return v < 10 ? String(+v.toFixed(1)) : Math.round(v).toLocaleString('en'); };
const fxLine = (c, n) => `${FX[c][0]} ${n.toLocaleString('en')} 約 MOP${inMop(c, n)}`;
const FXRE = [['CNY', /CNY([\d,.]*\d)/g], ['HKD', /HK\$([\d,.]*\d)/g], ['TWD', /(?:新台幣|[滿減])([\d,]*\d)元/g], ['JPY', /([\d,]*\d)日圓/g], ['KRW', /([\d,]*\d)韓圜/g], ['THB', /([\d,]*\d)泰銖/g]];
function fxHTML(o) { // under the summary of an offer abroad: its first sums in MOP
  if (!rateOf()) return ''; const c = unitOf(o); if (!FX[c]) return '';
  const l = [...o.b.matchAll(FXRE.find(f => f[0] === c)[1])].map(m => +m[1].replace(/,/g, '')).filter((n, i, a) => n >= 1 && a.indexOf(n) === i).slice(0, 2);
  return l.length ? `<button class="fx" type="button" data-act="rate">${l.map((n, i) => `${i ? '' : FX[c][0] + ' '}${n.toLocaleString('en')} 約 MOP${inMop(c, n)}`).join('，')}</button>` : '';
}
function openRate() {
  const r = rateOf(); if (!r) return;
  openDlg(`<header><h2 id="dt">約等於多少澳門元</h2>${xBtn}</header><dl class="apl fxl">${Object.entries(FX).map(([c, [n, k]]) => `<dt>${n} ${k.toLocaleString('en')}</dt><dd>約 MOP${inMop(c, k)}</dd>`).join('')}</dl>
<p class="small">按銀聯 ${fmt(r.date)}的匯率計算，實際以入賬時為準。<a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">查銀聯當日匯率</a></p>`);
}

let FK = 'petrol';
function fuelHTML() {
  const f = fuelOf(); if (!f) return '';
  const L = [...f.rows].sort((a, b) => a[FK][1] - b[FK][1] || a[FK][0] - b[FK][0]);
  return `${priceTop('p:fuel')}<div class="lhead${manyTabs() ? ' vh' : ''}">${catImg('fuel', 40)}<h1>油價</h1></div><nav class="lsub" aria-label="燃油種類"><div>${[['petrol', '汽油'], ['diesel', '柴油']].map(([k, l]) => `<button type="button" data-fk="${k}" aria-pressed="${k === FK}">${l}</button>`).join('')}</div></nav><p class="lfsay">每升約價，按優惠後最低價排列。</p>
<div class="hcards">${L.map(x => `<div class="mc"><span class="mh"><span class="mn">${esc(x.brand)}</span><span class="md">${dealHTML(`約${x[FK][1].toFixed(1)}元`)}</span></span><span class="mm"><span>不計優惠約${x[FK][0].toFixed(1)}元</span></span></div>`).join('')}</div>
${srcNote(f.date, f.url, '數字按該會圖表的柱高量度，取至一位小數，所以是約數。優惠後最低價的條件各油站不同，以油站為準。')}</div>`;
}

/* ---------- 優惠 tab: the whole directory on one screen. Each offer is in exactly one category (the first that fits), so the numbers add up ---------- */
const RE_MED = /藥房|藥店|藥業|醫院|醫療|體檢|物理治療|診所|眼鏡/;
const DIR = [
  ['away', '澳門以外', 'bag', o => o.x.length > 0], ['bank', '付款獎賞', 'cash', o => o.k !== 'free' && (/信用卡|簽賬賞|簽賬獎賞|購物賞/.test(o.n) || (o.cat === '其他' && (o.all || !o.addr.length)))],
  ['med', '藥房健康', 'pill', o => o.cat !== '美食' && RE_MED.test(o.n)], ['jewel', '珠寶玉器', 'jewel', o => o.cat !== '美食' && !/購物城邦/.test(o.n) && (isJewel(o) || /玉器|翡翠/.test(o.n + o.b))],
  ['spa', '美容水療', 'spa', isSpa], ['play', '玩樂住宿', 'fun', o => o.cat === '娛樂' || (o.cat === '出行' && /住宿|客房|套票|會籍/.test(o.b))], ['ride', '搭車泊車', 'travel', o => o.cat === '出行'],
  ['hotel', '酒店餐廳', 'hotel', o => TILE.hotel[2](o)], ['eat', '街坊食店', 'food', o => o.cat === '美食'], ['shop', '購物', 'shop', () => true]];
const DIRM = ['ride', 'spa', 'jewel', 'bank']; // seldom wanted: behind 更多
const DIRV = ['eat', 'hotel', 'shop', 'med', 'play', 'away', 'ride', 'spa', 'jewel', 'bank'].map(k => DIR.find(d => d[0] === k));
const dirOf = o => o.dg || (o.dg = DIR.find(d => d[3](o))[0]);
let DMORE = false;
const upTop = l => { // two for Macau, two for a trip, best first
  const mo = l.filter(x => !head(x).x.length).sort((a, b) => (head(b).sc === 'day') - (head(a).sc === 'day')), go = l.filter(x => head(x).x.length);
  return uniq([mo[0], go[0], mo[1], go[1], ...l].filter(Boolean)).slice(0, 4);
};
function renderAll() {
  const has = k => ALL.some(o => dirOf(o) === k);
  const tile = (attr, i, l) => `<button type="button" ${attr}>${catImg(i, 44)}<b>${l}</b></button>`, main = DIRV.filter(([k]) => has(k) && !DIRM.includes(k)), more = DIRV.filter(([k]) => has(k) && DIRM.includes(k));
  const T = main.map(([k, l, i]) => tile(`data-open="l:cat:${k}"`, i, l)); T.splice(1, 0, ...lifeTiles(tile));
  $('#alls').innerHTML = `<header class="th thr"><h1>全部優惠<em lang="en">Offers</em></h1><button class="nearb" type="button" data-act="gosearch">${ic('search', 15, 2.6)}搜尋</button></header>
<section class="dsec"><div class="dgrid">${T.join('')}${more.length ? DMORE ? more.map(([k, l, i]) => tile(`data-open="l:cat:${k}"`, i, l)).join('') : tile('data-dmore', 'all', '更多') : ''}</div></section>
${pickHTML()}
${(l => l.length ? `<section class="hsec upsec"><h2>${catImg('cash', 26)}銀聯活動<em lang="en">UnionPay</em></h2><p class="lfsay">多數任何銀聯卡都可參加。</p><div class="hcards">${upTop(l).map(cardHTML).join('')}</div>${l.length > 4 ? `<button class="more" type="button" data-open="l:up">全部 ${l.length} 項</button>` : ''}</section>` : '')(bundle(ALL.filter(o => o.k === 'up' && usable(o)).sort((a, b) => isRec(b) - isRec(a) || worth(b) - worth(a))))}
${ALL.length ? '' : emptyHTML('calendar-x', '這一批優惠已結束', '新一批整理好就會放上來。')}`;
}
const LS = {};
const ZONES = ['內地', '香港', '台灣', '海外'];
function listDef(key) {
  const [, t, k] = key.split(':'), area = H_AREAS.slice(1).map(([a, l, f]) => [a, l, f]), dirs = DIRV.map(d => [d[0], d[1], o => dirOf(o) === d[0]]);
  if (t === 'cat') { const d = DIR.find(x => x[0] === k); if (!d) return null; const items = ALL.filter(o => dirOf(o) === k), venue = o => (o.resorts[0] || '').replace(/酒店$/, '');
    return { title: d[1], icon: d[2], items, subs: k === 'hotel' ? [...by(items.filter(venue), venue)].sort((a, b) => b[1].length - a[1].length).map(([v]) => [v, v, o => venue(o) === v]).concat([['-', '其他酒店', o => !venue(o)]]) : k === 'away' ? ZONES.map(x => [x, x, o => o.x.includes(x)]) : area.filter(a => a[0] !== 'away') }; }
  if (t === 'up') return { title: '銀聯活動', icon: 'cash', items: ALL.filter(o => o.k === 'up'), subs: [['mo', '澳門', o => !o.x.length], ...ZONES.map(x => [x, x, o => o.x.includes(x)])] };
  if (t === 'bank') return { title: k === 'any' ? '任何銀聯卡' : `${k}的卡`, icon: 'card', items: forBank(k), subs: dirs };
  if (t === 'card') { const c = CLIST.find(x => x.id === k); return c ? { title: c.n, icon: 'card', items: forCard(c), subs: dirs } : null; }
  return null;
}
function listHTML(key) {
  const D = listDef(key); if (!D) return '';
  const st = LS[key] || (LS[key] = { sub: '', sort: 'rec', n: 30 }), subs = D.subs.map(([k, l, f]) => [k, l, f, D.items.filter(f).length]).filter(x => x[3]), cur = subs.find(x => x[0] === st.sub);
  const L = cur ? D.items.filter(cur[2]) : [...D.items], so = H_SORTS.find(x => x[0] === st.sort);
  L.sort(so[2]);
  const keep = H.sort; H.sort = st.sort === 'near' ? 'near' : keep; // rows show the distance while sorted by it
  let F = bundle(L.filter(isRec)), R = arrange(L.filter(o => !isRec(o)));
  if (F.length < 3) { const A = arrange(L); F = A.slice(0, 5); R = A.slice(5); }
  if (R.length <= 2) { F = F.concat(R); R = []; }
  const all = st.rest ? F.concat(R) : F, rows = all.slice(0, st.rest ? st.n : 1e3).map(cardHTML).join(''), left = st.rest ? all.length - st.n : 0; H.sort = keep;
  return `${pgBar(D.title)}<div class="pgs"><div class="lhead">${catImg(D.icon, 40)}<h1>${esc(D.title)}</h1>${L.length < 3 ? '' : `<label class="lsort"><select data-lsort aria-label="排序">${H_SORTS.map(([k, l]) => `<option value="${k}"${k === st.sort ? ' selected' : ''}>${l}</option>`).join('')}</select>${ic('chevron-down', 12, 2.8)}</label>`}</div>
${subs.length > 1 ? `<nav class="lsub" aria-label="再分"><div><button type="button" data-lsub="" aria-pressed="${!cur}">全部</button>${subs.map(([k, l]) => `<button type="button" data-lsub="${esc(k)}" aria-pressed="${st.sub === k}">${esc(l)}</button>`).join('')}</div></nav>` : ''}
${F.length ? `<div class="hcards">${rows}</div>${left > 0 ? `<button class="more" type="button" data-lmore>再看 ${Math.min(30, left)} 項</button>` : !st.rest && R.length ? `<button class="more" type="button" data-lrest>其餘 ${R.length} 項</button>` : ''}` : emptyHTML('calendar-x', '暫時沒有', '新一批整理好就會放上來。')}</div>`;
}
const relist = top => { const y = $('#page .pgs').scrollTop; openPage(pageKey, false); $('#page').classList.add('nomo'); const g = $('#page .pgs'), h = $('#page .lhead').offsetHeight; g.scrollTop = top ? Math.min(y, h) : y; };
document.addEventListener('change', e => {
  const t = e.target; if (!t.matches || !t.matches('[data-lsort]') || !LS[pageKey]) return;
  const st = LS[pageKey], v = t.value, go = () => { Object.assign(st, { sort: v, n: 30 }); relist(true); };
  if (v === 'near') { t.value = st.sort; wantNear(go); } else go();
});

/* ---------- 收藏: kept only in this browser ---------- */
const FAV_KEY = 'mm-fav';
let FAV = {}; try { FAV = JSON.parse(localStorage.getItem(FAV_KEY) || '{}') || {}; } catch (e) { FAV = {}; }
const isFav = k => !!FAV[k];
const endOf = x => x.members ? x.members.map(m => m.e).sort()[0] : x.e, leftOf = x => dayN(endOf(x)) - dayN(TODAY), AHEAD = 3;
// the phone's own calendar does the reminding: no account, nothing leaves this browser until the visitor taps
function remindHTML(x) {
  const o = head(x), n = leftOf(x), e = endOf(x); if (e >= '9999') return '';
  const one = o.s === e; // a single evening: the reminder is for the day itself
  if (n <= (one ? 0 : AHEAD)) return `<p class="fvn">${leftText(o, n)}</p>`;
  const day = new Date((dayN(e) - (one ? 0 : AHEAD)) * 864e5).toISOString().slice(0, 10), d = day.replace(/-/g, ''), slugOf = x.members && o.gs || o.id;
  const href = IOS ? `s/${slugOf}.ics` : 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: one ? nameOfItem(x) : `${nameOfItem(x)}${o.t === '免費' ? '' : '優惠'}${fmt(e)}結束`, dates: `${d}T100000/${d}T101500`, details: textOf(x), ctz: 'Asia/Macau' });
  return `<p class="fvn"><span>${one ? leftText(o, n) : `至 ${fmt(e)}`}</span><a href="${esc(href)}"${IOS && !standalone ? '' : ' target="_blank" rel="noopener noreferrer"'}>${ic('clock', 14, 2.4)}加到日曆，${fmt(day)}提醒</a></p>`;
}
function renderDue() { // on the home page: saved offers in their last week
  const l = Object.keys(FAV).map(itemOf).filter(x => x && leftOf(x) <= SOON).sort((a, b) => leftOf(a) - leftOf(b)), el = $('#hdue'); if (!el) return;
  el.innerHTML = l.length ? `<button type="button" data-open="mine">${ic('bookmark', 17, 2.2)}<span><b>你收藏的 ${l.length} 項快結束</b><small>${esc(l.slice(0, 3).map(nameOfItem).join('、'))}${l.length > 3 ? '…' : ''}</small></span><em>${leftText(head(l[0]), leftOf(l[0]))}</em>${ic('chevron-right', 16, 2.6)}</button>` : '';
}
function toggleFav(k, name) {
  if (FAV[k]) delete FAV[k]; else FAV[k] = { n: name, at: TODAY };
  try { localStorage.setItem(FAV_KEY, JSON.stringify(FAV)); } catch (e) {}
  toast('bookmark', FAV[k] ? '已收藏，快結束時首頁會提示' : '已移除收藏');
}
// 我的: opened from the top right of the home page; the cards you hold, what you saved, and the rest
function mineHTML() {
  const keys = Object.keys(FAV), live = [], gone = [];
  keys.forEach(k => { const x = itemOf(k); x ? live.push(x) : gone.push(k); });
  const up = DATA ? fmt(DATA.updated) : '', row = (attr, t, m) => `<button class="row" type="button" ${attr}><span class="rt"><span class="tt">${t}</span>${m ? `<span class="mt">${m}</span>` : ''}</span>${ic('chevron-right', 16, 2.6, 'dis0')}</button>`;
  return `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>我的</b><i class="pgsp"></i></div><div class="pgs" id="favs">
${myN() ? `<h2 class="tsub mt0">我的卡</h2><div class="cdrow mw">${CLIST.filter(isMine).map(c => `<button type="button" data-open="c:${esc(c.id)}">${artOf(c)}<b>${esc(c.n)}</b></button>`).join('')}${MY.b.map(b => `<button type="button" data-open="cards">${artOf({ lv: '', kind: '信用卡' })}<b>${esc(bankName(b))}</b><small>未選哪張</small></button>`).join('')}<button class="mwa" type="button" data-open="cards"><i>${ic('credit-card', 22, 2)}</i><b>更改</b></button></div>`
    : `<button class="card mwe" type="button" data-open="cards"><span class="mfan" aria-hidden="true"><i class="ca ca-pt"></i><i class="ca ca-au"></i><i class="ca ca-di"></i></span><span><b>選你有的卡</b><small>只看用得到的優惠，不用輸入卡號</small></span>${ic('chevron-right', 16, 2.6)}</button>`}
${USED.length ? `<button class="card mwe usm" type="button" data-open="p:used"><span><b>${thisMonth().length ? sumText(thisMonth()) ? `本月省了 ${esc(sumText(thisMonth()))}` : `本月用了 ${thisMonth().length} 次` : '我省了多少'}</b><small>一共記了 ${USED.length} 次</small></span>${ic('chevron-right', 16, 2.6)}</button>` : ''}
<h2 class="tsub">收藏<small>只存在這部手機</small></h2>${live.sort((a, b) => leftOf(a) - leftOf(b)).map(x => `<div class="fv">${cardHTML(x)}${remindHTML(x)}</div>`).join('')}
${keys.length ? '' : `<div class="card fnone">${ic('bookmark', 20, 2)}<p>看到喜歡的優惠，按右上角的書籤就會存到這裡，快結束時提醒你。</p></div>`}
${gone.length ? `<h2 class="tsub">已結束或已下架</h2><div class="card">${gone.map(k => `<div class="row gone"><span class="rt"><span class="tt">${esc(FAV[k].n)}</span></span><button type="button" data-unfav="${esc(k)}">移除</button></div>`).join('')}</div>` : ''}
<h2 class="tsub">其他</h2><div class="card">${row('data-act="about"', '關於本網站', `個人整理，非官方網站${up ? ` · 資料更新至 ${up}` : ''}`)}${row('data-act="guide"', '帶我走一次', '答兩條，告訴你去哪間、怎樣付')}${standalone ? '' : row('data-act="install"', '加到主畫面', '')}</div></div>`;
}
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function openInstall() {
  const steps = IOS ? ['用 Safari 打開本網站', '點工具列的「分享」', '選「加入主畫面」，再點「加入」'] : ['用 Chrome 打開本網站', '點右上角的「⋮」', '選「加到主畫面」，再按指示確認'];
  openDlg(`<header><h2 id="dt">加到主畫面</h2>${xBtn}</header><ol class="steps">${steps.map(t => `<li>${t}</li>`).join('')}</ol>`);
}

/* ---------- tabs ---------- */
const TABS = [['home', '首頁', 'house'], ['all', '優惠', 'ticket'], ['card', '信用卡', 'credit-card'], ['map', '地圖', 'map']];
const TABEL = { home: 'home', all: 'alls', card: 'cardp' }; // the map has no page of its own: it is what lies under the others
function refreshTabs() { if (!ALL.length) return; if (TAB === 'home') { renderTop(); renderFeed(); } else if (TAB === 'all') renderAll(); else if (TAB === 'card') renderCards(); if (pageKey) openPage(pageKey, false); }
// only the top layer can be reached: a page covers everything, the side window everything but a page
function veil() {
  const pg = $('#page'), page = !!pg && !pg.hidden, box = !dlg.hidden, guide = !wel.hidden, over = page || sideOn || box || guide, set = (i, v) => { const e = document.getElementById(i); if (e) e.inert = v; };
  for (const i of [...Object.values(TABEL), 'tabs', 'edge']) set(i, over);
  for (const i of ['map', 'attr', 'top', 'sheet', 'strip', 'locate', 'tolist']) set(i, over || TAB !== 'map');
  set('side', page || box || guide); set('page', box || guide); set('wel', box);
}
const refocus = e => { if (e && e !== document.body && e.isConnected) e.focus({ preventScroll: true }); };
let pageFrom = null, sideFrom = null;
function setTab(t) {
  if (t !== 'map') { closeFilters(); }
  if (t !== 'home') leaveSearch(true);
  TAB = t; document.body.dataset.tab = t;
  for (const k in TABEL) $('#' + TABEL[k]).hidden = k !== t;
  veil();
  $('#tabs').querySelectorAll('button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('hit', on && b.getAttribute('aria-selected') === 'false'); b.setAttribute('aria-selected', String(on)); });
  if (t === 'map') { $('#top').append(fp); needMap(); if (map) map.resize(); setDetent(isColl(S.sel) || S.q.trim() ? 'full' : 'peek', false); render(); }
  else { if (t === 'home') $('#home').append(fp); refreshTabs(); }
  tintBar();
}
function initTabs() {
  for (const id of Object.values(TABEL)) { const el = document.createElement('div'); el.id = id; el.className = 'tabpage'; el.hidden = true; document.body.append(el); }
  initSide();
  const pg = document.createElement('div'); pg.id = 'page'; pg.hidden = true; pg.setAttribute('role', 'dialog'); pg.setAttribute('aria-modal', 'true'); pg.setAttribute('aria-label', '商戶'); document.body.append(pg);
  const nav = document.createElement('nav'); nav.id = 'tabs'; nav.setAttribute('aria-label', '主要分頁'); nav.setAttribute('role', 'tablist');
  nav.innerHTML = TABS.map(([k, l, i]) => `<button type="button" role="tab" data-tab="${k}">${ic(i, 22, 2)}<span>${l}</span></button>`).join('');
  document.body.append(nav);
  renderHome();
  // an area in the address opens the map; otherwise the home page comes first, with a shared offer on top of it
  setTab(S.sel && !Q.get('o') ? 'map' : 'home');
  const b = $('#boot'); if (b) b.remove();
  // reloaded with an offer open: open it again, so that 返回 leads where it did; a reloaded search starts from the home page
  const hs = history.state || {};
  if (hs.pg && !Q.get('o')) { openPage(hs.pg, false); if ($('#page').hidden) try { const { pg, ...rest } = hs; history.replaceState(rest, ''); } catch (e) {} }
  else if (hs.hs) history.back();
}
document.addEventListener('click', e => {
  const t = e.target.closest('button[data-tab]');
  if (t && searching && t.dataset.tab !== TAB && history.state && history.state.hs && !history.state.pg) { afterPop = () => setTab(t.dataset.tab); leaveSearch(); return; }
  if (t) { closePage(false, () => { if (t.dataset.tab === TAB && TABEL[TAB]) { if (searching) leaveSearch(); else $('#' + TABEL[TAB]).scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }); } else setTab(t.dataset.tab); }); return; }
  const b = e.target.closest('[data-side=on],[data-jump],[data-guide],[data-expand],[data-near],[data-mb],[data-mc],[data-word],[data-hdd],[data-hset],[data-hclear],[data-hmore],[data-open],[data-pg],[data-unfav],[data-lsub],[data-lmore],[data-lrest],[data-dmore],[data-fk],[data-mk],[data-lp],[data-ck],[data-gs],[data-cb],[data-port],[data-use],[data-urm],[data-copy]');
  if (!b) { if (dropOpen && !e.target.closest('#hbar')) { dropOpen = ''; $('#hbar').innerHTML = barHTML(); } return; }
  const d = b.dataset;
  if (d.open) { openPage(d.open); return; }
  if (d.port) { // the other port: the home page and the full list follow together
    PT = d.port; try { localStorage.setItem(PORT_KEY, PT); } catch (er) {}
    if (PART === 'go' && $('#hscene')) { $('#hscene').innerHTML = sceneHTML(); $('#hrest').innerHTML = restHTML(); }
    if (pageKey === 'p:port') openPage(pageKey, false);
    const el = $(`${pageKey ? '#page' : '#hscene'} [data-port="${PT}"]`); if (el) el.focus({ preventScroll: true });
    return;
  }
  if (d.use) { openUse(d.use); return; }
  if (d.copy) { copyText(d.copy, '已複製地址'); return; }
  if (d.urm) { USED.splice(+d.urm, 1); saveUsed(); openPage(pageKey, false); return; }
  if (d.side) { openSide(); return; }
  if (d.jump) { if (b.id === 'htip') { hideTip(); openGuide(d.jump, b.textContent); } else pickScene(d.jump); return; }
  if (d.guide) { openGuide(d.guide); return; }
  if (d.expand) { EXP.add(d.expand); const s = $('#sc-' + d.expand), n = s.querySelectorAll('.mc').length; renderSecs(); const f = $('#sc-' + d.expand).querySelectorAll('.mc')[n]; if (f) f.focus({ preventScroll: true }); return; }
  if (d.mc || d.mb !== undefined) { // a card or a bank ticked; the page is drawn again and the finger's place kept
    if (d.mc) pickCard(d.mc); else if (d.mb) pickBank(d.mb); else { MY = { b: [], c: [] }; saveMine(); }
    openPage(pageKey, false); const el = $(d.mc ? `#page [data-mc="${d.mc}"]` : d.mb ? `#page [data-mb="${d.mb}"]` : '#page [data-pg=back]'); if (el) el.focus({ preventScroll: true });
    return;
  }
  if (d.lsub !== undefined) { Object.assign(LS[pageKey], { sub: d.lsub, n: 30 }); relist(true); return; }
  if (d.lrest !== undefined) { Object.assign(LS[pageKey], { rest: true, n: document.querySelectorAll('#page .hcards>.mc').length + 30 }); relist(false); return; }
  if (d.lp) { try { history.replaceState({ ...(history.state || {}), pg: d.lp }, ''); } catch (er) {} openPage(d.lp, false); $(`#page [data-lp="${d.lp}"]`).focus({ preventScroll: true }); return; }
  if (d.fk) { FK = d.fk; openPage(pageKey, false); return; }
  if (d.mk) { MKIND = d.mk; PGY[pageKey] = 0; openPage(pageKey, false); $('#page .pgs').scrollTop = 0; $(`#page [data-mk="${MKIND}"]`).focus({ preventScroll: true }); return; }
  if (d.dmore !== undefined) { DMORE = true; renderAll(); return; }
  if (d.lmore !== undefined) { LS[pageKey].n += 30; relist(false); return; }
  if (d.ck) { CK = d.ck; delete PGY[pageKey]; $('#page .pgs').scrollTop = 0; openPage(pageKey, false); $(`#page [data-ck="${CK}"]`).focus({ preventScroll: true }); return; }
  if (d.gs) { // a situation on the 信用卡 tab
    GS = d.gs; renderCards(); $(`#cardp [data-gs="${GS}"]`).focus({ preventScroll: true }); return;
  }
  if (d.cb) { const p = $('#clist'); p.scrollTo({ top: p.scrollTop + $('#cb-' + d.cb).getBoundingClientRect().top - p.getBoundingClientRect().top - $('#clist .lsub').offsetHeight, behavior: REDUCED ? 'auto' : 'smooth' }); return; }
  if (d.unfav) { delete FAV[d.unfav]; try { localStorage.setItem(FAV_KEY, JSON.stringify(FAV)); } catch (er) {} openPage(pageKey, false); renderDue(); return; }
  if (d.pg) {
    const x = itemOf(pageKey), o = x && head(x);
    if (d.pg === 'back') closePage();
    else if (d.pg === 'done') closePage(false, () => { setTab('home'); $('#home').scrollTo({ top: 0 }); });
    else if (d.pg === 'fav' && x) { const k = hcKey(x); toggleFav(k, nameOfItem(x)); b.setAttribute('aria-pressed', String(isFav(k))); b.classList.toggle('pop', isFav(k)); }
    else if (d.pg === 'map' && o) {
      const p = spotOf(o);
      closePage(false, () => {
        if (!onMap(o)) S.every = true; // the map shows 精選 unless something else is asked for
        setTab('map');
        if (o.x.length) navigate(AWAY);
        else if (p) { const a = p.d || o.d[0]; if (a) navigate({ type: 'district', name: a }); needMap().then(() => setTimeout(() => { if (TAB === 'map') selectPlace(p.i); }, 400)); }
        else if (o.d.length) navigate({ type: 'district', name: o.d[0] });
      });
    }
    return;
  }
  if (d.near) {
    const go = () => { H.near = !H.near; const y = $('#sc-' + d.near).getBoundingClientRect().top; renderSecs(); $('#home').scrollTop += $('#sc-' + d.near).getBoundingClientRect().top - y; }; // the section being read stays where it is
    if (H.near) go(); else wantNear(go);
    return;
  }
  if (d.word) { $('#hq').value = d.word; $('#hqx').hidden = false; H.q = d.word; FEEDN = 20; renderFeed(); return; }
  if (d.hdd) { dropOpen = b.getAttribute('aria-expanded') === 'true' ? '' : d.hdd; $('#hbar').innerHTML = barHTML(); return; }
  dropOpen = '';
  if (d.hset) {
    const [k, v] = d.hset.split(':');
    if (k === 'cat' && $('#hfeed .nohit')) { H.q = ''; $('#hq').value = ''; $('#hqx').hidden = true; } // from 「沒有…」 to a category: the word goes
    if (k === 'sort' && v === 'near') { wantNear(() => { H.sort = 'near'; renderFeed(); $('#home').scrollTop = 0; }); $('#hbar').innerHTML = barHTML(); return; }
    H[k] = v;
  } else if (d.hclear) { Object.assign(H, { q: '', area: 'all', cat: 'all', sort: 'rec' }); $('#hq').value = ''; $('#hqx').hidden = true; S.src = 'all'; S.orgs.clear(); S.pay = 'all'; }
  else if (d.hmore !== undefined) { FEEDN += 20; renderFeed(); return; }
  FEEDN = 20; renderFeed(); $('#home').scrollTop = 0;
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && !$('#page').hidden && wel.hidden && dlg.hidden) { e.preventDefault(); closePage(); } });

boot();
})();
