# 澳門著數地圖

個人獨立整理的手機網頁：按澳門片區，在地圖上查看正在進行、條款寫明可用銀聯付款的優惠，並連結到官方條款頁。

- 非任何銀行、卡組織或商戶的官方網站，與它們沒有關聯。優惠簡介為自行改寫的要點，一切以官方條款為準。
- 不設帳戶、不放廣告、不收集個人資料。「我附近」只在手機上判斷所在片區，不會傳送出去。
- 已結束的優惠按手機日期自動隱藏；資料每週更新。
- 「澳門以外」另列在內地、香港或海外使用的優惠（例如外地提款、境外消費、繳費），只收條款寫明澳門發行的銀聯卡可用的項目，不在地圖上標示。

## 資料怎樣生成

- `source/offers.csv`：每行一項優惠（UTF-8，可用 Excel 開啟）；「片區」寫 `內地`、`香港` 或 `海外` 的行歸入「澳門以外」；`source/updated.txt`：資料日期。
- `source/places.csv`：每個地址在地圖上的位置和精度（門牌／場所／街道／未定位），由 `python tools/geocode.py <OpenStreetMap 澳門資料>` 按 OpenStreetMap 的門牌、建築和街道名稱配對生成；已有的行不會被覆蓋，可以手動修正。
- `python tools/build_site_data.py`：先檢查每一行，有問題就停下、不寫入；沒問題才生成 `data/` 和 `icons.js`。
- 「一句話簡介」要保留官方的數字（折扣、門檻、金額）：網站據此生成優惠標籤（如 88折、滿100減20），並排列「折扣最多」。可選的「類型」欄（美食／購物／娛樂／出行／其他）可改正自動分類。
- `source/added.csv`：每項優惠第一次收錄的日期，建置時自動補上新的行；側邊的「最新活動」按它和開始日期顯示兩星期內的活動，不要手改。
- `python -I -X utf8 tools/bundle_glyphs.py`：把地圖和優惠名稱用到的中文字（Noto Sans，SIL Open Font License）預先畫好放進 `map/glyphs/`，手機縮放地圖時就不用自己畫字。
- `python tools/diff_offers.py`：列出和 `main` 相比的新增、更改和移除，用作每週更新的合併請求說明。
- `python tools/bundle_tiles.py`：重新打包 `map/` 的地圖圖塊（很少需要）。
- 需要 Python 3 和 shapely（`pip install shapely`）。

## 使用的開源資源

- 地圖資料 © [OpenStreetMap](https://www.openstreetmap.org/copyright) 貢獻者（ODbL）、© [OpenMapTiles](https://openmaptiles.org/)；圖塊取自 [OpenFreeMap](https://openfreemap.org/)，已打包在 `map/`；`source/places.csv` 的位置也取自 OpenStreetMap（ODbL）
- 地圖引擎 [MapLibre GL JS](https://maplibre.org/)（BSD-3-Clause）
- 圖示 [Lucide](https://lucide.dev/)（ISC）
- 首頁頂部相片（img/hero）與場館相片（img/v）：來自 Wikimedia Commons 及 Openverse 的自由授權相片，作者與授權見 `data/photos.json` 和網站「關於本網站」。首頁用哪幾張由 `app.js` 的 `HEROES` 決定，相片上的優惠取自資料，優惠結束後該相片自動不顯示；換相片時同步改 `tools/bundle_photos.py` 的 `HERO` 再執行 `python tools/bundle_photos.py --hero`
- 類別立體圖示 [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji)（MIT，縮成 96px 放在 img/cat，授權全文見 img/cat/LICENSE-fluentui-emoji.txt）

## 精選：首頁和地圖只放居民常用的

全部優惠都在資料裡，也都搜得到；首頁和地圖只放「場景」欄有填的。揀選看三點，三點都符合才填：

1. **平時真的會用**：食飯、買日用品、搭車泊車、去內地或香港、週末帶小朋友、家人聚餐。水療、珠寶玉器、迎新禮、抽獎不填。
2. **不用特意多花錢**：門檻最好在 MOP300 以下；聚餐可以到 MOP500。要簽賬幾千元的獎賞不填。
3. **容易去到**：有幾間分店，或者在居民常去的地方。酒店單一餐廳不單獨填，只作為集團的一員合併。

- 「場景」只可填一個：`每天`、`食飯`、`日用`、`北上外遊`、`週末`、`聚餐`。留空就是不精選。整站大約 35 至 40 張卡最合適，寧少勿濫。
- 「合併」：同一集團或同一類、而且優惠相同的商戶，填同一個名稱（例如 `藥房`、`新濠旗下餐廳`、`內地門店`），首頁就合成一張卡。
- 「一句話簡介」寫明「逢週五至日」「逢週三、四休息」，首頁的「今日用得著」就會按星期顯示。
- 精選少於 8 張時（例如年底一批優惠同時到期），首頁和地圖會自動改為顯示全部。
- 首頁頂部相片只用 `app.js` 的 `HEROES`，而且那個商戶要有精選優惠。

## 頁面

底部五個分頁：首頁、優惠、信用卡、地圖、我的。

- **優惠**：全部優惠的目錄，按十個類別、地區和銀行翻看；每項優惠只歸入一個類別，規則在 `app.js` 的 `DIR`。
- **信用卡**：`source/unionpay_cards.csv` 的全部卡，建置時寫進 `data/cardlist.json`；有詳細資料的卡再讀 `data/cards.json`。卡面是自己畫的，不用銀行的圖。
- **最新活動**：右邊的小標籤打開側邊窗口，列出兩星期內開始或新收錄的活動。
- **圖示上的小提示**：`app.js` 的 `tips()` 按澳門時間和節日決定說什麼；每次到訪最多兩次，同一句一天只出現一次，沒有相應優惠就不出現。
- 首頁相片每 5 秒自動換一張，手指碰過後停 8 秒；手機開了「減少動態效果」就不自動換，也沒有其他動畫。

## 搜尋、分享和提醒

- 搜尋的日常說法在 `app.js`：`SAME` 是同一樣東西的不同叫法（泊車＝停車），`NEAR` 是暫時沒有優惠時推薦的相近項目（百佳 → 超市）。新一批優惠來了，有人搜但找不到的字眼加在這裡。
- 每項優惠都有一個小頁面 `s/<來源ID>.html`，讓 WhatsApp、微信等顯示店名和折扣，再轉到網站；`s/<來源ID>.ics` 是到期前三日的日曆提醒。同類合併的卡用 `s/g-<代碼>`。全部由 `tools/build_site_data.py` 產生，不要手改，要和資料一起提交。
- 已結束的優惠沒有小頁面，`404.html` 會帶人回首頁並說明已結束。
- 分享預覽圖是 `img/share.png`（1200×630），不放商戶相片或標誌。

## 我的銀行

首頁按「我的銀行」留下用得到的優惠，由 `app.js` 的 `usable()` 按發起銀行和付款方式判斷。`data/cards.json` 人手維護：每張卡的年費、積分等由發卡銀行網頁整理，`checked` 是核對日期，有期限的回贈放 `promo`（起止日期過後自動隱藏）。每間銀行只介紹寫了 `say`（一句特點）的一張，不是排名。

## Excel 總表

`python -X utf8 tools/export_xlsx.py <路徑>/澳門著數總表.xlsx` 用 data/offers.json 和 source/unionpay_cards.csv 重做 Excel 總表（不放進本倉庫，需要 openpyxl）。
source/unionpay_cards.csv 是澳門發行的銀聯卡清單，同一張卡的不同等級寫成一行；「未確認」表示官網沒有寫明現在能否申請。
