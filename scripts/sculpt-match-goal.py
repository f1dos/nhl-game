"""Run inside Blender. Author a regulation-sized cage in metres, facing -X."""
import base64
import json
import math
import zlib
from pathlib import Path

import bpy
from mathutils import Vector


def build_goal(destination):
    scene = bpy.data.scenes.new("Match assets | regulation goal")
    parts = {}

    def cable(group, points, radius, sides):
        vertices, faces = parts.setdefault(group, ([], []))
        start = len(vertices)
        points = [Vector(p) for p in points]
        normal = None
        for i, point in enumerate(points):
            tangent = (points[min(i+1, len(points)-1)] - points[max(0, i-1)]).normalized()
            if normal is None:
                normal = tangent.orthogonal().normalized()
            normal = (normal - tangent * normal.dot(tangent)).normalized()
            cross = tangent.cross(normal)
            for k in range(sides):
                angle = math.tau*k/sides
                vertices.append(point + radius*(normal*math.cos(angle)+cross*math.sin(angle)))
                if i:
                    a = start+(i-1)*sides+k
                    b = start+(i-1)*sides+(k+1)%sides
                    faces.append((a, b, b+sides, a+sides))

    width, height = .9144, 1.2192
    def shell(angle, t):
        depth = 1.12-.56*t+.045*math.sin(math.pi*t)
        return (depth*math.sin(angle), width*math.cos(angle), .038+(height-.065)*t)

    angles = [math.pi*i/48 for i in range(49)]
    cable("Enamel", [(0,-width,.025),(0,-width,height),(0,width,height),(0,width,.025)], .0254, 12)
    cable("Skirt", [shell(a,0) for a in angles], .049, 10)
    cable("Enamel", [shell(a,1) for a in angles], .019, 8)
    cable("Support", [shell(math.pi/2,0),shell(math.pi/2,1),(0,0,height)], .017, 8)
    # Continuous diamond lacing, tensioned between the skirt and top hoop.
    for row in range(20):
        for col in range(48):
            other = col + (1 if (col+row)%2==0 else -1)
            if 0 <= other <= 48:
                cable("Net", [shell(angles[col],row/20),shell(angles[other],(row+1)/20)], .004, 4)
        if row%2==0:
            cable("Net",[shell(math.pi,row/20),shell(angles[-2],(row+1)/20)],.004,4)
    for i,a in enumerate(angles):
        x,y,z = shell(a,1)
        if i not in (0,48):
            cable("Roof",[(0,y,z),(x,y,z)],.004,4)
    for j in range(1,11):
        cable("Roof",[(shell(a,1)[0]*j/11,*shell(a,1)[1:]) for a in angles],.004,4)
    data = {}
    for name,(vertices,faces) in parts.items():
        mesh = bpy.data.meshes.new("Match goal | "+name)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        scene.collection.objects.link(obj)
        material = bpy.data.materials.new(mesh.name)
        material.diffuse_color = (.58,.012,.025,1) if name=="Enamel" else (.83,.82,.77,1)
        material.use_nodes = True
        bsdf = next(n for n in material.node_tree.nodes if n.type=="BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = material.diffuse_color
        mesh.materials.append(material)
        mesh.calc_loop_triangles()
        positions = [round(n*10000) for v in mesh.vertices for n in (v.co.x,v.co.z,-v.co.y)]
        indices = [i for tri in mesh.loop_triangles for i in tri.vertices]
        data[name] = [positions,indices]
    packed = zlib.compress(json.dumps(data,separators=(",",":")).encode(),9)
    destination.write_text(json.dumps(base64.b64encode(packed).decode()),encoding="ascii")
    print(scene.name, sum(len(f) for _,f in parts.values()), "quads", len(packed), "bytes")
