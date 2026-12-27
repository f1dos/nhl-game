# Blender 5.3 • original pro room. Does not edit the current scene or save over the open .blend.
import bpy, math, mathutils, random
from math import sin,cos,pi
from pathlib import Path
V=mathutils.Vector
def make_press(box,light,tube,mat,lathe,dark,steel,body,hero,thread,lamp,seats,shell,white,ash):
 # Front row position. A real stem, strain relief, isolation mount and a woven mic grille.
 def cable(name,points,r,m):
  c=bpy.data.curves.new(name,'CURVE')
  c.dimensions='3D';c.resolution_u=8;c.bevel_depth=r;c.bevel_resolution=3
  s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
  for b,p in zip(s.bezier_points,points):
   b.co=p;b.handle_left_type='AUTO';b.handle_right_type='AUTO'
  obj=bpy.data.objects.new(name,c)
  bpy.data.scenes['HM | Match night'].collection.objects.link(obj)
  c.materials.append(m)
 def spindle(name,base,direction,spec,m,n=52):
  part=lathe(name,[(0,0,t,r,r,0) for t,r in spec],[m],None,n)
  part.location=base
  part.rotation_euler=V(direction).to_track_quat('Z','Y').to_euler()
  return part
 def grille(head):
  # Two diagonal windings sit on a perforated dark capsule. The glints
  # come from the lights rather than a painted gradient.
  v=[];f=[]
  for sign in (-1,1):
   for j in range(52):
    first=len(v)
    for k in range(33):
     a=j*2*pi/52+sign*k*.048
     t=k/32
     radius=(.041+.00052*sign)*min(1,math.sqrt(max(.001,1-(max(0,t-.59)/.413)**2)))
     for i in range(4):
      d=i*pi*.5
      r=radius+.00093*cos(d)
      v.append((r*cos(a),r*sin(a),.001+.094*t+.00093*sin(d)))
      if k:
       b=first+k*4;c=b+(i+1)%4
       f.append((b+i-4,c-4,c,b+i))
  mesh=bpy.data.meshes.new('Mesh screen');mesh.from_pydata(v,[],f);mesh.materials.append(nickel)
  o=bpy.data.objects.new('Capsule',mesh);o.parent=head
  bpy.data.scenes['HM | Match night'].collection.objects.link(o)
 nickel=mat('Brushed nickel','9aa4ab',.36,.71,0,180)
 anodised=mat('Anodised','181921',.32,.61)
 glass=mat('Glass','354454',.195,.35)
 foam=mat('Foam','171823',.93,0,0,533)
 desk=mat('Graphite','272936',.274,.18,0,68)
 blue=mat('Live','ff2e38',.23,.04,4)
 glow=mat('Strip','afddff',.27,.09,7)
 box((0,2.88,1.52),(8,.16,3.8),foam)
 for side in (-1,1):
  for i in range(13):
   x=side*(2.22+.072*i)
   box((x,2.65,1.54),(.046,.18,3.5),ash,None,.005)
  for k in range(3):box((side*(2.08+k*.04),2.58,1.49),(.017,.02,3.2),glow if not k else body)
  light('Wash',(side*1.41,1.34,2.41),(side*1.25,2.87,.71),1.24,61,(.79,.85,1))
  light('Desk',(side*.97,-.66,2.76),(0,.3,.81),1.42,87,(1,.89,.77))
  for j in range(2):
   box((side*(1.63+j*.17),.01,.481),(.117,.044,1.2),shell)
 box((0,.29,.813),(5.8,1.34,.116),desk,None,.023)
 box((0,-.34,.684),(5.73,.062,.141),body,None,.017)
 box((0,-.364,.603),(5.73,.021,.015),glow)
 box((0,-.26,.24),(5.67,.128,.709),shell,None,.008)
 for i in range(-1,2):
  x=i*1.245
  box((x,1.02,1.018),(.637,.15,.633),seats,None,.07)
  box((x,.97,1.24),(.604,.126,.159),dark,None,.045)
  box((x,.904,1.219),(.427,.01,.004),thread)
  # XLR lead, weighted base, illuminated connector and adjustable boom.
  lean=[-.38,.28,.46][i+1]
  hub=x-.112*lean
  cable('XLR',[(hub,.302,.894),(hub-.04,.404,.875),(hub-.213,.389,.874),(hub-.32,.58,.874),(hub-.354,.901,.83)],.0045,dark)
  base=(hub,.203,.872)
  spindle('Plinth',base,(0,0,1),[(0,.001),(0,.105),(.008,.108),(.02,.107),(.031,.091),(.037,.041),(.037,.002)],anodised)
  spindle('Flange',base,(0,0,1),[(.012,.108),(.015,.108)],nickel)
  spindle('Collet',base,(0,0,1),[(.031,.033),(.043,.027),(.061,.026),(.066,.016),(.081,.014)],dark)
  spindle('Ring',base,(0,0,1),[(.052,.027),(.055,.027)],nickel)
  cable('Stem',[(hub,.203,.945),(hub,.18,.989),(x-.012*lean,.195,1.074),(x,.217,1.12)],.011,anodised)
  # The print lives on a rounded resin flag. Store UVs on the actual
  # tilted face, before lens projection, so all clubs share the same rig.
  pivot=bpy.data.objects.new('Mic joint',None)
  bpy.data.scenes['HM | Match night'].collection.objects.link(pivot)
  pivot.location=(x,.205,1.138)
  pivot.rotation_euler=(-.103,lean*.41,i*.163-.071)
  box((0,0,0),(.149,.125,.129),shell,pivot,.013)
  box((0,-.055,0),(.153,.032,.13),body,pivot,.01)
  resin=mat('Satin print','d2d5d9',.33,.047,0,340)
  flag=box((0,-.069,.003),(.145,.013,.115),resin,pivot,.006)
  uv=flag.data.attributes.new("print",'FLOAT_VECTOR','POINT')
  for v in flag.data.vertices:
   uv.data[v.index].vector=(.5+v.co.x/.145,.5-v.co.z/.115,1)
  box((0,-.072,-.057),(.128,.006,.003),nickel,pivot,.001)
  for edge in (-1,1):
   box((edge*.074,.0,0),(.002,.059,.042),anodised,pivot,.001)
   for step in (-1,0,1):
    box((edge*.076,.0,.009*step),(.002,.05,.004),nickel,pivot,.0008)
  axis=V((lean,.62,1)).normalized()
  stem=V((x,.209,1.185))
  spindle('Mic barrel',stem,axis,[(0,.019),(.035,.023),(.056,.026),(.072,.033),(.079,.029)],anodised)
  spindle('Signal',stem,axis,[(.034,.024),(.039,.024)],blue if not i else nickel)
  spindle('Trim',stem,axis,[(.061,.031),(.064,.031)],steel)
  head=spindle('Head',stem+.07*axis,axis,[(0,.027),(.002,.04),(.058,.04),(.071,.037),(.086,.026),(.095,.003)],foam)
  grille(head)
  spindle('Ferrule',head.location,axis,[(-.004,.032),(.001,.043),(.009,.043),(.011,.041)],anodised)
  spindle('Screen ring',head.location,axis,[(.048,.043),(.054,.043)],nickel)
  for j in range(3):
   box((hub+.036+j*.014,.117,.892),(.008,.01,.004),blue if i==0 and j==0 else steel,None,.001)
  for z in [1.01,1.021,1.032]:
   spindle('Ridge',(x+.264,.35,z),(0,0,1),[(0,.042),(.003,.042)],steel)
  for j in range(24):
   a=j*pi/12
   box((x+.264+.019*cos(a),.35+.019*sin(a),1.071),(.002,.002,.019),white,None,.0005)
  box((x,.886,1.196),(.475,.034,.002),steel,None,.0008)
  # Clear glass, folded metal name holder, water bottle with ribbed cap.
  box((x,-.128,.924),(.416,.048,.095),steel,None,.011)
  box((x,-.156,.924),(.402,.011,.086),shell,None,.006)
  lathe('Bottle',[(x+.264,.35,z,r,r,index) for z,r,index in [(.873,.032,0),(.884,.042,0),(.92,.04,0),(.93,.04,1),(1.002,.04,1),(1.04,.04,0),(1.052,.021,0),(1.06,.019,2),(1.08,.019,2),(1.081,.001,2)]],[glass,body,white],None,48)
 for i in range(3):light('Rim',((i-1)*1.32,1.71,2.28),((i-1)*1.32,.56,1.05),.86,68,(.61,.78,1))
 light('Key',(-1,-1.96,1.97),(0,0,.62),2,37,(.86,.94,1))

