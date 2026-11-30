"""Replace the referee's padded hand geometry in the match GLB using Blender."""
import json
import math
import struct
from pathlib import Path
import bpy
from mathutils import Vector, Matrix


def model_hands(source, destination):
    raw = Path(source).read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+length])
    binary = raw[28+length:]
    blocks = [bytearray(binary[v.get("byteOffset",0):v.get("byteOffset",0)+v["byteLength"]]) for v in doc["bufferViews"]]
    prim = doc["meshes"][0]["primitives"][0]
    attrs = {k:doc["accessors"][v] for k,v in prim["attributes"].items()}
    idx = doc["accessors"][prim["indices"]]
    skin = doc["skins"][0]
    names = [doc["nodes"][j]["name"] for j in skin["joints"]]
    matrices = blocks[doc["accessors"][skin["inverseBindMatrices"]]["bufferView"]]
    def pivot(name):
        values = struct.unpack_from("<16f", matrices, names.index(name)*64)
        return Matrix([values[i:i+4] for i in range(0,16,4)]).transposed().inverted().translation
    joints = blocks[attrs["JOINTS_0"]["bufferView"]]
    hands = {names.index("Hand.L"),names.index("Hand.R")}
    tris = [t for t in struct.iter_unpack("<3H", blocks[idx["bufferView"]]) if not any(joints[i*4] in hands for i in t)]
    blocks[idx["bufferView"]] = bytearray(b"".join(struct.pack("<3H", *t) for t in tris))
    idx["count"] = len(tris)*3
    scene = bpy.data.scenes.new("Linesman | bare hands")
    for side in ["L","R"]:
        name="Hand."+side
        wrist=pivot(name)
        forward=(wrist-pivot("Forearm."+side)).normalized()
        across=Vector((0,1,0)).cross(forward).normalized()
        if side=="R": across.negate()
        normal=forward.cross(across).normalized()
        if normal.z<0: normal.negate()
        def surface(label, rings):
            vs=[]
            for along,wide,depth,rw,rd in rings:
                for i in range(12):
                    angle=i*math.tau/12
                    vs.append(wrist+forward*along+across*(wide+rw*math.cos(angle))+normal*(depth+rd*math.sin(angle)))
            fs=[(j*12+i,j*12+(i+1)%12,(j+1)*12+(i+1)%12,(j+1)*12+i) for j in range(len(rings)-1) for i in range(12)]
            fs.extend([tuple(reversed(range(12))),tuple(range(len(vs)-12,len(vs)))])
            if across.cross(normal).dot(forward)<0: fs=[tuple(reversed(f)) for f in fs]
            mesh=bpy.data.meshes.new(label);mesh.from_pydata([(p.x,-p.z,p.y) for p in vs],[],fs);mesh.update();mesh.calc_loop_triangles()
            scene.collection.objects.link(bpy.data.objects.new(label,mesh))
            start=attrs["POSITION"]["count"]
            for p,v in zip(vs,mesh.vertices):
                n=v.normal
                # Anchor the skin under the cuff to the forearm. The carpal
                # rings share the twist, while the palm and fingers turn as one.
                t=min(1,max(0,((p-wrist).dot(forward)+.045)/.058))
                hand_weight=t*t*(3-2*t)
                data={"POSITION":("3f",p),"NORMAL":("3f",(n.x,n.z,-n.y)),"COLOR_0":("4H",(37200,20100,14600,65535)),
                      "TEXCOORD_0":("2f",(0,0)),"JOINTS_0":("4B",(names.index(name),names.index("Forearm."+side),0,0)),"WEIGHTS_0":("4f",(hand_weight,1-hand_weight,0,0))}
                for key,a in attrs.items():
                    fmt,vals=data[key];blocks[a["bufferView"]].extend(struct.pack("<"+fmt,*vals));a["count"]+=1
            for tri in mesh.loop_triangles:
                blocks[idx["bufferView"]].extend(struct.pack("<3H",*(start+i for i in tri.vertices)));idx["count"]+=3
        surface("Wrist and palm "+side,[(-.20,0,0,.040,.035),(-.10,0,0,.037,.029),(-.045,0,0,.034,.026),(-.027,0,0,.038,.027),(-.012,0,0,.041,.027),(.003,0,.002,.043,.026),(.038,0,.008,.043,.022),(.052,0,.010,.035,.017)])
        for i,l in enumerate([.054,.064,.059,.047]):
            w=(i-1.5)*.020
            surface("Curled finger "+str(i)+side,[(.031,w,.008,.011,.014),(.054,w,.014,.011,.012),(.047+l*.6,w,.026,.010,.011),(.045+l*.66,w,.043,.009,.009),(.040+l*.55,w,.05,.004,.004)])
        surface("Thumb "+side,[(-.026,.031,0,.016,.014),(-.002,.048,.009,.015,.014),(.020,.052,.026,.013,.012),(.038,.042,.043,.009,.009),(.041,.039,.045,.004,.004)])
    idx["max"]=[attrs["POSITION"]["count"]-1]
    blob=bytearray()
    for view,block in zip(doc["bufferViews"],blocks):
        blob.extend(b"\0"*(-len(blob)%4));view["byteOffset"]=len(blob);view["byteLength"]=len(block);blob.extend(block)
    blob.extend(b"\0"*(-len(blob)%4));doc["buffers"][0]["byteLength"]=len(blob)
    header=json.dumps(doc,separators=(",",":")).encode();header+=b" "*(-len(header)%4)
    Path(destination).write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)+header+struct.pack("<II",len(blob),0x004e4942)+blob)
