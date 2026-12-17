"""Blender background script. Build staff details in head-pivot space.
No scene objects or external assets. Output axes match the GLTF runtime.
Run: blender -b --python scripts/sculpt-staff.py
"""
from math import sin, cos, pi, sqrt, exp
from pathlib import Path
import base64, json, random, zlib
import bmesh
from mathutils import Vector

rng=random.Random(7410)
out={}
tau=2*pi
def begin():
    global bm,values
    bm=bmesh.new()
    values={}
def vert(co,shade=1):
    v=bm.verts.new(co)
    values[v]=shade
    return v
def bridge(rows,wrap=True):
    for a,b in zip(rows,rows[1:]):
        for i in range(len(a) if wrap else len(a)-1):
            j=(i+1)%len(a)
            bm.faces.new((a[i],a[j],b[j],b[i]))
def end(name):
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.verts.index_update()
    out[name]=[[n for v in bm.verts for n in
                [*(round(x*10) for x in v.co),round(values[v]*100)]],
               [v.index for f in bm.faces for v in f.verts]]
    bm.free()
def tube(path,radii,shade,sides=7):
    points=list(map(Vector,path))
    rows=[]
    along=Vector((0,0,1))
    for k,p in enumerate(points):
        tangent=(points[min(k+1,len(path)-1)]-points[max(0,k-1)]).normalized()
        if abs(along.dot(tangent))>.97: along=Vector((0,1,0))
        side=tangent.cross(along).normalized()
        along=side.cross(tangent).normalized()
        rows.append([vert(p+(side*cos(tau*j/sides)+along*sin(tau*j/sides))*radii[k],shade)
                     for j in range(sides)])
    bridge(rows)

# Neck, sternomastoids and occipital plane. A tapered overlap with
# the scanned cheeks leaves room for the animated jaw to lower.
begin()
rows=[]
for y,w,d,z,light in [(-45,76,68,-7,.45),(0,65,58,-4,.71),(33,58,54,-3,.72),
                       (58,56,52,-4,.59),(86,57,54,-6,.43),(108,64,61,-9,.56),
                       (132,72,65,-10,.72),(160,76,68,-11,.86),
                       (182,77,74,-12,.93),(205,78,79,-10,.88),(222,76,84,-10,.84),
                       (240,72,82,-9,.77),(257,61,72,-9,.68),(270,46,54,-10,.67),
                       (284,8,11,-11,.68)]:
    row=[]
    for i in range(48):
        a=tau*i/48
        crease=exp(-((cos(a)-(.84-.005*y))/.115)**2)*exp(-((y-55)/51)**2)
        row.append(vert(((w+3.1*crease)*sin(a),y,z+(d+3*crease)*cos(a)),light+.045*crease))
    rows.append(row)
bridge(rows)
for s in [-1,1]:
    def ear(a,r,h):
        return (s*(h-5*r*cos(a)+2*r*sin(a)),157+32*r*sin(a)+1.4*r*cos(a),-2+17*r*cos(a)-4*r*sin(a))
    rows=[]
    for r,h,l in [(.02,78,.47),(.3,79,.44),(.49,86,.74),(.63,85,.72),
                  (.81,90,.98),(.94,87,.98),(1,82,.89),(.91,72,.72),(.2,66,.66)]:
        rows.append([vert(ear(tau*j/24,r,h),l) for j in range(24)])
    bridge(rows)
    tube([ear(.5+i*.41,.45,86) for i in range(10)],[.2,2,2.4,2.6,2.9,3,3,2,1.5,.4],.89)
    tube([ear(-.7+i*.22,.43,84) for i in range(5)],[1,3.8,4,3.2,1],.86)
end('skin')

# Scalp, parting and overlapping tapered tufts. The hairline
# changes around the ears and recedes at both temples.
def surface(a,t,offset=0):
    c=cos(a)
    cut=1/(1+exp(-19*(c-.57)))
    y0=115+71*max(0,1-abs(c)*1.46)+cut*(111+4*sin(3*a))
    y0+=4*max(0,(c-.59)/.41)*sin(2.4*a)**2
    from math import asin
    edge=asin((y0-183)/102)
    u=edge+(pi*.5-edge)*t
    lift=.6+7*max(0,c)*sin(pi*t)+offset-17*max(0,-c)**2*max(0,1-t*3)**2
    return (sin(a)*cos(u)*(83+lift)-6*sin(t*pi/2)**3,
            183+sin(u)*(100+lift),-10+cos(a)*cos(u)*(114+lift))
begin()
bridge([[vert(surface(tau*i/84,.998*j/12),.76+.06*sin(i*8.15)) for i in range(84)]
        for j in range(13)])
for k in range(149):
    a=tau*k/149+rng.uniform(-.021,.021)
    amp=rng.uniform(1.1,3.8)
    end_t=rng.uniform(.71,1.02)
    width=rng.uniform(.039,.081)
    shade=rng.uniform(.65,1.35)
    start=rng.uniform(-.018,.007)
    rows=[]
    for j in range(10):
        t=j/9
        mid=a-sin(t*1.35)*(.23+.53*max(0,cos(a)))*(-.53 if .55<a<2.8 else 1)
        w=width*(.43+.58*sin(pi*t))*(1-.88*t**6)
        rows.append([vert(surface(mid+w*d,start+(end_t-start)*t,
                          (-.65+amp*(1-d*d))*sin(pi*t)**.54-.52),
                          shade*(1-.35*d*d)*(.92+.26*t))
                     for d in (-1,0,1)])
    bridge(rows,False)
for s in [-1,1]:
    rows=[]
    for y,x,z,w in [(154,76,24,4),(172,78,22,10),(194,79,22,14),(209,76,21,14)]:
        rows.append([vert((s*(x-3*d),y,z+w*d),.81+.08*d) for d in [-1,0,1]])
    bridge(rows,False)
end('hair')

# Lightweight browline frames. Thin bridge rests on the ridge of
# the nose. Arms are swept back above the ear.
begin()
for s in [-1,1]:
    ring=[]
    for i in range(37):
        a=tau*i/36
        def corner(x):return (1 if x>=0 else -1)*abs(x)**.63
        x=36.8+25.8*corner(cos(a))
        ring.append((x*s,171+16*corner(sin(a))+.044*x,110-.0044*x*x))
    tube(ring,[1.45+.53*sin(tau*i/36) for i in range(37)],1)
    tube([(s*x,y,z) for x,y,z in [(61,183,93),(67,185,87),(72,185,71),(79,184,39),
              (81,184,7),(82,182,-8),(81,167,-25)]],[2.5,2.5,2,1.8,1.8,2,1.5],1)
tube([(i,178+4*(1-i*i/144),110-2*i*i/144) for i in range(-12,13,3)],[1.6]*9,1)
end('frames')
encoded=base64.b64encode(zlib.compress(json.dumps(out,separators=(',',':')).encode(),9)).decode()
path=Path(__file__).resolve().parents[1]/'src/assets/match-night/staff.json'
path.write_text(json.dumps({'mesh':encoded}),encoding='utf-8')
print(path,len(encoded),{k:len(v[1])//3 for k,v in out.items()})
