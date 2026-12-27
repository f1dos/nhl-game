import * as THREE from "three";
import {surfaceLayout} from "./headDetail";

// Extra resolution belongs along the mobile rims, not on the rear of a
// helmet. Mark the original anchors first, including the corners of the
// lips, alar wings, chin, and both orbital margins.
const anchors=new Set([
  1,2,4,5,6,9,10,19,45,48,49,60,64,94,97,98,115,129,168,195,197,220,
  275,278,279,290,294,326,327,344,358,440,
  33,133,144,145,153,154,155,157,158,159,160,161,163,173,246,468,469,
  263,362,373,374,380,381,382,384,385,386,387,388,390,398,466,
  46,53,55,63,65,66,70,105,107,276,283,285,293,295,296,300,334,336,
  0,13,14,15,16,17,37,39,40,61,78,80,81,82,84,87,88,91,95,146,178,181,
  185,191,267,269,270,291,308,310,311,312,314,317,318,321,324,375,402,405,409,415,470,
  152,175,199,200,148,377,234,454,50,280,123,352,93,323,172,397,205,425
]);
type Partition={pairs:number[];faces:Uint16Array};
const tables=new WeakMap<Uint16Array,Partition>();
export function contours(tri:Uint16Array,n:number){
  const found=tables.get(tri);
  if(found)return found;
  const base=surfaceLayout(tri,n),start=n+base.pairs.length/2;
  const active=new Uint8Array(start);
  for(const a of anchors)active[a]=1;
  for(let i=0;i<base.pairs.length;i+=2)
    active[n+i/2]=active[base.pairs[i]]|active[base.pairs[i+1]];
  const pairs:number[]=[],faces:number[]=[],seen=new Map<number,number>();
  const mid=(a:number,b:number)=>{
    if(!active[a]||!active[b])return -1;
    const k=Math.min(a,b)*start+Math.max(a,b);
    let id=seen.get(k);
    if(id===undefined){
      id=start+pairs.length/2;seen.set(k,id);pairs.push(a,b);
    }
    return id;
  };
  // Both triangles sharing a split edge see the same index. For a face
  // with only one active edge, split across to the untouched vertex.
  for(let i=0;i<base.faces.length;i+=3){
    const a=base.faces[i],b=base.faces[i+1],c=base.faces[i+2];
    const x=mid(a,b),y=mid(b,c),z=mid(c,a);
    if(x>=0&&y>=0&&z>=0)faces.push(a,x,z,x,b,y,z,y,c,x,y,z);
    else if(x>=0)faces.push(a,x,c,x,b,c);
    else if(y>=0)faces.push(b,y,a,y,c,a);
    else if(z>=0)faces.push(c,z,b,z,a,b);
    else faces.push(a,b,c);
  }
  const layout={pairs,faces:new Uint16Array(faces)};
  tables.set(tri,layout);
  return layout;
}

// The source scans store each coordinate in one byte. Reconstruct the
// missing fraction of a millimetre on broad planes, without welding the
// two lip rims or moving the corners of the eyes. Done once at kit change.
export function fairSkin(p:THREE.BufferAttribute,tri:Uint16Array,n:number){
  const pairs=surfaceLayout(tri,n).pairs;
  const sums=new Float32Array(4*n);
  for(let k=0;k<pairs.length;k+=2){
    const a=pairs[k],b=pairs[k+1];
    const x=p.getX(a)-p.getX(b),y=p.getY(a)-p.getY(b),z=p.getZ(a)-p.getZ(b);
    const w=1/(.000018+x*x+y*y+z*z);
    sums[a*4]-=w*x;sums[a*4+1]-=w*y;sums[a*4+2]-=w*z;sums[a*4+3]+=w;
    sums[b*4]+=w*x;sums[b*4+1]+=w*y;sums[b*4+2]+=w*z;sums[b*4+3]+=w;
  }
  for(let i=0;i<n;i++){
    if(i>=468 || !sums[i*4+3])continue;
    const gain=(anchors.has(i)?.13:.46)/sums[i*4+3];
    const shift=(axis:number)=>THREE.MathUtils.clamp(sums[i*4+axis]*gain,-.00125,.00125);
    p.setXYZ(i,p.getX(i)+shift(0),p.getY(i)+shift(1),p.getZ(i)+shift(2));
  }
}

