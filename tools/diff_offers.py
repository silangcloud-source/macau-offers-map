"""Summarise what changed in source/offers.csv, for the weekly pull request (Markdown, in Traditional Chinese).
Usage, from the repository folder: python tools/diff_offers.py [old: git ref or file] [new: file]
Defaults: main's source/offers.csv against the working copy."""
import csv, io, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = sys.argv[1] if len(sys.argv) > 1 else 'main'
NEW = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'source', 'offers.csv')
FIELDS = ['類別', '發起方', '開始', '結束', '一句話簡介', '適用方式', '地點／地址', '片區', '其他官方鏈接', '場景', '合併']
CAP = 80  # longest list per section; the rest is counted


def rows(text):
    out = {}
    for d in csv.DictReader(io.StringIO(text.lstrip('﻿'))):
        d = {k: (v or '').strip() for k, v in d.items()}
        out[(d['官方鏈接'], d['活動名'], d['地點／地址'])] = d
    return out


def read_old(ref):
    if os.path.exists(ref):
        return open(ref, encoding='utf-8-sig').read()
    r = subprocess.run(['git', 'show', f'{ref}:source/offers.csv'], cwd=ROOT, capture_output=True)
    if r.returncode:
        sys.exit(f'source/offers.csv is not on "{ref}": ' + r.stderr.decode('utf-8', 'replace').strip())
    return r.stdout.decode('utf-8')


def when(d):
    return f"{d['開始'] or '已開始'} 至 {d['結束'] or '未定'}"


def line(d):
    return f"- {d['活動名']}（{d['發起方']}）· {d['片區']} · {when(d)}{' · 精選：' + d['場景'] if d.get('場景') else ''} · [官方條款]({d['官方鏈接']})"


def section(title, items):
    if not items:
        return []
    out = [f'### {title}（{len(items)} 項）'] + items[:CAP]
    if len(items) > CAP:
        out.append(f'- ……另有 {len(items) - CAP} 項')
    return out + ['']


old, new = rows(read_old(OLD)), rows(open(NEW, encoding='utf-8-sig').read())
added = [line(new[k]) for k in new if k not in old]
removed = [line(old[k]) for k in old if k not in new]
changed = []
for k in new:
    if k in old:
        diffs = [f"{f} {old[k].get(f) or '（空）'} → {new[k].get(f) or '（空）'}" for f in FIELDS if old[k].get(f, '') != new[k].get(f, '')]
        if diffs:
            changed.append(f"- {new[k]['活動名']}（{new[k]['發起方']}）：" + '；'.join(diffs))

print(f'共 {len(old)} → {len(new)} 項：新增 {len(added)}、有更改 {len(changed)}、移除 {len(removed)}。\n')
print('\n'.join(section('新增', added) + section('有更改', changed) + section('移除', removed)) or '沒有變化。')
