"""Cuts the money pictures to size for the app. python3 scripts/art/purse_pack.py <out of purse.py>"""
from PIL import Image; import os, sys
D = sys.argv[1] + '/'; O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../art/purse/'); os.makedirs(O, exist_ok=True); rd = lambda n: Image.open(D + n + '.png').convert('RGBA'); save = lambda a, n, q=88: a.save(O + n + '.webp', quality=q, method=6, alpha_quality=92)
def square(a, n=112): a = a.crop(a.getbbox()); k = n / max(a.size); a = a.resize((round(a.width * k), round(a.height * k)), Image.LANCZOS); c = Image.new('RGBA', (n, n)); c.paste(a, ((n - a.width) // 2, (n - a.height) // 2)); return c
for f in sorted(os.listdir(D)):
    n, e = os.path.splitext(f)
    if e != '.png': continue
    a = rd(n)
    if n.startswith('key_'): b = a.crop(a.getbbox()); save(b, n); save(square(b.rotate(-42, Image.BICUBIC, expand=True)), n + '_s')
    elif n.startswith('wallet_'): b = a.crop(a.getbbox()); save(b, n); save(square(b), n + '_s')
    elif n.startswith('cent'): save(a.crop(a.getbbox()).resize((88, 88), Image.LANCZOS), n)
    elif n == 'hook': save(a.crop(a.getbbox()), n)
    elif n == 'jar': save(a.crop((0, 108, 480, 560)), 'jar_body'); save(a.crop((60, 0, 420, 116)), 'jar_lid')
print({f: (Image.open(O + f).size, os.path.getsize(O + f)) for f in sorted(os.listdir(O))})
