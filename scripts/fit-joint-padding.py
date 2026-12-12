"""Fit pose-corrective padding around the bent elbow and knee in each uniform."""
import json
import math
import struct
from pathlib import Path
from mathutils import Matrix, Vector


def fit_padding(path):
    path=Path(path);raw=path.read_bytes()
    size=struct.unpack_from("<I",raw,12)[0]
    doc=json.loads(raw[20:20+size]);blob=bytearray(raw[28+size:])
    def read(index,fmt):
        a=doc["accessors"][index];v=doc["bufferViews"][a["bufferView"]]
        start=v.get("byteOffset",0)+a.get("byteOffset",0)
        stride=v.get("byteStride",struct.calcsize(fmt))
        return [struct.unpack_from(fmt,blob,start+i*stride) for i in range(a["count"])]
    def attribute(values):
        blob.extend(bytes(-len(blob)%4));start=len(blob)
        for v in values:blob.extend(struct.pack("<3f",*v))
        doc["bufferViews"].append(dict(buffer=0,byteOffset=start,byteLength=len(blob)-start,target=34962))
        doc["accessors"].append(dict(bufferView=len(doc["bufferViews"])-1,componentType=5126,count=len(values),type="VEC3"))
        return len(doc["accessors"])-1
    skin=doc["skins"][0];names=[doc["nodes"][i]["name"] for i in skin["joints"]]
    mats=read(skin["inverseBindMatrices"],"<16f")
    pivots=[Matrix([v[i:i+4] for i in range(0,16,4)]).transposed().inverted().translation for v in mats]
    total=0
    for pr in doc["meshes"][0]["primitives"]:
        mat=doc["materials"][pr["material"]]["name"]
        cloth="Cloth " in mat
        if not cloth and not mat.endswith("Sock"):continue
        attrs=pr["attributes"]
        if "_PAD_L" in attrs:raise ValueError("Already fitted")
        points=list(map(Vector,read(attrs["POSITION"],"<3f")))
        normals=list(map(Vector,read(attrs["NORMAL"],"<3f")))
        weights=read(attrs["WEIGHTS_0"],"<4f");joints=read(attrs["JOINTS_0"],"4B")
        chain=("UpperArm","Forearm","Hand") if cloth else ("Thigh","Shin","Foot")
        for side in ("L","R"):
            top,mid,end=[names.index(b+"."+side) for b in chain]
            hinge=pivots[mid]
            upper=(pivots[top]-hinge).normalized();lower=(pivots[end]-hinge).normalized()
            inside=(upper+lower).normalized()
            span=.115 if cloth else .145
            def lift(p):
                r=p-hinge
                fade=max(0.,1.-(r.length/(span*1.65))**2)**2
                wall=r.dot(inside)/span
                # The cap fills the outside bend. On the inside two fabric
                # folds bunch against the insert and taper into the sleeve.
                pleat=math.cos(r.dot((upper-lower).normalized())*115.)
                return fade*(.033*max(0.,-wall)+.009*max(0.,wall)*pleat)
            delta=[];normal_delta=[]
            for p,n,w,j in zip(points,normals,weights,joints):
                mask=sum(v for v,k in zip(w,j) if k in (top,mid))
                h=lift(p)*mask
                delta.append(n*h)
                if abs(h)<1e-7:normal_delta.append((0,0,0));continue
                total+=1
                grad=Vector([(lift(p+axis*.001)-lift(p-axis*.001))*mask/.002 for axis in (Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)))])
                normal_delta.append((n-grad+n*n.dot(grad)).normalized()-n)
            attrs["_PAD_"+side]=attribute(delta)
            attrs["_PAD_"+side+"_N"]=attribute(normal_delta)
    blob.extend(bytes(-len(blob)%4));doc["buffers"][0]["byteLength"]=len(blob)
    header=json.dumps(doc,separators=(",",":")).encode();header+=b" "*(-len(header)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)+header+struct.pack("<II",len(blob),0x004e4942)+blob)
    print(path.name,total,"weighted padding vertices")
