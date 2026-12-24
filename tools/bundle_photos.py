"""Merchant and venue photos from Wikimedia Commons and Openverse, freely licensed, with their credits.

Reads tools/photos.json ({merchant or venue as the site names it: "File:..." for Commons or
"openverse:<id>" for Openverse, which mostly indexes Flickr}; each photo must show that
merchant or venue itself, checked by eye before it is listed), asks Commons for each file's licence and author,
keeps only CC BY / CC BY-SA / CC0 / public-domain files, downloads an 800 px copy, crops it to 16:9
and writes img/v/<n>.jpg plus data/photos.json ({name: {src, author, license, licenseUrl, page}}).

The names in HERO open the home page, edge to edge: they also get a sharper 1200x900 copy in img/hero/<n>.webp
("hero" in data/photos.json). Keep the list the same as HEROES in app.js.

Run from the repository: python tools/bundle_photos.py          (everything)
                         python tools/bundle_photos.py --hero   (only the large copies)
"""
import io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image

UA = {'User-Agent': 'offers-map-build/1.0 (non-commercial; see the GitHub repository)'}
OK = re.compile(r'^(CC BY(-SA)? [1-4]\.0|CC0|Public domain)', re.I)

def fetch(url, tries=(0, 20, 60)):
    for wait in tries:
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
    raise SystemExit('rate limited; try again later')

def text(h): return re.sub(r'\s*assumed \(based on copyright claims\)\.?$', '', re.sub(r'^No machine-readable author provided\.\s*', '', re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', h or '')).strip()))

want = json.load(open('tools/photos.json', encoding='utf-8'))
HERO = ['水舞間', '新濠鋒', '上葡京', '倫敦人美食園', '澳門美高梅', '金光飛航']
def heroes(out):
    os.makedirs('img/hero', exist_ok=True)
    for name in HERO:
        t = want[name]
        if name not in out: print('skip', name, '(no free licence on record)'); continue
        if t.startswith('openverse:'): url = json.loads(fetch(f"https://api.openverse.org/v1/images/{t.split(':', 1)[1]}/"))['url']
        else:
            q = urllib.parse.urlencode({'action': 'query', 'titles': t, 'prop': 'imageinfo', 'iiprop': 'url', 'iiurlwidth': 1600, 'format': 'json', 'formatversion': 2})
            url = json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'][0]['imageinfo'][0]['thumburl']
        im = Image.open(io.BytesIO(fetch(url))).convert('RGB'); w, h = im.size
        cw, ch = (round(h * 4 / 3), h) if w * 3 > h * 4 else (w, round(w * 3 / 4))
        im = im.crop(((w - cw) // 2, (h - ch) // 2, (w + cw) // 2, (h + ch) // 2))
        if im.width > 1200: im = im.resize((1200, 900), Image.LANCZOS)
        src = f'img/hero/{list(want).index(name) + 1}.webp'; im.save(src, quality=74, method=6)
        out[name]['hero'] = src; print(name, (w, h), '->', im.size, os.path.getsize(src) // 1024, 'KB'); time.sleep(1)
def write(out): json.dump(out, open('data/photos.json', 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
if '--hero' in sys.argv:
    out = json.load(open('data/photos.json', encoding='utf-8')); heroes(out); write(out); raise SystemExit
pages, files = {}, list(dict.fromkeys(v for v in want.values() if v.startswith('File:')))
for k in range(0, len(files), 40):  # the API takes up to 50 titles a call
    q = urllib.parse.urlencode({'action': 'query', 'titles': '|'.join(files[k:k + 40]), 'prop': 'imageinfo',
                                'iiprop': 'url|extmetadata|user', 'iiurlwidth': 800, 'format': 'json', 'formatversion': 2})
    pages.update({p['title']: p for p in json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages']}); time.sleep(2)
norm = {t.replace('_', ' '): t for t in pages}
out = {}
os.makedirs('img/v', exist_ok=True)
for f in os.listdir('img/v'): os.remove(os.path.join('img/v', f))  # rebuilt from the list each time
OV = {'by': 'CC BY', 'by-sa': 'CC BY-SA', 'cc0': 'CC0', 'pdm': 'Public domain'}  # NC and ND are left out: the site crops
def openverse(i):
    r = json.loads(fetch(f'https://api.openverse.org/v1/images/{i}/'))
    lic = OV.get(r.get('license'))
    if not lic: return None, r.get('license')
    if lic.startswith('CC B'): lic += ' ' + (r.get('license_version') or '')
    return {'img': r['url'], 'author': (r.get('creator') or r.get('source') or 'Openverse')[:120], 'license': lic.strip(),
            'licenseUrl': r.get('license_url') or '', 'page': r.get('foreign_landing_url') or ''}, lic
def save(i, venue, im, meta):
    w, h = im.size; th = round(w * 9 / 16)
    if th < h: top = (h - th) // 2; im = im.crop((0, top, w, top + th))
    else: tw = round(h * 16 / 9); left = (w - tw) // 2; im = im.crop((left, 0, left + tw, h))
    im = im.resize((800, 450), Image.LANCZOS)
    src = f'img/v/{i + 1}.jpg'; im.save(src, quality=74, optimize=True, progressive=True)
    out[venue] = {'src': src, **meta}
    print(venue, meta['license'], meta['author'][:40]); time.sleep(1.5)
for i, (venue, title) in enumerate(want.items()):
    if title.startswith('openverse:'):
        meta, lic = openverse(title.split(':', 1)[1])
        if not meta: print('skip', venue, title, lic); continue
        im = Image.open(io.BytesIO(fetch(meta.pop('img')))).convert('RGB'); im.thumbnail((1600, 1600))
        save(i, venue, im, meta); continue
    p = pages.get(title) or pages.get(norm.get(title, ''))
    ii = (p or {}).get('imageinfo', [{}])[0]; m = ii.get('extmetadata') or {}
    lic = text((m.get('LicenseShortName') or {}).get('value'))
    if not p or not OK.match(lic):
        print('skip', venue, title, lic); continue
    im = Image.open(io.BytesIO(fetch(ii['thumburl']))).convert('RGB')
    save(i, venue, im, {'author': text((m.get('Artist') or {}).get('value'))[:120] or ii.get('user') or 'Wikimedia Commons',
                        'license': lic, 'licenseUrl': text((m.get('LicenseUrl') or {}).get('value')), 'page': ii['descriptionurl']})
heroes(out); write(out)
print(len(out), 'photos')
