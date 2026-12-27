"""Harvest one portrait per player represented in the NHL season register.
Use only headshot links in the published roster. No fabricated image URLs."""
from pathlib import Path
import collections,requests,os,sys,hashlib,time,json,re
from PIL import Image
root=Path(sys.argv[1]);raw=root/'nhl'
folder=root/'Alumni'
folder.mkdir(exist_ok=True)
photos={};urls={};newer=set()
historic="--classics" in sys.argv
merge="--merge" in sys.argv
for u,k in json.loads((root/'Media/directory.json').read_bytes()).items():
 m=re.match('https://assets.nhle.com/mugs/nhl/[^/]+/[^/]+/([0-9]+).png$',u)
 if m:photos[m[1]]=k
for f in sorted(raw.glob('???????.json'),reverse=True):
 if not re.fullmatch(r'\d{4}[A-Z0-9]{3}',f.stem):continue
 modern=int(f.stem[:4])>=1998
 if not modern and not historic:continue
 rec=json.loads(f.read_bytes())
 for p in rec.get('skaters',[])+rec.get('goalies',[]):
  ident=str(p.get('playerId'))
  if modern:newer.add(ident)
  if historic and ident in newer:continue
  u=p.get('headshot','')
  if ident.isdigit() and u and u.startswith('https://assets.nhle.com/mugs/nhl/') and '/'+ident+'.png' in u:
   if ident not in photos:urls.setdefault(ident,u)
print(len(photos),len(urls),flush=True)
(F:=root/('classic-cache' if historic else 'alumni-cache')).mkdir(exist_ok=True)
s=requests.Session()
queue=sorted(urls.items(), key=lambda t:hashlib.sha256(t[0].encode()).hexdigest())
done={};stats=collections.Counter()
if (F/'data.json').exists():done=json.loads((F/'data.json').read_bytes())
for i,(ident,u) in enumerate([] if merge else queue):
 if ident in done:continue
 try:
  time.sleep(1.95 if historic else 1.48)
  r=s.get(u,timeout=(6,10));stats[str(r.status_code)]+=1
  if r.status_code==429:
   time.sleep(max(60,int(r.headers.get('Retry-After','60'))));continue
  if r.status_code==403:
   if stats['403']>=10:break
   continue
  if r.status_code==200 and len(r.content)<=3000000:
   f=F/(ident+'.png')
   f.write_bytes(r.content)
   with Image.open(f) as im:
    if min(im.size)<50 or im.format!='PNG':continue
    im.verify()
   done[ident]=hashlib.sha256(r.content).hexdigest()[:26]
  elif r.status_code in (404,410):done[ident]=''
 except Exception as e:stats[type(e).__name__]+=1
 if i%50==0:
  print(i,len(queue),len(done),stats,flush=True)
  (F/'data.json').write_text(json.dumps(done),'utf8')
if not merge:(F/'data.json').write_text(json.dumps(done),'utf8')
if historic and not merge:
 print('Classic candidates',len(done),stats,flush=True)
 sys.exit()
dirs={key:F for key in done}
if merge:
 earlier=root/'classic-cache'
 for key,hashcode in json.loads((earlier/'data.json').read_bytes()).items():
  if key not in done:dirs[key]=earlier;done[key]=hashcode
count=collections.Counter(done.values())
for ident,h in done.items():
 if h and count[h]==1:
  name=ident+'.png'
  if not (folder/name).exists():os.link(dirs[ident]/name,folder/name)
  photos[ident]='alumni/'+name
(folder/'photos.json').write_text(json.dumps(photos,separators=(',',':')),'utf8')
print(len(photos),stats,flush=True)

