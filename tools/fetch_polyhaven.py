"""Download Poly Haven assets (CC0) via the public API.
usage: python3 -I fetch_polyhaven.py <outdir> hdri:<name>:<res> tex:<name>:<res> model:<name>:<res> ...
Textures -> outdir/textures/<name>/{diff,nor,rough,ao,arm,disp}.jpg  (gl normal)
Models   -> outdir/models/<name>/<name>.gltf + textures
HDRIs    -> outdir/hdri/<name>_<res>.hdr
"""
import json, os, sys, urllib.request

UA = {'User-Agent': 'GameAssetResearch/1.0 (generic client)'}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
        return r.read()

def save(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path, 'wb') as f:
        f.write(data)

out = sys.argv[1]
credits = []
for spec in sys.argv[2:]:
    kind, name, res = spec.split(':')
    files = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
    try:
        if kind == 'hdri':
            url = files['hdri'][res]['hdr']['url']
            save(url, f'{out}/hdri/{name}_{res}.hdr')
        elif kind == 'tex':
            keymap = {'Diffuse': 'diff', 'nor_gl': 'nor', 'Rough': 'rough', 'AO': 'ao', 'arm': 'arm', 'Displacement': 'disp'}
            for k, short in keymap.items():
                if k in files and res in files[k]:
                    fmt = 'jpg' if 'jpg' in files[k][res] else 'png'
                    save(files[k][res][fmt]['url'], f'{out}/textures/{name}/{short}.{fmt}')
        elif kind == 'model':
            g = files['gltf'][res]['gltf']
            d = f'{out}/models/{name}'
            save(g['url'], f'{d}/{name}.gltf')
            for rel, info in g.get('include', {}).items():
                save(info['url'], f'{d}/{rel}')
        credits.append(f'{kind}\t{name}\t{res}\tPoly Haven (CC0) https://polyhaven.com/a/{name}')
        print('ok', spec, flush=True)
    except Exception as e:
        print('FAIL', spec, e, flush=True)
with open(f'{out}/CREDITS_polyhaven.tsv', 'a') as f:
    f.write('\n'.join(credits) + '\n')
