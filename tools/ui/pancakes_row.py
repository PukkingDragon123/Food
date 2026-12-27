"""The four faces of a cake on the griddle, for the dial: batter, first bubbles, open holes, turned and golden.
    needs tools/drive.cjs on the game;  python3 tools/ui/pancakes_row.py  ->  assets_src/ui/out/pan_<0..3>.png ;  then  node tools/ui/pack.mjs pan"""
import subprocess, os, numpy as np, cv2
from cookies_row import develop, ROOT, OUT
N = 420
if __name__ == '__main__':
    for i, a in enumerate(('0.12, 0.12, 0, 0', '0.52, 0.50, 0, 0', '0.95, 0.90, 0, 0', '0.94, 0.95, 0.5, 1')):
        js = "(async()=>{const m=await import('/src/dev/pancakes.js'),c=m.row(window.game,[[%s]],new THREE.Vector3());c.removeFromParent();return window.game.portrait(c,{w:%d,h:%d,tilt:0.98,turn:0.4,fov:14,pad:1.08,bare:false})})()" % (a, N, N)
        f = os.path.join(OUT, 'pan.bin'); subprocess.run(['node', 'tools/drive.cjs', 'save', f, js], cwd=ROOT, check=True, capture_output=True, timeout=120); p = np.fromfile(f, np.float16); os.remove(f)
        cv2.imwrite(os.path.join(OUT, f'pan_{i}.png'), develop(p.reshape(N, N, 4).astype(np.float32)[::-1], 0.92))
