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

/* ---------- state ---------- */
const CATS = [['美食', 'utensils'], ['購物', 'shopping-bag'], ['娛樂', 'ticket'], ['出行', 'bus-front']];
// One colour per category, used for its chip, its map dots, its price tags and its list headings.
const KEY = { 美食: 'f', 購物: 's', 娛樂: 'e', 出行: 't' };
const kOf = o => KEY[o.cat] || 'o';
const KCOL = { f: ['#E5483F', '#B42318'], s: ['#8B5CF6', '#6D28D9'], e: ['#0E9F8E', '#0B6E63'], t: ['#D97706', '#8F4A06'], o: ['#8E8E93', '#545458'] };
const S = { sel: null, place: null, near: null, q: '', cat: 'all', src: 'all', orgs: new Set(), pay: 'all', me: null, byMe: false };
// near: the map dots the visitor asked to list (列出這一帶), with the centre they were around; me: where 我附近 found them
let DATA, GEO, ALL = [], DIST = {}, AREA = {}, AREA_OF = {}, BY_SLUG = {}, PL = [], BY_ID = {};
let map = null, lite = false, detent = 'half';
const GROUPS = {};

const SC = { 门: '門', 银: '銀', 联: '聯', 优: '優', 场: '場', 广: '廣', 东: '東', 汤: '湯', 饭: '飯', 鸡: '雞', 鱼: '魚', 馆: '館', 湾: '灣', 区: '區', 乐: '樂', 华: '華', 发: '發', 万: '萬', 宝: '寶', 丽: '麗', 线: '線', 网: '網', 车: '車', 码: '碼', 国: '國', 际: '際', 戏: '戲', 剧: '劇', 点: '點', 烧: '燒', 药: '藥', 电: '電', 买: '買', 费: '費', 时: '時', 间: '間', 酱: '醬', 汇: '滙', 滙: '滙', 匯: '滙', 环: '環', 桥: '橋', 岛: '島', 游: '遊', 厅: '廳', 汉: '漢', 记: '記', 粤: '粵', 厨: '廚', 面: '麵', 葡: '葡', 澳: '澳', 凼: '氹' };
const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[一-鿿]/g, c => SC[c] || c);
const terms = () => S.q.trim().split(/\s+/).map(norm).filter(Boolean);
const matchQ = o => { const t = terms(); return !t.length || t.every(x => o.hay.includes(x)); };
// 澳門以外 is a list of its own: its offers never mix into Macau's areas, and Macau's never into it.
const AWAY = { type: 'away', name: '澳門以外' }, AWAY_G = [['留學·繳費', 'graduation-cap'], ['外地取錢', 'banknote'], ['境外消費', 'plane'], ['其他', 'credit-card']];
const isAway = sel => !!(sel && sel.type === 'away');
const isList = sel => !!(sel && sel.type === 'list');
const isColl = sel => isAway(sel) || isList(sel);
const MS = () => (isColl(S.sel) ? null : S.sel); // the selection as the map sees it
// The payment the visitor said they use, kept only in this browser: offers they cannot use sort last and fade.
const PREF_KEY = 'macau-offers-pay';
let PREF = ''; try { PREF = localStorage.getItem(PREF_KEY) || ''; } catch (e) { /* private mode */ }
const usable = o => PREF !== 'other' || o.el !== 'boc';
let BATCH = ''; // the end date most offers share: rows leave it out and one line says it instead
const LISTS = {
  hot: { name: 'HOT 大著數', en: 'Hot', test: o => !!o.hot, note: '' },
  best: { name: '折扣最多', en: 'Biggest savings', test: o => o.p != null, note: '按可換算的最大折扣排列，只供參考：滿減和送券按門檻計算，「低至」按最低折扣計算。' },
  free: { name: '不限中銀卡', en: 'No Bank of China card needed', test: o => o.el !== 'boc', note: '用任何銀聯卡，或中銀以外指定銀行的銀聯卡即可參加。' },
  soon: { name: '快將結束', en: 'Ending soon', test: o => o.left <= SOON && o.e !== BATCH, note: '' },
};
const inSel = (o, sel = S.sel) => isAway(sel) ? o.x.length > 0 : isList(sel) ? !o.x.length && LISTS[sel.name].test(o) : !o.x.length && (!sel || (sel.type === 'area' ? o.ar.includes(sel.name) : o.d.includes(sel.name)));
const where = o => o.x.length === 3 ? '澳門以外' : o.x.map(z => z === '內地' ? '中國內地' : z).join('、');
const inPlace = o => S.place !== null ? o.pl.includes(S.place) : S.near ? o.pl.some(i => S.near.ids.has(i)) : true;
const narrowed = () => S.place !== null || !!S.near;
function passF(o, f = S) {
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
let CARDS = { cards: [] }; // data/cards.json
const photoKey = x => { const o = x.members ? x.members[0] : x; return x.members ? (PHOTOS[o.v] && o.v) : [o.sj, o.v && o.sj === o.v ? o.v : ''].find(k => k && PHOTOS[k]); };
const PHOTOS_ON = false; // photos and colour bands are off for now
const photoHTML = (x, cls) => {
  const k = PHOTOS_ON && photoKey(x); if (!k) return '';
  const img = `<img src="${esc(PHOTOS[k].src)}" alt="" loading="lazy" decoding="async">`;
  return cls === 'vph' || cls === 'oph' ? img.replace('<img', `<img class="${cls}"`) : `<span class="hph">${img}<em>${esc(k.replace(/^澳門(?=..)/, '').replace(/酒店$/, ''))}</em></span>`;
};
async function getJSON(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
async function boot() {
  setDetent('half', false);
  try { [DATA, GEO] = await Promise.all([getJSON('data/offers.json'), getJSON('data/geo.json')]); [PHOTOS, CARDS] = await Promise.all([getJSON('data/photos.json').catch(() => ({})), getJSON('data/cards.json').catch(() => ({ cards: [] }))]); }
  catch (e) { console.warn(e); renderFatal(); return; }
  for (const f of GEO.districts.features) { DIST[f.properties.name] = f.properties; BY_SLUG[slug(f.properties.en)] = { type: 'district', name: f.properties.name }; }
  for (const a of GEO.areas) { AREA[a.name] = a; a.districts.forEach(d => AREA_OF[d] = a.name); if (a.districts.length > 1) BY_SLUG[slug(a.en)] = { type: 'area', name: a.name }; }
  ALL = DATA.offers.filter(o => (!o.s || o.s <= TODAY) && TODAY <= o.e).map(o => ({
    ...o, x: o.x || [], g: o.g || '', left: dayN(o.e) - dayN(TODAY), qr: /二維碼|乘車碼/.test(o.pay), card: /卡/.test(o.pay),
    ar: [...new Set(o.d.map(d => AREA_OF[d]))], pl: [...new Set((o.pk || []).filter(i => i >= 0))],
    hay: norm([o.n, o.v, o.b, o.orgFull, o.pay, o.cat, ...o.addr, ...o.d, ...o.d.map(d => DIST[d].en), ...o.resorts,
      o.all ? '全澳' : '', o.web ? '網上 線上 綫上' : '', o.k === 'up' ? '銀聯活動' : '銀行優惠',
      ...(o.x || []), o.x && o.x.length ? `澳門以外 境外 外地 ${o.g} ${o.x.includes('內地') ? '中國內地 大陸 國內' : ''}` : ''].join(' ')),
  }));
  PL = (DATA.places || []).map(([x, y, p, name, lab], i) => ({ i, ll: [x, y], p, name, lab: lab || name }));
  ALL.forEach(o => BY_ID[o.id] = o);
  BY_SLUG.away = AWAY;
  for (const k in LISTS) BY_SLUG[k] = { type: 'list', name: k };
  const ends = {}; ALL.forEach(o => { if (!o.x.length) ends[o.e] = (ends[o.e] || 0) + 1; });
  const top = Object.entries(ends).sort((a, b) => b[1] - a[1])[0];
  BATCH = top && top[1] >= 10 && top[1] >= 0.4 * ALL.length ? top[0] : '';
  S.sel = selFromHash();
  if (isColl(S.sel)) setDetent('full', false); // opened straight at #away or a list
  render();
  initMap();
  openShared();
  initTabs();
  maybeTour();
}

/* ---------- rendering ---------- */
function render() { if (S.cat === '全澳' && !wideOn()) S.cat = 'all'; renderHeader(); renderChips(); renderList(); renderStrip(); updateMarkers(); updatePlaces(); syncTop(); }

// A tapped map dot narrows the list to that place, wherever it is; otherwise the list follows the selected area.
// Searching from the start page looks everywhere, 澳門以外 included.
function scopeBase() { const all = !S.sel && S.q.trim(); return ALL.filter(o => (narrowed() ? inPlace(o) : all || inSel(o)) && passF(o) && matchQ(o)); }

// 全澳通用 sits on its own in the top bar, apart from the categories; tap again to go back to the area's own offers
function wideBtn() {
  const n = wideOn() ? wideList().length : 0, on = S.cat === '全澳';
  return n ? `<button class="widep" type="button" data-cat="${on ? 'all' : '全澳'}" aria-pressed="${on}">${ic('globe', 15, 2.2)}全澳通用<small>${n}</small></button>` : '';
}
function renderHeader() {
  const home = !S.sel;
  $('#b-home').hidden = !home; $('#b-sel').hidden = home;
  if (!home) {
    const L0 = isList(S.sel) && LISTS[S.sel.name];
    const n = L0 ? L0.name : S.sel.name, en = L0 ? L0.en : isAway(S.sel) ? 'Outside Macau' : S.sel.type === 'area' ? AREA[n].en : DIST[n].en;
    const list = ALL.filter(o => inSel(o) && passF(o)), free = list.filter(o => o.el !== 'boc').length;
    $('#b-sel').innerHTML = `<button class="bk" type="button" data-act="close" aria-label="返回全澳">${ic('chevron-left', 22, 2.6)}</button><div class="bt"><b>${esc(n)}</b></div>${wideBtn()}`;
  }
  renderSum();
  if (detent === 'peek') setDetent('peek', false);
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
  if (S.near) h += `<button class="chip" type="button" aria-pressed="true" data-act="near-clear" aria-label="取消只看這一帶">${ic('map-pin', 15, 2.2)}這一帶${ic('x', 14, 2.6)}</button>`;
  if (S.place !== null) { const n = PL[S.place].name || '此地點'; h += `<button class="chip" type="button" aria-pressed="true" data-act="place-clear" aria-label="取消只看${esc(n)}">${ic(PL[S.place].p === 'v' ? 'hotel' : 'map-pin', 15, 2.2)}${esc(n)}${ic('x', 14, 2.6)}</button>`; }
  h += `<button class="chip" type="button" data-cat="all" aria-pressed="${S.cat === 'all'}">全部 <small>${base.length}</small></button>`;
  for (const [c, i] of CATS) {
    const n = cnt(c);
    if (!n && S.cat !== c) continue;
    h += `<button class="chip ico kc k${KEY[c]}" type="button" data-cat="${c}" aria-pressed="${S.cat === c}">${ic(i, 15, 2.2)}${c} <small>${n}</small></button>`;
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
const payNote = o => o.el !== 'boc' || !usable(o); // 中銀二維碼 is the rule: only exceptions are worth a word
const dateNote = o => o.left <= SOON || o.e !== BATCH || (o.s && o.s > TODAY);
const band = o => !PHOTOS_ON ? '' : `<span class="hph ph0" aria-hidden="true">${ic(glyphOf(o), 34, 1.8)}</span>`;
const hotB = o => o.hot ? '<i class="hot">HOT</i>' : '';
const iconHTML = (o, s = 34) => `<span class="kic k${kOf(o)}" aria-hidden="true">${ic(glyphOf(o), Math.round(s * 0.5), 2.2)}</span>`;
function tagHTML(o) {
  const t = o.t || '優惠';
  if (t === '優惠') return '';
  const m = t.match(/^低至(.+)$/), n = t.length;
  return `<span class="cap${WEAK.test(t) ? ' w' : ' k' + kOf(o)}${n >= 8 ? ' s' : n >= 6 ? ' m' : ''}" aria-label="${esc(t)}">${m ? `<small>低至</small>${esc(m[1])}` : esc(t)}</span>`;
}
const whenHTML = o => o.left <= SOON && (o.e !== BATCH || o.x.length) ? `<span class="soon">${ic('clock', 12, 2.6)}${soonText(o.left)}</span>`
  : '';
const payBit = o => o.el !== 'boc' || !usable(o) ? `<span class="dot">·</span><span class="pay ${o.el}${usable(o) ? '' : ' no'}">${esc(o.pt)}</span>` : '';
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
  const addr = o.x.length ? (o.addr.join('；') || where(o)) : o.all ? '全澳參與商戶' : o.web ? '網上' : o.addr.length ? branch(o) + (o.addr.length > 1 ? ` 等 ${o.addr.length} 處` : '') : (o.d.map(d => DIST[d].short).join('、') || '見官方頁');
  const sub = says(o); // what you actually get, right in the row
  return `<details class="offer${usable(o) ? '' : ' nu'}" data-id="${esc(o.id)}"><summary class="row">${iconHTML(o)}<span class="rt">${eb ? `<span class="eb">${esc(eb)}</span>` : ''}<span class="tt">${hotB(o)}${esc(o.n)}</span>${sub ? `<span class="sb">${esc(o.b)}</span>` : ''}
<span class="mt">${metaHTML(o, placeOf(o))}</span></span>${sub && WEAK.test(o.t || '優惠') ? '' : tagHTML(o)}</summary>
<div class="ob">${photoHTML(o, 'oph')}
<dl>${!sub && o.b ? `<dt>優惠</dt><dd>${esc(o.b)}</dd>` : ''}<dt>地點</dt><dd>${esc(addr)}</dd><dt>活動期</dt><dd>${esc(periodText(o))}</dd><dt>付款</dt><dd${usable(o) ? '' : ' class="no"'}>${esc(payFact(o))}</dd><dt>發起</dt><dd>${esc(runBy(o))}</dd></dl>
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
async function shareOffer(id) {
  const o = BY_ID[id]; if (!o) return;
  const url = `${location.origin}${location.pathname}?o=${encodeURIComponent(id)}`;
  const text = o.n + (o.t && !WEAK.test(o.t) ? `｜${o.t}` : '');
  if (navigator.share) { try { await navigator.share({ title: '澳門著數地圖', text, url }); } catch (e) { /* closed by the visitor */ } return; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('share', '已複製連結，可以貼給朋友'); }
  catch (e) { toast('share', url); }
}
// a shared link (?o=id) opens that offer in its place
function openShared() {
  const id = Q.get('o'), o = id && BY_ID[id]; if (!o) return;
  try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) {}
  if (o.x.length) navigate(AWAY); else if (o.d.length) navigate({ type: 'district', name: o.d[0] }); else { qi.value = o.n; S.q = o.n; $('#qx').hidden = false; render(); }
  if (S.cat !== 'all') { S.cat = 'all'; render(); }
  setDetent('half');
  setTimeout(() => {
    let d = list.querySelector(`details.offer[data-id="${CSS.escape(id)}"]`);
    if (!d) { const g = o.vg != null && list.querySelector(`details.vg[data-vg="${o.vg}"]`) || [...list.querySelectorAll('details.grp:not([open])')].find(g => (GROUPS[g.dataset.g] || []).some(x => x === o || (x.members || []).includes(o)));
      if (g) { g.open = true; fillGroup(g, true); d = list.querySelector(`details.offer[data-id="${CSS.escape(id)}"]`); } }
    if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ block: 'start', behavior: 'auto' }), 300); }
  }, 350);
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
// usable first, then the biggest comparable saving, then the soonest to end
const byValue = (a, b) => usable(b) - usable(a) || (b.hot || 0) - (a.hot || 0) || (b.p ?? -1) - (a.p ?? -1) || byEnd(a, b); // HOT first: ticked ones (2), then 6折 and better (1)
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
    const best = [...l].sort(byValue)[0], hint = best.p == null ? '' : /折$/.test(best.t) ? `低至${best.t.replace('低至', '')}` : best.t;
    return `<button class="row sug" type="button" data-sel="area:${esc(a.name)}"><span class="tile">${ic('map-pin', 18, 2)}</span><span class="rt"><span class="tt">${esc(a.name)}</span><span class="mt"><span>${l.length} 項優惠${hint ? ` · ${esc(hint)}` : ''}</span></span></span>${ic('chevron-right', 16, 2.6, 'dis0')}</button>`;
  }).join('');
  return rows ? `<section class="sx"><div class="sxh"><h3>按地區看</h3></div><div class="card">${rows}</div></section>` : '';
}
// Swipeable cards: a row per category on the start page, and the strip that floats over the map for a tapped dot.
const HROWS = {};
const hcKey = x => x.members ? 'v:' + x.members[0].vg : 'o:' + x.id;
function hcHTML(x) {
  const o = x.members ? x.members[0] : x;
  const name = x.members ? `${o.v} · ${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶'}` : o.n;
  const pl = x.members ? (o.resorts[0] || o.d.map(d => DIST[d].short)[0] || o.v) : placeOf(o);
  const ph = photoHTML(x, 'hph') || band(o);
  return `<button class="hc k${kOf(o)}${usable(o) ? '' : ' nu'}${ph ? ' wp' : ''}" type="button" data-hc="${esc(hcKey(x))}" aria-expanded="false">${ph}<span class="hct">${iconHTML(o, 30)}${tagHTML(o)}</span><b>${esc(name)}</b>${o.el !== 'boc' || !usable(o) ? `<em class="pay ${o.el}${usable(o) ? '' : ' no'}">${esc(o.pt)}</em>` : ''}</button>`;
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
const periodText = o => `${o.s ? fmt(o.s) + ' – ' : '至 '}${fmt(o.e)}${o.s && o.s > TODAY ? '（未開始）' : o.left <= SOON ? `（${soonText(o.left)}）` : ''}`;
const runBy = o => `${o.orgFull || o.org}・${o.k === 'up' ? '銀聯活動' : '銀行優惠'}`;
const payFact = o => `${o.pay}${usable(o) ? '' : '（你可能用不了）'}`;
function stripHTML(x) {
  const o = x.members ? x.members[0] : x;
  const name = x.members ? `${o.v} · ${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶'}` : o.n;
  const ph = photoHTML(x, 'hph') || band(o);
  const shared = x.members ? sharedAddr(x.members.flatMap(m => m.addr)) : '';
  const shops = x.members ? shopsText(x.members, shared) : '';
  const addr = o.all ? '全澳參與商戶' : o.web ? '網上' : x.members ? (shared || stripAddr(branch(o)) + ' 等')
    : o.addr.length ? stripAddr(branch(o)) + (o.addr.length > 1 ? ` 等 ${o.addr.length} 處` : '') : (o.d.map(d => DIST[d].short).join('、') || '見官方頁');
  const facts = [o.b && ['優惠', o.b], shops && ['商戶', shops], addr && ['地點', addr], ['活動期', periodText(o)], ['付款', payFact(o)], ['發起', runBy(o)]].filter(Boolean);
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
  const hot = items.filter(LISTS.hot.test).sort(byValue);
  return (hot.length ? hrow('hot', LISTS.hot.name, hot, seeAll('data-sel="list:hot"', hot.length)) : '') + awayCard();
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
  return `<p class="note">${BATCH ? `多數優惠至 ${fmt(BATCH)}，用中銀銀聯二維碼付款；不同的會註明 · ` : ''}以官方條款為準 · <button type="button" data-act="about">關於本網站</button> · <button type="button" data-act="tour">使用教學</button></p>`;
}

function renderList() {
  const L = $('#list');
  for (const k in GROUPS) delete GROUPS[k];
  for (const k in HROWS) delete HROWS[k];
  VGN = 0;
  if (!ALL.length) { L.innerHTML = emptyHTML('calendar-x', '這一批優惠已全部結束', `資料更新於 ${fmt(DATA.updated)}，請等下次每週更新。`) + footHTML(); return; }
  if (S.cat === '全澳' && !wideOn()) S.cat = 'all';
  if (S.cat === '全澳') { // the chip's list: offers usable anywhere in Macau, so here too
    const w = wideList();
    L.innerHTML = (w.length ? `<p class="wideh">${ic('globe', 16, 2.2)}<span>不限地點：全澳分店或網上都可用，在這一區也可以用</span></p><div class="card">` + group('wide', 'globe', '', arrange(w), true) + `</div>` : emptyHTML('search-x', '沒有符合條件的優惠', '試試放寬篩選。', '')) + footHTML();
    L.querySelectorAll('.grp[open]').forEach(d => fillGroup(d));
    const g = L.querySelector('.grp[data-g=wide]'); if (g) g.querySelector('summary').hidden = true;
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
        `<button class="sec" type="button" data-act="${filtersOn() || S.cat !== 'all' ? 'clear-f' : 'clear-q'}">${filtersOn() || S.cat !== 'all' ? '清除篩選' : '清除搜尋'}</button>`) + footHTML();
      return;
    }
    if (items.length) {
      const q0 = t[0];
      items.sort((a, b) => (norm(b.n + b.v).includes(q0) - norm(a.n + a.v).includes(q0)) || byValue(a, b));
      h += `<div class="card"${sug.length ? ' style="margin-top:16px"' : ''}>` + group('q', 'search', '搜尋結果', arrange(items), true) + `</div>`;
    }
    L.innerHTML = h + footHTML();
    L.querySelectorAll('.grp[open]').forEach(d => fillGroup(d));
    const g = L.querySelector('.grp[data-g=q]'); if (g) g.querySelector('summary').hidden = true;
    return;
  }

  if (!items.length) {
    const why = filtersOn() || S.cat !== 'all' || S.place !== null;
    L.innerHTML = emptyHTML('search-x', why ? '沒有符合條件的優惠' : isList(S.sel) ? `暫時沒有「${LISTS[S.sel.name].name}」的優惠` : '這裡暫時沒有優惠', why ? '試試放寬篩選，或看看全澳的優惠。' : isAway(S.sel) || isList(S.sel) ? '下次每週更新時會再查看官方頁面。' : '可以看看附近片區，或全澳通用的優惠。',
      `<button class="sec" type="button" data-act="${why ? 'clear-f' : 'close'}">${why ? '清除篩選' : '看全澳'}</button>`) + (!S.sel ? awayCard() : '') + footHTML();
    L.querySelectorAll('.grp[open]').forEach(d => fillGroup(d));
    return;
  }
  if (isAway(S.sel)) {
    h += `<div class="card">`;
    for (const [g, icon] of AWAY_G) { const l = items.filter(o => (o.g || '其他') === g).sort(byValue); if (l.length) h += group('x' + AWAY_G.findIndex(a => a[0] === g), icon, g, l, true); }
    L.innerHTML = h + `</div>` + footHTML();
    L.querySelectorAll('.grp[open]').forEach(d => fillGroup(d));
    return;
  }
  if (!S.sel && !narrowed() && S.cat === 'all') h += startHTML(items);
  else if (isList(S.sel)) {
    const L0 = LISTS[S.sel.name];
    items.sort(S.sel.name === 'soon' ? (a, b) => usable(b) - usable(a) || byEnd(a, b) : byValue);
    h += `<div class="card">` + group('main', 'list', '', arrange(items), true) + `</div>`;
  } else {
    // a place or district: what ends soon first, then everything by how much it saves (no split by who runs the offer)
    // near the visitor or the spot they listed, the closest come first; otherwise the biggest saving
    const ref = S.near ? S.near.c : S.byMe && S.me ? S.me : null, order = ref ? (a, b) => usable(b) - usable(a) || far(a, ref) - far(b, ref) || byValue(a, b) : byValue;
    h += viewSeg();
    if (VIEW === 'tree') { L.innerHTML = h + treeHTML(items) + footHTML(); return; }
    const soon = items.filter(LISTS.soon.test).sort(byEnd), rest = items.filter(o => !LISTS.soon.test(o)).sort(order);
    if (soon.length) h += `<div class="card">` + group('soon', 'clock', '快將結束', arrange(soon), true, true) + `</div>`;
    const small = o => o.p != null && o.p < 10 && !o.hot, big = rest.filter(o => !small(o)), tiny = rest.filter(small);
    if (big.length) h += bySections(big);
    if (tiny.length) h += `<div class="card">` + group('small', 'list', '小優惠 · 省不到一成', arrange(tiny), false) + `</div>`;
  }
  L.innerHTML = h + footHTML();
  L.querySelectorAll('.grp[open]').forEach(d => fillGroup(d));
  L.querySelectorAll('.grp[data-g^=m]>summary').forEach(x => x.hidden = true);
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
  const g = [...by(l, o => norm(o.b) + '|' + (o.t || '')).values()].sort((a, b) => (b[0].hot || 0) - (a[0].hot || 0) || (b[0].p ?? -1) - (a[0].p ?? -1) || b.length - a.length);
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
  $('#list').innerHTML = emptyHTML('wifi-off', '未能載入優惠', '請檢查網絡連線，然後再試一次。', `<button class="pri" type="button" data-act="reload">重新載入</button>`);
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
  const b = e.target.closest('[data-act],[data-cat],[data-sel],[data-pref],[data-place],[data-hc]');
  if (!b) return;
  const a = b.dataset.act;
  if (b.dataset.pref) { setPref(b.dataset.pref); return; }
  if (b.dataset.hc) { if (!b.closest('#strip')) toggleCard(b); else if (arm('hc' + b.dataset.hc, e.clientX, e.clientY, '再按一下看詳情', b)) openFromStrip(b.dataset.hc); return; }
  if (b.dataset.cat) { S.cat = b.dataset.cat; render(); list.scrollTop = 0; return; }
  if (b.dataset.sel) { const [type, name] = b.dataset.sel.split(':'); clearQ(); navigate({ type, name }); return; }
  if (a === 'more') fillGroup(b.closest('details'), true);
  else if (a === 'close') closeSel();
  else if (a === 'filters') openFilters();
  else if (a === 'view') setView(b.dataset.v);
  else if (a === 'about') openAbout();
  else if (a === 'tour') startTour();
  else if (a === 'share') shareOffer(b.dataset.id);
  else if (a === 'place-clear') selectPlace(null);
  else if (a === 'near-clear') { S.near = null; render(); list.scrollTop = 0; }
  else if (a === 'near') listNear();
  else if (b.dataset.place) { const d = b.closest('details.offer'); if (d) d.open = false; selectPlace(+b.dataset.place); }
  else if (a === 'clear-q') { clearQ(); render(); }
  else if (a === 'clear-f') { S.src = 'all'; S.orgs.clear(); S.pay = 'all'; S.cat = 'all'; S.place = null; render(); }
  else if (a === 'reload') location.reload();
  else if (a === 'pref-reset') setPref('');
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
function openFromStrip(key) {
  if (detent !== 'full') setDetent('half');
  const d = key.startsWith('v:') ? list.querySelector(`details.vg[data-vg="${key.slice(2)}"]`) : list.querySelector(`details.offer[data-id="${CSS.escape(key.slice(2))}"]`);
  if (!d) return;
  d.open = true;
  setTimeout(() => d.scrollIntoView({ block: 'start', behavior: REDUCED ? 'auto' : 'smooth' }), REDUCED ? 0 : 460);
}
function renderStrip() {
  const st = $('#strip'), on = S.place !== null && detent === 'peek' && !S.q.trim();
  if (!on) {
    if (document.body.dataset.strip) { delete document.body.dataset.strip; document.documentElement.style.setProperty('--sh', heights()[detent] + 'px'); }
    st.hidden = true; st.innerHTML = ''; return;
  }
  document.body.dataset.strip = '1'; document.documentElement.style.setProperty('--sh', safe().b + 'px');
  const key = S.place + '|' + S.cat + '|' + PREF;
  if (st.dataset.k !== key || !st.innerHTML) {
    st.innerHTML = arrange(scopeBase().filter(passCat).sort(byValue)).map(stripHTML).join('');
    st.dataset.k = key; st.scrollLeft = 0;
  }
  st.hidden = !st.children.length;
}
const stripOn = () => !$('#strip').hidden;

function setPref(v) {
  PREF = v; try { v ? localStorage.setItem(PREF_KEY, v) : localStorage.removeItem(PREF_KEY); } catch (e) {}
  const y = list.scrollTop; render(); list.scrollTop = y;
  drawFilters(); refreshTabs();
}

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
const sheetTopY = () => stripOn() ? innerHeight - safe().b - $('#strip').offsetHeight - 24 : innerHeight - heights()[detent];
function syncTop() { document.documentElement.style.setProperty('--tb', topInset() + 'px'); }
function heights() {
  const H = innerHeight, s = safe();
  const peek = Math.round(drag.offsetHeight + 4 + s.b), top = topInset();
  return { peek, half: clamp(Math.round(H * 0.5), Math.min(300, H - top - 150), H - top - 150), full: H - top + 2 };
}
function setDetent(d, anim = true) {
  detent = d;
  const h = heights()[d];
  sheet.classList.toggle('anim', anim && !REDUCED);
  sheet.style.height = h + 'px';
  document.documentElement.style.setProperty('--sh', h + 'px');
  sheet.dataset.detent = d; document.body.dataset.detent = d;
  if (map && fitted && d !== 'full' && prevD !== d && prevD !== 'full') { clearTimeout(refitT); refitT = setTimeout(() => { if (fitted) fly(); }, anim ? 320 : 0); }
  prevD = d;
  renderStrip();
  if (typeof areaBtn === 'function' && map) areaBtn();
}
let prevD = 'half', refitT = 0;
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
  const order = ['peek', 'half', 'full'];
  let best = order.reduce((a, b) => Math.abs(H[b] - proj) < Math.abs(H[a] - proj) ? b : a);
  setDetent(best);
}
addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
drag.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); } }, true);
$('#grab').addEventListener('click', () => setDetent(detent === 'full' ? 'half' : detent === 'half' ? 'full' : 'half'));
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
  else if (detent === 'full' || (detent === 'peek' && sel)) setDetent('half');
  render(); list.scrollTop = 0;
  fly(opt.center);
}

