"""Blender background renderer for the individual player stall.
The centre jersey is blank so the save roster, not the database, owns the nameplate.
"""
import bpy,json,sys,random,time
from pathlib import Path
args=sys.argv[sys.argv.index('--')+1:]
root=Path(args[0])
dest=root/'Rinks'
dest.mkdir(exist_ok=True)
clubs=json.loads((root/'clubs.json').read_text('utf8'))
sc=bpy.data.scenes['HM | Match night']
sc.render.use_persistent_data=True
sc.cycles.max_bounces=3
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=2
sc.cycles.use_adaptive_sampling=True
if 'gpu' in args:
 pref=bpy.context.preferences.addons['cycles'].preferences
 pref.compute_device_type='CUDA'
 pref.refresh_devices()
 for device in pref.devices:device.use=device.type=='CUDA'
 assert any(d.use for d in pref.devices)
 sc.cycles.device='GPU'
sc.render.image_settings.quality=97
def tint(name,c,rough=None):
 c=c.lstrip('#')
 bs=next(n for n in bpy.data.materials['HM.'+name].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 col=tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
 bs.inputs['Base Color'].default_value=col
 if rough:bs.inputs['Roughness'].default_value=rough
def paint(club):
 rng=random.Random(club['id'])
 a,b=club['colors'][:2]
 tint('Sweater',a)
 tint('Helmet',a,.16)
 tint('Accent',b)
 tint('Leather',rng.choice(['#1c2432','#19191f','#2b1f1b',a]))
 tint('Cabinet',rng.choice(['#1e2130','#242629','#1a1b22']))
 for o in sc.objects:
  if o.type=='FONT' and o.parent:
   slot=int(o.parent.name[-2:])
   if o.name.startswith('HM.27') and o.data.size>.06:
    slots=club['players']
    code=str(slots[(0 if slot==2 else 1)%len(slots)]) if slots else str(slot)
    if o.data.size<.25:
     o.data.body=club['id']+'    /    '+code
     o.scale.x=.94
    else:o.data.body=code
   if o.name.startswith('HM.HOCKEY'):
    o.data.body=club['city'].upper()
    o.scale.x=min(1.,9/max(1,len(o.data.body)))
  if o.name.startswith('HM.Key'):
   o.data.energy=rng.uniform(53,78)
  if o.name.startswith('HM.Kicker'):
   o.data.energy=rng.uniform(33,50)
  if o.name.startswith("HM.BayLight"):
   o.data.energy=rng.uniform(3.2,5.6)
order=sorted(clubs,key=lambda c:(c['id'] not in ['TOR','BOS','PIT'],c['league']!='NHL',c['id']!='TOR'))
if 'reverse' in args:order.reverse()
for club in order:
 name=club['id']
 if len(args)>1 and 'only' in args and name not in args:continue
 path=dest/(name+'-stall.webp')
 if path.exists():continue
 full=club['league']=='NHL'
 sc.render.resolution_x=2150 if full else 1550
 sc.render.resolution_y=int(sc.render.resolution_x*.8)
 sc.render.resolution_percentage=100
 sc.cycles.samples=4 if full else 3
 if 'test' in args:
  sc.render.resolution_percentage=48;sc.cycles.samples=3
  path=root/'trial-stall.png';sc.render.image_settings.file_format='PNG'
 st=time.time()
 paint(club)
 sc.render.filepath=str(path)
 bpy.ops.render.render(scene=sc.name,write_still=True)
 print('STALL',name,path.stat().st_size,round(time.time()-st,2),flush=True)
 if 'test' in args:break
