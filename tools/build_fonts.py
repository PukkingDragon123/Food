"""Subset + convert fonts to woff2. Japanese fonts are subset to kana + ASCII + every CJK char used in src/ and index.html."""
import glob, os, re, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'assets_src', 'fonts'); OUT = os.path.join(ROOT, 'public', 'assets', 'fonts')
text = ''
for f in glob.glob(os.path.join(ROOT, 'src', '**', '*.*'), recursive=True) + [os.path.join(ROOT, 'index.html')]:
    try: text += open(f, encoding='utf8').read()
    except Exception: pass
cjk = sorted(set(c for c in text if ord(c) > 0x2E80))
base = 'U+0020-007E,U+00A0-00FF,U+2010-2027,U+2030-205E,U+2190-21FF,U+3000-30FF,U+FF00-FFEF,U+00A5'
uni = base + (',' + ','.join('U+%04X' % ord(c) for c in cjk) if cjk else '')
jp = ['CherryBombOne-Regular', 'MochiyPopPOne-Regular', 'ZenMaruGothic-Medium', 'ZenMaruGothic-Bold', 'KleeOne-Regular', 'KleeOne-SemiBold', 'Yomogi-Regular', 'HachiMaruPop-Regular', 'ZenKurenaido-Regular', 'ShipporiMinchoB1-Bold', 'DarumadropOne-Regular', 'YuseiMagic-Regular', 'MochiyPopOne-Regular', 'DelaGothicOne-Regular', 'KaiseiDecol-Bold']
latin = ['Fraunces-VF', 'Fraunces-Italic-VF', 'Caveat-VF', 'NanumPenScript-Regular', 'GochiHand-Regular', 'YoungSerif-Regular', 'DMSerifDisplay-Italic', 'BagelFatOne-Regular']
for n in jp + latin:
    src = os.path.join(SRC, n + '.ttf')
    if not os.path.exists(src): print('missing', n); continue
    u = uni if n in jp else 'U+0020-007E,U+00A0-024F,U+2010-2027,U+2030-205E,U+2190-21FF,U+00A5,U+20AC'
    subprocess.run([sys.executable, '-m', 'fontTools.subset', src, f'--unicodes={u}', '--flavor=woff2', '--layout-features=*', f'--output-file={os.path.join(OUT, n + ".woff2")}'], check=True)
    print(n, os.path.getsize(os.path.join(OUT, n + '.woff2')) // 1024, 'KB')
print(len(cjk), 'CJK chars')
