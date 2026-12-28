from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
F='/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf'
T=['claude term\n\n> _','> hello\n\nhello! what\nshall we make?\n> _','thinking...','[x] eggs\n[x] flour\n[ ] butter\n[ ] you','> are you\n  awake\n\nyes.\n> _','while hungry:\n  bake()\n  eat()\n> _','good night,\nworld\n> _','1 + 1 = 2\n2 + 2 = 4\ncake = cake\n> _']
import os
o='assets_src/claude/work'
for i,t in enumerate(T):
    a=Image.new('RGB',(436,308),(26,12,5)); d=ImageDraw.Draw(a); d.multiline_text((30,40),t,font=ImageFont.truetype(F,46 if i in(0,2) else 40),fill=(255,176,84),spacing=8); b=np.asarray(a.filter(ImageFilter.GaussianBlur(7))).astype(float); x=np.asarray(a).astype(float)+b*.8+np.array([38,18,6]); y,z=np.mgrid[0:308,0:436]; v=1-.75*np.clip(((z/218-1)**2+(y/154-1)**2)/1.7,0,1)**1.5; Image.fromarray(np.clip(x*v[...,None],0,255).astype(np.uint8)).save(f'{o}/scr{i}.png')
