"""Dev/test only. Expose a packed release to the project's Chrome tests on localhost."""
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import sys,struct,json,urllib.parse,hashlib
dist=Path(sys.argv[1])
root=Path(sys.argv[2])/'Content'
port=int(sys.argv[3])
index={}
manifest=json.loads((root/'manifest.json').read_bytes())
disabled=set(sys.argv[4:])
for name,entry in manifest.items():
 if name in disabled:continue
 path=root/(name+'.hmp')
 with path.open('rb') as f:
  assert entry['bytes']==path.stat().st_size
  assert hashlib.file_digest(f,'sha256').hexdigest()==entry['sha256']
  f.seek(0)
  magic,n=struct.unpack('<4sI',f.read(8))
  assert magic==b'HMP1' and 0<n<=250000
  chunks={}
  for i in range(n):
   key=f.read(int.from_bytes(f.read(2),'little')).decode()
   offset,length=struct.unpack('<qI',f.read(12))
   assert 0<length<=67108864 and key not in index
   index[key]=(path,offset,length)
   assert chunks.setdefault(offset,length)==length
  assert len(chunks)==entry['files']
  start=f.tell()
  for offset,length in sorted(chunks.items()):
   assert offset==start
   start+=length
  assert start==entry['bytes']
packlist=json.dumps([s for s in manifest if s not in disabled])
html=(dist/'index.html').read_text('utf8').replace('<head>','<head><script>window.nhlDesktop=true;window.hmPackSizes='+json.dumps({k:v['bytes'] for k,v in manifest.items() if k not in disabled})+';window.hmPacks='+packlist+';</script>').encode()
formats={'js':'text/javascript','css':'text/css','webp':'image/webp','woff2':'font/woff2','png':'image/png','svg':'image/svg+xml','json':'application/json','jpg':'image/jpeg','wav':'audio/wav','glb':'model/gltf-binary','mp3':'audio/mpeg'}
class Local(BaseHTTPRequestHandler):
 def do_GET(self):
  key=urllib.parse.unquote(urllib.parse.urlsplit(self.path).path.lstrip('/'))
  if key in ['','index.html']: data=html;kind='text/html; charset=utf-8'
  elif key in index:
   path,at,size=index[key]
   with path.open('rb') as f:
    f.seek(at)
    data=f.read(size)
   kind=formats.get(key.split('.')[-1],'application/octet-stream')
  else:
   self.send_error(404)
   if 'favicon' not in key:print("Missing",key[:125],flush=True)
   return
  self.send_response(200)
  self.send_header('Content-Type',kind)
  self.send_header('Content-Length',str(len(data)))
  self.end_headers()
  try:self.wfile.write(data)
  except (BrokenPipeError,ConnectionError):pass
 def log_message(self,*a):pass
print('OK',len(index),packlist,flush=True)
if port:
 ThreadingHTTPServer.request_queue_size=128
 ThreadingHTTPServer(('127.0.0.1',port),Local).serve_forever()

