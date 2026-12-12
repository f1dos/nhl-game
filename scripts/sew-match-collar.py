"""Fit a rib-knit V collar to the existing shoulder surface in Blender."""
import json
import math
import struct
from pathlib import Path
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def sew(path):
    path=Path(path)
    raw=path.read_bytes()
    size=struct.unpack_from("<I",raw,12)[0]
    d=json.loads(raw[20:20+size])
    buf=bytearray(raw[28+size:])
    if any(m["name"].endswith("Knit collar") for m in d["materials"]):
        raise ValueError("Collar already fitted")

    def read(index, fmt):
        a=d["accessors"][index]
        v=d["bufferViews"][a["bufferView"]]
        start=v.get("byteOffset",0)+a.get("byteOffset",0)
        stride=v.get("byteStride",struct.calcsize(fmt))
        return [struct.unpack_from(fmt,buf,start+i*stride) for i in range(a["count"])]

    def attr(values,fmt,type_,component):
        buf.extend(bytes(-len(buf)%4))
        start=len(buf)
        for v in values:
            buf.extend(struct.pack(fmt,*v))
        d["bufferViews"].append(dict(buffer=0,byteOffset=start,byteLength=len(buf)-start,
                                     target=34963 if type_=="SCALAR" else 34962))
        d["accessors"].append(dict(bufferView=len(d["bufferViews"])-1,componentType=component,count=len(values),type=type_))
        return len(d["accessors"])-1

    cloth=[];faces=[];influences=[]
    for p in d["meshes"][0]["primitives"]:
        if "Cloth " not in d["materials"][p["material"]]["name"]:
            continue
        a=p["attributes"];offset=len(cloth)
        cloth.extend(Vector(v) for v in read(a["POSITION"],"<3f"))
        influences.extend(zip(read(a["JOINTS_0"],"4B"),read(a["WEIGHTS_0"],"<4f")))
        indices=read(p["indices"],"<H" if d["accessors"][p["indices"]]["componentType"]==5123 else "<I")
        faces.extend(tuple(offset+indices[i+j][0] for j in range(3)) for i in range(0,len(indices),3))
    tree=BVHTree.FromPolygons(cloth,faces,all_triangles=True)
    skin=d["skins"][0]
    names=[d["nodes"][j]["name"] for j in skin["joints"]]
    mat=read(skin["inverseBindMatrices"],"<16f")[names.index("Neck")]
    center=Matrix([mat[i:i+4] for i in range(0,16,4)]).transposed().inverted().translation
    front=Vector((.126,0,.992)).normalized();across=Vector((front.z,0,-front.x))
    rings=[(.066,.010,0),(.071,.014,0),(.077,.012,1),(.081,.010,1),(.098,.007,.13),(.104,.003,.12)]
    pos=[];normals=[];color=[];joints=[];weights=[];tri=[]
    for i in range(72):
        theta=2*math.pi*i/72
        c,s=math.cos(theta),math.sin(theta)
        ray=across*s+front*c
        for radius,rise,ink in rings:
            xy=center+ray*radius+front*(max(0,c)**6*.048)
            hit,_,fi,_=tree.ray_cast(Vector((xy.x,1.66,xy.z)),Vector((0,-1,0)),.30)
            if hit is None:
                hit,_,fi,_=tree.find_nearest(Vector((xy.x,1.51-.032*c,xy.z)))
            pos.append(Vector((xy.x,hit.y+rise,xy.z)))
            nearest=min(faces[fi],key=lambda k:(cloth[k]-hit).length_squared)
            js,ws=influences[nearest]
            joints.append(js);weights.append(ws);color.append((ink,ink,ink,1))
            normals.append(Vector((0,0,0)))
    rows=len(rings)
    for i in range(72):
        for j in range(rows-1):
            a=i*rows+j;b=((i+1)%72)*rows+j
            for f in [(a,b,a+1),(b,b+1,a+1)]:
                n=(pos[f[1]]-pos[f[0]]).cross(pos[f[2]]-pos[f[0]])
                if n.y<0:
                    f=f[::-1];n.negate()
                tri.extend((idx,) for idx in f)
                for idx in f:normals[idx]+=n
    for n in normals:n.normalize()
    a=attr(pos,"<3f","VEC3",5126)
    d["accessors"][a].update(min=[min(v[j] for v in pos) for j in range(3)],max=[max(v[j] for v in pos) for j in range(3)])
    attrs=dict(POSITION=a,NORMAL=attr(normals,"<3f","VEC3",5126),COLOR_0=attr(color,"<4f","VEC4",5126),
               JOINTS_0=attr(joints,"4B","VEC4",5121),WEIGHTS_0=attr(weights,"<4f","VEC4",5126))
    d["materials"].append(dict(name=path.stem+" Knit collar",pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.87)))
    d["meshes"][0]["primitives"].append(dict(attributes=attrs,indices=attr(tri,"<H","SCALAR",5123),material=len(d["materials"])-1))
    buf.extend(bytes(-len(buf)%4))
    d["buffers"][0]["byteLength"]=len(buf)
    head=json.dumps(d,separators=(",",":")).encode()
    head+=b" "*(-len(head)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(head)+len(buf),len(head),0x4e4f534a)+head+struct.pack("<II",len(buf),0x004e4942)+buf)
    print(path.name,len(pos),"collar vertices")