/* ---------- map ---------- */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const C = {
  land: '#F4F2EC', urban: '#EFECE5', green: '#CDE7B8', wood: '#C3E1AC', sand: '#F3EBD3',
  water: '#AFD6F3', waterLine: '#9CCBEC', building: '#E7E3DB', buildingLine: '#DBD6CC',
  road: '#FFFFFF', roadCase: '#DCD7CE', major: '#FCE7AE', majorCase: '#E9CC86',
  rail: '#C9C5BD', airport: '#E9E6EE', runway: '#DEDAE5', text: '#5C5C61', halo: '#FFFFFF', tint: '#FF9F0A', tintT: '#A65800'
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
  const s = safe(), sh = Math.min(sheet.offsetHeight, innerHeight * 0.62);
  return { top: topInset(), bottom: sh + 56, left: 28, right: 28 };
}
function liteStyle() {
  return { version: 8, sources: { land: { type: 'geojson', data: GEO.land } }, layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': C.water } },
    { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': C.land } },
    { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': C.waterLine, 'line-width': 1 } }] };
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
      minZoom: 9.5, maxZoom: lite ? 15.5 : 18, attributionControl: false,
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
  map.on('dblclick', e => { const d = map.getLayer('pl-dot') && nearestDot(e.point); if (d !== null && d !== undefined && d !== false) { e.preventDefault(); if (S.place !== d) { disarm(); selectPlace(d); } } });
  map.on('click', e => {
    const dot = map.getLayer('pl-dot') && nearestDot(e.point);
    if (dot !== null && dot !== undefined && dot !== false) {
      if (dot === S.place) { disarm(); selectPlace(null); return; }
      const r = map.getContainer().getBoundingClientRect(), q = map.project(PL[dot].ll);
      if (arm('dot' + dot, r.left + q.x, r.top + q.y - 8, `再按一下看「${PL[dot].name || '這裡'}」`)) selectPlace(dot);
      return;
    }
    disarm();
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
  map.on('movestart', e => { if (e.originalEvent) { userMoved = true; fitted = false; } });
  map.on('moveend', () => areaBtn());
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
  const top = topInset(), bottom = Math.max(innerHeight - Math.min(heights().half, innerHeight * 0.62) - 56, top + 120);
  const cv = map.getCanvas();
  lockV = { top, bottom, W: cv.clientWidth || innerWidth, H: cv.clientHeight || innerHeight };
  const c = map.cameraForBounds(GEO.macau, { padding: { top, bottom: innerHeight - bottom, left: 28, right: 28 } });
  if (c) { lockCam = c; lockMinZ = Math.max(9.5, c.zoom - 0.02); map.setMinZoom(Math.max(9, lockMinZ - 0.8)); } // the whole of Macau, with some give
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
  map.addLayer({ id: 'd-sel-fill', type: 'fill', source: 'dist', filter: ['==', ['get', 'name'], ''], paint: { 'fill-color': C.tint, 'fill-opacity': 0.06 } }, before);
  map.addLayer({ id: 'd-border', type: 'line', source: 'borders', minzoom: 11.6,
    paint: { 'line-color': '#8E8E93', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.6, 0, 12.4, 0.55], 'line-width': 1.1, 'line-dasharray': [2, 2] } }, before);
  map.addLayer({ id: 'd-sel', type: 'line', source: 'dist', filter: ['==', ['get', 'name'], ''], paint: { 'line-color': C.tint, 'line-width': 2.5 } }, before);
}
function syncSelLayer() {
  if (!map || !map.getLayer('d-sel')) return;
  const f = MS() && MS().type === 'district' ? ['==', ['get', 'name'], MS().name] : ['==', ['get', 'name'], ''];
  map.setFilter('d-sel', f); map.setFilter('d-sel-fill', f);
}
function fly(center) {
  if (!map) return;
  fitted = !center; userMoved = false; $('#here').hidden = true;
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
  return [z < ZD && !MS(), z >= DOTZ || !!(MS() && MS().type === 'district')].join();
}
function updateMarkers() {
  if (!map || !MK.area.length) return;
  const base = ALL.filter(o => passF(o) && passCat(o));
  shownMode = markerMode();
  const [far, dots] = shownMode.split(',').map(v => v === 'true');
  $('#legend').hidden = true; // the names on the map say what each dot is
  const show = shown = [];
  for (const m of MK.area) {
    const n = base.filter(o => o.ar.includes(m.name)).length;
    const on = far && (n > 0 || (MS() && MS().name === m.name));
    vis(m, on, n, MS() && MS().type === 'area' && MS().name === m.name); if (on) show.push(m);
  }
  for (const m of MK.dist) {
    const n = base.filter(o => o.d.includes(m.full)).length;
    const sel = !!(MS() && MS().name === m.full);
    const on = !far && !(dots && sel) && (n > 0 || sel); // the selected district's own badge would sit on its dots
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
  const ui = ['#top', '#attr', '#legend', '#strip'].map(s => $(s).getBoundingClientRect()).filter(r => r.width);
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
  const big = ['>', ['get', 'n'], 1], approx = ['==', ['get', 'p'], 's'], on = ['==', ['get', 'h'], 1], tapped = ['==', ['get', 's'], 1];
  // Zoomed out, only the selected area's dots show; zoomed in, all do, and those outside the selected area are paler.
  // An opened offer's dots and a tapped dot always show.
  const fade = ['interpolate', ['linear'], ['zoom'], DOTZ - 0.3, ['case', on, 1, ['get', 'lo']], DOTZ + 0.2, ['case', on, 1, ['==', ['get', 'in'], 1], 1, 0.45]];
  map.addLayer({ id: 'pl-hl', type: 'circle', source: 'pl', filter: on, paint: {
    'circle-radius': ['case', big, 19, 15], 'circle-color': ['get', 'c'], 'circle-opacity': 0.3 } });
  map.addLayer({ id: 'pl-dot', type: 'circle', source: 'pl', paint: {
    'circle-radius': ['interpolate', ['linear'], ['zoom'], DOTZ, ['case', big, 8, on, 6, 4.5], 15, ['case', big, 10.5, 6.5]],
    'circle-color': ['case', tapped, '#1C1C1E', approx, '#FFFFFF', ['get', 'c']],
    'circle-stroke-color': ['case', tapped, '#FFFFFF', approx, ['get', 'c'], '#FFFFFF'],
    'circle-stroke-width': ['case', approx, 2.2, 1.8], 'circle-opacity': fade, 'circle-stroke-opacity': fade } });
  if (lite) { updatePlaces(); return; } // the outline map has no fonts: dots without numbers or names
  map.addLayer({ id: 'pl-n', type: 'symbol', source: 'pl', filter: big, layout: {
    'text-field': ['to-string', ['get', 'n']], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], DOTZ, 9.5, 15, 11.5],
    'text-allow-overlap': true, 'text-ignore-placement': true }, paint: {
    'text-color': ['case', approx, '#1C1C1E', '#FFFFFF'], 'text-opacity': fade } });
  // Merchant names are set apart from street names: in their category's colour, larger, with a wide white halo,
  // and the saving on the last line. Street names are toned down to grey so the two never read alike.
  for (const id of ['highway-name-path', 'highway-name-minor', 'highway-name-major']) if (map.getLayer(id)) map.setPaintProperty(id, 'text-color', '#9A9AA0');
  const label = ['case', ['!=', ['get', 'best'], ''], ['format', ['get', 'lab'], {}, '\n', {}, ['get', 'best'], { 'font-scale': 0.9 }], ['get', 'lab']];
  const name = (minzoom, filter, size) => ({ type: 'symbol', source: 'pl', minzoom, filter, layout: {
    'text-field': label, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 7,
    'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': ['case', big, 1.2, 0.85], 'text-justify': 'auto',
    'symbol-sort-key': ['-', 0, ['get', 'n']], 'text-padding': 3 }, paint: {
    'text-color': ['get', 'tc'], 'text-halo-color': '#FFFFFF', 'text-halo-width': 2.2, 'text-halo-blur': 0.3 } });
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
function updatePlaces() {
  if (!map || !map.getSource('pl')) return;
  const n = {}, inn = {}, hl = new Set(hlNow);
  const here = i => !MS() || (MS().type === 'area' ? AREA_OF[PL[i].d] === MS().name : PL[i].d === MS().name);
  const best = {}, kc = {};
  for (const o of ALL) if (passF(o) && passCat(o) && matchQ(o)) for (const i of o.pl) {
    n[i] = (n[i] || 0) + 1; if (inSel(o) && here(i)) inn[i] = 1;
    const k = kc[i] || (kc[i] = {}); k[kOf(o)] = (k[kOf(o)] || 0) + 1;
    if (!best[i] || byValue(o, best[i]) < 0) best[i] = o;
  }
  for (const i of [...hl, S.place]) if (i !== null && !n[i]) n[i] = 0;
  map.getSource('pl').setData({ type: 'FeatureCollection', features: Object.keys(n).map(k => {
    const p = PL[k], i = p.i, ks = kc[k] || { o: 1 }, kk = Object.keys(ks).sort((a, b) => ks[b] - ks[a] || (a === 'o') - (b === 'o'))[0];
    return { type: 'Feature', geometry: { type: 'Point', coordinates: p.ll }, properties: {
      i, n: n[k], p: p.p, name: p.name, lab: p.lab, c: KCOL[kk][0], tc: KCOL[kk][1], best: best[k] && !WEAK.test(best[k].t) ? (n[k] > 1 && best[k].p != null && !/^低至/.test(best[k].t) && /折$/.test(best[k].t) ? '低至' : '') + best[k].t : '', in: inn[k] ? 1 : 0, lo: MS() && MS().type === 'district' && inn[k] ? 1 : 0, h: hl.has(i) ? 1 : 0, s: i === S.place ? 1 : 0 } };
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
  else if (i === null && detent === 'peek') setDetent('half');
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
    .sort((a, b) => usable(b.x) - usable(a.x) || a.m - b.m || (b.x.p ?? -1) - (a.x.p ?? -1));
  const pick = [], names = new Set();
  for (const r of c) { const k = r.x.v || r.x.n; if (names.has(k)) continue; names.add(k); pick.push(r); if (pick.length === 3) break; }
  if (!pick.length) return '';
  return `<div class="near"><p>附近還有</p>${pick.map(({ x, m }) => {
    const i = x.pl.reduce((b, j) => metres(PL[j].ll, ref) < metres(PL[b].ll, ref) ? j : b, x.pl[0]);
    return `<button type="button" class="nr${usable(x) ? '' : ' nu'}" data-place="${i}">${iconHTML(x, 30)}<span class="rt"><span class="tt">${esc(x.v && x.vg != null ? x.v : x.n)}</span><span class="mt"><span>${distText(m)}</span>${payBit(x)}</span></span>${tagHTML(x)}</button>`;
  }).join('')}</div>`;
}
// 列出這一帶: after the visitor moves or zooms the map close in, offer to list just what is on screen
let userMoved = false, fitted = true;
function nearNow() {
  if (!map || !PL.length || map.getZoom() < DOTZ - 0.4) return null;
  const ids = new Set(PL.filter(p => inView(p.ll)).map(p => p.i));
  const n = ALL.filter(o => !o.x.length && passF(o) && passCat(o) && o.pl.some(i => ids.has(i))).length;
  if (!n) return null;
  const top = topInset(), bottom = sheetTopY();
  const mid = map.unproject([map.getCanvas().clientWidth / 2, (top + bottom) / 2]);
  return { ids, n, c: [mid.lng, mid.lat] };
}
function areaBtn() {
  const b = $('#here'), r = userMoved && detent !== 'full' && nearNow();
  if (!r || (S.near && [...r.ids].every(i => S.near.ids.has(i)) && r.ids.size === S.near.ids.size)) { b.hidden = true; return; }
  b.innerHTML = `${ic('search', 15, 2.4)}列出這一帶 ${r.n} 項`; b.hidden = false;
}
function listNear() {
  const r = nearNow(); $('#here').hidden = true;
  if (!r) return;
  S.near = r; S.place = null; S.byMe = false;
  if (detent === 'peek') setDetent('half');
  render(); list.scrollTop = 0;
}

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
  dlg.hidden = false;
  const f = dlg.querySelector('[data-close]'); if (f) f.focus();
}
function closeDlg() { dlg.hidden = true; dlg.innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
dlg.addEventListener('click', e => {
  if (e.target.closest('[data-t-replay]')) { closeDlg(); startTour(); return; }
  if (e.target === dlg || e.target.closest('[data-close]')) closeDlg();
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!dlg.hidden) closeDlg(); else if (S.sel && document.activeElement !== qi) closeSel();
});
const xBtn = `<button class="x" type="button" data-close aria-label="關閉"><span>${ic('x', 16, 2.6)}</span></button>`;

let draft = null; // kept for the old dialog wiring; the panel applies at once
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
  const orgs = [...new Set(ALL.map(o => o.org))].filter(g => S.orgs.has(g) || scope.some(o => o.org === g && passF(o, { ...S, orgs: new Set() })));
  const n = scope.filter(o => passF(o)).length;
  const seg = (k, opts, cur, attr = 'data-f') => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" ${attr}="${attr === 'data-f' ? k : v}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  fp.innerHTML = `<h3>你有中銀澳門的銀聯卡嗎</h3>${seg('pref', [['all', '都看看'], ['boc', '有'], ['other', '沒有']], PREF || 'all', 'data-pref')}
<h3>付款</h3>${seg('pay', [['all', '全部'], ['qr', '二維碼'], ['card', '實體卡']], S.pay)}
${orgs.length > 1 ? `<h3>銀行／機構</h3><div class="wrap">${orgs.map(g => `<button class="chip" type="button" data-f="orgs" data-v="${esc(g)}" aria-pressed="${S.orgs.has(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
<div class="foot">${filtersOn() || PREF ? '<button class="sec" type="button" data-f="reset">重設</button>' : ''}<button class="pri" type="button" data-f="done">${n ? `看 ${n} 項` : '沒有符合的優惠'}</button></div>`;
}
fp.addEventListener('click', e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  const f = b.dataset.f, v = b.dataset.v;
  if (f === 'done') { closeFilters(); return; }
  if (f === 'pay') S.pay = v;
  else if (f === 'orgs') S.orgs.has(v) ? S.orgs.delete(v) : S.orgs.add(v);
  else if (f === 'reset') { S.src = 'all'; S.orgs.clear(); S.pay = 'all'; setPref(''); }
  render(); list.scrollTop = 0; drawFilters(); refreshTabs();
});
dlg.addEventListener('click', e => {
  const b = e.target.closest('[data-f]'); if (!b || !draft) return;
  const f = b.dataset.f, v = b.dataset.v;
  if (f === 'src' || f === 'pay') draft[f] = v;
  else if (f === 'orgs') draft.orgs.has(v) ? draft.orgs.delete(v) : draft.orgs.add(v);
  else if (f === 'reset') draft = { src: 'all', orgs: new Set(), pay: 'all' };
  else if (f === 'apply') { Object.assign(S, draft); draft = null; closeDlg(); render(); list.scrollTop = 0; return; }
  drawFilters();
});

function openAbout() {
  const up = DATA ? fmt(DATA.updated) : '';
  openDlg(`<header><h2 id="dt">關於本網站</h2>${xBtn}</header>
<button class="retour" type="button" data-t-replay>${ic('info', 18, 2.2)}重看使用教學</button>
<p>澳門著數地圖由個人獨立整理，把公開網頁上、條款寫明可用銀聯付款的澳門優惠，按片區放在地圖上，方便查看。本網站不是任何銀行、卡組織或商戶的官方網站，與它們沒有關聯，也沒有收取任何費用。</p>
<h3>內容</h3>
<p>每項優惠的簡介是自行改寫的要點，名額、時段和細則一律以官方條款為準；優惠可能提前結束。已結束的優惠會按你手機的日期自動隱藏。地圖上的圓點按地址自動對到 OpenStreetMap 的門牌和建築，可能有偏差；空心圓點只知道街道。「澳門以外」收錄在內地、香港或海外使用的優惠，只限條款寫明澳門發行的銀聯卡可用的項目，不在地圖上標示。資料每週更新${up ? `，最近一次是 ${up}` : ''}。</p>
<p>優惠標籤（例如 88折、滿100減20）由官方簡介整理；「折扣最多」按可換算的最大折扣排列，只供參考。</p>
<h3>私隱</h3>
<p>不設帳戶、不放廣告、不收集個人資料。「你有中國銀行澳門的銀聯卡嗎」和「我的卡」的選擇只存在你手機的瀏覽器裡，用來排列優惠，不會傳送出去。「我附近」只在你的手機上用位置判斷所在片區，不會傳送出去。地圖資料隨網站一併提供，看地圖時不會連到其他地圖服務；只有地圖程式庫從公共程式庫網站載入。</p>
<h3>商標</h3>
<p>文中提及的機構、商戶及酒店名稱只用作說明優惠所在，相關商標屬各自擁有人。</p>
${Object.keys(PHOTOS).length ? `<h3>相片</h3>
<p class="small">商戶及場館相片來自 Wikimedia Commons 及 Openverse（多為 Flickr），已縮小及裁切，按原授權使用（以相同方式分享的相片，裁切後版本亦以同一授權提供）：${Object.entries(PHOTOS).map(([v, p]) => `${esc(v)}：<a href="${esc(p.page)}" target="_blank" rel="noopener noreferrer">${esc(p.author)}</a>，${p.licenseUrl ? `<a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.license)}</a>` : esc(p.license)}`).join('；')}。</p>` : ''}
<h3>地圖與圖示</h3>
<p class="small">地圖資料 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap 貢獻者</a>、<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>；地圖圖塊取自 <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>；地圖引擎 <a href="https://maplibre.org/" target="_blank" rel="noopener noreferrer">MapLibre</a>；圖示 <a href="https://lucide.dev/" target="_blank" rel="noopener noreferrer">Lucide</a>；類別立體圖示 <a href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noopener noreferrer">Microsoft Fluent Emoji</a>（MIT）。</p>`);
}
$('#brand').addEventListener('click', e => { e.preventDefault(); openAbout(); });

/* ---------- 使用教學: a first-visit walk through the screen, one part at a time ---------- */
const TOUR_KEY = 'mm-tour';
const TOUR = [
  { t: '歡迎使用澳門著數地圖', d: '這裡收集了條款寫明可用銀聯付款的澳門優惠。用半分鐘看看怎樣找到你想要的。' },
  { el: '#hsearch', t: '搜尋', d: '輸入商戶、酒店或片區名稱，例如「威尼斯人」「點心」，下面的列表會只留下相關優惠。' },
  { el: '#hgrid', t: '按類別找', d: '點一個類別，只看那一類優惠；「附近」按你的位置由近到遠排列，位置只在手機上計算。' },
  { el: '#hquick', t: '按卡看，或看專題', d: '「按卡看優惠」選你手上的銀聯卡，只看用得到的；旁邊是快將結束、折扣榜、不限中銀卡和澳門以外，可以左右滑。' },
  { el: '#hbar', t: '篩選與排序', d: '往下捲動時這一行會留在頂部：點「推薦」可改按折扣或結束日期排列，也可按片區、類別篩選；「篩選」可按付款方式和銀行，也可說明你有沒有中銀卡。點任何一項看詳情、導航和官方條款。' },
  { el: '#tabs', t: '地圖、收藏和更多', d: '「地圖」在地圖上看每項優惠的位置；「收藏」存下你想去的商戶（只存在這部手機）；「更多」有關於本網站和這個教學。' },
];
const tour = document.createElement('div');
tour.id = 'tour'; tour.hidden = true;
tour.innerHTML = '<div class="tspot"></div><div class="tcard" role="dialog" aria-modal="true" aria-labelledby="tt-h" aria-describedby="tt-d"></div>';
document.body.append(tour);
let tourI = -1, tourFrom = null;
function startTour() {
  if (!dlg.hidden) closeDlg();
  closeFilters();
  tourFrom = document.activeElement;
  closePage(); setTab('home'); $('#home').scrollTop = 0;
  tourI = 0; tour.hidden = false; drawTour();
}
function endTour() {
  tour.hidden = true; tourI = -1;
  try { localStorage.setItem(TOUR_KEY, '1'); } catch (e) { /* private mode */ }
  if (tourFrom && tourFrom.focus) tourFrom.focus();
}
function drawTour() {
  const st = TOUR[tourI], last = tourI === TOUR.length - 1, n = TOUR.length;
  const spot = tour.firstChild, card = tour.lastChild, pad = 6;
  let r = st.rect ? st.rect() : st.el && $(st.el) ? $(st.el).getBoundingClientRect() : null;
  if (r) r = { left: Math.max(4, r.left - pad), top: Math.max(4, r.top - pad), right: Math.min(innerWidth - 4, r.right + pad), bottom: Math.min(innerHeight - 4, r.bottom + pad) };
  tour.classList.toggle('bare', !r);
  if (r) Object.assign(spot.style, { left: r.left + 'px', top: r.top + 'px', width: r.right - r.left + 'px', height: r.bottom - r.top + 'px' });
  card.innerHTML = `<p class="tn">${tourI + 1} / ${n}</p><h2 id="tt-h">${st.t}</h2><p id="tt-d">${st.d}</p>
<div class="tb">${last ? '<span class="tskip"></span>' : '<button class="tskip" type="button" data-t="skip">跳過</button>'}${tourI ? '<button class="sec" type="button" data-t="prev">上一步</button>' : ''}<button class="pri" type="button" data-t="next">${last ? '開始使用' : tourI ? '下一步' : '開始'}</button></div>`;
  // the card goes where it does not cover what it points at: below the part if there is room, else above it, else in the middle
  const ch = card.offsetHeight, m = 12, sb = safe().b;
  let top;
  if (!r) top = (innerHeight - ch) / 2;
  else if (innerHeight - sb - r.bottom >= ch + m * 2) top = r.bottom + m;
  else if (r.top >= ch + m * 2) top = r.top - ch - m;
  else top = Math.max(m, (innerHeight - ch) / 2);
  card.style.top = Math.round(top) + 'px';
  card.querySelector('[data-t=next]').focus({ preventScroll: true });
}
tour.addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  const t = b.dataset.t;
  if (t === 'skip') endTour();
  else if (t === 'prev') { tourI--; drawTour(); }
  else if (tourI === TOUR.length - 1) endTour();
  else { tourI++; drawTour(); }
});
addEventListener('keydown', e => {
  if (tour.hidden) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); endTour(); }
  else if (e.key === 'ArrowRight') tour.querySelector('[data-t=next]').click();
  else if (e.key === 'ArrowLeft' && tourI) { tourI--; drawTour(); }
  else if (e.key === 'Tab') { // keep the focus inside the card
    const bs = [...tour.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    e.preventDefault(); bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus();
  }
}, true);
addEventListener('resize', () => { if (!tour.hidden) drawTour(); });
function maybeTour() {
  let seen = false; try { seen = !!localStorage.getItem(TOUR_KEY); } catch (e) { seen = true; }
  if (!seen && !Q.get('o') && !isColl(S.sel)) setTimeout(() => { if (dlg.hidden) startTour(); }, 900);
}
const legendMin = v => { $('#legend').classList.toggle('min', v); $('#lgt').setAttribute('aria-expanded', String(!v)); };
legendMin(innerHeight < 760);
$('#lgt').addEventListener('click', () => { legendMin(!$('#legend').classList.contains('min')); if (map) collide(shown); });

/* ---------- 首頁: every offer findable from one page, like a deals app; the map is one tab of four ---------- */
const RE_SPA = /水療|SPA|Spa|美容|護理|按摩|Beauty|美甲|髮型|抗衰|護膚/, RE_CASH = /提款|取現|取款|繳費|學費|ATM/;
// a restaurant's 「鑽石卡」 or a spa voucher is not jewellery: the shop's own name (or what it sells) decides
const isJewel = o => o.cat !== '美食' && (/珠寶|鐘錶|首飾|金飾|鑽石|玉器|金行/.test(o.n + o.v) || /首飾|金飾|珠寶/.test(o.b));
const isSpa = o => o.cat !== '美食' && RE_SPA.test(o.n + o.v + o.b);
const isCash = o => RE_CASH.test(o.n + o.b) || o.g === '外地取錢' || o.g === '留學·繳費';
// the row of pictures under the search; 附近 and 全部 are actions, the rest are kinds of offer (they may overlap: 酒店餐廳 is also 美食)
const TILES = [
  ['near', '附近', null],
  ['food', '美食', o => o.cat === '美食'], ['shop', '購物', o => o.cat === '購物'], ['fun', '娛樂', o => o.cat === '娛樂'], ['travel', '出行', o => o.cat === '出行'],
  ['spa', '水療美容', isSpa], ['jewel', '珠寶', isJewel],
  ['hotel', '酒店餐廳', o => o.cat === '美食' && !!(o.v || o.resorts.length || o.addr.some(a => /酒店/.test(a)))], ['cash', '取錢繳費', isCash],
  ['all', '全部', null],
];
const TILE = Object.fromEntries(TILES.map(t => [t[0], t]));
const tileOf = o => isJewel(o) ? 'jewel' : isSpa(o) ? 'spa' : isCash(o) ? 'cash' : ({ 美食: 'food', 購物: 'shop', 娛樂: 'fun', 出行: 'travel' })[o.cat] || 'all';
const catImg = (k, s) => `<img class="c3d" src="img/cat/${k}.png" width="${s}" height="${s}" alt="" decoding="async">`;
const H_AREAS = [['all', '全部片區', () => true], ['澳門半島', '澳門半島'], ['氹仔', '氹仔'], ['路氹城', '路氹城'], ['路環', '路環'],
  ['wide', '全澳通用', o => o.all], ['web', '網上', o => o.web], ['away', '澳門以外', o => o.x.length > 0]]
  .map(([k, l, f]) => [k, l, f || (o => o.ar.includes(k))]);
const nearOf = o => S.me && o.pl.length ? far(o, S.me) : 1e9;
const H_SORTS = [['rec', '推薦', byValue], ['best', '折扣最多', (a, b) => (b.p ?? -1) - (a.p ?? -1) || byValue(a, b)], ['soon', '快將結束', byEnd], ['near', '離我最近', (a, b) => nearOf(a) - nearOf(b) || byValue(a, b)]];
const H_TOPICS = [['soon', '快將結束', LISTS.soon.test], ['hot', '折扣榜', o => !!o.hot || (o.p ?? 0) >= 30], ['free', '不限中銀卡', LISTS.free.test], ['away', '澳門以外', o => o.x.length > 0]];
const H = { q: '', area: 'all', cat: 'all', sort: 'rec', topic: '', card: '' };
let TAB = 'map', FEEDN = 20, dropOpen = '';
const hterms = () => H.q.trim().split(/\s+/).map(norm).filter(Boolean);
function homeList(beforeFilters) {
  const t = hterms(), a = H_AREAS.find(x => x[0] === H.area), c = TILE[H.cat], tp = H_TOPICS.find(x => x[0] === H.topic);
  return ALL.filter(o => (!t.length || t.every(x => o.hay.includes(x))) && a[2](o) && (!c || !c[2] || c[2](o)) && (!tp || tp[2](o)) && (!H.card || fits(cardOf(H.card), o)) && (beforeFilters || passF(o)));
}
const areaText = o => {
  if (o.x.length) return where(o); if (o.all) return '全澳'; if (o.web) return '網上';
  if (S.me && H.sort === 'near' && o.pl.length > 1) { const p = spotOf(o), d = p && DIST[p.d]; if (d) return '最近：' + d.short; }
  if (o.addr.length > 1 && !o.vg) return `${o.addr.length} 間分店`;
  return o.resorts[0] || (o.d[0] && DIST[o.d[0]] ? DIST[o.d[0]].short : '');
};
const itemOf = key => {
  if (key.startsWith('v:')) { const m = ALL.filter(o => String(o.vg) === key.slice(2)); return m.length > 1 ? { members: m } : m[0]; }
  return BY_ID[key.slice(2)];
};
const nameOfItem = x => x.members ? `${x.members[0].v} · ${x.members.length} ${x.members.every(m => m.cat === '美食') ? '間餐廳' : '間商戶'}` : x.n;
// 38折, 送100券, 1,288元: the figure large, the words around it small
const dealHTML = t => esc(t).replace(/\d[\d.]*/g, n => `<b>${+n >= 1000 ? (+n).toLocaleString('en-US') : n}</b>`);
const dealOf = o => o.t && !WEAK.test(o.t) ? `<span class="md">${/\d/.test(o.t) ? dealHTML(o.t) : `<b class="w">${esc(o.t)}</b>`}</span>` : '';
// one line under each offer: where, until when, how to pay; the date turns amber only when it ends before most others do
const spotText = x => {
  const o = x.members ? x.members[0] : x;
  if (x.members) return o.d[0] ? DIST[o.d[0]].short : ''; // the name already says which hotel
  const a = o.x.length || o.all || o.web || o.addr.length > 1 || o.resorts[0] || !o.addr[0] ? '' : stripAddr(o.addr[0]).replace(/^(中國)?澳門(特別行政區)?(?=.{4})/, '').replace(/^嘉模堂區|，(餐廳|酒店)大樓$|[（(][^）)]*[）)]$/g, '');
  return a && a.length <= 16 ? a : areaText(o);
};
function lineHTML(x) {
  const o = x.members ? x.members[0] : x, d = S.me && H.sort === 'near' ? nearOf(o) : 1e9;
  return [d < 1e8 ? distText(d) : '', esc(spotText(x)), o.left <= SOON && o.e !== BATCH ? `<b class="soon">${soonText(o.left)}</b>` : `至${fmt(o.e)}`,
    usable(o) ? (o.el === 'any' ? `<b class="ok">${esc(o.pt)}</b>` : esc(o.pt)) : `<b class="no">${esc(o.pt)}，你可能用不了</b>`].filter(Boolean).map(t => `<span>${t}</span>`).join('');
}
// A row answers four questions in reading order: who, how much, what exactly, and where / until when / with which card. The rest is one tap away.
function cardHTML(x) {
  const o = x.members ? x.members[0] : x;
  return `<button class="mc${usable(o) ? '' : ' nu'}" type="button" data-open="${esc(hcKey(x))}">
<span class="mh"><span class="mn">${esc(nameOfItem(x))}${hotB(o)}</span>${dealOf(o)}</span><span class="mb">${esc(o.b || o.n)}</span><span class="mm">${lineHTML(x)}</span></button>`;
}
function homeShell() {
  const home = $('#home');
  home.innerHTML = `<section id="hero" aria-roledescription="carousel" aria-label="精選優惠"><header class="hh"><h1 class="wm">澳門<b>著數</b></h1><button class="hbrand" type="button" data-act="about" aria-label="關於本網站：獨立整理，非官方網站">個人整理・非官方</button></header><div class="hs-t"></div><div class="hs-d" aria-hidden="true"></div></section>
<div class="hbody"><label class="hsr" id="hsearch">${ic('search', 18, 2.4)}<input id="hq" type="search" enterkeyhint="search" autocomplete="off" placeholder="搜尋商戶、酒店或片區" aria-label="搜尋商戶、酒店或片區"></label>
<nav id="hgrid" aria-label="類別">${TILES.map(([k, l]) => `<button type="button" data-tile="${k}"><span>${catImg(k, 40)}</span>${l}</button>`).join('')}</nav>
<div id="hquick"></div>
<div id="hbar"></div>
<div id="hfeed" aria-live="polite"></div></div>`;
  const hq = $('#hq'); let t = 0;
  hq.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { H.q = hq.value; FEEDN = 20; renderFeed(); }, 160); });
  hq.addEventListener('keydown', e => { if (e.key === 'Enter') { hq.blur(); toFeed(); } });
  hq.addEventListener('focus', () => setTimeout(() => { const y = $('.hbody').offsetTop; if (home.scrollTop < y) home.scrollTop = y; }, 60)); // room for results above the keyboard
  const tr = home.querySelector('.hs-t'); let raf = 0;
  tr.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); home.querySelectorAll('.hs-d i').forEach((d, j) => d.classList.toggle('on', i === j)); }); }, { passive: true });
  home.addEventListener('scroll', tintBar, { passive: true });
}
// The page opens on a real photo of a place, carrying the best offer you can use there today. The names are picked by eye (good pictures
// of that very shop or venue only); the offer, its figure and its terms come from the data, so a photo leaves by itself when nothing is left there.
const HEROES = ['水舞間', '新濠鋒', '上葡京', '倫敦人美食園', '澳門美高梅', '金光飛航'];
const heroItem = k => {
  const c = MYCARD && cardOf(MYCARD);
  return PHOTOS[k] && arrange(ALL.filter(o => (o.sj === k || o.v === k) && o.t && !WEAK.test(o.t) && usable(o) && (!c || fits(c, o))).sort(byValue))[0];
};
const heroText = o => { // the clause that says what the figure on the photo is for
  const n = (o.t.match(/[\d.]+/) || [''])[0], l = o.b.split('；');
  return l.find(p => n && p.replace(/,/g, '').includes(n)) || l[0];
};
let heroSig = null;
function renderHero() {
  const el = $('#hero'), L = HEROES.map(k => [k, heroItem(k)]).filter(([, x]) => x), sig = L.map(([k, x]) => k + hcKey(x)).join();
  if (sig === heroSig) return;
  heroSig = sig; el.classList.toggle('none', !L.length);
  el.querySelector('.hs-t').innerHTML = L.map(([k, x], i) => {
    const o = x.members ? x.members[0] : x, name = nameOfItem(x);
    return `<button class="hero-s" type="button" data-open="${esc(hcKey(x))}" aria-label="${esc(`${name}，${o.t}，${o.b}`)}"><img src="${esc(PHOTOS[k].hero || PHOTOS[k].src)}" alt="" decoding="async" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} onload="this.className='on'">
<span class="hs-c"><span class="hs-l"><small>${esc([name.includes(k) ? spotText(x) : k, o.pt].filter(Boolean).join(' · '))}</small><b>${esc(name)}</b><em>${esc(heroText(o))}</em></span>${dealOf(o)}</span></button>`;
  }).join('');
  el.querySelector('.hs-t').scrollLeft = 0;
  el.querySelector('.hs-d').innerHTML = L.length > 1 ? L.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('') : '';
  tintBar();
}
// the phone's status bar follows what is under it: dark over the photo, light over everything else
const barMeta = document.querySelector('meta[name=theme-color]'), barLight = barMeta.content;
function tintBar() {
  const h = $('#hero'), c = TAB === 'home' && $('#page').hidden && h && heroSig && $('#home').scrollTop < h.offsetHeight - 44 ? '#1C1C1F' : barLight;
  if (barMeta.content !== c) barMeta.content = c;
}
// ways in that cut across the categories: the card in your wallet first, then the 專題
function renderQuick() {
  const base = ALL.filter(o => passF(o)), c = MYCARD && cardOf(MYCARD);
  $('#hquick').innerHTML = (CARDS.cards.length ? `<button class="mycard" type="button" data-open="${c ? 'c:' + c.id : 'cards'}">${ic('credit-card', 16, 2.2)}<span>${c ? esc(c.n) : '按卡看優惠'}</span></button>` : '')
    + H_TOPICS.map(([k, l, f]) => { const n = base.filter(f).length; return n ? `<button type="button" data-topic="${k}" aria-pressed="${H.topic === k || (k === 'away' && H.area === 'away')}">${l}${k === 'hot' ? '' : `<em>${n}</em>`}</button>` : ''; }).join('');
  document.querySelectorAll('#hgrid [data-tile]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tile === 'near' ? H.sort === 'near' : b.dataset.tile !== 'all' && b.dataset.tile === H.cat)));
}
function barHTML() {
  const a = H_AREAS.find(x => x[0] === H.area), c = TILE[H.cat], so = H_SORTS.find(x => x[0] === H.sort), f = filtersOn() || PREF;
  const tp = H_TOPICS.find(x => x[0] === H.topic);
  const chev = ic('chevron-down', 12, 2.8);
  return `<div class="hbr"><button class="hst" type="button" data-hdd="sort" aria-label="排序：${esc(so[1])}" aria-expanded="${dropOpen === 'sort'}">${esc(so[1])}${chev}</button><em>${homeList().length} 項</em>
<button type="button" data-hdd="area"${H.area !== 'all' ? ' class="on"' : ''} aria-expanded="${dropOpen === 'area'}">${H.area === 'all' ? '片區' : esc(a[1])}${chev}</button>
<button type="button" data-hdd="cat"${c && c[2] ? ' class="on"' : ''} aria-expanded="${dropOpen === 'cat'}">${c && c[2] ? esc(c[1]) : '類別'}${chev}</button>
<button type="button" data-act="filters"${f ? ' class="on"' : ''}>篩選</button></div>
${tp || H.card || H.q.trim() ? `<div class="hnow">${H.card ? `<button type="button" data-hclear="card">${esc(cardOf(H.card).n)}${ic('x', 12, 2.8)}</button>` : ''}${tp ? `<button type="button" data-hclear="topic">${esc(tp[1])}${ic('x', 12, 2.8)}</button>` : ''}${H.q.trim() ? `<button type="button" data-hclear="q">「${esc(H.q.trim())}」${ic('x', 12, 2.8)}</button>` : ''}</div>` : ''}
${dropOpen ? dropHTML(dropOpen) : ''}`;
}
function dropHTML(k) {
  const keep = { ...H }, count = patch => { Object.assign(H, patch); const n = homeList().length; Object.assign(H, keep); return n; };
  const opts = k === 'area' ? H_AREAS.map(([v, l]) => [v, l, count({ area: v })])
    : k === 'cat' ? [['all', '全部類別', count({ cat: 'all' })], ...TILES.filter(t => t[2]).map(([v, l]) => [v, l, count({ cat: v })])]
    : H_SORTS.map(([v, l]) => [v, l + (v === 'near' && !S.me ? '（需要位置）' : ''), null]);
  const cur = k === 'area' ? H.area : k === 'cat' ? (TILE[H.cat] && TILE[H.cat][2] ? H.cat : 'all') : H.sort;
  return `<div class="hdrop" role="listbox">${opts.filter(o => o[2] !== 0 || o[0] === cur).map(([v, l, n]) => `<button type="button" role="option" data-hset="${k}:${esc(v)}" aria-selected="${v === cur}">${esc(l)}${n != null ? `<em>${n}</em>` : ''}${v === cur ? ic('check', 16, 2.6) : ''}</button>`).join('')}</div>`;
}
let FEED = [];
function renderFeed() {
  if (!ALL.length) return;
  const so = H_SORTS.find(x => x[0] === H.sort);
  const L = homeList().sort(so[2]); FEED = arrange(L);
  $('#home').classList.toggle('sq', !!H.q.trim()); // while searching, the results come right under the search box
  $('#hbar').innerHTML = barHTML();
  const n = Math.min(FEEDN, FEED.length), say = H.sort === 'near' && !S.me ? '未取得位置，按推薦排列' : '';
  $('#hfeed').innerHTML = (FEED.length ? `${say ? `<p class="hsay">${say}</p>` : ''}<div class="hcards">${FEED.slice(0, n).map(cardHTML).join('')}</div>${n < FEED.length ? `<button class="more" type="button" data-hmore>顯示其餘 ${FEED.length - n} 項</button>` : ''}`
    : emptyHTML('search-x', '沒有符合的優惠', '試試其他字眼，或放寬片區、類別和篩選。', '<button class="pri" type="button" data-hclear="all">全部清除</button>')) + footHTML();
}
function renderTop() { renderHero(); renderQuick(); }
function renderHome() { if (!$('#hq')) homeShell(); renderTop(); renderFeed(); }
const feedTop = () => { const h = $('#home'); return Math.round($('#hfeed').getBoundingClientRect().top - h.getBoundingClientRect().top + h.scrollTop - $('#hbar').offsetHeight); };
function toFeed() { // the first result, right under the sticky heading
  const home = $('#home'), y = feedTop(), far = Math.abs(home.scrollTop - y);
  if (far > 2) home.scrollTo({ top: y, behavior: REDUCED || far > innerHeight ? 'auto' : 'smooth' });
}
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
let pageKey = '';
function pageHTML(x) {
  const o = x.members ? x.members[0] : x, tile = tileOf(o), name = nameOfItem(x);
  const shared = x.members ? sharedAddr(x.members.flatMap(m => m.addr)) : '';
  const addr = o.x.length ? (o.addr.join('；') || where(o)) : o.all ? '全澳參與商戶' : o.web ? '網上' : x.members ? (shared || stripAddr(branch(o))) : o.addr.length ? stripAddr(branch(o)) : (o.d.map(d => DIST[d].short).join('、') || '見官方頁');
  const facts = [['活動期', periodText(o)], ['付款', payFact(o)], ['發起', runBy(o)], ['地點', addr]];
  const shops = x.members ? shopsText(x.members, shared).split('、') : o.addr.length > 1 ? o.addr.map(stripAddr) : [];
  const near = arrange(ALL.filter(m => m !== o && !(x.members || []).includes(m) && !m.x.length && (o.pl.length ? m.pl.some(i => o.pl.includes(i)) : false)).sort(byValue));
  const around = near.length >= 2 ? near : arrange(ALL.filter(m => m !== o && !(x.members || []).includes(m) && m.d.some(d => o.d.includes(d))).sort(byValue));
  const canMap = o.pl.length || o.d.length || o.x.length;
  return `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>${esc(name)}</b>
<button type="button" data-pg="fav" aria-pressed="${isFav(hcKey(x))}" aria-label="收藏">${ic('bookmark', 19, 2.2)}</button><button type="button" data-act="share" data-id="${esc(o.id)}" aria-label="分享">${ic('share', 19, 2.2)}</button></div>
<div class="pgs"><div class="pghead"><div><h1>${hotB(o)}${esc(name)}</h1><p class="pgsub">${esc([areaText(o), TILES.find(t => t[0] === tile)?.[1] || o.cat].filter(Boolean).join(' · '))}</p></div></div>
<div class="acts">${navLink(o, 'act')}${canMap ? `<button class="act" type="button" data-pg="map">${ic('map-pin', 17, 2.4)}地圖上看</button>` : ''}</div>
<section class="pgo"><div class="pgoh">${dealOf(o)}<p>${esc(o.b || o.n)}</p></div>
<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd${k === '付款' && !usable(o) ? ' class="no"' : ''}>${esc(v)}</dd>`).join('')}</dl>
<a class="go" href="${esc(safeUrl(o.url))}" target="_blank" rel="noopener noreferrer">查看官方條款${ic('arrow-up-right', 16, 2.4)}</a></section>
${shops.length ? `<section><h2>${x.members ? '參與店舖' : '分店'}<em>${shops.length}</em></h2><ul class="pgl">${shops.map(s => `<li>${esc(s)}</li>`).join('')}</ul></section>` : ''}
${around.length ? `<section><h2>${near.length >= 2 ? '同一地點還有' : '附近還有'}<em>${around.length}</em></h2><div class="hcards">${around.slice(0, 6).map(cardHTML).join('')}</div></section>` : ''}
<p class="note">簡介為自行整理的要點，名額、時段和細則以官方條款為準。</p></div>`;
}
function openPage(key, push = true) {
  const html = key === 'cards' ? cardsHTML() : key.startsWith('c:') ? (cardOf(key.slice(2)) ? cardPageHTML(cardOf(key.slice(2))) : '') : itemOf(key) ? pageHTML(itemOf(key)) : '';
  if (!html) return;
  const pg = $('#page'), was = !pg.hidden;
  const keep = pageKey === key ? pg.querySelector('.pgs')?.scrollTop || 0 : 0;
  pageKey = key; pg.innerHTML = html; pg.setAttribute('aria-label', key === 'cards' || key.startsWith('c:') ? '按卡看優惠' : '商戶'); pg.hidden = false; pg.querySelector('.pgs').scrollTop = keep;
  document.body.dataset.page = '1'; tintBar();
  if (push) try { history.pushState({ ...(history.state || {}), pg: key }, ''); } catch (e) {}
  if (!was) pg.querySelector('[data-pg=back]').focus({ preventScroll: true });
}
let afterPop = null; // what to do once the page's own history step is gone (going to the map must not be undone by it)
function closePage(fromPop, then) {
  const pg = $('#page');
  if (!pg || pg.hidden) { if (then) then(); return; }
  pg.hidden = true; pg.innerHTML = ''; pageKey = ''; delete document.body.dataset.page; tintBar();
  if (!fromPop && history.state && history.state.pg) { afterPop = then || null; history.back(); } else if (then) then();
}
addEventListener('popstate', () => {
  const k = history.state && history.state.pg;
  if (k && afterPop) { history.back(); return; } // leaving a page opened from another page: step past them all
  if (k) { openPage(k, false); return; }
  closePage(true); const f = afterPop; afterPop = null; if (f) f();
});

/* ---------- 按卡看優惠: which offers a given card can use. Facts come from data/cards.json, read off each bank's own page ---------- */
const ANYCARD = { id: 'any', org: '', bank: '', n: '其他銀聯卡', kind: '', lv: '', cur: '', url: '', rows: [], promo: [] };
const cardOf = id => id === 'any' ? ANYCARD : CARDS.cards.find(c => c.id === id);
const MYCARD_KEY = 'mm-card';
let MYCARD = ''; try { MYCARD = localStorage.getItem(MYCARD_KEY) || ''; } catch (e) { /* private mode */ }
function setMyCard(id) {
  MYCARD = id; try { id ? localStorage.setItem(MYCARD_KEY, id) : localStorage.removeItem(MYCARD_KEY); } catch (e) {}
  renderTop(); toast('credit-card', id ? '已設為我的卡，首頁可直接打開' : '已取消');
}
const forNew = o => /^新申請/.test(o.pay); // welcome gifts: for people without the card, so never counted as usable
function fits(c, o) {
  if (!c || forNew(o)) return false;
  if (o.el === 'any') return !/白金卡|鑽石卡/.test(o.pay) || /白金|鑽/.test(c.lv);
  if (o.org !== c.org) return false;
  if (o.cd) return o.cd === c.id;
  if (/借記卡/.test(o.pay)) return c.kind === '借記卡';
  if ((/信用卡/.test(o.pay) && !/或中銀卡/.test(o.pay)) || /信用卡/.test(o.n)) return c.kind === '信用卡';
  return true;
}
const usableBy = c => ALL.filter(o => fits(c, o));
const pgBar = t => `<div class="pgbar"><button type="button" data-pg="back" aria-label="返回">${ic('chevron-left', 22, 2.4)}</button><b>${esc(t)}</b><i class="pgsp"></i></div>`;
function cardsHTML() {
  const row = c => `<button class="crow" type="button" data-open="c:${c.id}"><span><b>${esc(c.n)}</b>${c.lv ? `<small>${esc(c.lv)}</small>` : c.id === 'any' ? '<small>你的卡不在上面，看任何銀聯卡都能用的優惠</small>' : ''}</span><em>${c.id === MYCARD ? '我的卡 · ' : ''}${usableBy(c).length} 項</em>${ic('chevron-right', 16, 2.6)}</button>`;
  return `${pgBar('按卡看優惠')}<div class="pgs">${[...by(CARDS.cards, c => c.bank)].map(([b, l]) => `<section><h2>${esc(b)}</h2><div class="crows">${l.map(row).join('')}</div></section>`).join('')}
