"""Sketchfab from the command line: look first, then take only what the licence allows.
  python3 tools/fetch_sketchfab.py sheet out.jpg [-n 8] "query" "query" ...     contact sheet of downloadable, openly licensed models
  python3 tools/fetch_sketchfab.py get <uid> <name>                            glb into assets_src/sketchfab/<name>.glb, credit line into CREDITS
CC0, CC BY and CC BY-SA only. Sign-in is handled by the session's proxy."""
import sys, os, json, io, time, urllib.request, urllib.parse, concurrent.futures as cf
from PIL import Image, ImageDraw, ImageFont
TW = int(os.environ.get("TW", 300)); API = 'https://api.sketchfab.com/v3'; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OK = {'cc0': 'CC0', 'by': 'CC BY 4.0', 'by-sa': 'CC BY-SA 4.0'}
def get(u, t=40): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'GameAssetResearch/1.0'}), timeout=t).read()
def js(u): return json.loads(get(u))
def search(q, n):
    out = []
    for lic in ('by', 'cc0'):
        d = js(API + '/search?' + urllib.parse.urlencode(dict(type='models', q=q, downloadable='true', license=lic, count=n, sort_by='-likeCount'))); out += [(m, lic) for m in d['results']]
    out.sort(key=lambda m: -m[0]['likeCount']); return out[:n]
def thumb(m):
    im = min(m['thumbnails']['images'], key=lambda i: abs(i['width'] - 420)); return Image.open(io.BytesIO(get(im['url']))).convert('RGB').resize((TW, TW * 9 // 16))
def sheet(out, n, qs):
    f = ImageFont.load_default(12); W = TW; H = TW * 9 // 16 + 44; S = Image.new('RGB', (W * n, (H + 18) * len(qs)), 'white'); D = ImageDraw.Draw(S)
    with cf.ThreadPoolExecutor(6) as ex:
        rows = list(ex.map(lambda q: search(q, n), qs))
        for r, (q, ms) in enumerate(zip(qs, rows)):
            y = r * (H + 18); D.text((4, y + 2), q.upper(), 'red', f); ims = list(ex.map(lambda m: thumb(m[0]), ms))
            for i, ((m, lic), im) in enumerate(zip(ms, ims)):
                S.paste(im, (i * W, y + 18)); D.text((i * W + 4, y + TW * 9 // 16 + 20), f"{r}.{i} {m['name'][:TW // 8]}", 'black', f); D.text((i * W + 4, y + TW * 9 // 16 + 34), f"{m['faceCount'] // 1000}k faces  {OK[lic]}  {m['likeCount']} likes", 'gray', f); print(f"{r}.{i}\t{m['uid']}\t{m['faceCount']}\t{lic}\t{m['name'][:50]}")
    S.save(out, quality=86)
def fetch(uid, name):
    m = js(f'{API}/models/{uid}'); lic = (m['license'] or {}).get('slug', ''); lab = (m['license'] or {}).get('label', '')
    if not (lic in OK or lab.startswith('CC') and 'Non' not in lab and 'NoDer' not in lab): sys.exit(f'{name}: licence {lab} is not one we can ship')
    d = js(f'{API}/models/{uid}/download'); k = 'glb' if 'glb' in d else 'gltf'; b = get(d[k]['url'], 300); o = f'{ROOT}/assets_src/sketchfab'; os.makedirs(o, exist_ok=True); open(f'{o}/{name}.{"glb" if k == "glb" else "zip"}', 'wb').write(b)
    line = '\t'.join([name, m['name'], f"{m['user']['displayName']} ({m['user']['profileUrl']})", lab, m['viewerUrl'], 'cleaned, resized, re-lit']); p = f'{ROOT}/public/assets/CREDITS_sketchfab.tsv'
    if m['viewerUrl'] not in open(p).read(): open(p, 'a').write(line + '\n')
    print(name, k, len(b) // 1024, 'KB', lab)
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'sheet': n = 8; r = a[2:]; (n, r) = (int(r[1]), r[2:]) if r[0] == '-n' else (n, r); sheet(a[1], n, r)
    else: fetch(a[1], a[2])
