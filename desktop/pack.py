"""Write the game content in independently seekable packs. No decompression during render."""
import argparse,hashlib,struct,os,shutil,json
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('dist',type=Path)
p.add_argument('dest',type=Path)
p.add_argument('--library',type=Path)
o=p.parse_args()
out=o.dest/'Content'
out.mkdir(parents=True,exist_ok=True)
shutil.copyfile(Path(__file__).with_name('README-portable.txt'),o.dest/'README.txt')
notices=o.dest/'Licenses'
notices.mkdir(parents=True,exist_ok=True)
for license in (Path(__file__).resolve().parents[1]/'src/assets/typography').glob('*-OFL.txt'):
    shutil.copyfile(license,notices/license.name)
packs={}
def put(pack,virtual,path):
    assert 0<path.stat().st_size<=64*1024**2,(virtual,path.stat().st_size)
    packs.setdefault(pack,{})[virtual]=path
for f in sorted((o.dist/'assets').iterdir()):
    if not f.is_file():continue
    pack='Core'
    if f.suffix in ['.glb','.bin']:pack='Models'
    if f.suffix in ['.hdr','.png','.jpg','.webp','.svg','.gif']:pack='Textures'
    if f.suffix=='.wav':pack='Audio'
    if f.suffix=='.woff2':pack='Fonts'
    if f.name.startswith('pre-career-'):pack='Database'
    if f.name.startswith('teamKit-'):pack='Uniforms'
    if f.suffix=='.js' and len(f.name.split('-')[0])==2:pack='Languages'
    put(pack,'assets/'+f.name,f)
if o.library:
    for folder in ('History','Media','Sound','Rinks','Motion','Gear','Alumni','Ice','Banners'):
        d=o.library/folder
        if not d.exists():continue
        allowed=None
        if folder=='Alumni':
            allowed={'alumni/photos.json',*json.loads((d/'photos.json').read_bytes()).values()}
        for f in sorted(d.rglob('*')):
            if f.is_file() and f.name!='directory.json' and not f.name.startswith('.'):
                virtual=folder.lower()+'/'+f.relative_to(d).as_posix()
                # The Connecticut club ID is reserved by Windows. Only the
                # physical bake uses an underscore. URLs and game saves use CON.
                if virtual in {'banners/_CON.jpg','gear/keeper/_CON.png','ice/_CON.bin'}:
                    virtual=virtual.replace('/_CON.', '/CON.')
                if allowed is None or virtual in allowed:put(folder,virtual,f)
        if folder=='Media':
            # URL keys stay compatible with existing careers. Images are never serialized into saves.
            for url,name in json.loads((d/'directory.json').read_text('utf8')).items():
                assert url.startswith('https://')
                put(folder,url,packs[folder][name])
inventory={}
for key,files in packs.items():
    # HMP1, count, { UTF-8 name length, name, byte offset, byte length }, payloads
    indexSize=8+sum(14+len(k.encode('utf8')) for k in files)
    offset=indexSize
    blocks={}
    path=out/(key+'.hmp')
    scratch=path.with_suffix('.tmp')
    with scratch.open('wb') as fp:
        fp.write(struct.pack('<4sI',b'HMP1',len(files)))
        for k,f in files.items():
            b=k.encode()
            size=f.stat().st_size
            if f not in blocks:
                blocks[f]=offset
                offset+=size
            fp.write(struct.pack('<H',len(b))+b+struct.pack('<qI',blocks[f],size))
        assert fp.tell()==indexSize
        for f,start in blocks.items():
            assert fp.tell()==start
            with f.open('rb') as src:shutil.copyfileobj(src,fp)
        assert fp.tell()==offset
    os.replace(scratch,path)
    with path.open('rb') as fp:sha=hashlib.file_digest(fp,'sha256').hexdigest()
    inventory[key]=dict(bytes=offset,files=len(blocks),sha256=sha)
    print(key,len(blocks),offset,flush=True)
(out/'manifest.json').write_text(json.dumps(inventory,indent=2),'utf8')