<section><h2>其他</h2><div class="crows">${row(ANYCARD)}</div></section>
<p class="note">只列出部分常見的卡，不是排名，也不代表推薦。</p></div>`;
}
function cardPageHTML(c) {
  const all = usableBy(c).sort(byValue), only = all.filter(o => o.cd), bank = all.filter(o => !o.cd && o.el !== 'any'), any = all.filter(o => o.el === 'any');
  const fresh = c.kind === '信用卡' ? ALL.filter(o => o.org === c.org && forNew(o)) : [];
  const promo = c.promo.filter(([, , s, e]) => s <= TODAY && TODAY <= e);
  const rows = [...c.rows, ...promo.map(([k, v, , e]) => [k, `${v}（至 ${fmt(e)}）`]), ...(c.cur ? [['結算貨幣', c.cur]] : [])];
  const sec = (t, l, n) => l.length ? `<section><h2>${esc(t)}<em>${l.length}</em></h2><div class="hcards">${arrange(l).slice(0, n).map(cardHTML).join('')}</div></section>` : '';
  const mine = MYCARD === c.id;
  return `${pgBar(c.n)}<div class="pgs"><div class="pghead"><h1>${esc(c.n)}</h1>${c.bank ? `<p class="pgsub">${esc([c.bank, c.lv || c.kind].filter(Boolean).join(' · '))}</p>` : ''}${mine ? '<button class="swap" type="button" data-open="cards">換另一張卡</button>' : ''}</div>
