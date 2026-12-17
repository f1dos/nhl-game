"""Build the reusable bench kit. Run blender --background --python scripts/build-dugout.py."""
import base64
import json
from pathlib import Path
import zlib

import bmesh
from mathutils import Vector
from math import sin,cos,pi
def build_bench():
    # Build in metres in Blender (Y behind bench), pack into the game's mm basis.
    bm=bmesh.new()
    colors=['7,10,14','22,27,34','108,121,133','206,212,214','225,56,13','6,45,33','4,5,7','0,0,1','35,46,57']
    def strip(rows,colors,wrap=False):
        prev=[]
        for i,row in enumerate(rows):
            cur=[bm.verts.new(p) for p in row]
            if prev:
                for j in range(0 if wrap else 1,len(row)):
                    f=bm.faces.new((prev[j-1],prev[j],cur[j],cur[j-1]))
                    f.material_index=colors[min(len(colors)-1,i-1)]
            prev=cur
    def box(x,y,z,a,b,c,k,rad=0):
        count=len(bm.faces)
        v=bmesh.ops.create_cube(bm,size=1)['verts']
        for q in v:q.co=Vector((x+q.co.x*a,y+q.co.y*b,z+q.co.z*c))
        if rad:bmesh.ops.bevel(bm,geom=list({e for u in v for e in u.link_edges}),offset=rad,segments=2,profile=.5)
        for f in list(bm.faces)[count:]:f.material_index=k
    # Rubber floor on coaches' step, a recessed channel for the spare shafts.
    box(0,16.29,.155,12.31,1.27,.31,0,.03)
    box(0,15.657,1.105,12.18,.128,.116,0,.028)
    box(0,15.612,.938,12.12,.1,.25,7,.011)
    box(0,15.157,.647,12.08,.05,.11,1,.014)
    for x in [-5.86,5.86]:
        box(x,15.91,1.23,.54,.27,.15,1,.024)
        for j in range(4):
            q=x-.189+.127*j
            # ribbed squeeze bottles with cap, screw ring, white ID sleeve
            prof=[(1.255,.047),(1.344,.047),(1.352,.04),(1.37,.04),(1.377,.046),(1.4,.046),(1.451,.046),(1.458,.038),(1.474,.031),(1.477,.044),(1.508,.043),(1.52,.019),(1.548,.012),(1.549,.001)]
            strip([[(q+r*cos(k*pi/6),15.9+r*sin(k*pi/6),h-(j%2)*.018) for k in range(12)]for h,r in prof],[5,5,5,5,5,3,5,5,4,4,4,3,0],True)
    # Towel folds are continuous across the support and have coloured woven borders.
    for index,x in enumerate([-3.78,2.38,4.87]):
        rows=[]
        for j,(y,z) in enumerate([(15.77,.97),(15.77,1.134),(15.732,1.176),(15.58,1.176),(15.553,1.142),(15.546,1.04),(15.55,.97),(15.53,.95),(15.52,.935),(15.52,.925),(15.51,.89)]):
            row=[]
            for n in range(17):
                u=n/16
                row.append((x+(u-.5)*.49+.017*sin(3*u+index),y+.021*cos(u*18+index),z+.017*sin(12*u+index)+.03*u))
            rows.append(row)
        strip(rows,[3,3,3,3,3,3,7,3,7,3])
    # spare sticks on a stand behind each end of the bench
    for direction in [-1,1]:
        X=5.56*direction
        box(X,16.37,1.32,.68,.18,.063,1,.01)
        for j in range(5):
            x=X+direction*(j-2)*.095
            y=16.37+.027*(j%2)
            h=1.91+.038*(j%4)
            box(x,y,.5*(.31+h),.03,.024,h-.31,6,.002)
            box(x,y,h-.67,.032,.026,.13,7)
            box(x,y,h-.57,.032,.026,.029,3)
            box(x,y,h-.52,.032,.026,.031,3)
            strip([[(x+dx*direction,y+dy,z+h+dz) for dy,dz in [(-.009,0),(.009,0),(.009,w),(-.009,w)]]for dx,z,w in [(-.015,-.03,.085),(.008,.025,.085),(.041,.045,.086),(.125,.057,.086),(.15,.06,.085),(.264,.07,.092),(.299,.083,.061),(.31,.1,.02)]],[6,6,6,2 if j==2 else 6,3 if j==2 else 6,3 if j==2 else 6,6],True)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.verts.index_update()
    groups={}
    for f in bm.faces:
        k=colors[f.material_index]
        v,t,idx=groups.setdefault(k,([],[],{}))
        for p in f.verts:
            if p.index not in idx:
                idx[p.index]=len(v)//3
                v.extend(round(1000*q) for q in [p.co.x,p.co.z,-p.co.y])
            t.append(idx[p.index])
    out={k:[a,b] for k,(a,b,_) in groups.items()}
    encoded=base64.b64encode(zlib.compress(json.dumps(out).encode(),9)).decode()
    print(len(bm.verts),len(bm.faces),len(encoded),list(out))
    bm.free()
    target = Path(__file__).resolve().parents[1] / "src/assets/match-night/dugout.json"
    target.write_text(json.dumps(encoded), encoding="utf-8")


if __name__ == "__main__":
    build_bench()