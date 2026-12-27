"""Cache the still-image references from the roster database, without rewriting save data."""
import os,sys,requests,threading,concurrent.futures,hashlib,random,re,json,time
from pathlib import Path
from urllib.parse import urlparse
from collections import Counter,defaultdict
from PIL import Image
root=Path(sys.argv[1])
raw=root/'sources'
raw.mkdir(exist_ok=True,parents=True)
teams=json.loads(Path("src/data/world-2026-27.json").read_text("utf8"))
entries={}
for t in teams:
 for p in t["players"]:
  if len(p)>5 and isinstance(p[5],str): entries[p[5]]='players'
 if t.get('logo'):entries[t["logo"]]='logos'
for source in ['src/data/nhl-2026-27.ts','src/ui/portrait.ts','src/data/minor-leagues-2026-27.ts']:
 for u in re.findall(r'"(https://[^"\s]+)"',Path(source).read_text('utf8')):
  if ('/mugs/' in u and u.endswith('png')) or 'sidearmdev' in u or 'wmubroncos' in u:entries[u]='players'
  if '/logos/' in u:entries[u]='logos'
entries={k:v for k,v in entries.items() if k.startswith('https://') and not re.search('GBPTCMBQL5PTAM3CGVSGC|/anonym.*png',k)}
threads=threading.local()
sema={urlparse(u).hostname:threading.BoundedSemaphore(3) for u in entries}
def fetch(u):
 with sema[urlparse(u).hostname]:
  ident=hashlib.sha256(u.encode()).hexdigest()[:20]
  f=raw/ident
  try:
   if not f.exists():
    if not hasattr(threads,"s"):threads.s=requests.Session()
    with threads.s.get(u,timeout=(6,10),stream=True) as r:
     if r.status_code!=200:return u,str(r.status_code)
     data=r.raw.read(16000001,decode_content=True)
     if len(data)>16000000:return u,'large'
     f.write_bytes(data)
    time.sleep(.11)
   with Image.open(f) as im:
    ext={'PNG':'png','JPEG':'jpg','WEBP':'webp'}.get(im.format)
    if not ext or min(im.size)<24 or im.width*im.height>20000000:raise ValueError()
    im.verify()
   return u,[ident,ext,hashlib.sha256(f.read_bytes()).hexdigest()[:24],f.stat().st_size]
  except Exception as e:
   if f.exists():f.unlink()
   return u,type(e).__name__
queue=list(entries)
random.Random(27).shuffle(queue)
results={}
with concurrent.futures.ThreadPoolExecutor(12) as pool:
 for i,(u,result) in enumerate(pool.map(fetch,queue)):
  results[u]=result
  if i%150==0:
   (root/'progress.json').write_text(json.dumps(results),'utf8')
   print(i,len(queue),sum(isinstance(x,list) for x in results.values()),round(sum(x[3] for x in results.values() if isinstance(x,list))/1e6),flush=True)
(root/'images.json').write_text(json.dumps(results),'utf8')
duplicates=Counter(x[2] for u,x in results.items() if isinstance(x,list) and entries[u]=='players')
pack=root/'Media'
pack.mkdir(exist_ok=True)
for category in ['players','logos']:(pack/category).mkdir(exist_ok=True)
listed={}
for u,v in results.items():
 if not isinstance(v,list):continue
 ident,ext,h,size=v
 if entries[u]=='players' and duplicates[h]>=3:continue
 rel=entries[u]+'/'+h+'.'+ext
 if not (pack/rel).exists():os.link(raw/ident,pack/rel)
 listed[u]='media/'+rel
(pack/'directory.json').write_text(json.dumps(listed,separators=(',',':')),'utf8')
print(Counter(entries[u] for u in listed),Counter(x for x in results.values() if isinstance(x,str)),flush=True)
