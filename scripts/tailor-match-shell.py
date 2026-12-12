"""Fit the padded pant and shoulder patterns to the model's existing bind pose.

Run tailor(path) in Blender on the layered player asset. All existing skin,
cloth corrections and animation clips remain in the original GLB.
"""
import json
import math
import struct
from pathlib import Path
from mathutils import Matrix, Vector


def tailor(path):
    path = Path(path)
    raw = path.read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    blob = bytearray(raw[28+size:])

    def layout(index, fmt):
        a = doc["accessors"][index]
        view = doc["bufferViews"][a["bufferView"]]
        return (a["count"], view.get("byteOffset", 0)+a.get("byteOffset", 0),
                view.get("byteStride", struct.calcsize(fmt)))

    def read(index, fmt):
        count, start, stride = layout(index, fmt)
        return [struct.unpack_from(fmt, blob, start+i*stride) for i in range(count)]

    def write(index, values):
        _, start, stride = layout(index, "<3f")
        for i, v in enumerate(values):
            struct.pack_into("<3f", blob, start+i*stride, *v)

    def pattern(values):
        blob.extend(bytes(-len(blob) % 4))
        start = len(blob)
        for v in values:
            blob.extend(struct.pack("<3f", *v))
        doc["bufferViews"].append(dict(buffer=0, byteOffset=start, byteLength=len(blob)-start, target=34962))
        doc["accessors"].append(dict(bufferView=len(doc["bufferViews"])-1, componentType=5126, count=len(values), type="VEC3"))
        return len(doc["accessors"])-1

    skin = doc["skins"][0]
    names = [doc["nodes"][j]["name"] for j in skin["joints"]]
    pivots = [Matrix([m[k:k+4] for k in range(0,16,4)]).transposed().inverted().translation
              for m in read(skin["inverseBindMatrices"], "<16f")]
    axes = [Vector(v) for v in ((1,0,0),(0,1,0),(0,0,1))]
    changed = 0
    for prim in doc["meshes"][0]["primitives"]:
        mat = doc["materials"][prim["material"]]["name"]
        pants = mat.endswith("Equipment")
        if not (pants or "Cloth " in mat or "Roster lettering" in mat):
            continue
        attrs = prim["attributes"]
        if "_SHELL_CUT" in attrs:
            raise ValueError("Shell already fitted")
        positions = [Vector(p) for p in read(attrs["POSITION"], "<3f")]
        normals = [Vector(n) for n in read(attrs["NORMAL"], "<3f")]
        weights = read(attrs["WEIGHTS_0"], "<4f")
        joints = read(attrs["JOINTS_0"], "4B")
        cut = [(0,0,0)]*len(positions)
        for i,(p,n,w,j) in enumerate(zip(positions,normals,weights,joints)):
            bone = names[j[w.index(max(w))]]
            if pants and not bone.startswith("Thigh."):
                continue
            if not pants and not bone.startswith("UpperArm."):
                continue
            side = bone[-1]
            start = pivots[names.index(bone)]
            end = pivots[names.index(("Shin." if pants else "Forearm.")+side)]
            rail = end-start
            across = axes[0]*(1 if side=="L" else -1)
            across = (across-rail*across.dot(rail)/rail.length_squared).normalized()

            def surface(point):
                axial = (point-start).dot(rail)/rail.length_squared
                radial = point-start-rail*axial
                lateral = radial.normalized().dot(across)
                if pants:
                    # Raised outer hip insert, split thigh guard and folded cuff.
                    height = .019*math.exp(-((axial-.28)/.26)**2)*max(0,lateral)
                    height += .012*math.exp(-((axial-.56)/.24)**2)*(1-lateral*lateral)
                    height -= .008*math.exp(-((axial-.46-.11*lateral)/.068)**2)
                    height += .006*math.cos(axial*42+2.7*lateral)*math.exp(-((axial-.75)/.22)**2)
                else:
                    height = .021*math.exp(-((axial-.12)/.28)**2)*max(0,lateral)
                    height -= .006*math.exp(-((axial-.37)/.085)**2)
                return height, lateral, axial
            height, lateral, axial = surface(p)
            if pants:
                cut[i] = (lateral, axial, 1)
            grad = Vector([(surface(p+d*.001)[0]-surface(p-d*.001)[0])/.002 for d in axes])
            positions[i] = p+n*height
            normals[i] = (n-grad+n*grad.dot(n)).normalized()
            changed += 1
        write(attrs["POSITION"], positions)
        write(attrs["NORMAL"], normals)
        a = doc["accessors"][attrs["POSITION"]]
        a["min"] = [min(v[j] for v in positions) for j in range(3)]
        a["max"] = [max(v[j] for v in positions) for j in range(3)]
        if pants:
            attrs["_SHELL_CUT"] = pattern(cut)
    doc["buffers"][0]["byteLength"] = len(blob)
    header = json.dumps(doc,separators=(",",":")).encode()
    header += b" "*(-len(header)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)+header+struct.pack("<II",len(blob),0x004e4942)+blob)
    print(path.name, changed, "tailored vertices")
