"""Blender authoring pass for the existing match equipment primitive.
Adds rigid, joint-weighted fittings to an original GLB without re-baking clips.
"""
import json
import math
import struct
from pathlib import Path
import bpy


def fit_match_equipment(original, destination, role):
    raw = original.read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+length])
    binary = raw[28+length:]
    views = doc["bufferViews"]
    blocks = [bytearray(binary[v.get("byteOffset",0):v.get("byteOffset",0)+v["byteLength"]]) for v in views]
    prim = doc["meshes"][0]["primitives"][0]
    attrs = {k:doc["accessors"][i] for k,i in prim["attributes"].items()}
    idx = doc["accessors"][prim["indices"]]
    formats = {"POSITION":"3f","NORMAL":"3f","COLOR_0":"4H","TEXCOORD_0":"2f","JOINTS_0":"4B","WEIGHTS_0":"4f"}
    def read(key):
        a = attrs[key]
        return list(struct.iter_unpack("<"+formats[key], blocks[a["bufferView"]]))
    positions, weights, joints = read("POSITION"), read("WEIGHTS_0"), read("JOINTS_0")
    bones = [doc["nodes"][j]["name"] for j in doc["skins"][0]["joints"]]
    scene = bpy.data.scenes.new("Equipment study | "+role)
    original_count = len(positions)
    def surface(joint):
        return [p for p,w,j in zip(positions,weights,joints) if j[0]==joint and w[0]>.92]
    def patch(label,rows,joint,colors):
        vertices = [p for row in rows for p in row]
        cols = len(rows[0])
        faces = [(r*cols+c,r*cols+c+1,(r+1)*cols+c+1,(r+1)*cols+c)
                 for r in range(len(rows)-1) for c in range(cols-1)]
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata([(x,-z,y) for x,y,z in vertices],[],faces)
        mesh.update(); mesh.calc_loop_triangles()
        obj = bpy.data.objects.new(label,mesh);scene.collection.objects.link(obj)
        start = attrs["POSITION"]["count"]
        for i,v in enumerate(mesh.vertices):
            x,y,z=vertices[i];nx,ny,nz=v.normal
            col=colors[i//cols]
            values={"POSITION":(x,y,z),"NORMAL":(nx,nz,-ny),"COLOR_0":tuple(round(c*65535) for c in (*col,1)),
                    "TEXCOORD_0":(i%cols/(cols-1),i//cols/(len(rows)-1)),
                    "JOINTS_0":(joint,0,0,0),"WEIGHTS_0":(1,0,0,0)}
            for k,a in attrs.items():
                blocks[a["bufferView"]].extend(struct.pack("<"+formats[k],*values[k]))
                a["count"]+=1
            for axis,value in enumerate((x,y,z)):
                a=attrs["POSITION"]; a["min"][axis]=min(a["min"][axis],value);a["max"][axis]=max(a["max"][axis],value)
        for triangle in mesh.loop_triangles:
            blocks[idx["bufferView"]].extend(struct.pack("<3H",*(start+j for j in triangle.vertices)))
            idx["count"]+=3
    if role=="goalie":
        for side in ["L","R"]:
            joint=bones.index("Shin."+side); samples=surface(joint)
            # Molded knee rolls sit on the front of the existing pad at its own slope.
            for band in range(4):
                h=.46+.045*band
                rows=[]
                for dy,lift in [(-.017,0),(-.010,.009),(.006,.012),(.017,0)]:
                    y=h+dy
                    strip=sorted(samples,key=lambda p:abs(p[1]-y))[:65]
                    left,right=min(p[0] for p in strip)+.012,max(p[0] for p in strip)-.012
                    row=[]
                    for c in range(9):
                        x=left+(right-left)*c/8
                        near=sorted(samples,key=lambda p:(p[0]-x)**2+(p[1]-y)**2)[:12]
                        front=max(p[2] for p in near)
                        row.append((x,y,front+.003+lift*math.sin(math.pi*c/8)))
                    rows.append(row)
                patch("Pressed knee roll "+side+str(band),rows,joint,[(.32,.37,.40),(.72,.77,.78),(.88,.91,.91),(.46,.50,.52)])
    else:
        joint=bones.index("Head")
        cap=[p for p in surface(joint) if p[1]>1.76]
        for side in [-1,1]:
            for z0 in [.235,.294]:
                rows=[]
                for r in range(7):
                    z=z0+.038*r/6
                    row=[]
                    for c in range(5):
                        width=.0075*(.25+.75*math.sin(math.pi*r/6))
                        x=-.039+side*.046+(2*c/4-1)*width
                        near=sorted(cap,key=lambda p:(p[0]-x)**2+(p[2]-z)**2)[:8]
                        row.append((x,max(p[1] for p in near)+.0012,z))
                    rows.append(list(reversed(row)))
                patch("Vent grille "+str(side)+str(z0),rows,joint,[(.03,.038,.044) if r%2 else (.085,.095,.11) for r in range(7)])
    idx["max"]=[attrs["POSITION"]["count"]-1]
    data=bytearray()
    for v,block in zip(views,blocks):
        data.extend(b"\0"*(-len(data)%4));v["byteOffset"]=len(data);v["byteLength"]=len(block);data.extend(block)
    data.extend(b"\0"*(-len(data)%4));doc["buffers"][0]["byteLength"]=len(data)
    header=json.dumps(doc,separators=(",",":")).encode();header+=b" "*(-len(header)%4)
    destination.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(data),len(header),0x4e4f534a)+header+struct.pack("<II",len(data),0x004e4942)+data)
    print(role,attrs["POSITION"]["count"]-original_count,"added vertices")
