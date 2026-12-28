"""Photographs for the stone head (Poly Haven, CC0) made small enough to send: rock, bark, soil (relief in RG, roughness in B) and the plants as cut-outs. Leaf: ambientCG LeafSet014, CC0."""
import cv2,numpy as np,os
H=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); G=H+'/assets_src/giant/'; O=H+'/public/assets/giant/'; R=lambda p,f=1: cv2.imread(G+p,f)
def W(n,im,s,q=84): im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA); cv2.imwrite(O+n+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q]); print(n,os.path.getsize(O+n+'.webp')//1024,'KB')
for k,(t,s) in {'rock':('mossy_rock',2048),'bark':('bark_willow_02',1024),'soil':('forrest_ground_01',1024)}.items():
    T=f'textures/{t}/'; d=R(T+'diff.jpg'); W(k+'_d',d,s,86); n=R(T+'nor.jpg'); r=R(T+'rough.jpg',0); a=R(T+'ao.jpg',0) if os.path.exists(G+T+'ao.jpg') else np.full(r.shape,255,'u1'); a=cv2.resize(a,r.shape[::-1]); r=cv2.resize(r,n.shape[1::-1]); n=n.copy(); n[...,0]=r; W(k+'_n',n,s,88)      # red, green: relief; blue: how dull
for k,t in {'fern':'fern_02','moss':'moss_01'}.items():
    T=f'models/{t}/'; d=R(T+f'textures/{t}_diff_1k.jpg'); a=R(T+[f for f in os.listdir(G+T) if f.startswith('alpha')][0],0); a=cv2.resize(a,d.shape[1::-1]); m=(a>90).astype('u1'); f=d.copy()
    for _ in range(24): b=cv2.blur(f*m[...,None].astype('f4'),(5,5)); w=cv2.blur(m.astype('f4'),(5,5)); f=np.where(m[...,None]>0,f,np.where(w[...,None]>0,b/np.maximum(w,1e-3)[...,None],f)).astype('u1'); m=np.maximum(m,(w>0).astype('u1'))
    W(k,np.dstack([f,a]),1024,84)

# one leaf, cut out and stood up; what is outside it takes the colour of its edge
c = R('leaf_c.png'); o = R('leaf_o.png', 0); x, y, w, h = 817, 1070, 497, 914; c = c[y:y + h, x:x + w]; o = o[y:y + h, x:x + w]; k = (o > 120).astype('u1'); f = c.copy()
for _ in range(20): b = cv2.blur(f * k[..., None].astype('f4'), (5, 5)); q = cv2.blur(k.astype('f4'), (5, 5)); f = np.where(k[..., None] > 0, f, np.where(q[..., None] > 0, b / np.maximum(q, 1e-3)[..., None], f)).astype('u1'); k = np.maximum(k, (q > 0).astype('u1'))
cv2.imwrite(O + 'leaf.webp', cv2.resize(np.dstack([f, o]), (w * 2, h * 2), interpolation=cv2.INTER_CUBIC), [cv2.IMWRITE_WEBP_QUALITY, 88])
