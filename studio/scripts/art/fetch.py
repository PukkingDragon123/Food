"""Brings the photographed models from Sketchfab into a folder, and writes their credits. python3 fetch.py <folder>   (needs SKETCHFAB_TOKEN, or a proxy that adds it)"""
import json, os, sys, time, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); M = json.load(open(HERE + '/models.json')); D = sys.argv[1]; os.makedirs(D, exist_ok=True); T = os.environ.get('SKETCHFAB_TOKEN')
def get(u, h={}): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'studio', **h}), timeout=120).read()
def one(k):
    f = f'{D}/{k}.glb'
    if os.path.exists(f): return 'have'
    for n in range(9):
        try: j = json.loads(get(f"https://api.sketchfab.com/v3/models/{M[k]['uid']}/download", {'Authorization': f'Token {T}'} if T else {})); b = get(j['glb']['url']); assert b[:4] == b'glTF'; open(f, 'wb').write(b); return f'{len(b) >> 20} MB'
        except urllib.error.HTTPError as e:
            if e.code != 429: return f'FAILED {e}'
            time.sleep(min(180, int(e.headers.get('Retry-After') or 30 * (n + 1))))   # it asked for a pause, so it gets one
    return 'FAILED still busy'
for k in M: print(k, one(k), flush=True)
C = os.path.join(HERE, '../../art/CREDITS_sketchfab.tsv'); rest = ''.join(l for l in open(C) if l.startswith(('world:', 'magic door'))) if os.path.exists(C) else ''
open(C, 'w').write('used for\ttitle\tmaker\tlicense\turl\n' + ''.join(f"{k}\t{v['title']}\t{v['by']}\t{v['license']}\thttps://sketchfab.com/3d-models/{v['uid']}\n" for k, v in M.items()) + rest)
