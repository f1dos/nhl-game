"""Build the match goal in Blender. Does not modify the open scene.
Set DESTINATION to a path for the packed centimetre-accurate game mesh."""
import bmesh,json,zlib,base64,os
from math import sin,cos,pi
from mathutils import Vector
def manufacture():
    bm=bmesh.new()
    shade=bm.verts.layers.float_color.new('Coating')
    def ring(path,radius,paint,n=10):
        last=None
        tangent=None
        for i,k in enumerate(path):
            center=Vector(k)
            axis=(Vector(path[min(len(path)-1,i+1)])-Vector(path[max(0,i-1)])).normalized()
            if tangent is None: tangent=axis.orthogonal().normalized()
            tangent=(tangent-axis*axis.dot(tangent)).normalized()
            across=axis.cross(tangent)
            rank=[]
            r=radius[i] if isinstance(radius,list) else radius
            col=paint if isinstance(paint,tuple) else paint[i]
            for j in range(n):
                theta=2*pi*j/n
                v=bm.verts.new(center+(tangent*cos(theta)+across*sin(theta))*r)
                v[shade]=(*[v/255. for v in col],1.)
                rank.append(v)
            if last:
                for j in range(n):
                    bm.faces.new([last[j-1],last[j],rank[j],rank[j-1]])
            last=rank
    crimson=(198,15,28);white=(245,244,235);tape=(195,195,184);gleam=(222,227,226)
    # Continuous bent pipe with small-radius welded elbows; keep the legal mouth open.
    u=[(0,.002,-.9144),(0,.065,-.9144),(0,1.158,-.9144)]
    for j in range(1,8):
        a=j*pi/14
        u.append((0,1.158+.061*cos(pi/2-a),-.8534-.061*cos(a)))
    u.extend([(0,y,-z) for _,y,z in reversed(u)])
    ring(u,.026,crimson,20)
    def back(t,roof=False):
        a=pi*t
        # Flat middle and rounded corners, unlike a semi-circular net.
        w=.9144*cos(a)
        d=(.56 if roof else 1.12)*sin(a)
        return (d,1.219 if roof else .061,w)
    lower=[back(i/96) for i in range(97)]
    upper=[back(i/96,True) for i in range(97)]
    ring(lower,.059,white,16)
    ring(upper,.022,white,10)
    ring([(.55,1.217,0),(1.116,.065,0)],.0295,white,14)
    ring([(.01,1.205,0),(.56,1.205,0)],.0155,white,10)
    # Snowline welt, canvas apron and lacing.
    for y,rad,col in [(.075,.029,tape),(.096,.028,white),(.122,.013,white)]:
        ring([(x,y,z) for x,_,z in lower],rad,col,8)
    for k in range(1,43):
        theta=pi*k/43
        x,y,z=back(k/43)
        arc=[(x+.06*sin(a)*sin(theta),.063+.06*cos(a),z+.06*sin(a)*cos(theta)) for a in [j*pi/5 for j in range(-4,5)]]
        ring(arc,.0036,gleam,5)
    for s in [-1,1]:
        ring([(.018,.056,s*.9144),(.018,1.20,s*.9144)],.012,white,9)
        for k in range(17):
            low=.126+k*.06
            ring([(.022,low,.903*s),(.036,low+.011,.916*s),(.027,low+.021,.938*s),(.011,low+.036,.939*s)],.0037,white,5)
        ring([(0,.005,s*.9144),(0,.022,s*.9144),(0,.036,s*.9144)],[.032,.031,.026],[(107,32,28),crimson,crimson],14)
    # Bottle rests in the roof caddy, below the top of the bar for the most part.
    ring([(.558,1.226,0),(.565,1.132,0),(.632,1.073,0)],.009,white,9)
    ring([(.539,1.11,0),(.582,1.11,0)],.068,white,18)
    heights=[1.11,1.115,1.13,1.158,1.165,1.176,1.192,1.206,1.228,1.238,1.24,1.244,1.261,1.273,1.275,1.288,1.29]
    radii=[.002,.036,.041,.042,.042,.042,.043,.043,.032,.031,.039,.039,.039,.029,.012,.008,.001]
    green=(29,102,70);red=(225,44,21);dark=(39,30,28)
    ring([(.628-(y-1.11)*.32,y,0) for y in heights],radii,[green]*5+[white]*2+[green]*3+[red]*4+[dark]*3,18)
    ring([(.63-.061*cos(i*pi/12),1.136,.061*sin(i*pi/12)) for i in range(25)],.012,white,6)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.verts.index_update();bm.normal_update()
    assert all(f.calc_area()>0 for f in bm.faces)
    assert all(v.normal.length>.96 for v in bm.verts)
    data=[[round(d*10000) for v in bm.verts for d in v.co],[round(d*255) for v in bm.verts for d in v[shade][:3]],[v.index for f in bm.faces for v in f.verts]]
    print('cage',len(bm.verts),'vertices',len(bm.faces),'triangles')
    bm.free()
    return base64.b64encode(zlib.compress(json.dumps(data,separators=(',',':')).encode(),9)).decode()
if __name__=='__main__':
    DESTINATION = os.environ.get('DESTINATION', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'match-night', 'post-assembly.json'))
    with open(DESTINATION,'w') as f: json.dump(manufacture(),f)
