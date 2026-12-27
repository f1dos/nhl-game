import bpy,json,sys,math,random,time
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
root=Path(args[0])
clubs=json.loads((root/'clubs.json').read_text('utf8'))
scene=bpy.data.scenes['HM | Match night']
cam=scene.camera
def tint(name,c,light=False):
 c=c.lstrip('#')
 bs=next(n for n in bpy.data.materials['HM.'+name].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 col=tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
 bs.inputs['Base Color'].default_value=col
 if light:bs.inputs['Emission Color'].default_value=col
def text(obj,value):obj.data.body=value
def configure(c):
 rng=random.Random(c['id'])
 a,b=c['colors'][:2]
 tint('Sweater',a);tint('Accent',b);tint('LED',b,True);tint('Helmet',a)
 tint('Leather',rng.choice(['#1c2432','#19191f','#2b1f1b',a]))
 for o in scene.objects:
  if o.type!='FONT':continue
  if o.parent is None:
   if o.name.startswith("HM.HOME ICE"):
    line=(c['city']+' '+c['name']).upper()
    text(o,line);o.scale.x=min(1.,23/len(line))
   if o.name=='HM.HM':text(o,c['id']);o.scale.x=.657
  if o.parent and o.data.body.isdigit():
   i=int(o.parent.name[-2:])
   ix=i if i<8 else i-2 if i<15 else i-3 if i<19 else (18 if i==19 else 19 if i==21 else 17)
   val=c['players'][ix%len(c['players'])] if c['players'] else ix+1
   text(o,str(val));o.scale.x=.91 if o.data.size>.25 else 1
  if o.parent and o.name.startswith('HM.HOCKEY'):
   text(o,c['city'].upper());o.scale.x=min(1,9/len(c['city']))
 for o in scene.objects:
  if o.name.startswith("HM.Bay"):
   o.scale.z=rng.uniform(.993,1.008)
  if o.type=='LIGHT':
   if o.name.startswith('HM.Sky'):o.data.energy=rng.uniform(140,225)
   if o.name.startswith('HM.Door'):o.data.energy=87
   if o.name.startswith('HM.Bank'):o.data.energy=85
 select=rng.choice([-1,1])*rng.uniform(.32,1.73)
 cam.location=(select,-4.65,rng.uniform(1.43,1.86))
 cam.rotation_euler=(Vector((0,2.77,1.18))-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.lens=rng.uniform(23,26)
folder=root/'Rinks'
folder.mkdir(exist_ok=True)
if 'rugs' in args:
 # Project the woven centre crest into the existing, club-specific views.
 layout={}
 for club in clubs:
  configure(club)
  bpy.context.view_layer.update()
  lens=cam.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(),x=1600,y=900)
  clip=lens@cam.matrix_world.inverted()
  # x points to camera right and v towards the near edge of the carpet.
  mid=clip@Vector((0,.24,.005,1))
  right=clip@Vector((1,0,0,0))
  near=clip@Vector((0,-1,0,0))
  # A perspective circle is an ellipse. Write an affine transform from
  # its projected principal diameters, retaining the camera's side shear.
  def spot(x,y):
   h=mid+right*x+near*y
   return Vector((800*(1+h.x/h.w),450*(1-h.y/h.w)))
  radius=1.258
  edge=[spot(radius*math.cos(i*math.pi/80),radius*math.sin(i*math.pi/80)) for i in range(160)]
  hi=min(edge,key=lambda v:v.y);lo=max(edge,key=lambda v:v.y)
  centre=(lo+hi)*.5
  rise=(lo-hi)*.5
  span=(max(v.x for v in edge)-min(v.x for v in edge))*.5
  width=math.sqrt(max(0,span*span-rise.x*rise.x))
  layout[club['id']]=[round(v,3) for v in [width,rise.x,rise.y,centre.x,centre.y]]
 Path(args[args.index('rugs')+1]).write_text(json.dumps(layout,separators=(',',':')),'utf8')
 sys.exit(0)
if 'markers' in args:
 # Reproduce the per-club camera and project the front of each bay.
 # A roster moves during a save, so export shirt numbers, never names.
 from bpy_extras.object_utils import world_to_camera_view
 def point(x,y,z):
  p=world_to_camera_view(scene,cam,loc.matrix_world@Vector((x,y,z)))
  return [round(100*p.x,3),round(100-100*p.y,3)]
 layout={}
 for club in clubs:
  configure(club)
  bpy.context.view_layer.update()
  markers=[]
  for obj in scene.objects:
   if obj.type!='FONT' or not obj.parent or obj.data.size<.25 or not obj.data.body.isdigit():continue
   loc=obj.parent
   x,y=point(0,-.19,1.28)
   if x<1 or x>99 or y<25 or y>70:continue
   x1,y1=point(-.38,-.19,1.80)
   x2,y2=point(.38,-.19,.76)
   if x2-x1<1:continue
   markers.append([int(obj.data.body),x,y,round(x2-x1,3),round(y2-y1,3)])
  layout[club['id']]=sorted(markers,key=lambda m:m[1])
  if club['id']=='TOR':print('TOR',layout['TOR'],flush=True)
 (folder/'lockers.json').write_text(json.dumps(layout,separators=(',',':')),'utf8')
 print('Marker ranges',min(map(len,layout.values())),max(map(len,layout.values())),flush=True)
 sys.exit(0)
club_order=sorted(clubs,key=lambda c:c['id']!='TOR')
# A second, optional worker can render the tail of a large library.
if 'gpu' in args:
 pref=bpy.context.preferences.addons['cycles'].preferences
 pref.compute_device_type='CUDA'
 pref.refresh_devices()
 for d in pref.devices:d.use=(d.type=='CUDA')
 if not any(d.use for d in pref.devices):raise RuntimeError('No CUDA device available')
 scene.cycles.device='GPU'
 club_order=[c for c in club_order if (c['league']!='NHL')==('world' in args)]
 club_order=club_order[-int(args[args.index('gpu')+1]):][::-1]
for c in club_order:
 if ('world' in args)!=(c['league']!='NHL'):continue
 path=folder/(c['id']+'-room.webp')
 if 'test' in args:
  path=root/'test-room.png'
  scene.render.resolution_percentage=50;scene.cycles.samples=3;scene.render.image_settings.file_format='PNG'
 elif path.exists():continue
 else:
  scene.render.resolution_percentage=85 if 'world' in args else 100
  scene.cycles.samples=4 if 'world' in args else 8
 configure(c)
 scene.render.filepath=str(path)
 bpy.ops.render.render(scene=scene.name,write_still=True)
 print('CLUBHOUSE',c['id'],path.stat().st_size,flush=True)
 if 'test' in args:break

