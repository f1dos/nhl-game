"""Build two padded gloves and give the rigid stick its own sliding grip joint."""
import json
import math
import struct
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector


def model_grip(source, destination):
    raw=Path(source).read_bytes(); size=struct.unpack_from("<I",raw,12)[0]
    doc=json.loads(raw[20:20+size]); binary=raw[28+size:]
    views=doc["bufferViews"]; blocks=[bytearray(binary[v.get("byteOffset",0):v.get("byteOffset",0)+v["byteLength"]]) for v in views]
    prim=doc["meshes"][0]["primitives"][0]; attrs={k:doc["accessors"][i] for k,i in prim["attributes"].items()}
    idx=doc["accessors"][prim["indices"]];skin=doc["skins"][0];names=[doc["nodes"][i]["name"] for i in skin["joints"]]
    ibm=doc["accessors"][skin["inverseBindMatrices"]]; mats=blocks[ibm["bufferView"]]
    def pivot(name):
        row=struct.unpack_from("<16f",mats,64*names.index(name));return Matrix([row[i:i+4] for i in range(0,16,4)]).transposed().inverted().translation
    hands=[names.index("Hand."+s) for s in ["L","R"]]; shaft=len(names)
    parent=skin["joints"][hands[1]];node=len(doc["nodes"])
    doc["nodes"][parent].setdefault("children",[]).append(node);doc["nodes"].append({"name":"StickSlide"});skin["joints"].append(node)
    mats.extend(mats[64*hands[1]:64*(hands[1]+1)]);ibm["count"]+=1
    joints=blocks[attrs["JOINTS_0"]["bufferView"]]
    xyz=np.frombuffer(bytes(blocks[attrs["POSITION"]["bufferView"]]),dtype="<f4").reshape(-1,3)
    triangles=list(struct.iter_unpack("<3H",blocks[idx["bufferView"]]))
    # The long graphite shaft has split vertices along flat-shaded seams.
    # Its end cap shares the butt tape at the palm and is geometrically tiny.
    rod=set()
    for t in triangles:
        if joints[t[0]*4]==hands[1] and min(xyz[i,1] for i in t)<.74:rod.update(t)
    kept=[t for t in triangles if all(joints[i*4] not in hands or i in rod for i in t)]
    for i in rod:joints[i*4]=shaft
    tape=next(p for p in doc["meshes"][0]["primitives"] if doc["materials"][p["material"]]["name"].endswith("Blade tape"))
    a=doc["accessors"][tape["attributes"]["JOINTS_0"]];jb=blocks[a["bufferView"]]
    for i in range(a["count"]):jb[4*i]=shaft
    for a in [attrs["JOINTS_0"],a]:
        if "max" in a:a["max"][0]=shaft
    # Original glove piping shares jersey materials. The small brand graphics
    # lower down the shaft must slide with the carbon, independently of gloves.
    for part in doc["meshes"][0]["primitives"]:
        if doc["materials"][part["material"]]["name"] not in ["skater Jersey","skater Trim"]:continue
        attr=part["attributes"];ja=doc["accessors"][attr["JOINTS_0"]];jointbuf=blocks[ja["bufferView"]]
        pts=np.frombuffer(blocks[doc["accessors"][attr["POSITION"]]["bufferView"]],dtype="<f4").reshape(-1,3)
        ix=doc["accessors"][part["indices"]];keep=[]
        for tri in struct.iter_unpack("<3H",blocks[ix["bufferView"]]):
            if not any(jointbuf[i*4] in hands for i in tri):keep.append(tri);continue
            if max(pts[i,1] for i in tri)<.93 and min(pts[i,2] for i in tri)>.34:
                for i in tri:jointbuf[i*4]=shaft
                keep.append(tri)
        blocks[ix["bufferView"]]=bytearray(b"".join(struct.pack("<3H",*t) for t in keep));ix["count"]=3*len(keep)
        if "max" in ja:ja["max"][0]=shaft
    blocks[idx["bufferView"]]=bytearray(b"".join(struct.pack("<3H",*t) for t in kept));idx["count"]=3*len(kept)
    scene=bpy.data.scenes.new("Skater | two-hand grip")
    def pad(name,centre,axes,radii,color,joint):
        vertices=[];faces=[]
        for j in range(9):
            lat=math.pi*(j+.015)/8.03-math.pi/2
            for i in range(12):
                angle=2*math.pi*i/12
                unit=[math.cos(lat)*math.cos(angle),math.cos(lat)*math.sin(angle),math.sin(lat)]
                vertices.append(centre+sum((a*(r*math.copysign(abs(u)**.57,u)) for a,r,u in zip(axes,radii,unit)),Vector()))
        for j in range(8):
            for i in range(12):faces.append((j*12+i,j*12+(i+1)%12,(j+1)*12+(i+1)%12,(j+1)*12+i))
        if axes[0].cross(axes[1]).dot(axes[2])<0:faces=[tuple(reversed(t)) for t in faces]
        emit(name,vertices,faces,color,joint)

    def loft(name,rings,width,normal,color,joint):
        # Rounded rectangular sections along the cuff, metacarpals or a bent finger.
        vertices=[]; faces=[]
        for centre,w,h in rings:
            for k in range(12):
                a=2*math.pi*k/12
                x=math.copysign(abs(math.cos(a))**.60,math.cos(a))
                y=math.copysign(abs(math.sin(a))**.60,math.sin(a))
                vertices.append(centre+width*(w*x)+normal*(h*y))
        for row in range(len(rings)-1):
            for k in range(12):
                n=(k+1)%12
                faces.append((row*12+k,row*12+n,(row+1)*12+n,(row+1)*12+k))
        faces.append(tuple(reversed(range(12))))
        faces.append(tuple(range(len(vertices)-12,len(vertices))))
        if width.cross(normal).dot(rings[-1][0]-rings[0][0])<0:
            faces=[tuple(reversed(f)) for f in faces]
        emit(name,vertices,faces,color,joint)

    def emit(name,vertices,faces,color,joint):
        m=bpy.data.meshes.new(name);m.from_pydata([(v.x,-v.z,v.y) for v in vertices],[],faces);m.update();m.calc_loop_triangles()
        scene.collection.objects.link(bpy.data.objects.new(name,m))
        start=attrs["POSITION"]["count"]
        for p,v in zip(vertices,m.vertices):
            n=v.normal;data={"POSITION":("3f",p),"NORMAL":("3f",(n.x,n.z,-n.y)),"COLOR_0":("4H",tuple(round(c*65535) for c in (*color,1))),
              "JOINTS_0":("4B",(joint,0,0,0)),"WEIGHTS_0":("4f",(1,0,0,0)),"TEXCOORD_0":("2f",(0,0))}
            for key,a in attrs.items():
                fmt,values=data[key];blocks[a["bufferView"]].extend(struct.pack("<"+fmt,*values));a["count"]+=1
        for t in m.loop_triangles:
            blocks[idx["bufferView"]].extend(struct.pack("<3H",*(start+i for i in t.vertices)));idx["count"]+=3
    stick=(Vector((.774,.037,.403))-Vector((-.248,1.294,.351))).normalized()
    for side,joint in zip(["L","R"],hands):
        wrist=pivot("Hand."+side);elbow=pivot("Forearm."+side)
        out=(wrist-elbow).normalized();width=out.cross(Vector((0,0,1))).normalized();depth=width.cross(out).normalized()
        leather=(.018,.024,.036); shell=(.037,.051,.076); roll=(.061,.081,.111)
        fore=names.index("Forearm."+side)
        # The open flared mouth clears the sleeve. The narrow end nests under the hand.
        loft("Tapered cuff "+side,[(wrist-out*d,w,h) for d,w,h in [
            (.112,.075,.061),(.108,.077,.063),(.096,.076,.062),(.048,.066,.054),(.009,.052,.043)
        ]],width,depth,shell,fore)
        loft("Cuff piping "+side,[(wrist-out*d,w,h) for d,w,h in [
            (.108,.078,.064),(.103,.078,.064),(.101,.077,.063)
        ]],width,depth,(.19,.23,.27),fore)
        axis=stick
        line=Vector((-.248,1.294,.351));centre=line+axis*((wrist-line).dot(axis))
        back=(wrist-centre).normalized()
        cross=back.cross(axis).normalized();back=axis.cross(cross).normalized()
        # One uninterrupted palm from wrist to knuckles, with the shaft in the curled fingers.
        palm=centre+back*.034
        loft("Leather hand "+side,[(palm+cross*d,w,h) for d,w,h in [
            (-.064,.034,.021),(-.048,.049,.028),(-.014,.061,.032),(.031,.057,.030),(.045,.048,.021)
        ]],axis,back,leather,joint)
        for row in range(4):
            c=palm+cross*(-.043+.022*row)+back*(.025+.003*math.sin(row))
            half=[.041,.050,.054,.051][row]
            loft("Four roll "+side+str(row),[(c+axis*d,.010*w,.013*w) for d,w in [
                (-half,.55),(-half+.006,1),(half-.007,1),(half,.55)
            ]],cross,back,roll if row%2 else shell,joint)
        for i in range(4):
            c=centre+axis*((i-1.5)*.028)
            pad("Proximal finger "+side+str(i),c+cross*.040+back*.016,[axis,back,cross],[.013,.026,.021],roll,joint)
            pad("Leather fingertip "+side+str(i),c+cross*.023-back*.014,[axis,back,cross],[.012,.016,.024],leather,joint)
        thumb=(cross*.71+axis*.70).normalized()
        pad("Articulated thumb "+side,centre-cross*.024+axis*.028+back*.020,
            [thumb,back,thumb.cross(back)],[.047,.023,.021],shell,joint)
    idx["max"]=[attrs["POSITION"]["count"]-1]
    blob=bytearray()
    for v,block in zip(views,blocks):
        blob.extend(b"\0"*(-len(blob)%4));v["byteOffset"]=len(blob);v["byteLength"]=len(block);blob.extend(block)
    blob.extend(b"\0"*(-len(blob)%4));doc["buffers"][0]["byteLength"]=len(blob)
    h=json.dumps(doc,separators=(",",":")).encode();h+=b" "*(-len(h)%4)
    Path(destination).write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(h)+len(blob),len(h),0x4e4f534a)+h+struct.pack("<II",len(blob),0x004e4942)+blob)
