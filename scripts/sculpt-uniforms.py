"""Reshape the two match uniforms in Blender without re-baking their skeletons or clips.

Supply an original GLB and an output path. Mesh positions are in glTF bind space.
"""
import json
import math
import struct
import bpy
from mathutils import Vector


def sculpt_uniform(original, destination, goalie):
    raw = original.read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    binary = bytearray(raw[28+size:])
    scene = bpy.data.scenes.new("Match kit | "+("Goalie" if goalie else "Skater"))

    def offset(accessor):
        view = doc["bufferViews"][accessor["bufferView"]]
        return view.get("byteOffset",0)+accessor.get("byteOffset",0)

    def scale_at(y):
        # Shoulder caps, tucked waist, padded breezers and squared shin guards.
        def bell(mid, width):
            return math.exp(-((y-mid)/width)**2)
        return (1+(.22 if goalie else .16)*bell(1.43,.115)-.07*bell(1.02,.14)
                +.09*bell(.80,.13)+(.16 if goalie else .06)*bell(.46,.26),
                1+.12*bell(1.38,.16)+.10*bell(.80,.13)+(.17 if goalie else .07)*bell(.46,.23))

    for primitive in doc["meshes"][0]["primitives"]:
        material = doc["materials"][primitive["material"]]["name"]
        if material.endswith(("Blade tape","Visor","Cornea")):
            continue
        p, n = [doc["accessors"][primitive["attributes"][k]] for k in ("POSITION","NORMAL")]
        points = list(struct.iter_unpack("<fff",binary[offset(p):offset(p)+p["count"]*12]))
        idx = doc["accessors"][primitive["indices"]]
        fmt = {5123:"H",5125:"I"}[idx["componentType"]]
        order = struct.unpack_from("<"+fmt*idx["count"],binary,offset(idx))
        mesh = bpy.data.meshes.new(material)
        mesh.from_pydata([(x,-z,y) for x,y,z in points], [], list(zip(order[::3],order[1::3],order[2::3])))
        obj = bpy.data.objects.new(material,mesh)
        scene.collection.objects.link(obj)
        for i,v in enumerate(mesh.vertices):
            x,y,z = points[i]
            # Keep the existing helmet, face and stick contacts registered.
            if y>=1.58 or (z>.38 and y<1.35):
                continue
            sx,sz = scale_at(y)
            blend = max(0,min(1,(1.58-y)/.09))*max(0,min(1,(.38-z)/.07))
            sx,sz = 1+(sx-1)*blend,1+(sz-1)*blend
            v.co.x = x*sx
            v.co.y = -z*sz
            struct.pack_into("<fff",binary,offset(p)+12*i,v.co.x,v.co.z,-v.co.y)
            nx,ny,nz = struct.unpack_from("<fff",binary,offset(n)+12*i)
            normal = Vector((nx/sx,ny,nz/sz)).normalized()
            struct.pack_into("<fff",binary,offset(n)+12*i,*normal)
        mesh.update()
        coords = list(struct.iter_unpack("<fff",binary[offset(p):offset(p)+p["count"]*12]))
        p["min"],p["max"] = [[fn(axis) for axis in zip(*coords)] for fn in (min,max)]
    header = json.dumps(doc,separators=(",",":")).encode()
    header += b" "*(-len(header)%4)
    destination.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(binary),len(header),0x4e4f534a)+header+
                            struct.pack("<II",len(binary),0x004e4942)+binary)
    print(scene.name,len(scene.objects),"parts",destination.stat().st_size,"bytes")