const bell=(v:number)=>Math.exp(-v*v);
const {smoothstep}=THREE.MathUtils;
// Reference each feature to the player's own landmarks. The width of the
// nasal base, jaw angle and mouth survive the neutralisation of the photo.
export function sculpt(p:THREE.BufferAttribute,n:number){
  const at=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  const nose=at(1),root=at(168),chin=at(152),lip=at(13).lerp(at(14),.5);
  const [le,re]=[at(468),at(469)].sort((a,b)=>a.x-b.x);
  const width=Math.max(.052,Math.abs(re.x-le.x));
  const mouth=Math.max(.018,Math.abs(at(61).x-at(291).x)*.5);
  const nostril=THREE.MathUtils.clamp(Math.abs(at(98).x-at(327).x)*.39,.011,.019);
  const angle=THREE.MathUtils.clamp((Math.abs(at(172).x-at(397).x)-width*1.52)*24,-.58,.81);
  const depth=THREE.MathUtils.clamp((nose.z-root.z)*24,.36,1);
  const chinWidth=Math.abs(at(148).x-at(377).x);
  const gonial=Math.abs(at(172).x-at(397).x);
  const squareness=THREE.MathUtils.clamp((chinWidth/Math.max(.09,gonial)-.34)*6,-1,1);
  const projection=THREE.MathUtils.clamp((nose.z-lip.z-.018)*67,-1,1);
  // Use measured ratios for each face. Retain the difference between
  // a narrow taper, a heavy lower jaw and a high cheek even under a visor.
  const fullness=THREE.MathUtils.clamp((gonial/width-1.54)*2.65,-1,1);
  const orbitDepth=THREE.MathUtils.clamp(((root.z-.5*(le.z+re.z))-.008)*105,-1,1);
  const taperDepth=THREE.MathUtils.clamp((Math.abs(at(234).x-at(454).x)-gonial)*24,0,1);
  for(let i=0;i<n;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),eye=x<lip.x?le:re;
    const side=Math.sign(x-lip.x),u=Math.abs(x-lip.x);
    const ex=x-eye.x,ey=y-eye.y,m=y-lip.y;
    const cheek=bell((u-width*.71)/.022)*bell((ey+.021)/.017);
    const socket=bell(ex/.021)*bell(ey/.013);
    const brow=bell(ex/.027)*bell((ey-.016+side*ex*.17)/.008);
    const under=bell(ex/.017)*bell((ey+.011)/.0048);
    const hollow=bell((u-.053)/.014)*bell((m-.006)/.018);
    const jaw=bell((u-.052)/.022)*bell((y-chin.y-.019)/.022);
    const point=bell((x-chin.x)/.024)*bell((y-chin.y-.011)/.011);
    const wing=bell((Math.abs(x-nose.x)-nostril)/.0067)*bell((y-nose.y+.0058)/.0058);
    const pit=bell((Math.abs(x-nose.x)-nostril*.69)/.004)*bell((y-nose.y+.0095)/.0038);
    const ridge=bell((x-root.x)/.010)*bell((y-root.y+.013)/.021);
    const tip=bell((x-nose.x)/.009)*bell((y-nose.y)/.0067);
    const bow=bell((u-.0058)/.0034)*bell((m-.011)/.006)-.55*bell(u/.004)*bell((m-.012)/.005);
    const pout=bell(u/mouth)*(bell((m-.0037)/.0039)+.88*bell((m+.0046)/.0042));
    const cleft=bell((m+.013)/.004)*bell(u/.016);
    const fold=bell((u-nostril-.52*(.022-m))/.004)*bell((m-.012)/.014);
    const front=smoothstep(z,.308,.36);
    // Upper plane of the cheekbone rolls towards the temple. The lower
    // plane falls away to the groove in front of the masseter muscle.
    const arch=bell((u-width*.787)/.024)*bell((ey+.019-.31*(u-.047))/.010);
    const chinPad=bell(u/.026)*bell((y-chin.y-.008)/.012);
    const sulcus=bell((u-.031)/.012)*bell((m+.009-.58*(u-.031))/.019);
    const forehead=bell(ex/.016)*bell((ey-.021)/.011);
    const taper=bell((y-chin.y-.012)/.023)*smoothstep(u,.019,.048);
    const padWidth=THREE.MathUtils.clamp((mouth-.022)*140,-.9,1);
    // The compressed headshots flatten both eye globes and elongate
    // the bridge in profile. Fit each orbit from its own centre; the
    // raised cheek rolls into it rather than forming a horizontal shelf.
    const globe=bell(ex/.016)*bell(ey/.008);
    const alarBase=bell((x-nose.x)/.020)*bell((y-nose.y)/.014);
    const orbital=bell(ex/.017)*bell((ey-.008)/.007);
    const jowl=bell((u-.048)/.023)*bell((y-chin.y-.024)/.028);
    const cant=bell((u-.065)/.013)*bell((ey+.009)/.032);
    const malar=bell((u-width*.65)/.018)*bell((ey+.024)/.014);
    const jawWing=bell((u-.055)/.016)*bell((m+.007)/.026);
    const maxilla=bell((u-.022)/.020)*bell((m-.013)/.021);
    const fossa=bell((u-.046)/.017)*bell((m-.004)/.020);
    const lipCorner=bell((u-mouth)/.007)*bell(m/.007);
    const noseSide=bell((Math.abs(x-nose.x)-.011)/.007)*bell((y-nose.y-.010)/.014);
    const ramus=bell((u-.059)/.024)*bell((m-.0005)/.028);
    const chinLobe=bell((u-.009)/.013)*bell((y-chin.y-.012)/.012);
    const shelf=bell((u-.038)/.024)*bell((ey+.016-.24*side*ex)/.014);
    const cradle=bell((ex+.006*side)/.021)*bell((ey+.002)/.011);
    const muzzle=bell(u/.029)*bell((m-.002)/.017);
    const lobe=bell((Math.abs(x-nose.x)-.009)/.005)*bell((y-nose.y+.008)/.0048);
    const lipCornerRoll=bell((u-mouth*.88)/.009)*bell(m/.011);
    const lowerFace=(.0015+.0039*fullness)*ramus+(.0014+.0024*squareness)*chinPad+
      .0019*shelf-.0014*hollow-.0026*lipCornerRoll;
    p.setXYZ(i,x+front*side*(lowerFace+.0011*cheek-.0021*hollow+(.001+.0028*angle)*jaw+.0008*wing+
        .0012*arch-.0014*cant+.0013*padWidth*chinPad-(.006-.0027*squareness)*taper+
        .0014*jowl+(.0017-.003*taperDepth)*jawWing-.0009*fossa),
      y+front*(.0014*chinPad+.0009*shelf-.001*lipCornerRoll+.001*cheek-.0035*point-.001*wing-.0011*under+.00084*forehead-.0011*lipCorner),
      z+front*(.0025*chinLobe+.0019*muzzle+.0017*shelf-.0021*lobe-
        (.0018+.0012*orbitDepth)*cradle+.0017*ridge+.0014*bow+.0021*brow-.0009*socket+.0014*under+.0018*cheek-.0019*hollow+
        .0028*globe-.0047*alarBase+.0011*jowl+.0025*malar+.0014*maxilla-
        .0028*fossa-.0016*lipCorner-.0018*noseSide+.0014*projection*ridge+
        .0015*arch-.0014*sulcus+.0012*chinPad+.0011*forehead-.00061*orbital+
        (.0026+.0013*angle)*point+.0018*jaw+.002*wing-.0018*pit+.0014*tip+
        .0007*depth*ridge+.0011*bow+.0018*pout-.00115*cleft-.00084*fold));
  }
}