<div class="acts"><button class="act" type="button" data-cardall="${c.id}">看全部 ${all.length} 項優惠</button><button class="act" type="button" data-mycard="${c.id}" aria-pressed="${mine}">${mine ? ic('check', 17, 2.6) : ''}${mine ? '我的卡' : '設為我的卡'}</button></div>
${rows.length || c.url ? `<section class="pgo">${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
<a class="go" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer">查看銀行官方頁${ic('arrow-up-right', 16, 2.4)}</a></section>` : ''}
${sec('只限這張卡', only, 6)}${sec('新申請可享', fresh, 3)}${sec(c.bank + '的優惠', bank, 5)}${sec('任何銀聯卡都能用', any, 12)}
<p class="note">${c.org && !bank.length && !only.length ? `暫時未收錄${esc(c.bank)}自己的優惠，可在銀行官方頁查看。` : ''}${rows.length ? `卡片資料在 ${fmt(CARDS.checked)} 按銀行網頁整理，` : ''}年費、回贈和申請條件以銀行最新公布為準。</p></div>`;
}

/* ---------- 收藏: kept only in this browser ---------- */
const FAV_KEY = 'mm-fav';
let FAV = {}; try { FAV = JSON.parse(localStorage.getItem(FAV_KEY) || '{}') || {}; } catch (e) { FAV = {}; }
const isFav = k => !!FAV[k];
function toggleFav(k, name) {
  if (FAV[k]) delete FAV[k]; else FAV[k] = { n: name, at: TODAY };
  try { localStorage.setItem(FAV_KEY, JSON.stringify(FAV)); } catch (e) {}
  toast('bookmark', FAV[k] ? '已加入收藏' : '已移除收藏');
}
function renderFavs() {
  const keys = Object.keys(FAV), live = [], gone = [];
  keys.forEach(k => { const x = itemOf(k); x ? live.push(x) : gone.push(k); });
  $('#favs').innerHTML = `<header class="th"><h1>收藏</h1><p>只存在這部手機的瀏覽器裡。</p></header>${live.length ? `<div class="hcards">${live.map(cardHTML).join('')}</div>` : ''}
