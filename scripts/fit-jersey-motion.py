"""Author two fitted jersey shapes in Blender space without rebaking the GLB skeleton."""
import json
import math
import struct
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


def jersey_shapes(path):
    path = Path(path)
    raw = path.read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+length])
    blob = bytearray(raw[28+length:28+length+doc["buffers"][0]["byteLength"]])
    views, accessors = doc["bufferViews"], doc["accessors"]

    def vectors(index):
        accessor = accessors[index]
        view = views[accessor["bufferView"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        stride = view.get("byteStride", 12)
        return [struct.unpack_from("<3f", blob, start+i*stride) for i in range(accessor["count"])]

    def add_attribute(values):
        blob.extend(b"\0"*(-len(blob)%4))
        start = len(blob)
        for value in values:
            blob.extend(struct.pack("<3f", *value))
        views.append(dict(buffer=0, byteOffset=start, byteLength=len(blob)-start, target=34962))
        accessors.append(dict(bufferView=len(views)-1, componentType=5126, count=len(values), type="VEC3"))
        return len(accessors)-1

    def deformation(p, transverse):
        x,y,z = p
        # Pin the yoke and elbow pads. The panels along the free hem lag most.
        t = min(1.,max(0.,(1.235-y)/.34))
        t = t*t*(3.-2.*t)
        width = abs(x+.035)
        body = min(1.,max(0.,(.40-width)/.11))
        w = t*(.32+.68*body)
        fold = math.sin(28.*(x+.035)+8.*z)
        if transverse:
            return Vector((w*(.034+.008*fold),w*.012*math.sin(8.*x),w*.009*fold))
        return Vector((w*.008*fold,w*(.012+.009*fold),-w*(.047+.012*fold)))

    count = 0
    for primitive in doc["meshes"][0]["primitives"]:
        if "Cloth " not in doc["materials"][primitive["material"]]["name"]:
            continue
        attrs = primitive["attributes"]
        if "_HEM_DRAG" in attrs:
            raise ValueError(f"{path.name} already has the hem fit")
        points = vectors(attrs["POSITION"])
        normals = vectors(attrs["NORMAL"])
        mesh = bpy.data.meshes.new("Sweater pattern")
        obj = bpy.data.objects.new("Hem fitting", mesh)
        try:
            mesh.from_pydata([(x,-z,y) for x,y,z in points], [], [])
            obj.shape_key_add(name="Rest")
            for name, transverse in [("_HEM_DRAG", False), ("_HEM_TURN", True)]:
                shape = obj.shape_key_add(name=name)
                offsets, tilts = [], []
                for i,(p,n) in enumerate(zip(points,normals)):
                    point=Vector(p)
                    d=deformation(point,transverse)
                    shape.data[i].co = mesh.vertices[i].co + Vector((d.x,-d.z,d.y))
                    delta=shape.data[i].co-mesh.vertices[i].co
                    offsets.append((delta.x,delta.z,-delta.y))
                    # Inverse transpose of the local deformation gradient keeps
                    # fabric highlights attached to the bend across panel seams.
                    axes=[]
                    for axis in range(3):
                        step=Vector((0.,0.,0.));step[axis]=.001
                        axes.append((deformation(point+step,transverse)-deformation(point-step,transverse)+2*step)/.002)
                    jacobian=Matrix(axes).transposed()
                    normal=Vector(n)
                    tilts.append((jacobian.inverted().transposed()@normal).normalized()-normal)
                attrs[name]=add_attribute(offsets)
                attrs[name+"_N"]=add_attribute(tilts)
                count+=len(points)
        finally:
            bpy.data.objects.remove(obj,do_unlink=True)
            bpy.data.meshes.remove(mesh)
    doc["buffers"][0]["byteLength"]=len(blob)
    header=json.dumps(doc,separators=(",",":")).encode()
    header+=b" "*(-len(header)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)+header+
                     struct.pack("<II",len(blob),0x004e4942)+blob)
    return count
