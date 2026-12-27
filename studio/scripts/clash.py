"""Class names one stylesheet defines on its own that another one defines too: python3 scripts/clash.py kami.css"""
import re, sys, glob, os
def own(f):
    t = re.sub(r'/\*.*?\*/|url\([^)]*\)', '', open(f, encoding='utf8').read(), flags=re.S); t = re.sub(r'\{[^{}]*\}', '{}', t); out = {}
    for sel in re.split(r'[{},]', t):
        m = re.match(r'\s*\.([a-zA-Z][\w-]*)', sel)
        if m: out.setdefault(m.group(1), sel.strip())
    return out
d = os.path.join(os.path.dirname(__file__), '../src'); me = own(os.path.join(d, sys.argv[1]))
for f in sorted(glob.glob(d + '/*.css')):
    if os.path.basename(f) != sys.argv[1]:
        both = sorted(set(me) & set(own(f)))
        if both: print(os.path.basename(f), ' '.join(both))
