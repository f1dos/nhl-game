"""Fit the composite shaft to the existing glove and blade sockets in Blender."""
import json
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector


def build_shaft(path):
    path=Path(path)
    raw=path.read_bytes()
    size=struct.unpack_from("<I",raw,12)[0]
    doc=json.loads(raw[20:20+size])
    blob=bytearray(raw[28+size:])
    if any(m["name"]=="skater Composite shaft" for m in doc["materials"]):
        raise ValueError("Shaft has already been fitted")
    primitives=doc["meshes"][0]["primitives"]
    equipment=next(p for p in primitives if doc["materials"][p["material"]]["name"]=="skater Equipment")
    joints=[doc["nodes"][i]["name"] for i in doc["skins"][0]["joints"]]
    stick=joints.index("StickSlide")

    def read(index, fmt):
        a=doc["accessors"][index];v=doc["bufferViews"][a["bufferView"]]
        start=v.get("byteOffset",0)+a.get("byteOffset",0)
        stride=v.get("byteStride",struct.calcsize(fmt))
        return [struct.unpack_from(fmt,blob,start+i*stride) for i in range(a["count"])]

    def add(values,fmt,kind,type_id,target,bounds=False):
        blob.extend(bytes(-len(blob)%4))
        start=len(blob)
        for value in values: blob.extend(struct.pack(fmt,*value))
        views=doc["bufferViews"]
        views.append(dict(buffer=0,byteOffset=start,byteLength=len(blob)-start,target=target))
        a=dict(bufferView=len(views)-1,componentType=type_id,count=len(values),type=kind)
        if bounds:
            a["min"]=list(map(min,zip(*values)));a["max"]=list(map(max,zip(*values)))
        doc["accessors"].append(a)
        return len(doc["accessors"])-1

    indices=read(equipment["indices"],"<H")
    skin=read(equipment["attributes"]["JOINTS_0"],"4B")
    kept=[]
    for i in range(0,len(indices),3):
        tri=indices[i:i+3]
        if not all(skin[k][0]==stick for k, in tri):kept.extend(tri)
    equipment["indices"]=add(kept,"<H","SCALAR",5123,34963,True)
    top=Vector((-.251,1.290,.351));heel=Vector((.773,.037,.404))
    axis=(heel-top).normalized()
    across=Vector((0,0,1)).cross(axis).normalized()
    front=axis.cross(across).normalized()
    points=[];offsets=[];faces=[]
    profile=[(-.78,-1),(.78,-1),(1,-.72),(1,.72),(.78,1),(-.78,1),(-1,.72),(-1,-.72)]
    for i in range(25):
        t=i/24
        # Leave the top grip, lower glove and the blade/heel junction rigid.
        u=max(0,min(1,(t-.44)/.56))
        bend=.047*math.sin(math.pi*u)**2
        for x,y in profile:
            points.append(top.lerp(heel,t)+across*x*(.0125+.0015*t)+front*y*(.006+.0025*t))
            offsets.append(-front*bend)
        if i:
            for k in range(8):
                a=(i-1)*8+k;b=(i-1)*8+(k+1)%8
                faces.append((a,b,b+8,a+8))
    faces.extend([tuple(reversed(range(8))),tuple(range(192,200))])
    mesh=bpy.data.meshes.new("Tapered low-kick composite")
    obj=bpy.data.objects.new("Shaft load study",mesh)
    try:
        mesh.from_pydata([(p.x,-p.z,p.y) for p in points],[],faces)
        mesh.update();mesh.calc_loop_triangles()
        obj.shape_key_add(name="Rest");shape=obj.shape_key_add(name="Load")
        for v,d in zip(mesh.vertices,offsets):shape.data[v.index].co=v.co+Vector((d.x,-d.z,d.y))
        normals=[(v.normal.x,v.normal.z,-v.normal.y) for v in mesh.vertices]
        indices=[(i,) for tri in mesh.loop_triangles for i in tri.vertices]
        attrs={"POSITION":add(points,"<3f","VEC3",5126,34962,True),"NORMAL":add(normals,"<3f","VEC3",5126,34962),
               "_SHAFT_FLEX":add(offsets,"<3f","VEC3",5126,34962),
               "JOINTS_0":add([(stick,0,0,0)]*len(points),"4B","VEC4",5121,34962),
               "WEIGHTS_0":add([(1,0,0,0)]*len(points),"<4f","VEC4",5126,34962)}
        doc["materials"].append(dict(name="skater Composite shaft",pbrMetallicRoughness=dict(baseColorFactor=[.027,.036,.048,1],metallicFactor=.15,roughnessFactor=.37)))
        primitives.append(dict(attributes=attrs,indices=add(indices,"<H","SCALAR",5123,34963,True),material=len(doc["materials"])-1))
    finally:
        bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(mesh)
    blob.extend(bytes(-len(blob)%4));doc["buffers"][0]["byteLength"]=len(blob)
    header=json.dumps(doc,separators=(",",":")).encode();header+=b" "*(-len(header)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)+header+struct.pack("<II",len(blob),0x004e4942)+blob)
    print(len(points),"shaft vertices; max deflection",max(d.length for d in offsets))
