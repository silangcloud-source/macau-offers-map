"""Venue photos from Wikimedia Commons, freely licensed, with their credits.

Reads tools/venue_photos.json ({venue: "File:..."}), asks Commons for each file's licence and author,
keeps only CC BY / CC BY-SA / CC0 / public-domain files, downloads an 800 px copy, crops it to 16:9
and writes img/v/<n>.jpg plus data/photos.json ({venue: {src, author, license, licenseUrl, page}}).

Run from the repository: python tools/bundle_photos.py
"""
import io, json, re, time, urllib.parse, urllib.request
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
    raise SystemExit('Commons is rate limiting; try again later')

def text(h): return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', h or '')).strip()

want = json.load(open('tools/venue_photos.json', encoding='utf-8'))
q = urllib.parse.urlencode({'action': 'query', 'titles': '|'.join(want.values()), 'prop': 'imageinfo',
                            'iiprop': 'url|extmetadata', 'iiurlwidth': 800, 'format': 'json', 'formatversion': 2})
pages = {p['title']: p for p in json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages']}
norm = {t.replace('_', ' '): t for t in pages}
out = {}
import os
os.makedirs('img/v', exist_ok=True)
for i, (venue, title) in enumerate(want.items()):
    p = pages.get(title) or pages.get(norm.get(title, ''))
    ii = (p or {}).get('imageinfo', [{}])[0]; m = ii.get('extmetadata') or {}
    lic = text((m.get('LicenseShortName') or {}).get('value'))
    if not p or not OK.match(lic):
        print('skip', venue, title, lic); continue
    im = Image.open(io.BytesIO(fetch(ii['thumburl']))).convert('RGB')
    w, h = im.size; th = round(w * 9 / 16)
    if th < h: top = (h - th) // 2; im = im.crop((0, top, w, top + th))
    else: tw = round(h * 16 / 9); left = (w - tw) // 2; im = im.crop((left, 0, left + tw, h))
    im = im.resize((800, 450), Image.LANCZOS)
    src = f'img/v/{i + 1}.jpg'; im.save(src, quality=74, optimize=True, progressive=True)
    out[venue] = {'src': src, 'author': text((m.get('Artist') or {}).get('value'))[:120] or 'Wikimedia Commons',
                  'license': lic, 'licenseUrl': text((m.get('LicenseUrl') or {}).get('value')), 'page': ii['descriptionurl']}
    print(venue, lic, out[venue]['author'][:40]); time.sleep(1.5)
json.dump(out, open('data/photos.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'photos')
