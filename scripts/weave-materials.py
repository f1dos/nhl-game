"""Bake periodic material maps. RGB channels are independent scalar fields, never sRGB."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter as blur

folder=Path(sys.argv[1])/'Gear'
folder.mkdir(exist_ok=True,parents=True)
rng=np.random.default_rng(14015)
def wave(n,period):
    v=rng.standard_normal((n,n),dtype='f')
    if period>=1:v=blur(v,period,mode='wrap',truncate=3)
    return (v-v.mean())/v.std()
def coords(n):
    s=np.arange(n,dtype='f')/n
    return s[None,:],s[:,None]
def export(name,*channels):
    tex=np.stack([np.clip(c+.5,0,255).astype('uint8') for c in channels],2)
    Image.fromarray(tex).save(folder/(name+'.png'),compress_level=4)
    print(name,tex.shape,flush=True)
def jersey(n):
    # A 0.96 m jacquard sample. Alternate needle rows close toward the loop heads.
    x,y=coords(n)
    warp=wave(n,4)
    a=x*240+wave(n,8)*.026
    b=y*202+warp*.016
    a+=.19*np.sin(6.283185*b)
    dx=np.abs(a-np.round(a))
    dy=b-np.round(b)
    curl=np.abs(dx+.12*dy-.225)
    yarn=np.exp(-curl**2*92.)
    yarn*=.87+.13*np.cos(6.283185*b)
    tufts=wave(n,0)
    pores=np.exp(-14*dx**2-16*dy**2)
    knit=127+76*(yarn-yarn.mean())-68*(pores-pores.mean())+tufts*8
    # Second field is a perforated mesh insert. Third holds broad brushed nap.
    sx=120*x+np.sin(2*np.pi*y*68)*.48
    sy=136*y
    hole=(sx-np.rint(sx))**2+1.35*(sy-np.rint(sy))**2
    mesh=1/(1+np.exp(np.clip((hole-.043)*94,-60,60)))
    nap=wave(n,12)*13+tufts*6+wave(n,2)*12
    export('interlock',knit,128-115*(mesh-mesh.mean()),128+nap)
def hard(n):
    x,y=coords(n)
    leather=wave(n,3)
    embossed=127+wave(n,1)*18+np.maximum(-2,leather)*19+wave(n,0)*7
    a=2*np.pi*96*(x+y)
    b=2*np.pi*96*(y-x)
    tow=128+38*np.cos(a)*np.sin(b)+24*np.sin(6*a)*np.sin(b)+27*np.sin(6*b)*np.cos(a)
    chips=Image.new("L",(n,n),128)
    pen=ImageDraw.Draw(chips)
    for i in range(4300):
        u,v=rng.uniform(size=2)*n
        x1,y1=rng.normal(size=2)*[33,15]
        c=int(rng.uniform(29,117))
        for px in (-n,0,n):
            for py in (-n,0,n):
                pen.line((u+px,v+py,u+x1+px,v+y1+py),c,1)
                pen.line((u+px,v+py+1,u+x1+px,v+y1+py+1),244-c//2,1)
    export('shell',embossed,tow,np.array(chips,dtype='f')+wave(n,1)*4)
def skin(n):
    # Height, vascular warmth and follicles. No facial landmarks in this layer.
    fine=wave(n,1)
    pores=np.maximum(wave(n,2)-.76,0)
    folds=wave(n,6)
    heat=wave(n,22)
    roots=np.abs(wave(n,1.3))
    export('complexion',134+fine*12+folds*9-pores*42,
           128+heat*21+wave(n,6)*13+folds*6,
           135-93*np.maximum(roots-1.6,0)+fine*4)
hard(2048)
skin(2048)
jersey(4096)