${gone.length ? `<h2 class="tsub">已結束或已下架</h2><div class="card">${gone.map(k => `<div class="row gone"><span class="rt"><span class="tt">${esc(FAV[k].n)}</span></span><button type="button" data-unfav="${esc(k)}">移除</button></div>`).join('')}</div>` : ''}
${!keys.length ? emptyHTML('bookmark', '還沒有收藏', '在商戶頁按右上角的書籤，就會存到這裡。', '<button class="pri" type="button" data-tab="home">去看優惠</button>') : ''}`;
}
function renderMore() {
  const up = DATA ? fmt(DATA.updated) : '';
  const seg = (opts, cur) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-pref="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
  $('#more').innerHTML = `<header class="th"><h1>更多</h1></header>
<div class="card mset"><b>你有中國銀行澳門的銀聯卡嗎？</b><p>用來排列優惠：選「沒有」時，只限中銀卡的優惠會排在後面並變淡。只存在這部手機。</p>${seg([['all', '都看看'], ['boc', '有'], ['other', '沒有']], PREF || 'all')}</div>
<div class="card"><button class="row" type="button" data-act="about"><span class="rt"><span class="tt">關於本網站</span><span class="mt">獨立整理，非官方網站${up ? ` · 資料更新至 ${up}` : ''}</span></span>${ic('chevron-right', 16, 2.6, 'dis0')}</button>
<button class="row" type="button" data-act="tour"><span class="rt"><span class="tt">使用教學</span><span class="mt">半分鐘看看怎樣用</span></span>${ic('chevron-right', 16, 2.6, 'dis0')}</button></div>`;
}

/* ---------- tabs ---------- */
const TABS = [['home', '首頁', 'house'], ['map', '地圖', 'map'], ['fav', '收藏', 'bookmark'], ['more', '更多', 'ellipsis']];
function refreshTabs() { if (!ALL.length) return; if (TAB === 'home') { renderTop(); renderFeed(); } else if (TAB === 'fav') renderFavs(); else if (TAB === 'more') renderMore(); if (pageKey) openPage(pageKey, false); }
function setTab(t) {
  if (t !== 'map') { closeFilters(); }
  TAB = t; document.body.dataset.tab = t;
  ['home', 'favs', 'more'].forEach(id => { $('#' + id).hidden = !((id === 'home' && t === 'home') || (id === 'favs' && t === 'fav') || (id === 'more' && t === 'more')); });
  $('#tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  if (t === 'map') { $('#top').append(fp); if (map) map.resize(); setDetent(detent === 'full' ? 'full' : 'half', false); render(); }
  else { if (t === 'home') $('#home').append(fp); refreshTabs(); }
  tintBar();
}
function initTabs() {
  for (const id of ['home', 'favs', 'more']) { const el = document.createElement('div'); el.id = id; el.className = 'tabpage'; el.hidden = true; document.body.append(el); }
  const pg = document.createElement('div'); pg.id = 'page'; pg.hidden = true; pg.setAttribute('role', 'dialog'); pg.setAttribute('aria-modal', 'true'); pg.setAttribute('aria-label', '商戶'); document.body.append(pg);
  const nav = document.createElement('nav'); nav.id = 'tabs'; nav.setAttribute('aria-label', '主要分頁'); nav.setAttribute('role', 'tablist');
  nav.innerHTML = TABS.map(([k, l, i]) => `<button type="button" role="tab" data-tab="${k}">${ic(i, 22, 2)}<span>${l}</span></button>`).join('');
  document.body.append(nav);
  renderHome();
  // a shared offer or an area in the address opens the map, as before; otherwise the directory comes first
  setTab(Q.get('o') || S.sel ? 'map' : 'home');
}
const topicSort = () => { if ((H.topic === 'soon' && H.sort === 'soon') || (H.topic === 'hot' && H.sort === 'best')) H.sort = 'rec'; }; // an order that came with a 專題 leaves with it
document.addEventListener('click', e => {
  const t = e.target.closest('button[data-tab]'); if (t) { closePage(false, () => { if (t.dataset.tab === TAB && TAB === 'home') $('#home').scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' }); else setTab(t.dataset.tab); }); return; }
  const b = e.target.closest('[data-tile],[data-topic],[data-hdd],[data-hset],[data-hclear],[data-hmore],[data-open],[data-pg],[data-unfav],[data-mycard],[data-cardall]');
  if (!b) { if (dropOpen && !e.target.closest('#hbar')) { dropOpen = ''; $('#hbar').innerHTML = barHTML(); } return; }
  const d = b.dataset;
  if (d.open) { openPage(d.open); return; }
  if (d.mycard) { setMyCard(MYCARD === d.mycard ? '' : d.mycard); openPage(pageKey, false); return; }
  if (d.cardall) {
    closePage(false, () => { Object.assign(H, { q: '', area: 'all', cat: 'all', sort: 'rec', topic: '', card: d.cardall }); $('#hq').value = ''; FEEDN = 20; if (TAB !== 'home') setTab('home'); else { renderTop(); renderFeed(); } toFeed(); });
    return;
  }
  if (d.unfav) { delete FAV[d.unfav]; try { localStorage.setItem(FAV_KEY, JSON.stringify(FAV)); } catch (er) {} renderFavs(); return; }
  if (d.pg) {
    const x = itemOf(pageKey), o = x && (x.members ? x.members[0] : x);
    if (d.pg === 'back') closePage();
    else if (d.pg === 'fav' && x) { toggleFav(pageKey, nameOfItem(x)); b.setAttribute('aria-pressed', String(isFav(pageKey))); }
    else if (d.pg === 'map' && o) {
      const p = spotOf(o);
      closePage(false, () => {
        setTab('map');
        if (o.x.length) navigate(AWAY);
        else if (p) { const d = p.d || o.d[0]; if (d) navigate({ type: 'district', name: d }); setTimeout(() => selectPlace(p.i), 400); }
        else if (o.d.length) navigate({ type: 'district', name: o.d[0] });
      });
    }
    return;
  }
  dropOpen = d.hdd ? '' : dropOpen;
  if (d.tile) {
    if (d.tile === 'near') { wantNear(() => { H.sort = 'near'; FEEDN = 20; renderTop(); renderFeed(); toFeed(); }); return; }
    H.cat = d.tile === 'all' ? 'all' : d.tile; if (d.tile === 'all') { H.topic = ''; H.area = 'all'; H.sort = 'rec'; }
  } else if (d.topic) {
    topicSort();
    if (d.topic === 'away') { H.area = H.area === 'away' ? 'all' : 'away'; H.topic = ''; }
    else { H.topic = H.topic === d.topic ? '' : d.topic; if (H.topic) { H.area = 'all'; H.cat = 'all'; } if (H.topic === 'hot') H.sort = 'best'; if (H.topic === 'soon') H.sort = 'soon'; }
  } else if (d.hdd) {
    dropOpen = b.getAttribute('aria-expanded') === 'true' ? '' : d.hdd; $('#hbar').innerHTML = barHTML(); return;
  } else if (d.hset) {
    const [k, v] = d.hset.split(':'); dropOpen = '';
    if (k === 'sort' && v === 'near') { wantNear(() => { H.sort = 'near'; renderTop(); renderFeed(); }); $('#hbar').innerHTML = barHTML(); return; }
    H[k] = v;
  } else if (d.hclear) {
    if (d.hclear === 'topic') { topicSort(); H.topic = ''; }
    else if (d.hclear === 'card') H.card = '';
    else if (d.hclear === 'q') { H.q = ''; $('#hq').value = ''; }
    else { Object.assign(H, { q: '', area: 'all', cat: 'all', sort: 'rec', topic: '', card: '' }); $('#hq').value = ''; S.src = 'all'; S.orgs.clear(); S.pay = 'all'; }
  } else if (d.hmore !== undefined) { FEEDN += 20; renderFeed(); return; }
  FEEDN = 20; renderTop(); renderFeed(); if (d.tile || d.topic || $('#home').scrollTop > feedTop()) toFeed();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#page').hidden && tour.hidden && dlg.hidden) closePage(); });

boot();
})();
