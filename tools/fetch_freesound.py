"""Fetch CC0 sound previews (HQ mp3) from Freesound search pages.
usage: python3 -I fetch_freesound.py <outdir> <spec.tsv>   (spec: key<TAB>query<TAB>count)
Writes <outdir>/<key>/<id>.mp3 and appends to <outdir>/CREDITS_freesound.tsv
"""
import html, os, re, sys, time, urllib.parse, urllib.request
UA = {'User-Agent': 'CrumbcraftAssetFetcher/1.0'}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()
out, spec = sys.argv[1], sys.argv[2]
cred = open(os.path.join(out, 'CREDITS_freesound.tsv'), 'a')
for line in open(spec):
    if not line.strip() or line.startswith('#'): continue
    key, query, count = line.rstrip('\n').split('\t')
    url = 'https://freesound.org/search/?' + urllib.parse.urlencode({'q': query, 'f': 'license:"Creative Commons 0"', 's': 'Downloads desc'})
    try:
        page = get(url).decode('utf8', 'replace')
    except Exception as e:
        print('FAIL search', key, e); continue
    items = re.findall(r'aria-label="Sound (.*?) by ([^"]*)">.*?data-sound-id="(\d+)".*?data-mp3="([^"]+)"', page, re.S)
    n = 0
    for name, user, sid, mp3 in items:
        if n >= int(count): break
        d = os.path.join(out, key); os.makedirs(d, exist_ok=True)
        p = os.path.join(d, f'{sid}.mp3')
        try:
            if not os.path.exists(p):
                data = get(mp3.replace('-lq.mp3', '-hq.mp3'))
                open(p, 'wb').write(data)
            cred.write(f'{key}\t{sid}\t{html.unescape(name)}\t{html.unescape(user)}\tCC0\thttps://freesound.org/people/{user}/sounds/{sid}/\n')
            n += 1
        except Exception as e:
            print('FAIL dl', key, sid, e)
    print(key, n, flush=True)
    time.sleep(0.4)
