"""Write the owner's Excel summary: 優惠 (offers still running), 銀聯卡 (UnionPay cards issued in Macau), 說明.

    python -X utf8 tools/export_xlsx.py [--offers other/data/offers.json] [output.xlsx]

Reads data/offers.json and source/unionpay_cards.csv. The workbook is rebuilt every time, so edits made in it are lost.
Default output: Documents/澳門著數總表.xlsx (outside this repository). Needs openpyxl.
"""
import argparse, csv, datetime as D, json, os
from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter as col

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('out', nargs='?', default=os.path.join(os.path.expanduser('~'), 'Documents', '澳門著數總表.xlsx'))
ap.add_argument('--offers', default=f'{HERE}/data/offers.json'); ARGS = ap.parse_args(); OUT = ARGS.out
TODAY = (D.datetime.now(D.timezone.utc) + D.timedelta(hours=8)).date()  # Macau
F = 'Microsoft JhengHei'
day = lambda s: D.date.fromisoformat(s)

data = json.load(open(ARGS.offers, encoding='utf-8'))
offers = []
for o in data['offers']:
    if day(o['e']) < TODAY: continue
    place = '、'.join(o.get('x') or []) or ('全澳' if o['all'] else '網上' if o['web'] else '、'.join(o['d'])) or '見官方頁'
    parts = place.split('、')
    if len(parts) > 1 and len(place) > 14 and not o.get('x'): place = f'{parts[0]} 等{len(parts)}區'
    offers.append([o['n'], o['b'], o['cat'], place, o['pt'], o['orgFull'], None if o['e'].startswith('9999') else day(o['e']), o['url']])
ORDER = ['美食', '購物', '娛樂', '出行', '其他']
offers.sort(key=lambda r: (ORDER.index(r[2]) if r[2] in ORDER else 9, r[3], r[0]))
cards = [[r['銀行'], r['卡名'], r['類型'], r['等級'], r['貨幣'], r['聯名／對象'], r['申請'], day(r['核對日期']), r['官方頁']]
         for r in csv.DictReader(open(f'{HERE}/source/unionpay_cards.csv', encoding='utf-8-sig', newline=''))]

wb = Workbook()
def sheet(ws, name, heads, rows):
    ws.title = name
    ws.append([h for h, _ in heads]); [ws.append(r) for r in rows]
    for i, (h, w) in enumerate(heads, 1):
        ws.column_dimensions[col(i)].width = w
        c = ws.cell(1, i); c.font = Font(name=F, size=11, bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='3A3A3C')
        c.alignment = Alignment(vertical='center')
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font = Font(name=F, size=11); c.alignment = Alignment(vertical='center', wrap_text=heads[c.column - 1][1] >= 30)
            if isinstance(c.value, D.date): c.number_format = 'yyyy-mm-dd'; c.alignment = Alignment(vertical='center', horizontal='left')
            if isinstance(c.value, str) and c.value.startswith('http'):
                c.hyperlink = c.value; c.value = '打開'; c.font = Font(name=F, size=11, color='0563C1', underline='single')
        row[0].parent.row_dimensions[row[0].row].height = 34 if any(heads[c.column - 1][1] >= 30 and len(str(c.value or '')) * 2 > heads[c.column - 1][1] - 2 for c in row) else 20
    ws.row_dimensions[1].height = 24
    ws.freeze_panes = 'B2' if name == '優惠' else 'C2'
    ws.auto_filter.ref = f'A1:{col(len(heads))}{len(rows) + 1}'
    ws.sheet_view.showGridLines = False
    ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = 9; ws.page_setup.scale = 58
    ws.page_margins.left = ws.page_margins.right = 0.4; ws.print_title_rows = '1:1'
    return ws

ws = sheet(wb.active, '優惠', [('商戶', 36), ('優惠', 62), ('類別', 8), ('片區', 24), ('付款', 18), ('發起', 15), ('結束', 12), ('官方頁', 9)], offers)
n = len(offers) + 1
ws.conditional_formatting.add(f'G2:G{n}', FormulaRule(formula=['AND($G2<>"",$G2<TODAY())'], font=Font(color='A0A0A0', strike=True), stopIfTrue=True))
ws.conditional_formatting.add(f'G2:G{n}', FormulaRule(formula=['AND($G2<>"",$G2-TODAY()<=3)'], font=Font(color='C8461F', bold=True)))
ws = sheet(wb.create_sheet(), '銀聯卡', [('銀行', 18), ('卡名', 28), ('類型', 9), ('等級', 20), ('貨幣', 32), ('聯名／對象', 20), ('申請', 9), ('核對日期', 12), ('官方頁', 9)], cards)
ws.conditional_formatting.add(f'G2:G{len(cards) + 1}', FormulaRule(formula=['$G2="未確認"'], font=Font(color='A0A0A0')))
info = wb.create_sheet('說明'); info.sheet_view.showGridLines = False; info.page_setup.paperSize = 9; info.page_setup.scale = 80; info.column_dimensions['A'].width = 14; info.column_dimensions['B'].width = 80
for r in [('優惠資料', day(data['updated'])), ('優惠', '只列還未結束的；三天內結束的日期標紅。'), ('銀聯卡', '澳門發行的個人銀聯卡和企業卡，同一張卡的不同等級合併成一行。'),
          ('未確認', '官網有這張卡，但沒有寫明現在能否申請。'), ('更新', '每週自動重做這個檔案；直接在這裡改的內容會被覆蓋。')]:
    info.append(r)
for row in info.iter_rows():
    for c in row: c.font = Font(name=F, size=11, bold=c.column == 1); c.alignment = Alignment(vertical='center', horizontal='left', wrap_text=True)
    info.row_dimensions[row[0].row].height = 24
info['B1'].number_format = 'yyyy-mm-dd'

tmp = OUT[:-5] + '.tmp.xlsx'; wb.save(tmp)
try: os.replace(tmp, OUT)
except PermissionError:  # open in Excel
    OUT = OUT[:-5] + '（新）.xlsx'; os.replace(tmp, OUT); print('The workbook is open in Excel; wrote a second file instead.')
print(f'{OUT}: {len(offers)} offers, {len(cards)} cards, data of {data["updated"]}')