def make_room(out,closeup=False,studio=None):
 scene=bpy.data.scenes.new("HM | Match night")
 coll=scene.collection
 blocks=[]
 def add(data,name,position=(0,0,0),parent=None):
  obj=bpy.data.objects.new('HM.'+name,data);coll.objects.link(obj)
  obj.parent=parent;obj.location=position
  return obj
 def color(s):
  return tuple(((int(s[i:i+2],16)/255+.055)/1.055)**2.4 for i in [0,2,4])+(1,)
 def mat(name,tint,rough=.44,metal=.0,light=0,detail=0):
  m=bpy.data.materials.new('HM.'+name);m.use_nodes=True
  nodes=m.node_tree.nodes
  bs=next(n for n in nodes if n.type=="BSDF_PRINCIPLED")
  bs.inputs['Base Color'].default_value=color(tint)
  bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
  if light:
   bs.inputs['Emission Color'].default_value=color(tint);bs.inputs['Emission Strength'].default_value=light
  if detail:
   t=nodes.new("ShaderNodeTexNoise");t.inputs['Scale'].default_value=abs(detail);t.inputs['Detail'].default_value=4
   mapping=nodes.new('ShaderNodeTexCoord');link=m.node_tree.links.new
   if detail<0:
    stretch=nodes.new('ShaderNodeVectorMath');stretch.operation='MULTIPLY'
    stretch.inputs[1].default_value=(3.1,3.1,.084)
    link(mapping.outputs['Object'],stretch.inputs[0]);link(stretch.outputs[0],t.inputs[0])
   else:link(mapping.outputs['Object'],t.inputs[0])
   bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.38;bump.inputs['Distance'].default_value=.002
   link(t.outputs[0],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
   if detail<0:
    ramp=nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position=.16;ramp.color_ramp.elements[0].color=color('1c1210')
    ramp.color_ramp.elements[1].position=.84;ramp.color_ramp.elements[1].color=color(tint)
    link(t.outputs[0],ramp.inputs[0]);link(ramp.outputs[0],bs.inputs[0])
  return m
 ash=mat('Ash','936148',.46,0,0,-12);shell=mat('Cabinet','181f29',.32,.36)
 dark=mat('Rubber','11131b',.65,0,0,140);steel=mat('Steel','8798a9',.23,.85)
 white=mat('Chalk','f0f3f5',.52,0,0,135)
 lamp=mat('Light','ffdbab',.26,.1,7)
 body=mat('Sweater','103983',.7,0,0,360);hero=mat('Accent','f4f4f4',.51,.06,0,170)
 lid=mat('Helmet','133577',.185,.27)
 seats=mat('Leather','182334',.45,.03,0,180)
 tape=mat('Tape','eff1ef',.62);alum=mat('Blades','b1bfce',.18,.87)
 field=mat('Carpet','202735',.98,0,0,135)
 led=mat('LED','5c9cff',.4,.15,2.1)
 thread=mat('Stitch','adb7c1',.58,.15)
 # Garments carry local tailoring coordinates through draping. The same
 # neutral illumination can be used for every club and roster in a save.
 fabric=body.copy();fabric.name="HM.Home kit"
 unitCache={}
 def geo(name,v,f,m,p,parent=None):
  mesh=bpy.data.meshes.new("HM."+name);mesh.from_pydata(v,[],f);mesh.materials.append(m)
  return add(mesh,name,p,parent)
 def box(p,d,m,parent=None,r=0,angle=0):
  key=tuple(d)+(m.name,)
  if key not in unitCache:
   v=[(d[0]*i*.5,d[1]*j*.5,d[2]*k*.5) for i in [-1,1] for j in [-1,1] for k in [-1,1]]
   f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
   o=geo('Trim',v,f,m,p,parent);unitCache[key]=o.data
  else:o=add(unitCache[key],'Trim',p,parent)
  if r:
   b=o.modifiers.new('Radius','BEVEL');b.width=r;b.segments=3
  o.rotation_euler.z=angle
  return o
 def tube(a,b,w,m,parent=None):
  vec=V(b)-V(a);o=box((V(a)+V(b))*.5,(w,w,vec.length),m,parent,w*.27)
  o.rotation_euler=vec.to_track_quat('Z','Y').to_euler()
  return o
 font=bpy.data.fonts.load('C:/Windows/Fonts/arialbd.ttf')
 def text(value,p,sz,m,parent=None,flat=False):
  c=bpy.data.curves.new('HM.'+value,'FONT');c.body=value;c.size=sz;c.font=font;c.align_x='CENTER';c.extrude=.0015;c.bevel_depth=.0006;c.bevel_resolution=1;c.resolution_u=4;c.materials.append(m)
  o=add(c,value,p,parent)
  if not flat:o.rotation_euler.x=pi*.5
  return o
 def lathe(name,rows,materials,parent,N=48,wrinkle=0):
  # Rounded, slightly supported fabric shells. Width and depth are half extents.
  v=[];f=[];ids=[]
  for j,(cx,cy,z,w,d,sel) in enumerate(rows):
   for i in range(N):
    a=2*pi*i/N;h=sin(7*a+j*.24)+.36*cos(17*a-.12*j)
    v.append((cx+w*cos(a)+wrinkle*.26*h,cy+d*sin(a)+wrinkle*h,z+wrinkle*.54*h))
    if j>0:
     u=(j-1)*N+i;s=(j-1)*N+(i+1)%N
     f.append((u,s,s+N,u+N));ids.append(sel)
  o=geo(name,v,f,materials[0],(0,0,0),parent)
  for m in materials[1:]:o.data.materials.append(m)
  for face,mid in zip(o.data.polygons,ids):face.material_index=mid;face.use_smooth=True
  if studio and name in ('Drape','Sleeves'):
   # R encodes coverage, G is the cloth course, B identifies the panel
   # and its lateral distance to the centre seam. Capture before folds.
   o.data.materials.clear()
   o.data.materials.append(fabric)
   marks=o.data.attributes.new("cut",'FLOAT_VECTOR','POINT')
   for k,r in enumerate(rows):
    for i in range(N):
     width=abs(cos(2*pi*i/N))
     marks.data[k*N+i].vector=(1,(r[2]-rows[0][2])/(rows[-1][2]-rows[0][2]),(.83+.16*width if name=='Sleeves' else .31+.37*width))
  return o
 # Closed superelliptical cross sections for the equipment. The shell
 # follows a last; textiles stay soft at both ends and curve into seams.
 def signed(v,p):
  return math.copysign(abs(v)**p,v)
 def loft(name,source,material,parent,power=.8,n=32):
  verts=[];faces=[]
  for z,x,y,rx,ry in source:
   start=len(verts)
   for k in range(n):
    a=2*pi*k/n
    verts.append((x+rx*signed(cos(a),power),y+ry*signed(sin(a),power),z))
    if start:
     i=start+k;j=start+(k+1)%n
     faces.append((i-n,j-n,j,i))
  faces.extend([tuple(reversed(range(n))),tuple(range(start,start+n))])
  o=geo(name,verts,faces,material,(0,0,0),parent)
  for face in o.data.polygons:face.use_smooth=len(face.vertices)==4
  return o
 softCache={}
 def cushion(name,center,radii,material,parent,shape=.7,rot=(0,0,0)):
  key=(material.name,shape)
  if key not in softCache:
   rings=[]
   for i in range(-7,8):
    a=i*1.567/7
    r=cos(a)**shape
    rings.append((signed(sin(a),shape),0,0,r,r))
   obj=loft(name,rings,material,parent,shape,24)
   softCache[key]=obj.data
   obj.location=center
  else:obj=add(softCache[key],name,center,parent)
  obj.scale=radii;obj.rotation_euler=rot
  return obj
 def braid(name,lines,r,material,parent):
  # All strands with the same gauge are one curve object.
  data=bpy.data.curves.new('HM.'+name,'CURVE')
  data.dimensions='3D';data.resolution_u=4;data.bevel_depth=r
  data.bevel_resolution=2;data.use_fill_caps=True
  for line in lines:
   s=data.splines.new('BEZIER');s.bezier_points.add(len(line)-1)
   for point,v in zip(s.bezier_points,line):
    point.co=v;point.handle_left_type='AUTO';point.handle_right_type='AUTO'
  data.materials.append(material)
  return add(data,name,parent=parent)
 carbon=mat("Graphite weave","20232a",.29,.34,0,260)
 inset=mat("Vent apertures","080a0f",.88)
 piping=mat("Edge piping","434b56",.33,.16)
 def helmet(parent):
  # Helmet faces into its bay. Lower rim, split shell, soft ear covers,
  # adjustment dial and ventilation follow the dome in three axes.
  pos=add(None,"Rear shell",(0,-.074,2.067),parent)
  loft("Helmet liner",[(0,0,0,.104,.129),(.009,0,0,.119,.149),(.042,0,0,.124,.155)],dark,pos)
  loft("Helmet",[(.012,0,0,.111,.14),(.018,0,0,.124,.158),(.042,0,.001,.131,.165),(.077,0,.003,.134,.169),
     (.119,0,.004,.132,.163),(.145,0,.009,.121,.149),(.168,0,.012,.102,.127),(.187,0,.011,.073,.092),
     (.197,0,.01,.04,.055),(.201,0,.01,.004,.006)],lid,pos,.92,52)
  vents=[];ribs=[];straps=[]
  for s in (-1,1):
   cushion("Ear pad",(s*.123,-.01,.035),(.018,.056,.035),dark,pos)
   cushion("Ear guard",(s*.129,-.014,.042),(.016,.052,.034),lid,pos)
   cushion("Rear clasp",(s*.089,-.125,.037),(.013,.009,.011),steel,pos,.78,(0,0,-s*.55))
   straps.append([(s*.125,-.036,.028),(s*.108,-.127,.005),(s*.067,-.163,.006)])
   ribs.append([(s*.064,-.148,.094),(s*.059,-.133,.135),(s*.049,-.104,.165),(s*.042,-.044,.191),(s*.035,.049,.196)])
   for k in (0,1):
    x=s*(.017+.023*k)
    y=.003-.165*math.sqrt(1-(x/.133)**2)
    vents.append([(x,y-.003,.089),(x*1.05,y,.109),(x*1.15,y+.005,.122)])
   cushion("Shell vent",(s*.083,-.132,.081),(.019,.006,.006),inset,pos,.8,(0,0,s*.71))
   cushion("Shell vent",(s*.079,-.133,.101),(.019,.006,.005),inset,pos,.8,(0,0,s*.71))
  braid("Crown vents",vents,.006,inset,pos)
  braid("Crown ribs",ribs,.0055,lid,pos)
  braid("Buckle straps",straps,.0055,shell,pos)
  cushion("Occipital pad",(0,-.155,.044),(.07,.013,.024),carbon,pos,.68)
  cushion("Adjuster",(0,-.167,.044),(.045,.004,.012),body,pos,.74)
  braid("Shell pinstripe",[[(-.092,-.124,.068),(-.053,-.155,.064),(0,-.167,.063),(.053,-.155,.064),(.092,-.124,.068)]],.0025,hero,pos)
  for dx in (-.028,0,.028):cushion("Adjuster slot",(dx,-.171,.044),(.007,.0018,.003),steel,pos)
 def light(name,p,target,size,power,rgb):
  d=bpy.data.lights.new('HM.'+name,'AREA');d.energy=power;d.shape='RECTANGLE';d.size=size;d.size_y=size*.42;d.color=rgb
  o=add(d,name,p);o.rotation_euler=(V(target)-V(p)).to_track_quat('-Z','Y').to_euler()
 def locker(idx,x,y,angle):
  loc=add(None,'Bay%02d'%idx,(x,y,0));loc.rotation_euler.z=angle
  box((0,.24,1.51),(.98,.052,3.02),ash,loc,.009)
  for side in (-1,1):
   box((.476*side,0,1.48),(.056,.53,2.96),ash,loc,.011)
   box((.476*side,-.27,1.48),(.058,.024,2.96),steel,loc,.008)
   box((.445*side,-.19,1.54),(.009,.028,1.64),lamp,loc)
  for h in (.38,2.04,2.41,2.67):
   box((0,-.013,h),(.912,.5,.05),shell,loc,.009)
   box((0,-.274,h-.002),(.95,.024,.021),steel,loc,.004)
  box((0,-.013,2.54),(.93,.51,.21),shell,loc,.014)
  box((0,-.28,2.54),(.906,.023,.174),body,loc)
  box((0,-.297,2.48),(.814,.017,.007),hero,loc)
  if not closeup:text('27',(0,-.309,2.506),.124,white,loc)
  box((0,-.236,2.0),(.68,.054,.018),lamp,loc,.005)
  box((0,-.044,.214),(.942,.668,.411),dark,loc,.018)
  for j in range(7):box((0,-.387,.099+j*.035),(.725,.017,.017),shell,loc,.007)
  box((0,-.282,.43),(.953,.91,.085),seats,loc,.042)
  box((0,-.31,.452),(.946,.865,.006),thread,loc,.002)
  box((0,-.31,.474),(.955,.913,.051),seats,loc,.025)
  box((0,-.04,.724),(.892,.12,.43),seats,loc,.059)
  tube((0,.175,1.94),(0,-.122,1.94),.026,steel,loc)
  tube((0,-.084,1.94),(0,-.084,1.811),.017,steel,loc)
  colors=[body,hero,white]
  rows=[(0,-.091,z,r,d,c) for z,r,d,c in [(.945,.3,.083,0),(.975,.302,.084,0),(.994,.302,.086,1),(1.017,.301,.083,0),(1.064,.298,.078,2),(1.078,.298,.077,1),(1.10,.297,.078,0),(1.235,.278,.071,0),(1.474,.261,.078,0),(1.65,.302,.079,0),(1.743,.323,.074,0),(1.782,.26,.071,0),(1.823,.112,.069,0),(1.846,.102,.056,1),(1.856,.094,.048,2)]]
  if closeup:
   dense=[]
   for r,b in zip(rows,rows[1:]):
    n=1+int((b[2]-r[2])/.022)
    for k in range(n):
     dense.append(tuple(r[u]+(b[u]-r[u])*k/n for u in range(5))+(r[-1] if not k else b[-1],))
   dense.append(rows[-1])
   drape=lathe('Drape',dense,colors,loc,144,.004)
   # UV positions are cut on flat stock. Row zero is at the collar;
   # the index channel addresses a locker, not a particular player.
   if studio:
    uv=drape.data.attributes.new("print",'FLOAT_VECTOR','POINT')
    bay=(idx-1 if studio=='stall' else idx+1 if idx<9 else 10+(idx%10 if idx<16 else idx-16)*2+int(idx>=16))
   for p in drape.data.vertices:
    x,y,z=p.co
    phase=idx*.66
    if studio:
     u=.5+x/.599
     uv.data[p.index].vector=(u,(1.741-z)/.646,bay/16 if y<-.093 and bay<=13 else 0)
     # Gravity under the hanger, a broad soft fold and small puckers
     # along the sewn edges. Deform cloth and number together.
     relief=sin(37*x+phase+.62*sin(z*6))+.41*sin(66*x-phase-z*3)
     p.co.x+=.0055*relief
     p.co.z+=.011*sin(14*x+phase*.47+z*2)+.0035*relief
     p.co.y+=.018*relief+.009*cos(47*x+sin(z*15)+phase)
    dr=.013*sin(62*x+phase+cos(z*7))+.004*sin(103*x+sin(z*22+phase))+.003*sin(91*z+29*x)
    p.co.y+=dr*min(1,.2+abs(x)*3.2+max(0,1.22-z)*3)
    p.co.z+=.008*sin(12*x+phase)*min(1,max(0,1.32-z)*6)
    if studio:
     # Gravity loads the outer shoulder. The hem falls a little lower
     # at the back; leave the number panel flat enough for sewn twill.
     p.co.z-=.023*max(0,1-abs(x)*3.2)*max(0,1.25-z)*3.2
     p.co.y+=.015*sin(41*x+phase+z*2)*max(0,1.51-z)+.007*cos(104*x+1.4*phase)*min(1,abs(x*4))
     # Stitched panels are stiffer than the bare hem. Tension the tops
     # on the narrow end racks, where deep folds hide the outer digit.
     if studio=='dressing':
      sewn=min(1.,max(0.,(z-1.053)*14),max(0.,(1.788-z)*18))
      depth=.14 if idx>=10 else .78
      p.co.y=y+(p.co.y-y)*(1-sewn*(1-depth))
      if idx>=10:
       p.co.z=z+(p.co.z-z)*(1-.58*sewn)
       p.co.x=x+(p.co.x-x)*(1-.74*sewn)
   if studio:
    for side in (-1,1):
     tube((side*.07,-.097,1.815),(side*.285,-.091,1.737),.006,body,loc)
    lathe('Binding',[(0,-.091,z,r,d,0) for z,r,d in [(1.818,.12,.071),(1.835,.117,.072),(1.85,.108,.063)]],[hero],loc,48,.001)
  else:lathe("Drape",rows,colors,loc,64,.009)
  for s in (-1,1):
   sleeve=[(s*xx,-.075,z,w,.071,c) for xx,z,w,c in [(.349,1.062,.056,0),(.353,1.112,.058,0),(.355,1.169,.059,2),(.355,1.191,.062,1),(.356,1.237,.066,2),(.35,1.32,.056,0),(.339,1.53,.078,0),(.30,1.70,.086,0),(.271,1.766,.054,0),(.246,1.793,.006,0)]]
   if studio:
    sleeve=[(s*(xx+.009*sin(2*idx)), -.082,z,w,d,0) for xx,z,w,d in [(.353,1.043,.061,.061),(.355,1.065,.062,.063),(.355,1.14,.065,.063),(.35,1.255,.07,.07),(.348,1.36,.068,.071),(.344,1.41,.077,.081),(.342,1.515,.08,.08),(.319,1.646,.092,.084),(.302,1.716,.081,.077),(.27,1.758,.069,.061),(.23,1.787,.022,.026)]]
   arm=lathe('Sleeves',sleeve,colors,loc,48 if studio else 32,.005)
   if studio:
    for p in arm.data.vertices:
     x,y,z=p.co
     p.co.z+=.015*sin(21*x+idx*.33+z)+.004*sin(z*89+y*12)
     p.co.y+=.008*sin(102*x+idx+.9*cos(z*12))
  if not closeup:
   text('27',(0,-.189,1.249),.452,white,loc)
   text('HOCKEY',(0,-.185,1.638),.081,white,loc)
  helmet(loc)
  return loc
 def stick_tree(x,row_y,sign,pair=True):
  # All dimensions are metres. The seat extends 0.7665 m into the
  # aisle; the shafts are supported in front of it along their length.
  y=row_y-.915
  foot=.046
  front=row_y-.31-.913/2
  assert y+.023 < front-.065
  box((x,y,.011),(.19,.178,.02),dark,None,.009)
  box((x,y+.05,.69),(.036,.024,1.374),steel,None,.004)
  for level in (.27,1.34):
   box((x,y+.027,level),(.143,.047,.03),shell,None,.005)
   for side in (-1,1):
    box((x+.067*side,y,level),(.011,.063,.034),dark,None,.004)
  for j in range(2 if pair else 1):
   a=x+sign*(.024-.048*j) if pair else x
   h=1.746-.085*j
   grip=tape if not j else dark
   box((a,y,(h+foot)*.5),(.026,.02,h-foot),shell,None,.003)
   box((a,y-.011,.87),(.006,.002,.96),body,None,.001)
   for level in (1.01,1.03,1.05):
    box((a,y-.011,level),(.026,.002,.009),hero,None,.001)
   box((a,y,h-.074),(.029,.023,.163),grip,None,.003)
   box((a,y,h+.008),(.035,.031,.013),grip,None,.004)
   for k in range(9):box((a,y,h-.016*k),(.031,.025,.003),grip,None,.001)
   # Swept heel, rounded toe and overlapping tape follow one curved blade.
   direction=sign*(1-2*j)
   def curve(t):
    return (a+direction*t,y-.004-.039*(t/.254)**2,.043+.018*(t/.254)**3)
   braid("Hosel",[[(a,y,.112),(a,y,.063),curve(.011),curve(.027)]],.0125,shell,None)
   stations=[(-.008,.01),(.002,.021),(.018,.026),(.076,.026),(.158,.027),(.216,.029),
             (.235,.028),(.246,.023),(.254,.013),(.256,.002)]
   def blade(name,profile,m,extra=0):
    rows=[]
    for t,height in profile:
     px,py,pz=curve(t)
     rows.append((direction*px,-direction*pz,py,height+extra,.006+extra))
    obj=loft(name,rows,m,None,.55,20)
    obj.rotation_euler.y=direction*pi/2
   blade("Blade",stations,dark)
   blade("Toe wrap",[(.094,.027)]+stations[4:],grip,.001)
   for k in range(8):
    t=.101+.018*k
    blade("Tape seam",[(t,.027),(t+.002,.027)],tape if not j else carbon,.0016)
 def details(origin,side):
  def skate(x,y,z,sign,angle):
   base=add(None,'Skate',(x,y,z),origin)
   base.rotation_euler.z=angle
   # Curved steel runner mounted in a two-tower holder. Both the steel
   # and its retaining rail rise towards the toe and the heel.
   def runner(name,width,stations,m):
    rail=loft(name,[(t,0,-(lo+hi)*.5,width,(hi-lo)*.5) for t,lo,hi in stations],m,base,.43,16)
    rail.rotation_euler.x=-pi/2
   runner("Honed steel",.0022,[(-.14,.037,.039),(-.132,.019,.036),(-.114,.008,.031),
     (-.075,.002,.025),(-.035,0,.024),(.035,0,.024),(.084,.002,.025),(.119,.006,.029),(.132,.012,.033),(.136,.028,.034)],alum)
   runner("Lower edge",.003,[(-.134,.025,.03),(-.109,.009,.014),(-.06,.002,.006),(.029,0,.005),(.105,.005,.01),(.134,.018,.022)],piping)
   runner("Holder rail",.008,[(-.144,.038,.045),(-.134,.028,.054),(-.097,.021,.047),
     (-.034,.018,.036),(.026,.018,.035),(.086,.021,.044),(.124,.024,.052),(.136,.032,.049)],white)
   for s in (-1,1):
    loft("Moulded support",[(.03,0,s*.089,.009,.043),(.043,0,s*.096,.013,.037),(.054,0,s*.1,.015,.029),
     (.065,0,s*.098,.021,.033),(.073,0,s*.091,.031,.042),(.078,0,s*.087,.032,.046)],white,base)
    cushion("Runner bolt",(s*.011,.105,.04),(.003,.006,.006),alum,base,1)
   # Each station gives its elevation, front and rear edges and width.
   # The toe is broad and low; through the arch the last narrows and
   # rolls up into the ankle. A padded hollow rim surrounds the opening.
   def last(name,stations,m,power=.8):
    return loft(name,[(h,0,(front+back)*.5,w,(back-front)*.5) for h,front,back,w in stations],m,base,power,40)
   last("Sole plate",[(.073,-.139,.13,.033),(.079,-.149,.139,.043),(.085,-.153,.143,.047)],white)
   last("Carbon sole",[(.082,-.151,.141,.047),(.089,-.157,.147,.05),(.097,-.158,.147,.052)],carbon)
   stations=[(.094,-.156,.146,.051),(.108,-.158,.146,.054),(.127,-.149,.145,.055),(.139,-.132,.144,.054),
     (.147,-.103,.144,.052),(.158,-.074,.146,.051),(.172,-.046,.147,.05),(.19,-.021,.147,.051),
     (.207,-.006,.146,.053),(.227,.003,.144,.055),(.247,.01,.14,.054),(.257,.014,.134,.05)]
   last("Thermoformed boot",stations,dark)
   last("Rolled lining",[(.245,.009,.14,.054),(.255,.01,.14,.055),(.263,.012,.136,.053),
     (.266,.019,.131,.047),(.258,.023,.127,.046),(.245,.023,.125,.043)],carbon)
   cushion("Throat",(0,.071,.257),(.041,.051,.0035),inset,base,.92)
   last("Toe shield",[(.09,-.153,-.065,.044),(.097,-.162,-.06,.051),(.113,-.16,-.061,.0545),
      (.128,-.152,-.063,.054),(.139,-.134,-.067,.049),(.144,-.117,-.07,.043),(.148,-.1,-.078,.033)],carbon,.86)
   cushion("Tendon guard",(0,.136,.262),(.04,.012,.048),carbon,base,.67,(-.2,0,0))
   cushion("Guard trim",(0,.143,.297),(.036,.012,.004),piping,base,.73)
   tongue=[(.144,-.106,.037),(.151,-.099,.039),(.165,-.074,.038),(.18,-.045,.037),(.196,-.024,.036),
     (.215,-.012,.036),(.24,-.006,.038),(.266,-.011,.039),(.281,-.017,.034),(.286,-.017,.024)]
   loft("Padded tongue",[(h,0,v,w,.011) for h,v,w in tongue],carbon,base,.66)
   cushion("Tongue label",(0,-.026,.269),(.026,.004,.008),body,base,.6)
   # Capped eyelets on the facing, continuous bowed laces with a slight
   # height offset at the crossings and binding along the quarter panels.
   laces=[];welt=[];panels=[];seams=[]
   eyes=[(-.103,.146),(-.082,.157),(-.06,.168),(-.04,.181),(-.024,.193),
         (-.013,.206),(-.008,.219),(-.006,.233),(-.007,.247)]
   for s in (-1,1):
    cushion("Ankle wrap",(.048*s,.075,.209),(.01,.06,.044),carbon,base,.87)
    panels.append([(s*.05,-.076,.105),(s*.052,-.026,.116),(s*.054,.063,.149),(s*.054,.105,.18),(s*.045,.13,.229)])
    seams.append([(s*.048,-.089,.1),(s*.054,-.02,.108),(s*.052,.075,.139),(s*.039,.139,.163)])
    seams.append([(s*.055,.045,.244),(s*.06,.074,.229),(s*.059,.098,.198)])
    welt.append([(s*.036,v+.003,h-.004) for v,h in eyes])
    for k,(v,h) in enumerate(eyes):
     cushion("Lace eyelet",(s*.034,v-.005,h),(.006,.006,.005),steel,base,.96)
     if k:
      a,b=eyes[k-1]
      laces.append([(s*.034,a-.006,b),(0,(v+a)*.5-.021-.0025*s,(h+b)*.5+.003),(-s*.034,v-.006,h)])
   braid("Quarter piping",panels,.0045,thread,base)
   braid("Heel seam",seams,.002,steel,base)
   braid("Eye stay",welt,.0095,carbon,base)
   braid("Cross lacing",laces,.0026,tape,base)
   braid("Lace ends",[[(-.033,-.006,.247),(-.004,-.024,.249),(.04,-.029,.242),(.052,-.008,.221)],
     [(.033,-.006,.247),(.006,-.025,.245),(-.032,-.03,.236),(-.051,-.02,.205)]],.0023,tape,base)
  def glove(side):
   # Mirror at the thumb. Fingers curl onto the seat, with staggered
   # joints, a sewn palm, an arched back roll and a flared open cuff.
   hand=add(None,"Gauntlet",(side*.252,-.531,.498),origin)
   hand.rotation_euler.z=side*.16
   cushion("Palm",(0,.013,.072),(.083,.052,.072),dark,hand,.86)
   cushion("Knuckle liner",(0,-.013,.061),(.084,.05,.058),body,hand,.85)
   for i in range(4):
    x=side*(i-1.5)*.039
    bottom=[.002,.0005,.003,.012][i]
    rise=[.002,.006,.003,-.005][i]
    cushion("Curled fingertip",(x,-.029,bottom+.018),(.0188,.031,.018),body,hand,.84,(.3,0,-.048*side*i))
    cushion("Finger piping",(x,-.051,.045+rise),(.0193,.027,.014),hero,hand,.74)
    cushion("Finger roll",(x,-.045,.072+rise),(.0195,.032,.018),body,hand,.69,(-.16,0,0))
    cushion("Knuckle",(x*.99,-.036,.099+rise),(.020,.034,.015),body,hand,.76,(-.27,0,0))
   cushion("Thumb guard",(-.078*side,-.01,.08),(.032,.036,.055),body,hand,.84,(-.5,-side*.27,0))
   cushion("Thumb tip",(-.089*side,-.03,.047),(.023,.026,.027),hero,hand,.96)
   for k in range(2):
    cushion("Back roll",(0,-.028+.007*k,.123+.025*k),(.079,.04,.014),body,hand,.71,(-.24,0,.065*side))
   loft("Cuff",[(.146,0,.007,.077,.064),(.158,0,.007,.088,.072),(.198,0,.015,.1,.078),
     (.209,0,.016,.099,.079),(.215,0,.016,.093,.075),(.215,0,.016,.086,.068),
     (.206,0,.016,.083,.061),(.161,0,.01,.069,.056)],body,hand,.78)
   cushion("Cuff lining",(0,.012,.176),(.074,.055,.012),inset,hand)
   loft("Cuff binding",[(.16,0,.007,.09,.073),(.167,0,.008,.092,.075)],hero,hand,.78)
   braid("Thumb welt",[[(-side*.103,-.041,.051),(-side*.088,-.056,.074),(-side*.074,-.05,.101)]],.0025,piping,hand)
   text("HM",(0,-.068,.179),.027,white,hand)
  # Tape rolls, not solid cylinders. Tilted stick, raised toe and wrapped grip.
  def roll(x,y,z,r,material):
   def row(h,d,idx):return (x,y,z+h,d,d,idx)
   return lathe('Tape roll',[row(0,r-.003,0),row(.003,r,0),row(.02,r,0),row(.023,r-.003,0),row(.023,.028,0),row(.021,.026,1),row(.002,.026,1),row(0,.028,1),row(0,r-.003,0)],[material,ash],origin,40)
  def bottle(x,h):
   y=-.336
   lathe('Bottle',[(x,y,h+z,r,r,c) for z,r,c in [(0,.001,0),(.002,.035,0),(.014,.04,0),(.031,.041,1),(.038,.041,2),(.119,.041,1),(.124,.041,0),(.14,.038,0),(.147,.037,0),(.157,.038,0),(.18,.041,0),(.194,.041,0),(.198,.043,2),(.214,.043,2),(.22,.04,2),(.223,.032,2),(.224,.012,2),(.236,.011,0),(.24,.013,1),(.244,.011,1),(.245,.001,1)]],[dark,body,hero],origin)
   text('HM',(x,y-.041,h+.061),.032,white,origin)
  for s in (-1,1):
   braid("Hanger", [[(s*.042,-.074,1.81),(s*.14,-.07,1.773),(s*.23,-.063,1.721)]],.013,ash,origin)
  # Rolled fold edges and a soft, compressed stack on the upper shelf.
  for j in range(3):
   x=.284+.004*sin(j*4);h=2.091+.047*j
   cushion("Towel",(x,-.084,h),(.107,.152,.025),body if j==1 else white,origin,.43,(0,0,.026*j))
   # Follow the same rounded fold as the towel, including its yaw.
   trim=[];a=.026*j
   for k in range(-6,7):
    dx=.107*signed(sin(k*.11),.43);dy=-.152*cos(k*.11)**.43
    trim.append((x+dx*cos(a)-dy*sin(a),-.084+dx*sin(a)+dy*cos(a),h-.002))
   braid("Towel border",[trim],.0028,hero if j==1 else body,origin)
  for j in range(4):roll(-.257,-.146,2.067+.024*j,.064,[dark,body,dark,tape][j])
  for s in (-1,1):
   braid("Hook",[[(s*.31,-.207,1.853),(s*.31,-.265,1.815),(s*.31,-.285,1.823)]],.007,alum,origin)
  if side:
   for s in (-1,1):
    skate(.099*s+.014*side,-.535+s*side*.077,.4995,s,side*.73+.05*s)
   for k in range(2):roll(side*.333,-.591,.500+.024*k,.052,[tape,dark][k])
   bottle(-.337*side,.5)
  else:
   bottle(-.054,.5)
   for j in range(2):
    roll(.037,-.525,.501+j*.024,.061,[dark,white][j])
   roll(-.067,-.564,.50,.042,dark)
   for s in (-1,1):glove(s)
  for h in (.56,.83,1.71,2.12,2.31):
   for s in [-1,1]:box((s*.477,-.286,h),(.009,.009,.009),dark,origin,.004)
 if closeup and (not studio or studio=='stall'):
  for i in [-1,0,1]:
   root=locker(i+3,i*.98,0,0)
   details(root,i)
  for side in (-1,1):stick_tree(.365*side,0,side,False)
  box((0,.279,1.32),(4,.055,2.94),shell)
  box((0,0,-.105),(4,6,.21),field)
  for s in (-1,1):box((1.68*s,-.045,1.413),(.42,.54,3.04),shell,None,.02)
  light('Key',(-1,-1.7,2.86),(.14,.17,1.24),1.85,104,(1,.85,.66))
  light('Kicker',(1.66,-1.25,2.10),(-.21,.17,1.03),1.64,68,(.69,.84,1))
  light('Fill',(.04,-1.49,1.61),(0,.1,1.41),1.71,35,(1,.97,.94))
  for j in range(3):light('BayLight',(j-1,-.402,1.966),(j-1,-.075,1.26),.65,7,(1,.82,.62))
 def wide():
  box((0,0,-.105),(14,16,.21),field)
  box((0,0,3.54),(14,16,.14),shell)
  box((0,3.925,1.73),(12,.25,3.46),shell)
  for s in (-1,1):
   box((s*5.12,-.2,1.72),(.155,11,3.45),shell)
   for i in range(5):locker(10+(s+1)*3+i,s*4.68,1.745-i*.985,-pi*.5*s)
   locker(s+20,s*4.19,2.956,-pi*.253*s)
   box((s*3.0,.13,.001),(.053,4.76,.003),hero)
   box((s*3.11,.13,.001),(.106,5.0,.003),body)
   for i in range(7):
    x=(.38+.69*i)*s
    box((x,.2,3.386),(.621,7.18,.065),dark,None,.018)
    box((x,.2,3.336),(.018,7.19,.021),led if i%2 else lamp)
   box((s*3.9,.45,3.0),(.093,5.4,.07),lamp)
   light('Side',(s*3.2,.0,2.86),(s*4.3,1.1,.7),3.7,240,(1,.79,.64))
  for i in range(8):locker(i,(i-3.5)*.98,3.47,0)
  for side in (-1,1):stick_tree(side*2.7,3.47,side)
  box((0,3.31,2.91),(8.2,.58,.444),shell,None,.018)
  box((0,3.074,3.168),(8.18,.264,.04),lamp)
  box((0,3.023,2.743),(8.13,.021,.024),led)
  for s in [-1,1]:
   box((s*2.88,3.003,2.912),(1.85,.017,.05),hero)
   box((s*2.88,3.002,2.85),(1.85,.017,.022),body)
  text('HOME ICE',(0,2.997,2.822),.273,white)
  for i in range(3):light('Bank',(-2.66+i*2.66,2.54,2.87),(-2.66+i*2.66,3.38,1.16),2.05,125,(1,.83,.66))
  light('Sky',(0,.5,3.25),(0,1.36,.41),4.35,310,(.54,.72,1))
  light('Door',(0,-3.93,2.24),(0,3.05,1.14),3,185,(.63,.8,1))
  for j in range(3):
   radius=[1.436,1.366,1.292][j];pts=120
   v=[(cos(2*pi*i/pts)*r,sin(2*pi*i/pts)*r+.24,.003) for i in range(pts) for r in [radius,radius-.028]]
   geo('Seal',v,[(i*2,i*2+1,(i*2+3)%(pts*2),(i*2+2)%(pts*2)) for i in range(pts)],[hero,body,white][j],(0,0,0))
  text('HM',(0,-.225,.004),1.236,white,flat=True)
  text('H O C K E Y',(0,-.571,.004),.231,hero,flat=True)
 if studio:
  # Materials that can receive live club colours at the team meeting.
  for m in (body,lid,hero,fabric):
   next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color'].default_value=color("dfdfdf")
  # Mid grey, instead of near-white, keeps the full range of stitch
  # shadows and direct light in the cloth pass.
  next(n for n in fabric.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color'].default_value=color("777777")
  if studio=="dressing":
   box((0,0,-.071),(14,16,.14),field)
   box((0,3.825,1.73),(12,.25,3.46),shell)
   box((0,0,3.33),(14,16,.15),dark)
   for i in range(-4,5):
    root=locker(i+4,i*.982,3.47,0)
    details(root,i%3-1)
    # Piping following the hanger, reinforced shoulder panels & collar.
    for sign in (-1,1):
     tube((sign*.092,-.155,1.77),(sign*.29,-.149,1.712),.009,hero,root)
     tube((sign*.29,-.149,1.712),(sign*.33,-.148,1.58),.009,hero,root)
     tube((sign*.085,-.125,1.801),(sign*.04,-.149,1.772),.013,thread,root)
    tube((-.04,-.149,1.772),(.04,-.149,1.772),.013,thread,root)
    for k in (.59,.84,1.17,1.46,1.74,2.14):
     for s in (-1,1):box((s*.476,-.287,k),(.01,.007,.01),steel,root,.002)
    light('Locker',(i*.982-.24,3.02,1.96),(i*.982,3.40,1.21),.31,5,(1,.86,.75))
   for s in (-1,1):
    # Match the projected gap at the base of each dividing panel.
    for bay in (2.5,3.5):stick_tree(s*bay*.982*(5.1+3.47-.915)/(5.1+3.29),3.47,s)
    for i in range(5):details(locker(10+(s+1)*3+i,s*4.68,2.72-i*.985,-pi*.5*s),s)
    box((s*3.25,.25,.001),(.066,5.1,.003),body)
    box((s*3.34,.25,.001),(.024,5.1,.003),hero)
    for i in range(7):
     x=(.38+.69*i)*s
     box((x,.2,3.176),(.621,7.18,.065),shell,None,.018)
     box((x,.2,3.136),(.018,7.19,.021),lamp)
    light('Side',(s*2.7,.1,2.83),(s*4.3,1.2,.72),3.7,210,(1,.79,.64))
   for i in range(3):light('Bank',(-2.66+i*2.66,2.51,2.85),(-2.66+i*2.66,3.38,1.16),2.05,98,(1,.89,.79))
   light('Sky',(0,.5,3.05),(0,1.38,.41),4.3,216,(.67,.77,1))
   box((0,3.18,2.96),(10,.56,.597),shell,None,.018)
   box((0,2.879,2.72),(10,.017,.025),lamp)
   for j,radius in enumerate((1.309,1.235,1.186)):
    pts=160
    v=[(cos(2*pi*i/pts)*r,sin(2*pi*i/pts)*r+.66,.003) for i in range(pts) for r in [radius,radius-(.056 if not j else .023)]]
    geo('Seal',v,[(i*2,i*2+1,(i*2+3)%(pts*2),(i*2+2)%(pts*2)) for i in range(pts)],[body,hero,thread][j],(0,0,0))
  elif studio=='press':
   make_press(box,light,tube,mat,lathe,dark,steel,body,hero,thread,lamp,seats,shell,white,ash)
 elif not closeup:wide()
 camera=bpy.data.cameras.new("HM.Lens")
 o=add(camera,'Club camera',(0,-4.41,1.535));camera.lens=25
 o.rotation_euler=(V((0,2.67,1.325))-o.location).to_track_quat('-Z','Y').to_euler()
 scene.camera=o
 if closeup:
  o.location=(0,-3.1,1.48)
  o.rotation_euler=(pi*.5,0,0)
  camera.lens=31.7
 if studio and studio!='stall':
  o.location=(0,-5.1,1.87) if studio=='dressing' else (0,-3.56,1.43)
  o.rotation_euler=(V((0,3.17,.82 if studio=='dressing' else 1.064))-o.location).to_track_quat('-Z','Y').to_euler()
  camera.lens=25 if studio=='dressing' else 41
 scene.world=bpy.data.worlds.new("HM.House")
 scene.world.color=(.043,.051,.07)
 scene.render.engine='CYCLES'
 scene.cycles.samples=6;scene.cycles.max_bounces=4
 scene.cycles.use_denoising=True
 scene.render.resolution_x=1920;scene.render.resolution_y=1080;scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='WEBP'
 scene.render.image_settings.quality=95
 if studio:
  from bpy_extras.object_utils import world_to_camera_view
  bpy.context.window.scene=scene
  bpy.context.view_layer.update()
  scene.render.resolution_x=2400
  scene.render.resolution_y=1350 if studio=="dressing" else 760
  if studio=='stall':
   scene.render.resolution_x=1560;scene.render.resolution_y=1248
   o.location=(0,-3.1,1.458)
   camera.lens=31.7
  scene.cycles.samples=12
  def project(x,y,z):
   v=world_to_camera_view(scene,o,V((x,y,z)))
   return [round(2400*v.x,2),round(scene.render.resolution_y*(1-v.y),2)]
  if studio=="dressing":
   marks=[[project(i*.982,3.29,z) for z in [2.54,1.635,1.33]] for i in range(-4,5)]
   for i in range(4):
    print('Side',i,[project(4.51,2.72-i*.985+t,z) for t,z in [(0,1.635),(.225,1.635),(0,1.335)]],project(4.38,2.72-i*.985,2.54),flush=True)
   print('Projections',marks,'Rug',[project(0,.66+s,0) for s in (-1,0,1)],project(1,.66,0),flush=True)
  else:
   for j in (-1,0,1):
    x=1.245*j
    print('Mic',project(x,.134,1.14),'Plate',project(x,-.162,.924),'Head',project(x,.31,1.334),'Seat',project(x,.97,1.32),flush=True)
   print('Media',project(2.06,2.76,1.70),project(0,-.36,.54),flush=True)
  scene.render.filepath=str(out/(studio+".webp"))
  bpy.ops.render.render(scene=scene.name,write_still=True)
  # A second material pass encodes fabric IDs. No lighting, fonts,
  # team colours or player identities are baked into these masks.
  materials={m for obj in scene.objects if obj.type=='MESH' for m in obj.data.materials}
  for m in materials:
   if not m or not m.use_nodes:continue
   n=m.node_tree.nodes
   emit=n.new('ShaderNodeEmission')
   emit.inputs[0].default_value=(1,0,0,1) if m==body else (0,1,0,1) if m==hero else (0,0,1,1) if m==lid else (0,0,0,1)
   if m==fabric:
    attr=n.new("ShaderNodeAttribute");attr.attribute_name='cut'
    m.node_tree.links.new(attr.outputs["Vector"],emit.inputs[0])
   m.node_tree.links.new(emit.outputs[0],next(node for node in n if node.type=='OUTPUT_MATERIAL').inputs[0])
  scene.world.color=(0,0,0)
  scene.render.image_settings.file_format='PNG'
  scene.render.image_settings.color_mode='RGB'
  scene.view_settings.view_transform='Raw'
  scene.cycles.samples=5
  scene.render.dither_intensity=0
  scene.cycles.use_denoising=False
  scene.render.filepath=str(out/(studio+"-ids.png"))
  bpy.ops.render.render(scene=scene.name,write_still=True)
  # Emit only surfaces that can carry ink. Anything between the
  # camera and the fabric is black in this pass, including the rack.
  for m in materials:
   if not m or not m.use_nodes:continue
   n=m.node_tree.nodes
   emit=n.new('ShaderNodeEmission')
   emit.inputs[0].default_value=(0,0,0,1)
   if m==fabric or m.name.startswith('HM.Satin print'):
    attr=n.new("ShaderNodeAttribute");attr.attribute_name='print'
    m.node_tree.links.new(attr.outputs["Vector"],emit.inputs[0])
   m.node_tree.links.new(emit.outputs[0],next(node for node in n if node.type=='OUTPUT_MATERIAL').inputs[0])
  scene.render.dither_intensity=0
  scene.cycles.samples=8
  scene.render.filepath=str(out/(studio+"-print.png"))
  bpy.ops.render.render(scene=scene.name,write_still=True)
  return
 # Write only the temporary scene and its dependencies. The artist's live file stays untouched.
 bpy.data.libraries.write(str(out),{scene},compress=True)
 print(len(scene.objects),'objects, ready')
 bpy.data.scenes.remove(scene)
import sys
if '--' in sys.argv:
 if sys.argv[-1] in ('dressing','press','stall'):
  make_room(Path(sys.argv[sys.argv.index('--')+1]),True,sys.argv[-1])
  sys.exit(0)
 closeup='lockers' in sys.argv
 make_room(Path(sys.argv[sys.argv.index('--')+1])/('Stall.blend' if closeup else 'Clubhouse.blend'),closeup)

