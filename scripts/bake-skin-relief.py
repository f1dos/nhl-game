"""Bake per-head signed micro slopes, cavities and gloss in neutral material space.
All fields come from the game's registered geometry, not lit colour photography.
"""
import numpy as np
from pathlib import Path
from scipy.ndimage import gaussian_filter as blur
from PIL import Image
import struct,json,sys,time
path=Path(__file__).resolve().parents[1]/'src/assets/match-night'
root=Path(sys.argv[1])/'Gear'/'relief'
root.mkdir(exist_ok=True,parents=True)
meta=json.loads((path/'player-faces.json').read_bytes())
data=(path/'player-heads.bin').read_bytes()
count,tr=struct.unpack_from('<HH',data)
heads=np.frombuffer(data,dtype=np.uint8,offset=4+2*tr).reshape((-1,count,5))
assert len(heads)==len(meta['profiles'])
size=512
Y,X=np.ogrid[0:size,0:size]
X=X.astype('f')*(255/(size-1));Y=Y.astype('f')*(255/(size-1))
def field(id,tile):
 rng=np.random.default_rng(int(id) if id.isdecimal() else int.from_bytes(id.encode('utf8'),'little'))
 p=heads[tile,:,3:].astype('f')
 beard,_,_,smile=[n/255 for n in meta['features'][tile]]
 def ramp(v):return np.clip(v,0,1)
 def bump(x,y,w,d):
  return np.exp(-((X-x)/w)**2-((Y-y)/d)**2)
 def ridge(x,d):
  f=np.clip(x/d,-9,9)
  return np.exp(-f*f)
 def noise(s=0):
  a=rng.standard_normal((size,size),dtype='f')
  if s:a=blur(a,s)
  return a/max(.001,a.std())
 lx,ly=p[13]*.5+p[14]*.5
 low=p[152,1]
 apex=p[1]
 # millimetres of normal displacement; landmarks are already part of the coarse mesh.
 geo=np.zeros((size,size),'f')
 oil=bump(apex[0],apex[1]-10,20,38)
 cavity=np.zeros_like(geo)
 beardField=np.zeros_like(geo)
 eyebrows=np.zeros_like(geo)
 for side,outer,inner,lower,brow,flank,cheek,angle,corner,nostril in [
  (-1,33,133,145,105,234,50,172,61,98),(1,263,362,374,334,454,280,397,291,327)]:
  mx,my=.5*p[outer]+.5*p[inner]
  w=abs(p[inner,0]-p[outer,0])
  ex=(X-mx)*side
  # Visible skin beneath the eye and the edge of the bony orbit.
  u=(ex/max(13,w*.54))
  half=ramp(1.7-np.abs(u)*1.25)
  axis=p[lower,1]+.5-3*u*u+.48*u
  line=Y-axis
  shell=ridge(line-3.1,2.4)*half
  groove=ridge(line-5.3,1.08)*half
  lid=ridge(line+10,1.4)*half
  geo+=.42*shell-.17*groove-.23*lid
  cavity-=.34*groove+.42*lid
  cx,cy=p[cheek]
  high=bump(cx+side*2,cy-11,23,21)
  geo+=.82*high-.67*bump(cx+side*5,cy+21,21,24)
  oil+=.52*high
  bx,by=p[brow]
  browline=Y-by-.012*(X-bx)**2
  mask=ridge(browline,5.1)*ridge(X-bx,23)
  eyebrows+=mask
  geo+=.38*mask-.74*bump(mx,my,23,8)
  cavity-=.21*bump(mx,my-6,21,6)
  # Inward pressure at the nose wing, outward roll on the cheek.
  nx,ny=p[nostril]
  kx,ky=p[corner]
  along=ramp((Y-ny)/max(10,ky-ny))
  bend=(X-nx-(kx-nx)*along)*side-4-4.9*np.sin(2.84*along)
  fade=ramp((Y-ny+5)/12)*ramp((ky+7-Y)/15)
  geo+=fade*(.51*ridge(bend-3.4,4.2)-.21*ridge(bend,1.25))*(.81+.22*smile)
  cavity-=.27*ridge(bend,1.4)*fade
  wing=bump(nx-2*side,ny-3,6,6)
  nost=bump(nx-6*side,ny+1,4,2.4)
  geo+=.47*wing-.93*nost
  cavity-=.68*nost
  ax,ay=p[angle]
  path=ky+.37*(kx-X)*side+3.1*np.cos(X*.109)
  beardField+=ramp((Y-path+4)/9)*ramp(((X-kx)*side+4)/9)*bump(ax,ay-9,48,53)
  beardField+=.86*bump(.45*lx+.55*kx,ly-10,15,4.6)
  geo+=.37*bump(ax,ay,23,28)
  # Two to three diverging lines at the outside corner, with variation by head.
  for j in range(3):
   a=side*(X-p[outer,0])
   f=ramp(a/9)*ramp((26-a)/19)
   crease=ridge(Y-p[outer,1]-a*(.21*j-.12)-1.9*j,.59)
   geo-=.106*crease*f
   cavity-=.16*crease*f
 beardField=ramp(beardField+1.23*bump(lx,low-22,53,24))
 lip=bump(lx,ly,31,9)
 beardField*=1-ramp(lip*2)
 beardField*=.22+.78*beard
 # Fine trabecular skin grain, shallow pits, short angled follicles and
 # a separate oil field. Stable UV-space seeds permit regeneration by player.
 slow=noise(5)
 ridges=noise(.85)
 micro=noise()
 field=blur((micro>1.82).astype('f'),.64)
 follicle=blur((micro<-2.06).astype('f'),(.91,.42))
 follicle+=.83*np.roll(follicle,(2,1),axis=(0,1))
 pores=field*(.67+.55*oil)
 hair=ramp((.88*beardField+eyebrows)*(.96+.15*slow))
 geo+=.032*slow+.038*ridges+.013*micro-.29*pores+.38*hair*follicle
 geo+=.35*bump(lx,ly+8,15,3.8)-.43*bump(lx,ly+14,12,2.4)
 geo+=.38*bump(apex[0],apex[1],8,8)
 cavity-=.28*bump(lx,ly+14,14,2.3)
 cavity-=1.99*hair*follicle+.79*pores
 # Signed gradients in chart coordinates. Pack linear UNORM8 with no gamma curve.
 dy,dx=np.gradient(geo)
 mask=ramp((X-1)/5)*ramp((254-X)/5)*ramp((Y-1)/9)*ramp((254-Y)/5)
 reflect=np.clip(.43+.31*oil+.064*ridges+.039*slow-.20*hair-.3*field+.16*lip,0,1)
 arr=np.stack([128+476*dx*mask,128+476*dy*mask,191+mask*(157*cavity+11*ridges+3*slow),255*reflect],axis=-1)
 return np.uint8(np.clip(arr+.5,0,255))
start=time.time()
for n,(id,record) in enumerate(sorted(meta['profiles'].items(),key=lambda entry:entry[1][0])):
 dest=root/(str(id)+'.png')
 if dest.is_file():continue
 arr=field(id,record[0])
 tmp=dest.with_suffix('.partial')
 Image.fromarray(arr).save(tmp,format='PNG',compress_level=2)
 tmp.replace(dest)
 if n%50==0:print(n,id,round(time.time()-start,1),dest.stat().st_size,flush=True)
print('done',len(list(root.glob("*.png"))))
