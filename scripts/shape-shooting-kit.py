"""Shape the outer protection in Blender, retaining the original GLB rig.

Call fit_pair(source_directory, output_directory, optional_blend_path) in
Blender. Work on the pre-fit GLBs. Don't roundtrip clips or custom attributes
through the glTF exporter. The temporary meshes use the original vertex order.
"""
import bpy
import json
import math
import struct
from mathutils import Vector, Matrix
from pathlib import Path


def bell(t, center, width):
    return math.exp(-((t-center) / width)**2)


def ramp(v, low, high):
    a = min(1., max(0., (v-low)/(high-low)))
    return a*a*(3-2*a)


def shape(glb, out, scene, location):
    keeper = glb.stem == 'goalie'
    raw = glb.read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20+size])
    if doc['asset'].get('extras', {}).get('shootingFit'):
        raise ValueError('Work from the unfitted mesh')
    data = bytearray(raw[28+size:])

    def records(key, fmt):
        a = doc['accessors'][key]
        v = doc['bufferViews'][a['bufferView']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        step = v.get('byteStride', struct.calcsize(fmt))
        return range(off, off+step*a['count'], step)

    def read(key, fmt):
        return [struct.unpack_from(fmt, data, i) for i in records(key, fmt)]

    def write(key, values):
        for off, p in zip(records(key, '<3f'), values):
            struct.pack_into('<3f', data, off, *p)

    skin = doc['skins'][0]
    names = [doc['nodes'][n]['name'] for n in skin['joints']]
    piv = {name: Matrix([m[k:k+4] for k in range(0, 16, 4)]).transposed().inverted().translation
           for name, m in zip(names, read(skin['inverseBindMatrices'], '<16f'))}
    axes = tuple(Vector(s) for s in ((1,0,0), (0,1,0), (0,0,1)))

    def sculpt(part, bone, p):
        side = bone[-1]
        sign = 1 if side == 'L' else -1
        arm = bone.startswith(('UpperArm.', 'Forearm.'))
        if arm and 'Cloth' in part:
            # One continuous elbow cup for both pieces. Keep the end of
            # the cuff at its sewn diameter so it can turn over the glove.
            shoulder, elbow, palm = (piv[j+side] for j in ('UpperArm.', 'Forearm.', 'Hand.'))
            def rail(a, b):
                v = b-a
                t = (p-a).dot(v)/v.length_squared
                r = p-a-v*t
                return t, r.normalized()
            u, ru = rail(shoulder, elbow)
            f, rf = rail(elbow, palm)
            outer = max(0, ru.x*sign)
            cup = bell((p-elbow).length, 0, .159)
            cap = bell(u, .124, .34)*(.22+.78*outer)
            # Round the top of the shoulder instead of a sharp ledge
            # between the yoke and the number panel.
            yoke = bell((p-shoulder).length, 0, .178)*ramp(p.y-shoulder.y, -.052, .078)
            if bone.startswith('UpperArm.'):
                drape = .009*bell(u, .55, .28)-.0035*bell(u+.05*ru.z, .47, .069)
                pad = ru*((.023 if keeper else .017)*cap+drape)
                pad.y += .018*yoke
                pad.x += sign*.008*yoke
            else:
                fold = .004*math.sin(24*f+rf.y*2.7+sign*rf.x)*bell(f, .45, .28)
                pad = rf*(.012+fold)*ramp(f, -.12, .29)*(1-ramp(f, .56, .93))
            return pad + (p-elbow).normalized()*cup*(.022 if keeper else .018)
        if 'Equipment' in part and bone.startswith('Hand.') and not keeper:
            # Leave shaft, palm sockets and finger holes intact. Enlarge
            # the segmented outer foam, especially at the heel of the hand.
            gap = p-piv[bone]
            r = gap.length
            return gap.normalized()*(.0085*ramp(r, .05, .103)*(1-ramp(r, .136, .175)))
        if 'Sock' in part and bone.startswith(('Thigh.', 'Shin.')):
            knee, boot = piv['Shin.'+side], piv['Foot.'+side]
            line = boot-knee
            t = (p-knee).dot(line)/line.length_squared
            radial = (p-knee-t*line).normalized()
            front = max(0, radial.z)
            shell = (.009+.008*front)*bell(t, .21, .5)
            return radial*shell + (p-knee).normalized()*.009*bell((p-knee).length, .07, .084)
        if 'Equipment' in part and bone.startswith('Thigh.'):
            leg = p-piv[bone]
            line = piv['Shin.'+side]-piv[bone]
            t = leg.dot(line)/line.length_squared
            radial = (leg-line*t).normalized()
            # Protect the outside quad, keeping the inside stride clear.
            return radial*(.015*bell(t, .53, .28)*ramp(radial.x*sign, -.36, .51))
        return Vector((0,0,0))

    if not keeper:
        # WristFit counter-rotates the stick after posing the elbow. Both
        # sockets must receive that rotation, only the heel may translate.
        slide = names.index("StickSlide")
        hand = skin['joints'][names.index("Hand.R")]
        knob = len(skin['joints'])
        doc['nodes'][hand]['children'].append(len(doc['nodes']))
        skin['joints'].append(len(doc['nodes']))
        doc['nodes'].append({'name': 'StickKnob'})
        inverse = doc['accessors'][skin['inverseBindMatrices']]
        view = doc['bufferViews'][inverse['bufferView']]
        assert view['byteLength'] == 64*knob and len(data) % 4 == 0
        start = view['byteOffset']
        end = start+view['byteLength']
        matrices = data[start:end]
        matrices.extend(matrices[64*slide:64*(slide+1)])
        view.update(byteOffset=len(data), byteLength=len(matrices))
        data.extend(matrices)
        inverse['count'] += 1
        doc['buffers'][0]['byteLength'] = len(data)

    changed = 0
    for prim in doc['meshes'][0]['primitives']:
        part = doc['materials'][prim['material']]['name']
        attrs = prim['attributes']
        pos = [Vector(p) for p in read(attrs['POSITION'], '<3f')]
        normals = [Vector(n) for n in read(attrs['NORMAL'], '<3f')]
        joint_ids = read(attrs['JOINTS_0'], '4B')
        weights = read(attrs['WEIGHTS_0'], '<4f')
        if not keeper:
            # The slider used to take the butt tape along with the heel.
            # Its inverse bind is identical to Hand.R. Pin the butt within
            # the palm and reserve reach compensation for the lower shaft.
            jo = records(attrs['JOINTS_0'], '4B')
            wo = records(attrs['WEIGHTS_0'], '<4f')
            grip = Vector((-.251,1.290,.351))
            ray = Vector((.773,.037,.404))-grip
            for i, joints in enumerate(joint_ids):
                if joints[0] != slide:
                    continue
                t = (pos[i]-grip).dot(ray) / ray.length_squared
                if t >= .96:
                    continue
                assert weights[i][0] > .999
                # Linear, monotonic even at maximum choke. Do not bend
                # the handle between the gloves while loading the kick.
                w = min(1., max(0., (t-.31)/.65))
                struct.pack_into('4B', data, jo[i], knob, slide, 0, 0)
                struct.pack_into('<4f', data, wo[i], 1-w, w, 0., 0.)
        idx = prim['indices']
        fmt = {5121:'B', 5123:'<H', 5125:'<I'}[doc['accessors'][idx]['componentType']]
        indices = [i[0] for i in read(idx, fmt)]
        mesh = bpy.data.meshes.new(part)
        mesh.from_pydata(pos, [], list(zip(*[iter(indices)]*3)))
        obj = bpy.data.objects.new(part, mesh)
        scene.collection.objects.link(obj)
        obj.rotation_euler.x = math.pi/2
        obj.location.x = location
        mat = bpy.data.materials.new(part)
        mat.diffuse_color = (.19,.25,.33,1) if 'Equipment' in part else (.66,.76,.9,1)
        mesh.materials.append(mat)
        for i, vertex in enumerate(mesh.vertices):
            p = vertex.co.copy()
            bone = names[joint_ids[i][weights[i].index(max(weights[i]))]]
            delta = sculpt(part, bone, p)
            if delta.length < .00001:
                continue
            assert delta.length < .046
            vertex.co += delta
            # Transform authored normals with the local inverse transpose,
            # preserving hard seams between padded panels.
            J = Matrix([e+(sculpt(part, bone, p+.0005*e)-delta)*2000 for e in axes])
            normals[i] = (J.inverted_safe() @ normals[i]).normalized()
            changed += 1
        mesh.update()
        mesh.normals_split_custom_set_from_vertices(normals)
        pos = [v.co.copy() for v in mesh.vertices]
        write(attrs['POSITION'], pos)
        write(attrs['NORMAL'], normals)
        acc = doc['accessors'][attrs['POSITION']]
        acc['min'] = [min(v[j] for v in pos) for j in range(3)]
        acc['max'] = [max(v[j] for v in pos) for j in range(3)]
    doc['asset'].setdefault('extras', {})['shootingFit'] = 1
    header = json.dumps(doc, separators=(',', ':')).encode()
    header += b' '*(-len(header)%4)
    packed = struct.pack('<4sIIII', b'glTF', 2, 28+len(header)+len(data), len(header), 0x4e4f534a)
    (out/glb.name).write_bytes(packed+header+struct.pack('<II',len(data),0x004e4942)+data)
    print(glb.name, changed, 'vertices shaped')


def fit_pair(source, output, preview=None):
    scene = bpy.data.scenes.new('Shooting kit')
    try:
        for i, name in enumerate(('skater.glb', 'goalie.glb')):
            shape(Path(source)/name, Path(output), scene, i*1.6)
        if preview:
            bpy.data.libraries.write(str(preview), {scene}, compress=True)
    finally:
        for obj in list(scene.objects):
            mesh = obj.data
            material = mesh.materials[0]
            bpy.data.objects.remove(obj, do_unlink=True)
            bpy.data.meshes.remove(mesh)
            bpy.data.materials.remove(material)
        bpy.data.scenes.remove(scene)
