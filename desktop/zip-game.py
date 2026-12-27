"""Create a portable self-contained Windows distribution, verifying the shipped bytes."""
from pathlib import Path
import zipfile,sys,json,hashlib,os,struct
root=Path(sys.argv[1])
archive=Path(sys.argv[2])
name='Hockey-Manager-27-Win64'
exe=root/'Hockey-Manager-27.exe'
table=root/'Content'/'manifest.json'
manifest=json.loads(table.read_bytes())
def sha(path):
 with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
files=[exe,table,*sorted((root/'Licenses').glob('*.txt'))]
readme=root/'README.txt'
if readme.is_file():files.append(readme)
assert exe.stat().st_size>500000 and len(files)>=4
checksums={p:sha(p) for p in files}
for k,row in manifest.items():
 p=root/'Content'/(k+'.hmp')
 assert p.stat().st_size==row['bytes']
 files.append(p)
 checksums[p]=row['sha256']
partial=archive.with_suffix(archive.suffix+'.tmp')
with zipfile.ZipFile(partial,'w',allowZip64=True) as z:
 for p in files:
  # Images, GLBs and sound masters are already encoded. Only deflate packs
  # for which it saves download time vs decompression during installation.
  method=zipfile.ZIP_STORED if p.stem in ('Media','Rinks','Alumni','Fonts','Gear','Ice') else zipfile.ZIP_DEFLATED
  z.write(p,name+'/'+p.relative_to(root).as_posix(),compress_type=method,compresslevel=3 if method==zipfile.ZIP_DEFLATED else None)
  print('packed',p.name,z.fp.tell(),flush=True)
with zipfile.ZipFile(partial,'r') as z:
 assert len(z.infolist())==len(files)
 for p in files:
  with z.open(name+'/'+p.relative_to(root).as_posix(),'r') as fp:
   digest=hashlib.file_digest(fp,'sha256').hexdigest()
   if digest!=checksums[p]:raise ValueError('Archive mismatch '+str(p))
os.replace(partial,archive)
print(json.dumps(dict(packs=len(manifest),files=sum(p['files'] for p in manifest.values()),bytes=sum(f.stat().st_size for f in files),zip=archive.stat().st_size,sha256=sha(archive),exe=sha(exe))))

