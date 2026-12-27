"""Bake a full-sheet frost field, skate grooves and one LED marquee per building."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import math,sys,random,json,time
import numpy as np
root=Path(sys.argv[1])
folder=root/'Rinks'
folder.mkdir(exist_ok=True)
clubs=json.loads((root/'clubs.json').read_text('utf8'))
W=4096
H=1772
def col(s):return tuple(bytes.fromhex(s.lstrip('#')))
def letters(plate,text,rect,cap,ink,lean=True):
 f=ImageFont.truetype('C:/Windows/Fonts/arialbi.ttf' if lean else 'C:/Windows/Fonts/arialbd.ttf',cap)
 x,y,w,h=rect
 l,t,r,b=f.getbbox(text)
 if r==l or b==t:return
 alpha=Image.new("L",(r-l+6,b-t+6))
 ImageDraw.Draw(alpha).text((3-l,3-t),text,font=f,fill=255)
 scale=min(w/alpha.width,h/alpha.height)
 tw,th=int(scale*alpha.width),int(scale*alpha.height)
 alpha=alpha.resize((tw,th),Image.Resampling.LANCZOS)
 plate.paste(ink,(int(x+(w-tw)/2),int(y+(h-th)/2),int(x+(w-tw)/2)+tw,int(y+(h-th)/2)+th),alpha)
def make(c):
 tag=c["id"]
 target=folder/(tag+"-ice.jpg")
 if target.exists() and (folder/(tag+'-led.png')).exists():return
 palette=c["colors"]
 base=col(palette[0]);accent=col(palette[1])
 if min(base)>168:base=col(c['rink']['seats'])
 if sum(abs(x-y) for x,y in zip(base,accent))<112:accent=(235,242,244)
 rng=random.Random(tag+'ice')
 npgen=np.random.default_rng(rng.getrandbits(30))
 im=Image.new('L',(W,H),243)
 dr=ImageDraw.Draw(im)
 # Following the long runs of a resurfacer, with slight overlaps at the edges of each pass.
 for j in range(13):
  y=round((j+.5)*H/13)
  dr.rectangle((0,y-68,W,y+68),241+rng.randrange(-2,4))
  for off in range(-65,67):
   if rng.random()<.30:
    dr.line((0,y+off,W,y+off),rng.randint(234,246),1)
 for side in (-1,1):
  for j in range(520):
   r=rng.uniform(18,640);start=rng.uniform(-180,180)
   x=W/2+side*rng.uniform(1300,1740);y=H/2+rng.uniform(-390,390)
   dr.arc((x-r,y-r,x+r,y+r),start,start+rng.uniform(7,42),rng.randint(210,254),rng.randint(1,2))
 for j in range(8800):
  angle=rng.uniform(0,math.tau)
  length=rng.uniform(18,301);x,y=rng.uniform(0,W),rng.uniform(0,H)
  if j%5==1:
   x=W/2+rng.choice([-1,1])*(W*.41+rng.gauss(0,75))
   y=H/2+rng.gauss(0,93)
   angle=math.pi/2+rng.uniform(-.7,.7);length*=.4
  delta=rng.uniform(-.25,.25)
  px=math.cos(angle)*length;py=math.sin(angle)*length
  pts=[(x+px*u/9+py*delta*u*(9-u)/81,y+py*u/9-px*delta*u*(9-u)/81) for u in range(10)]
  dr.line(pts,rng.randint(185,235),1 if j%7 else 2)
  if j%3==0:dr.line([(u+1,v+1) for u,v in pts],255,2)
 # Paint neutral zone marks outside the blue lines and keep both slot lanes readable.
 for side in (-1,1):
  for sign in (-1,1):
   ix=int(W/2+side*391);iy=int(H/2+sign*357)
   for j in range(3):
    left=ix-90+j*27
    dr.polygon([(left-11,iy+20),(left+6,iy-20),(left+23,iy-20),(left+6,iy+20)],183 if j==0 else 204)
   letters(im,tag,(ix-18,iy-24,115,48),64,186)
 # Keep the sheet bright. Small-scale tonal variation becomes a diffuse ice component in the existing map.
 arr=np.asarray(im,dtype=np.int16)
 crystals=npgen.integers(-5,6,(H,W),dtype=np.int16)
 Image.fromarray(np.clip(arr+crystals,0,255).astype('uint8')).save(target,'JPEG',quality=92,optimize=True)
 # Wide LED artwork. Accent bars are staggered by club; scan rows are baked at native resolution.
 led=Image.new('RGB',(4096,192),(10,15,28))
 d=ImageDraw.Draw(led)
 slope=rng.choice([-88,62,94])
 for a in range(4096):
  s=(.34+.66*abs(math.sin((a+212)/2048*math.pi)))
  d.line((a,0,a,192),tuple(round(.85*s*x+7) for x in base))
 for start in [-37,1880,3979]:
  for j in range(6):
   dx=start+round(36*j);w=25 if j in [1,2] else 11
   d.polygon([(dx,190),(dx+slope,1),(dx+slope+w,1),(dx+w,190)],accent if j%2 else (219,230,252))
 band=(224,238,250)
 d.rectangle((0,0,4096,7),accent)
 d.rectangle((0,183,4096,191),accent)
 name=c['name'] if c['city'] in c['name'] else c['city']+" "+c['name']
 letters(led,name.upper(),(234,19,1590,147),154,band)
 letters(led,c['rink']['name'].upper(),(2188,25,1690,134),140,band,False)
 for row in range(2,192,6):d.line((0,row,4096,row),(32,34,41))
 led.save(folder/(tag+'-led.png'),optimize=True)
for i,c in enumerate(clubs):
 make(c)
 if i%10==0:print(i,c['id'],flush=True)

