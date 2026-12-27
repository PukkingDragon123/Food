"""The café's own cookies, one by one, raw to golden: the little row that bakes in every progress bar.
    needs tools/drive.cjs on the game (?play=1&hold);  python3 tools/ui/cookies_row.py  ->  assets_src/ui/out/ck_<bear|bunny|cat>_<raw|half|done>.png"""
import subprocess, json, base64, os, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..'); OUT = os.path.join(ROOT, 'assets_src/ui/out'); N = 384
def shot(dish, i, bake, turn):
    js = "(async()=>window.game.portrait('%s',{w:%d,h:%d,tilt:1.30,turn:%s,fov:14,pad:1.12,only:%d,bake:%s}))()" % (dish, N, N, turn, i, bake)
    f = os.path.join(OUT, 'ck.bin'); subprocess.run(['node', 'tools/drive.cjs', 'save', f, js], cwd=ROOT, check=True, capture_output=True, timeout=120); a = np.fromfile(f, np.float16); os.remove(f); return a.reshape(N, N, 4).astype(np.float32)[::-1]
def develop(a, ev=1.0):
    al = np.clip(a[..., 3:], 0, 1); c = a[..., :3] / np.maximum(al, 1e-3) * ev; c = np.where(c < 0.72, c, 0.72 + (1 - np.exp(-(c - 0.72) / 0.28)) * 0.28); s = np.where(c < 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - 0.055); return (np.clip(np.concatenate([s[..., ::-1], al], -1), 0, 1) * 255).astype(np.uint8)
if __name__ == '__main__':
    for name, i in (('bear', 4), ('bunny', 2), ('cat', 1)):
        for stage, b in (('raw', 0.0), ('half', 0.45), ('done', 1.0)): cv2.imwrite(os.path.join(OUT, f'ck_{name}_{stage}.png'), develop(shot('bear', i, b, 0), 0.86))
