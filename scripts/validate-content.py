"""Verify the assembled optional content library prior to building a full release."""
from pathlib import Path
import json,sys,struct,hashlib,zlib
import numpy as np
from PIL import Image
import soundfile as sf
from collections import Counter
root=Path(sys.argv[1])
def read(p):return json.loads((root/p).read_bytes())
clubs=read('clubs.json')
unique={c['id'] for c in clubs}
assert len(clubs)==len(unique)
print('Clubs',len(clubs),'leagues',len({c['league'] for c in clubs}),flush=True)
files=Counter()
def photo(path,ratio=None):
 with Image.open(root/path) as f:
  assert min(f.size)>=24 and f.format in ['JPEG','PNG','WEBP'],path
  if ratio:assert abs(f.width/f.height-ratio)<.03,(path,f.size)
  f.load()
  files[f.format]+=1
def audio(path):
 a,sr=sf.read(root/path,dtype='float32')
 assert sr==32000 and np.isfinite(a).all() and len(a)>sr*.08 and .07<np.max(abs(a))<=.91,path
 files['WAV']+=1
def checkmap(m):
 p=Path(m)
 assert not p.is_absolute() and '..' not in p.parts
 a,*tail=p.parts
 return Path(a.title(),*tail)
stalls=any((root/'Rinks').glob('*-stall.webp'))
if (root/'Rinks/lockers.json').exists():
 layout=read('Rinks/lockers.json')
 assert set(layout)==unique
 for club,boxes in layout.items():
  assert 6<=len(boxes)<=22 and all(0<x<100 and 0<y<100 and w>0 and h>0 for _,x,y,w,h in boxes),club
if (root/'Gear'/'relief').is_dir():
 profiles=json.loads((Path(__file__).resolve().parents[1]/'src/assets/match-night/player-faces.json').read_bytes())['profiles']
 for pid in profiles:
  name=root/'Gear'/'relief'/(pid+'.png')
  with Image.open(name) as f:
   assert f.mode=='RGBA' and f.size==(512,512) and f.format=='PNG',name
   for low,high in f.getextrema():assert high-low>12,name
   files['PNG']+=1
 print('Skin plates',len(profiles),flush=True)
if (root/'Ice').is_dir():
 seen=set()
 for club in clubs:
  file=root/'Ice'/(('_' if club['id']=='CON' else '')+club['id']+'.bin')
  sheet=zlib.decompress(file.read_bytes())
  assert len(sheet)==4096*1772*2,file
  field=np.frombuffer(sheet,dtype=np.uint8).reshape(-1,2)
  assert (field.max(axis=0)>100).all(),file
  digest=hashlib.sha256(sheet).digest()
  assert digest not in seen,file
  seen.add(digest)
 print('Ice surfaces',len(seen),flush=True)
for club in clubs:
 tag=club['id']
 photo('Rinks/'+tag+'-ice.jpg',4096/1772)
 photo('Rinks/'+tag+'-led.png',4096/192)
 photo('Rinks/'+tag+'-room.webp',16/9)
 if stalls:photo('Rinks/'+tag+'-stall.webp',5/4)
 photo('Gear/keeper/'+('_' if tag=='CON' else '')+tag+'.png',2)
 audio('Sound/horn-'+tag+'.wav')
for key in ['brake','stride','drive','carve','roar','seats','hit','trap','shot','pass','wall','glass','mitt','gasp','net','draw','pad','bench']:audio('Sound/'+key+'.wav')
for key in ['complexion','interlock','shell']:photo('Gear/'+key+'.png',1)
clips=read('Motion/clips.json')
binary=(root/'Motion/movements.bin').read_bytes()
track=np.frombuffer(binary,dtype='<i2').reshape(len(clips['actions']),clips['profiles'],clips['samples'],12).astype('int32')
assert len({row.tobytes() for act in track for row in act})==len(clips['actions'])*clips['profiles']
assert np.max(abs(track))<=1300 and np.max(abs(np.diff(track,axis=2)))<180
assert np.max(abs(track[:,:,0,:]-track[:,:,-1,:]))<=1
print('Animation',track.shape,'peak magnitude & step',np.max(abs(track)),np.max(abs(np.diff(track,axis=2))),flush=True)
seasons=read("History/seasons.json")
ids=set();rows=0
for s in seasons:
 codes={c['code'] for c in s['clubs']}
 assert len(codes)==len(s['clubs'])
 assert not s['champ'] or s['champ'] in codes
 for c in s['clubs']:
  assert c['roster']
  roster=read('History/'+str(s['y'])+'-'+c['code']+'.json')
  assert roster and all(len(rec)==12 for rec in roster)
  ids.update(a[0] for a in roster);rows+=len(roster)
 if s['final']:
  _,a,w,l,b=s['final']
  assert (a if w>l else b)==s['champ']
  for m in s['series']:assert m[1] in codes and m[4] in codes,(s['y'],m)
assert ids==set(a[0] for a in read('History/leaders.json'))
splits=0;registry=set()
for k in range(128):
 batch=read('History/careers/'+str(k)+'.json')
 registry.update(int(x) for x in batch)
 for uid,arr in batch.items():
  assert int(uid)%128==k
  splits+=len(arr)
assert registry==ids and rows==splits
print('Archive',len(seasons),'champions',sum(bool(s['champ']) for s in seasons),'brackets',sum(bool(s['final']) for s in seasons),'players',len(registry),'splits',splits,flush=True)
media=read('Media/directory.json')
alumni=read('Alumni/photos.json')
for i,name in enumerate(sorted(set(media.values())|set(alumni.values()))):
 photo(checkmap(name))
 if i%1000==0:print('Images',i,flush=True)
print('Verified',files,'alumni',len(alumni),'links',len(media),flush=True)
if '--audit' not in sys.argv:
 (root/'library.ready').write_text(json.dumps({'clubs':len(clubs),'players':len(registry),'checked':dict(files)}),'utf8')

