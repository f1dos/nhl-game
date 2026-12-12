"""Blender bind-space correctives for a folding catcher and compressible shoulder caps."""
import json
import math
import struct
from pathlib import Path
from mathutils import Matrix, Vector


def sculpt(path):
    path = Path(path)
    raw = path.read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20 + size])
    blob = bytearray(raw[28 + size:])

    def read(index, fmt):
        accessor = doc["accessors"][index]
        view = doc["bufferViews"][accessor["bufferView"]]
        start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        stride = view.get("byteStride", struct.calcsize(fmt))
        return [struct.unpack_from(fmt, blob, start + i * stride) for i in range(accessor["count"])]

    def block(values, fmt):
        blob.extend(bytes(-len(blob) % 4))
        start = len(blob)
        for value in values:
            blob.extend(struct.pack(fmt, *value))
        doc["bufferViews"].append(dict(buffer=0, byteOffset=start, byteLength=len(blob)-start))
        return len(doc["bufferViews"]) - 1

    def sparse(count, indices, vectors):
        index_view = block(((i,) for i in indices), "<H")
        value_view = block(vectors, "<3f")
        doc["accessors"].append(dict(count=count, componentType=5126, type="VEC3",
            sparse=dict(count=len(indices), indices=dict(bufferView=index_view, componentType=5123),
                        values=dict(bufferView=value_view))))
        return len(doc["accessors"]) - 1

    skin = doc["skins"][0]
    names = [doc["nodes"][i]["name"] for i in skin["joints"]]
    binds = read(skin["inverseBindMatrices"], "<16f")
    pivots = dict(zip(names, (Matrix([m[k:k+4] for k in range(0,16,4)]).transposed().inverted().translation for m in binds)))
    changes = {}
    for prim in doc["meshes"][0]["primitives"]:
        mat = doc["materials"][prim["material"]]["name"]
        catcher = mat == "goalie Equipment"
        pads = path.stem == "skater" and "Cloth " in mat
        if not (catcher or pads):
            continue
        attrs = prim["attributes"]
        points = list(map(Vector, read(attrs["POSITION"], "<3f")))
        normals = list(map(Vector, read(attrs["NORMAL"], "<3f")))
        joints = read(attrs["JOINTS_0"], "4B")
        weights = read(attrs["WEIGHTS_0"], "<4f")
        for side in (["L"] if catcher else ["L", "R"]):
            key = "_CATCH_FOLD" if catcher else "_CHECK_" + side
            if key in attrs:
                continue
            origin = pivots[("Hand." if catcher else "UpperArm.") + side]
            sx = 1 if side == "L" else -1
            # The break runs up the web from the heel. Its two wings curl
            # toward the puck, with the cuff and centre lace staying anchored.
            hinge = Vector((.45,.89,.06)).normalized()
            across = Vector((hinge.y,-hinge.x,0)).normalized()

            def deform(p):
                r = p-origin
                if catcher:
                    u = r.dot(hinge)
                    across_break = r.dot(across)
                    heel = max(0., min(1., (r.z + .45*u - .015)/.10))
                    angle = -.94*math.tanh(across_break/.052)*heel*heel*(3-2*heel)
                    return origin + Matrix.Rotation(angle, 3, hinge) @ r
                radius = ((r.x-sx*.047)/.135)**2 + (r.y/.133)**2 + (r.z/.155)**2
                pressure = max(0., 1-radius*.42)**2
                return p + Vector((-sx*.045*pressure, -.021*pressure,
                    .011*math.sin(48*r.y + 8*r.z)*pressure))

            ids, offsets, rotations = [], [], []
            for i,(p,n,js,ws) in enumerate(zip(points,normals,joints,weights)):
                mask = sum(w for j,w in zip(js,ws) if names[j]=="Hand.L") if catcher else 1.
                if mask < .01:
                    continue
                moved = (deform(p)-p)*mask
                if moved.length < .00015:
                    continue
                # Transform the normal by the same local deformation gradient
                # as the surface, including the flexible leather hinge.
                a = n.orthogonal().normalized()
                b = n.cross(a)
                tangent = (deform(p+a*.0005)-deform(p-a*.0005))
                bitangent = (deform(p+b*.0005)-deform(p-b*.0005))
                ids.append(i); offsets.append(moved)
                rotations.append((tangent.cross(bitangent).normalized()-n)*mask)
            if ids:
                attrs[key] = sparse(len(points), ids, offsets)
                attrs[key+"_N"] = sparse(len(points), ids, rotations)
                changes[key] = changes.get(key,0)+len(ids)
            elif pads:
                # All shirt panels have the same attribute layout so the
                # renderer can batch the jersey into one skinned draw.
                zero = len(doc["accessors"])
                doc["accessors"].append(dict(count=len(points), componentType=5126, type="VEC3"))
                attrs[key] = attrs[key+"_N"] = zero

    # A stretch-knit gusset connects the jersey lining to the heel of each
    # glove. Blend over the wrist so pronation twists the pleats as one piece.
    cuff_name = path.stem + " Wrist gusset"
    existing = next((p for p in doc["meshes"][0]["primitives"]
                     if doc["materials"][p["material"]]["name"] == cuff_name), None)
    if existing is None or existing.get("extras", {}).get("tailored") != 2:
        pos, normal, pigment, bones, weight, faces = [], [], [], [], [], []
        # Tuck both ends inside the equipment, including when the palm turns
        # through a right angle. The wrist crease is narrower than the cuff.
        rings = [(-.121,.038),(-.105,.043),(-.088,.044),(-.077,.040),
                 (-.064,.043),(-.052,.038),(-.040,.041),(-.026,.036),
                 (-.011,.033),(.005,.030),(.022,.015)]
        for side in ("L","R"):
            wrist = pivots["Hand."+side]
            direction = (wrist-pivots["Forearm."+side]).normalized()
            axis = direction.orthogonal().normalized()
            up = direction.cross(axis).normalized()
            start = len(pos)
            for h,radius in rings:
                w = max(0.,min(1.,(h+.057)/.069))
                w = w*w*(3-2*w)
                for step in range(20):
                    theta = step*math.tau/20
                    thickness = radius*(1.15 if path.stem=="goalie" else 1.)
                    radial = axis*math.cos(theta) + up*.85*math.sin(theta)
                    pos.append(wrist+direction*h + radial*thickness)
                    normal.append(Vector((0,0,0)))
                    yarn=.84 if step%5==0 else 1.
                    pigment.append((.011*yarn,.015*yarn,.022*yarn,1.))
                    bones.append((names.index("Forearm."+side),names.index("Hand."+side),0,0))
                    weight.append((1-w,w,0,0))
            for row in range(len(rings)-1):
                for i in range(20):
                    a=start+row*20+i; b=start+row*20+(i+1)%20
                    for tri in [(a,b,a+20),(b,b+20,a+20)]:
                        n=(pos[tri[1]]-pos[tri[0]]).cross(pos[tri[2]]-pos[tri[0]])
                        for k in tri:normal[k]+=n
                        faces.extend((k,) for k in tri)
        def append_attr(key,values,fmt,type_,component):
            if existing is not None:
                index = existing["indices"] if key == "indices" else existing["attributes"][key]
                accessor = doc["accessors"][index]
                assert len(values) == accessor["count"]
                view = doc["bufferViews"][accessor["bufferView"]]
                start = view.get("byteOffset",0)+accessor.get("byteOffset",0)
                for i,value in enumerate(values):
                    struct.pack_into(fmt,blob,start+i*struct.calcsize(fmt),*value)
                return index
            view=block(values,fmt)
            doc["accessors"].append(dict(bufferView=view,count=len(values),componentType=component,type=type_))
            return len(doc["accessors"])-1
        position=append_attr("POSITION",pos,"<3f","VEC3",5126)
        doc["accessors"][position].update(min=[min(v[k] for v in pos) for k in range(3)],
                                         max=[max(v[k] for v in pos) for k in range(3)])
        attrs=dict(POSITION=position,NORMAL=append_attr("NORMAL",[n.normalized() for n in normal],"<3f","VEC3",5126),
                   COLOR_0=append_attr("COLOR_0",pigment,"<4f","VEC4",5126),
                   JOINTS_0=append_attr("JOINTS_0",bones,"4B","VEC4",5121),
                   WEIGHTS_0=append_attr("WEIGHTS_0",weight,"<4f","VEC4",5126))
        indices=append_attr("indices",faces,"<H","SCALAR",5123)
        if existing is None:
            doc["materials"].append(dict(name=cuff_name,pbrMetallicRoughness=dict(roughnessFactor=.94,metallicFactor=0)))
            existing=dict(material=len(doc["materials"])-1,attributes=attrs,indices=indices)
            doc["meshes"][0]["primitives"].append(existing)
        existing.setdefault("extras",{})["tailored"]=2
        changes["wrist gussets"]=len(pos)
    blob.extend(bytes(-len(blob)%4))
    doc["buffers"][0]["byteLength"] = len(blob)
    header = json.dumps(doc,separators=(",",":")).encode()
    header += b" "*(-len(header)%4)
    path.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(header)+len(blob),len(header),0x4e4f534a)
                     +header+struct.pack("<II",len(blob),0x004e4942)+blob)
    print(path.name, changes)
