"""Bake four-zone goalie paint weights, shared between home and road colours.
Red, green and blue encode coverage of shell ink, contrast trim and pearl.
Read at native resolution in the head and pad bind frames, then mip filtered.
"""
import math,json,sys,hashlib,random
from pathlib import Path
from PIL import Image,ImageDraw
root=Path(sys.argv[1])
folder=root/'Gear'/'keeper'
folder.mkdir(exist_ok=True,parents=True)
clubs=json.loads((root/'clubs.json').read_bytes())

# CON (Connecticut) is a Windows device name, even with an extension.
# The HMP writer restores the canonical club ID inside the archive.
def keeper(c):
    return folder/(('_' if c['id']=='CON' else '')+c['id']+'.png')

def bake(c):
    rng=random.Random(c['id']+' / goalie equipment')
    family=rng.randrange(6)
    dark=(226,0,0)
    trim=(0,231,0)
    white=(0,0,244)
    glass=(0,0,88)
    dim=(110,0,0)
    # Round off tiny cuts on the weight masks, not on the final shader.
    def surface(w,h):
        a=Image.new('RGB',(w,h))
        return a,ImageDraw.Draw(a)
    def line(draw,points,color,w):
        draw.line(points,fill=color,width=w,joint='curve')
    def edge(draw,points,w=25):
        line(draw,points,white,w+12)
        line(draw,points,dark,w+6)
        line(draw,points,trim,w)
    helmet,hd=surface(1024,1024)
    h=rng.randint(136,310)
    shift=rng.randint(-111,85)
    tilt=rng.choice([-1,1])*rng.randint(48,180)
    # The temple crest and the player's number are drawn over this layer.
    # Extend lines past the edge so both sides meet at the back seam.
    if family==0:
        origin=(rng.randint(116,388),rng.randint(357,601))
        count=rng.randint(8,15)
        for i in range(count):
            angle=-1.87+i*3.47/count
            rays=[(origin[0]+1560*math.cos(a),origin[1]+1560*math.sin(a)) for a in (angle,angle+1.5/count)]
            hd.polygon([origin,*rays],fill=trim if i%2 else dark)
            line(hd,[origin,rays[1]],glass,8)
    elif family==1:
        for i in range(-1,5):
            cy=h+i*166
            pts=[(-25,cy+48),(h,cy-72),(h+145,cy+15),(533,cy+62),(717,cy+106),(1047,cy+tilt)]
            edge(hd,pts,22+10*i)
    elif family==2:
        for n in range(9):
            y=rng.randint(29,122)+n*102
            band=[(x,y+.17*x+tilt*math.sin(x/280+n*.22)) for x in range(-10,1045,8)]
            line(hd,band,(trim,dark,white)[n%3],rng.randint(15,77))
            line(hd,[(x,y+43) for x,y in band],glass,8)
    elif family==3:
        for i in range(-2,10):
            x=i*149+shift
            hd.polygon([(x,0),(x+87,0),(x-25,372),(x+tilt,417),(x-206,1024),(x-78,493),(x-166,522)],fill=(white,trim,dark)[i%3])
    elif family==4:
        for i in range(0,1420,138):
            center=(238+shift,458)
            box=(center[0]-i,center[1]-i,center[0]+i,center[1]+i)
            hd.arc(box,-128,144,fill=dark,width=106)
            hd.arc(box,-132,136,fill=trim,width=68)
            hd.arc(box,-86,155,fill=white,width=8)
    else:
        for i in range(5):
            y=i*196+shift
            edge(hd,[(-10,y+65),(235,y+tilt),(501,y+142),(791,y+28),(1035,y+tilt)],45)
    # Fine metallic tracer with interrupted registration ticks.
    for i in range(39):
        x=i*28
        for sign in (-1,1):
            y=513+sign*(243+h*.44)+math.sin(x*.006)*tilt*.35
            line(hd,[(x,y),(x+9,y-12)],white,6)
    hd.polygon([(0,731),(465,819),(906,618+shift),(1024,684),(1024,1024),(0,1024)],fill=dim)
    edge(hd,[(-15,721),(465,809),(906,608+shift),(1035,674)],16)
    def guards(small,alternate):
        w=512; height=512 if small else 1024
        field,d=surface(w,height)
        slope=rng.uniform(-.27,.25)
        # Repeated shape across pads, catcher and blocker, with trim on the
        # outer rolls. Keep the glove lacing, binding and strap areas clear.
        for j in range(1 if small else 2):
            y=(.62 if small else .78-j*.55)*height
            if family in (0,3):
                pts=[(-20,y+48),(243+shift,y-54),(286+shift,y-12),(538,y-132)]
            elif family in (1,5):
                pts=[(-20,y-84),(246-shift,y+47),(531,y-73)]
            else:
                pts=[(x,y+math.sin(x*.008+shift*.01)*54+x*slope) for x in range(-12,530,7)]
            if alternate:pts=[(w-x,y) for x,y in pts]
            line(d,[(x,y-54) for x,y in pts],dark,96 if small else 112)
            edge(d,pts,26)
            line(d,[(x,y+38) for x,y in pts],trim,10)
            line(d,[(x,y-118) for x,y in pts],dark,8)
        return field
    atlas=Image.new('RGB',(2048,1024))
    atlas.paste(helmet,(0,0))
    atlas.paste(guards(False,False),(1024,0))
    atlas.paste(guards(True,True),(1536,0))
    atlas.paste(guards(True,False),(1536,512))
    atlas.save(keeper(c),compress_level=4)

for i,club in enumerate(clubs):
    bake(club)
    if i%25==0:print('Keeper',i+1,club['id'],flush=True)
files=[keeper(club) for club in clubs]
assert len(set(hashlib.sha256(p.read_bytes()).digest() for p in files))==len(clubs)
print(len(clubs),sum(p.stat().st_size for p in files),'bytes')

