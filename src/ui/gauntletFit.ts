import * as THREE from 'three';

type Joint = {name:string; at:THREE.Vector3};

// The top and sliding gloves have different cuts. The centre of each
// wrist opening and its outward normal are measured in forearm coordinates
// on the source mesh. No dependency on a vertex order or a player's hand.
const sockets = [
  {hand:"HandL",fore:"ForearmL",centre:[-.034,.011,.044],normal:[.993,.083,.082]},
  {hand:"HandR",fore:"ForearmR",centre:[-.078,-.028,-.003],normal:[.918,-.307,-.250]}
];

export function fitGauntlets(geometry:THREE.BufferGeometry,joints:Joint[],lining=false){
  const {position,normal,color,skinIndex,skinWeight,_relief:finish}=geometry.attributes;
  if(!color || (!lining && !finish))return;
  const p=new THREE.Vector3(),radial=new THREE.Vector3(),oriented=new THREE.Vector3();
  const smooth=THREE.MathUtils.smoothstep;
  for(const cut of sockets){
    const hand=joints.findIndex(j=>j.name===cut.hand), fore=joints.findIndex(j=>j.name===cut.fore);
    if(hand<0 || fore<0)continue;
    const origin=joints[hand].at;
    const axis=origin.clone().sub(joints[fore].at).normalize();
    const u=new THREE.Vector3(1,0,0).projectOnPlane(axis).normalize();
    const v=new THREE.Vector3().crossVectors(axis,u);
    const local=([ax,b,c]:number[])=>axis.clone().multiplyScalar(ax)
      .addScaledVector(u,b).addScaledVector(v,c);
    const centre=local(cut.centre),forward=local(cut.normal).normalize();
    const align=new THREE.Quaternion().setFromUnitVectors(forward,axis);
    const offAxis=centre.clone().projectOnPlane(axis);
    const left=cut.hand==="HandL";
    const palm=local(left?[-.013,.016,.048]:[-.053,-.025,-.023]);
    const across=local(left?[-.075,.926,-.369]:[-.526,-.57,.63]).normalize();
    const lengthwise=forward.clone().projectOnPlane(across).normalize();
    const chart=geometry.attributes._shell_cut;
    // The hand bones are at the wrist, not in the shaft. Use the actual
    // shaft section in each glove's bind frame. The lower palm faces the
    // opposite way and travels along the handle throughout the stride.
    const stick=new THREE.Vector3(.633,-.772,.043).normalize();
    const cross=new THREE.Vector3(.772,.633,0).normalize();
    const front=new THREE.Vector3().crossVectors(stick,cross);
    const pivot=left ? -.015 : -.012;
    const depthAt=left ? .047 : .034;
    const sign=left?-1:1;
    // Keep the channel between thumb and fingers on the new grip line.
    // Fade back into the original sleeve at the mouth of the gauntlet.
    const shift=cross.clone().multiplyScalar(-pivot).addScaledVector(front,-depthAt);
    if(left){
      const top=joints.find(j=>j.name==="HandR");
      if(top)shift.sub(origin.clone().sub(top.at).projectOnPlane(stick));
    }
    const initial=new THREE.Vector3();
    for(let i=0;i<position.count;i++){
      if(lining){
        if(skinIndex.getX(i)!==fore || skinIndex.getY(i)!==hand)continue;
        // The wrist gusset was centred on the hand pivot. The pivot
        // lives inside the stick shaft. End the gusset in the actual
        // palm, under the leather rather than through the fingers.
        p.fromBufferAttribute(position,i).sub(origin);
        const t=p.dot(axis);
        const settle=smooth(t,-.114,.011);
        radial.copy(p).addScaledVector(axis,-t).multiplyScalar(1-.38*settle);
        const cap=cut.hand==="HandL"?.017:.023;
        const x=THREE.MathUtils.lerp(cut.centre[0]-.081,cut.centre[0]+cap,(t+.121)/.143);
        p.copy(origin).addScaledVector(axis,x).add(radial).addScaledVector(offAxis,settle);
        p.addScaledVector(shift,smooth(t,-.122,.017));
        position.setXYZ(i,p.x,p.y,p.z);
        const grip=smooth(t,-.104,-.011);
        skinWeight.setXYZW(i,1-grip,grip,0,0);
        continue;
      }
      if(skinIndex.getX(i)!==hand || Math.abs(color.getX(i)-.105)>.001)continue;
      p.fromBufferAttribute(position,i).sub(origin);
      initial.copy(p);
      // Curl the three segmented finger rolls around the rounded edge.
      // Keep seam vertices coincident and the back of the hand attached.
      const offset=sign*(p.dot(cross)-pivot), height=p.dot(front)-depthAt;
      const zone=(1-smooth(Math.abs(p.dot(stick)),.051,.077))*smooth(height,-.016,.005)*
        smooth(offset,-.049,-.015)*(1-smooth(offset,.046,.066));
      if(zone>0){
        const q=smooth(offset,-.008,.044);
        // Seat the inner lining against the flats of the handle. Bend
        // the distal blocks past the corner, keeping their thickness.
        const angle=((left?.92:1.04)*q+.16)*zone;
        const radius=Math.hypot(offset,height);
        const fit=1-zone*THREE.MathUtils.clamp((radius-.016)/.02,0,1)*.185;
        const padding=Math.max(0,.015-radius)*zone;
        const out=fit*(offset*Math.cos(angle)+(height+padding)*Math.sin(angle));
        const up=fit*((height+padding)*Math.cos(angle)-offset*Math.sin(angle));
        p.addScaledVector(cross,sign*(out-offset)).addScaledVector(front,up-height);
        position.setXYZ(i,p.x+origin.x,p.y+origin.y,p.z+origin.z);
        oriented.fromBufferAttribute(normal,i).applyAxisAngle(stick,-sign*angle);
        normal.setXYZ(i,oriented.x,oriented.y,oriented.z);
      }
      if(chart){
        oriented.copy(p).sub(palm);
        chart.setXYZ(i,oriented.dot(across),oriented.dot(lengthwise),-1);
      }
      p.sub(centre);
      const depth=-p.dot(forward);
      // Keep finger pads within the leather envelope when curling and
      // seating the hand. The cuff remains free to follow the elbow.
      if(depth<-.008){
        p.add(centre).add(shift).sub(initial).clampLength(0,.062).add(initial).add(origin);
        position.setXYZ(i,p.x,p.y,p.z);
        continue;
      }
      const back=smooth(depth,-.008,.06);
      radial.copy(p).addScaledVector(forward,depth);
      oriented.copy(radial).applyQuaternion(align).addScaledVector(axis,-depth);
      p.lerp(oriented,back).add(centre).addScaledVector(offAxis,-back);
      const leather=color.getZ(i)<.35;
      if(leather){
        // Keep the cuff lining underneath the segmented wrist pads.
        p.addScaledVector(radial,-.085*back);
        if(depth>.025)color.setZ(i,.39);
      }
      oriented.fromBufferAttribute(normal,i);
      radial.copy(oriented).applyQuaternion(align);
      oriented.lerp(radial,back).normalize();
      normal.setXYZ(i,oriented.x,oriented.y,oriented.z);
      finish.setY(i,p.dot(axis));
      finish.setZ(i,p.dot(u));
      // Let the flare follow the elbow independently of the gripping hand.
      // The load tapers into the leather where it meets the wrist.
      const support=.85*back;
      skinIndex.setXYZW(i,hand,fore,0,0);
      skinWeight.setXYZW(i,1-support,support,0,0);
      p.addScaledVector(shift,1-back).sub(initial).clampLength(0,.062).add(initial).add(origin);
      position.setXYZ(i,p.x,p.y,p.z);
    }
  }
  if(!lining){
    cutRolls(geometry);
    thumbRoll(geometry,joints);
  }
}

// Continue the leather thumb gusset around the underside of the top
// grip. The four finger rolls alone leave the palm wide open when the
// skater rolls the forearm. Bind the guard to the hand, never the stick:
// it stays with the wearer when the handle is released.
function thumbRoll(g:THREE.BufferGeometry,joints:Joint[]){
  const id=joints.findIndex(j=>j.name==="HandR");
  if(id<0 || !g.index || !g.attributes._shell_cut || g.userData.thumbRoll)return;
  const shaft=new THREE.Vector3(.633,-.772,.043).normalize();
  const across=new THREE.Vector3(.772,.633,0).normalize();
  const front=shaft.clone().cross(across);
  const stations=[
    [-73,-35,-42],[-57,-39,-44],[-39,-37,-41],[-21,-34,-35],
    [-1,-33,-26],[16,-26,-18],[25,-7,-13]
  ].map(([x,y,z])=>joints[id].at.clone().addScaledVector(across,x*.001)
    .addScaledVector(front,y*.001).addScaledVector(shaft,z*.001));
  const path=new THREE.CatmullRomCurve3(stations);
  const cuts=18,edges=10;
  const roll=new THREE.TubeGeometry(path,cuts,1,edges,false);
  const start=g.attributes.position.count,count=roll.attributes.position.count;
  for(const [key,a] of Object.entries(g.attributes)){
    const packed=new THREE.BufferAttribute(new (a.array.constructor as typeof Float32Array)((start+count)*a.itemSize),
      a.itemSize,a.normalized);
    packed.array.set(a.array);
    g.setAttribute(key,packed);
  }
  const {position,normal,color,skinIndex,skinWeight,_shell_cut:chart,_relief:finish}=g.attributes;
  const n=new THREE.Vector3(),p=new THREE.Vector3();
  for(let i=0;i<count;i++){
    const t=Math.floor(i/(edges+1))/cuts,j=start+i;
    const seam=Math.abs(t-.556);
    const taper=THREE.MathUtils.smoothstep(t,0,.18)*(1-THREE.MathUtils.smoothstep(t,.80,1));
    const radius=.023*Math.sqrt(taper)*(1-.14*t)*(seam<.031?.86:1);
    n.fromBufferAttribute(roll.attributes.normal,i);
    p.copy(path.getPointAt(t)).addScaledVector(n,radius);
    position.setXYZ(j,p.x,p.y,p.z);
    normal.setXYZ(j,n.x,n.y,n.z);
    skinIndex.setXYZW(j,id,0,0,0);
    skinWeight.setXYZW(j,1,0,0,0);
    color.setXYZW(j,.105,seam<.031?.48:.84,seam<.031?.41:.455,1);
    chart.setXYZ(j,Math.min(t,1-t,seam)*.135,n.dot(shaft)*radius,-3);
    finish.setXYZW(j,.9,t*.135,n.dot(across)*radius,4);
  }
  const ids=g.index.array;
  const index=new (start+count>65535?Uint32Array:Uint16Array)(ids.length+roll.index!.count);
  index.set(ids);
  for(let k=0;k<roll.index!.count;k++)index[ids.length+k]=start+roll.index!.getX(k);
  g.setIndex(new THREE.BufferAttribute(index,1));
  g.userData.thumbRoll=true;
  roll.dispose();
}

// Each foam block is an indexed island. Find its long axis in the final
// fitted bind mesh, so an end-cap, welt and weave move with each finger.
// Reuse the two unused shell channels on the back of the hand.
function cutRolls(g:THREE.BufferGeometry){
  const {color,position,normal,_shell_cut:chart}=g.attributes;
  if(!chart||!g.index)return;
  const link=new Map<number,number[]>();
  for(let i=0;i<position.count;i++){
    if(chart.getZ(i)<-.5&&color.getZ(i)>.36)link.set(i,[]);
  }
  const ix=g.index.array;
  for(let i=0;i<ix.length;i+=3){
    for(let j=0;j<3;j++){
      const a=ix[i+j],b=ix[i+(j+1)%3];
      if(link.has(a)&&link.has(b)){link.get(a)!.push(b);link.get(b)!.push(a)}
    }
  }
  const point=new THREE.Vector3(),n=new THREE.Vector3();
  for(const first of link.keys()){
    const patch=new Set([first]);
    const centre=new THREE.Vector3();
    for(const i of patch){
      centre.add(point.fromBufferAttribute(position,i));
      for(const v of link.get(i)!)patch.add(v);
    }
    for(const i of patch)link.delete(i);
    if(patch.size<10)continue;
    centre.divideScalar(patch.size);
    const axis=new THREE.Vector3(.58,.51,.63),sum=new THREE.Vector3();
    // Power iteration on the rest-space covariance avoids a global UV
    // direction running diagonally through the knuckles on one hand.
    for(let k=0;k<8;k++){
      sum.set(0,0,0);
      for(const i of patch){
        point.fromBufferAttribute(position,i).sub(centre);
        sum.addScaledVector(point,point.dot(axis));
      }
      axis.copy(sum).normalize();
    }
    const tangent=new THREE.Vector3(0,1,0).projectOnPlane(axis).normalize();
    let lo=Infinity,hi=-Infinity;
    for(const i of patch){
      const x=point.fromBufferAttribute(position,i).sub(centre).dot(axis);
      lo=Math.min(lo,x);hi=Math.max(hi,x);
    }
    if(hi-lo<.012)continue;
    for(const i of patch){
      point.fromBufferAttribute(position,i).sub(centre);
      const u=point.dot(axis);
      const piece=color.getZ(i);
      chart.setXYZ(i,Math.min(hi-u,u-lo),point.dot(tangent),piece>.50?-4:hi-lo>.067?-3:-2);
      // A thin raised binding flashes under the arena lights. Offset
      // along the radius to keep split normals at one physical location.
      const rise=piece>.50?.0016:piece>.42?.0011:0;
      if(rise){
        n.copy(point).addScaledVector(axis,-u*.81).normalize();
        point.add(centre).addScaledVector(n,rise);
        position.setXYZ(i,point.x,point.y,point.z);
      }
    }
  }
}
// Inset the floating, forearm-mounted roll behind the two wrist openings.
// Both hands share one mesh, but the upper grip has a longer gauntlet.
export function positionUnderCuff(shell:THREE.Object3D,left:boolean){
  shell.position.multiplyScalar(left?.69:.66);
  const width=left?.971:1.055;
  shell.scale.set(width,left?.58:.57,width);
}

// Local palm coordinates live in otherwise unused space in the pant chart.
// The reinforcement at the base of the thumb and its stitches move with
// the glove. Fine details fade before the stitches become sub-pixel.
export const gauntletStitch=`
  if(pantCut.z<-1.5){
    float u=pantCut.x,v=pantCut.y;
    float aaRoll=clamp(fwidth(u),.00032,.006);
    float resolved=1.-smoothstep(.0012,.0046,aaRoll);
    float broad=step(2.5,-pantCut.z);
    float seamAt=mix(.0043,.0095,broad)+.00071*sin(89.*v);
    float rim=abs(u-seamAt);
    float lip=1.-smoothstep(.0007,.0017+aaRoll,rim);
    float dash=(.59+.41*sin(1120.*v))*(1.-smoothstep(.00033,.0011+aaRoll,abs(u-seamAt-.0028)));
    float piping=1.-smoothstep(.0012,.0023+aaRoll,abs(u-seamAt+.0037));
    float nylon=sin(725.*(u-v))*cos(700.*(u+v));
    float cap=1.-smoothstep(seamAt-aaRoll,seamAt+aaRoll,u);
    vec3 ivory=vec3(.77,.79,.78);
    diffuseColor.rgb*=1.-.33*cap-.53*lip+.12*nylon*resolved;
    diffuseColor.rgb+=ivory*resolved*(dash*.22+.067*piping);
    if(pantCut.z<-3.5)diffuseColor.rgb=mix(diffuseColor.rgb,ivory,.74);
    else if(broad>.5)diffuseColor.rgb=mix(diffuseColor.rgb,maskAccent,.69*piping);
  }

  if(pantCut.z<-.5 && gloveLeather>.9){
    vec2 uvPalm=pantCut.xy;
    float handAA=clamp(length(fwidth(uvPalm)),.00025,.012);
    float hideDetail=1.-smoothstep(.0008,.004,handAA);
    vec2 inset=uvPalm-vec2(-.018,-.003);
    float patchDepth=length(vec2(inset.x+.28*inset.y,inset.y*1.41))-.039;
    float toe=uvPalm.y+.17*uvPalm.x;
    float reinforce=1.-smoothstep(-handAA,handAA,patchDepth);
    float guard=smoothstep(.024,.03,toe);
    float border=abs(patchDepth+.003);
    float edge=1.-smoothstep(0.,.001+handAA,border);
    float cord=.5+.5*cos(1040.*(uvPalm.x+.87*uvPalm.y));
    float stamp=sin(850.*uvPalm.x+12.*sin(440.*uvPalm.y))*cos(1400.*uvPalm.y);
    float crease=abs(toe-.052-.003*sin(145.*uvPalm.x));
    float fold=1.-smoothstep(.001,.003+handAA,crease);
    diffuseColor.rgb*=mix(vec3(.64,.72,.83),vec3(.99,1.,1.02),guard);
    diffuseColor.rgb*=1.-.23*reinforce+
      hideDetail*(.09*stamp-.35*fold+edge*(.66*cord-.16));
  }
`;

// The imported blocker has two skewed octagons with inward-facing sides
// and open corners. Rebuild that shell in the original rigid hand primitive
// using its 32 triangles and the 12 detached trim faces.
// The articulated glove, paddle and shaft keep
// their own vertices, colours, skinning, pivot and collision references.
export function closeBlocker(geometry:THREE.BufferGeometry){
  sewCatcher(geometry);
  const {position,normal,color,skinIndex,_relief:finish}=geometry.attributes;
  const idx=geometry.index;
  if(!idx || !finish)return;
  const faces:number[]=[],found=new Set<number>();
  const onPanel=(id:number)=>finish.getW(id)===9 && Math.abs(finish.getZ(id))>.144
    && Math.abs(color.getX(id)-.768)<.001;
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    if(!onPanel(a) || !onPanel(b) || !onPanel(c))continue;
    faces.push(i);found.add(a);found.add(b);found.add(c);
  }
  // Restrict the replacement to our known detached panel. A new kit
  // with a different topology must retain its own construction.
  const hasLayout=(triangles:number,vertices:number)=>faces.length===triangles && found.size===vertices;
  if(!hasLayout(32,56))return;
  const ref=idx.getX(faces[0]),hand=skinIndex.getX(ref);
  const white=[color.getX(ref),color.getY(ref),color.getZ(ref)];
  const centre=new THREE.Vector3(-.43,1.033,.543);
  const x=new THREE.Vector3(.885,.284,-.368).normalize();
  const z=x.clone().cross(new THREE.Vector3(-.262,.959,.11)).normalize();
  const y=z.clone().cross(x);
  const pt=new THREE.Vector3(),n=new THREE.Vector3();

  // The detached supplier marks used to poke through the painted face.
  // Reuse only complete, unshared trim triangles for a rounded edge.
  const trim=(id:number)=>{
    if(skinIndex.getX(id)!==hand || finish.getW(id)!==9)return false;
    const red=color.getX(id);
    if(red>.02 && Math.abs(red-.708)>.001)return false;
    pt.fromBufferAttribute(position,id).sub(centre);
    return pt.dot(z)>.001 && Math.abs(pt.dot(x))<.18 && Math.abs(pt.dot(y))<.223;
  };
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    if(!trim(a) || !trim(b) || !trim(c))continue;
    faces.push(i);found.add(a);found.add(b);found.add(c);
  }
  if(!hasLayout(44,92))return;
  const cells=new Set(faces);
  for(let i=0;i<idx.count;i++)if(!cells.has(i-i%3) && found.has(idx.getX(i)))return;
  const ids=[...found];
  const outline=[
    [-.103,-.191],[.103,-.191],[.125,-.166],[.125,.162],
    [.096,.191],[-.096,.191],[-.125,.162],[-.125,-.166],
  ];
  let cursor=0,index=0;
  // Three concentric rings: back, seam and face. At the heel, curl
  // the top edge forward like a moulded goalie blocker.
  const vertex=(k:number,ring:number,side=false)=>{
    const id=ids[cursor++];
    const u=outline[k][0]*(ring===1?.93:1);
    const v=outline[k][1]*(ring===1?.957:1);
    const d=(ring===1?.027:ring===0?.016:-.023)+.015*THREE.MathUtils.smoothstep(v,.14,.181);
    pt.copy(centre).addScaledVector(x,u).addScaledVector(y,v).addScaledVector(z,d);
    position.setXYZ(id,pt.x,pt.y,pt.z);
    const a=outline[(k+7)%8],b=outline[(k+1)%8];
    n.copy(x).multiplyScalar(b[1]-a[1]).addScaledVector(y,a[0]-b[0]).normalize();
    if(side)n.addScaledVector(z,ring===1?1.66:ring===0?.37:-.33);
    else n.multiplyScalar(.135).addScaledVector(z,ring);
    n.normalize();normal.setXYZ(id,n.x,n.y,n.z);
    color.setXYZ(id,white[0],white[1],white[2]);
    finish.setXYZW(id,side?.81:.97,u,v,9);
    return id;
  };
  const triangle=(a:number,b:number,c:number)=>{
    const at=faces[index++];
    idx.setX(at,a);idx.setX(at+1,b);idx.setX(at+2,c);
  };
  for(const sign of [1,-1]){
    const rim=outline.map((_,k)=>vertex(k,sign));
    for(const [a,b,c] of [[0,1,7],[1,2,7],[2,6,7],[2,3,6],[3,4,6],[4,5,6]]){
      if(sign===1)triangle(rim[a],rim[b],rim[c]);
      else triangle(rim[a],rim[c],rim[b]);
    }
  }
  for(const ring of [1,0]){
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      const a=vertex(i,ring,true),b=vertex(i,ring-1,true);
      const c=vertex(j,ring-1,true),d=vertex(j,ring,true);
      triangle(a,b,c);triangle(a,c,d);
    }
  }
}

// The supplier decals on the glove primitives are flat cards, detached
// from the rounded shells. Leave the goalie paddle, body and trim intact.
export function stripGloveCards(mesh:THREE.SkinnedMesh){
  const g=mesh.geometry,index=g.index;
  if(!index || g.userData.trimmed)return;
  g.userData.trimmed=true;
  const {skinIndex,position}=g.attributes;
  const bones=mesh.skeleton.bones.map(b=>(b.userData.name??b.name).replace('.',''));
  const patch=(i:number)=>{
    const bone=bones[skinIndex.getX(i)];
    return bone==="HandL" || bone==="HandR" && position.getY(i)>.78 && position.getZ(i)>.466;
  };
  const keep:number[]=[];
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    if(patch(a) && patch(b) && patch(c))continue;
    keep.push(a,b,c);
  }
  if(index.count-keep.length===45*3 && keep.length>0)g.setIndex(keep);
}

// Bind-space details on the keeper's glove. A rolled edge, channels and
// waxed perimeter stitching travel with the leather instead of sliding
// across it during closure. Fade fine details once smaller than a pixel.
export const catcherFinish=`
  vec2 palm=gearMap.yz;
  float part=-pantCut.z;
  float rim=pantCut.x;
  float pixel=clamp(length(fwidth(palm)),.00045,.016);
  float nearLeather=1.-smoothstep(.0012,.004,pixel);
  vec3 hide=vec3(.817,.828,.807);
  vec3 bindingInk=vec3(.049,.053,.064);
  vec3 rawhide=vec3(.63,.59,.483);
  if(part>6.5){
    // Wound double-T and a contrasting pocket below the upper welt.
    float bridge=smoothstep(.196,.205,palm.y+.83*abs(palm.x-.048));
    float wind=cos(630.*(palm.y+bridge*(palm.x-palm.y)));
    hide=mix(vec3(.32,.288,.216),vec3(.774,.74,.656),bridge);
    hide*=1.-nearLeather*.38*smoothstep(.2,.94,wind);
  }else{
    bool heel=part<3.5, thumb=part>4.5 && part<5.5;
    bool cuff=part>5.5;
    vec2 mid=heel?vec2(-.002,.008):thumb?vec2(-.084,.069):
      cuff?vec2(-.006,-.049):vec2(.117,.101);
    vec2 radial=palm-mid;
    float angle=atan(radial.y,radial.x+.00001);
    float rimAA=clamp(fwidth(rim),.006,.17);
    float bend=abs(palm.x-.005-palm.y*.12);
    float sew=1.-smoothstep(.005,.012+rimAA,abs(rim-.80));
    float lip=1.-smoothstep(.012,.024+rimAA,abs(rim-.912));
    float welt=smoothstep(.94,.99,rim);
    float thread=cos(angle*(heel?61.:cuff?48.:52.)+rim*6.);
    float hole=smoothstep(.38,.93,thread);
    float wrap=1.-smoothstep(.061,.075+rimAA,abs(rim-.907));
    if(heel){
      hide=mix(vec3(.256,.226,.173),rawhide,smoothstep(.006,.057,bend));
      hide*=1.-.33*smoothstep(.016,.09,palm.y)-.23*rim*rim;
    }else{
      // The thumb, folded cuff and finger pad each have their own cut.
      float lane=cuff?palm.y+.041-.13*palm.x:
        thumb?palm.y+.93*palm.x+.018:palm.y-.835*palm.x+.026;
      float radius=cuff?.018:thumb?.010:.015;
      float field=1.-smoothstep(.788-rimAA,.793+rimAA,rim);
      float insert=1.-smoothstep(radius-pixel,radius+pixel,abs(lane));
      float braid=1.-smoothstep(.0015,.0028+pixel,abs(abs(lane)-radius-.006));
      hide=mix(hide,padTrim,insert*field);
      hide=mix(hide,guardAccent,braid*field);
      float piping=1.-smoothstep(.0008,.002+pixel,abs(lane+radius*.64));
      hide=mix(hide,vec3(.825,.847,.835),field*piping*.83);
      float split=abs(lane-.055);
      float channel=1.-smoothstep(.0009,.003+pixel,split);
      if(!cuff)hide*=1.-field*(channel*.36+.071*cos(400.*split)*nearLeather);
    }
    // A leather binding with a separate inside stitch and crossing lace.
    hide*=1.-.32*sew-.18*lip-.085*rim*rim;
    hide=mix(hide,bindingInk,(.5+.18*sin(380.*palm.y)*nearLeather)*welt);
    hide*=1.-.6*nearLeather*wrap*smoothstep(-.28,.48,thread);
    hide=mix(hide,vec3(.94,.885,.763),hole*nearLeather*wrap);
    float eye=1.-smoothstep(.018,.056+rimAA,abs(rim-.846));
    hide*=1.-.87*eye*nearLeather*smoothstep(.49,.922,thread);
    float rub=sin(palm.x*554.+sin(palm.y*314.))*cos(palm.y*716.-palm.x*192.);
    float worn=sin(269.*palm.x+167.*palm.y+3.*sin(palm.y*84.));
    hide*=1.+nearLeather*(rub*.066-.14*pow(max(0.,worn),10.)*rim);
    hide*=1.-.24*smoothstep(.003,.018,-pantCut.y);
  }
  diffuseColor.rgb=hide;
`;

// Sample the same curved top lace and sidewalls for the welt, the
// two stays and every knot. Values are in the left hand's bind frame.
const pocketLip=[
  [386,1353,639],[426,1392,625],[473,1418,606],
  [529,1431,600],[580,1424,614],[619,1408,632],
];
function catchPocket(u:number,v:number){
  const k=Math.min(4,Math.floor(u*5)),blend=u*5-k;
  const top=new THREE.Vector3().fromArray(pocketLip[k])
    .lerp(new THREE.Vector3().fromArray(pocketLip[k+1]),blend);
  const cup=4*u*(1-u),belly=4*v*(1-v);
  const left=438+(pocketLip[0][0]-438)*v+6*belly;
  const right=528+(pocketLip[5][0]-528)*v+6*belly;
  const x=THREE.MathUtils.lerp(left,right,u)+(top.x-THREE.MathUtils.lerp(386,619,u))*v;
  const y=THREE.MathUtils.lerp(1240+9*u,top.y,v);
  const z=THREE.MathUtils.lerp(613-23*u-37*cup,top.z,v)-86*cup*belly;
  return new THREE.Vector3(x,y,z);
}

// The decimated trapper skin has a second palm showing through the first,
// and detached edging along the thumb. Use the shell budget for four
// closed rolls and three ribs, then thread a net between them.
function sewCatcher(geometry:THREE.BufferGeometry){
  const {position,normal,color,_relief:finish}=geometry.attributes;
  const index=geometry.index;
  if(!index || !finish)return;
  const cells:number[]=[],found=new Set<number>();
  const onShell=(i:number)=>finish.getW(i)===8 && Math.abs(color.getX(i)-.823)>.001;
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    if(!onShell(a) || !onShell(b) || !onShell(c))continue;
    cells.push(i);found.add(a);found.add(b);found.add(c);
  }
  if(cells.length!==960 || found.size!==1434)return;
  const keep=new Set(cells);
  for(let i=0;i<index.count;i++)if(!keep.has(i-i%3) && found.has(index.getX(i)))return;
  const ids=[...found];
  const white=[.768,.823,.791],hide=[.49,.465,.396],edge=[.06,.076,.094];
  const HEEL=3,FINGER=4,THUMB=5,CUFF=6,STAY=7;
  const cut=geometry.attributes._shell_cut;
  let cursor=0,count=0;
  // Joints, seams and profile coordinates are in millimetres of bind space.
  const vertex=(p:THREE.Vector3,n:THREE.Vector3,dye:number[],ao=1)=>{
    const id=ids[cursor++];
    position.setXYZ(id,p.x*.001,p.y*.001,p.z*.001);
    n.normalize();normal.setXYZ(id,n.x,n.y,n.z);
    color.setXYZ(id,dye[0],dye[1],dye[2]);
    finish.setXYZW(id,ao,(p.x-478)*.001,(p.y-1193)*.001,8);
    return id;
  };
  const triangle=(a:number,b:number,c:number)=>{
    const at=cells[count++];
    index.setX(at,a);index.setX(at+1,b);index.setX(at+2,c);
  };
  const bridge=(front:number[],back:number[])=>front.forEach((v,i)=>{
    const k=(i+1)%front.length;
    triangle(v,back[i],back[k]);triangle(v,back[k],front[k]);
  });
  const cap=(centre:number,ring:number[],front:boolean)=>ring.forEach((v,i)=>{
    const b=ring[(i+1)%ring.length];
    if(front)triangle(centre,v,b);else triangle(centre,b,v);
  });
  const point=(v:number[])=>new THREE.Vector3().fromArray(v);
  function panel(mid:number[],corners:number[][],depth:number,dye:number[],part:number){
    const centre=point(mid);
    // Trade hidden back rings for a rounder perimeter at the thumb and
    // finger tips. 12*6 + 20*6 + 18*5 + 18*5 sections fit the shell budget.
    const count=part===HEEL?12:part===FINGER?20:18;
    const curve=new THREE.CatmullRomCurve3(corners.map(point),true);
    const profile=Array.from({length:count},(_,i)=>curve.getPoint(i/count));
    const layers=[
      [.52,1,.08],[.865,0,.28],[.97,-6,.88],[1,-15,6],
      [.98,12-depth,1.98],[.84,2-depth,.35]
    ];
    if(part===CUFF || part===THUMB)layers.shift();
    let before:number[]=[];
    for(const [size,z,slope] of layers){
      const atRadius=profile.map((p,i)=>{
        const k=profile.length;
        const a=profile[(i+k-1)%k],b=profile[(i+1)%k];
        const n=new THREE.Vector3(b.y-a.y,a.x-b.x,0).normalize().multiplyScalar(slope);
        n.z=z<-depth*.5?-1:1;
        const at=centre.clone().lerp(p,size);
        at.z+=z;
        return {at,n};
      });
      // The chart follows the stitched edge through both morph targets.
      const rim=(leather:number[],shade:number)=>atRadius.map(({at,n})=>{
        const i=vertex(at,n,leather,shade);
        cut.setXYZ(i,size,z*.001,-part);
        return i;
      });
      const ring=z===-15?rim(edge,.78):rim(z<-15?white:dye,.97);
      if(before.length)bridge(before,ring);
      else {
        const i=vertex(centre,new THREE.Vector3(0,0,1),dye);
        cut.setXYZ(i,0,0,-part);
        cap(i,ring,true);
      }
      before=z===-15?rim(white,.88):ring;
    }
    centre.z-=depth;
    const back=vertex(centre,new THREE.Vector3(0,0,-1),white);
    cut.setXYZ(back,0,-depth*.001,-part);
    cap(back,before,false);
  }
  // A single heel overlaps the cuff. The thumb and finger rolls scoop
  // inward at the heel and open out toward the double-T bridge.
  panel([476,1201,570],[
    [396,1154,600],[430,1134,593],[465,1128,581],[508,1134,578],
    [555,1144,581],[587,1176,595],[602,1213,607],[591,1254,610],
    [566,1276,594],[525,1282,557],[494,1269,554],[455,1266,572],
    [408,1276,609],[376,1252,614],[361,1214,613],[371,1177,611]
  ],59,hide,HEEL);
  panel([595,1294,613],[
    [476,1199,611],[510,1162,613],[572,1172,616],[627,1216,627],
    [674,1275,612],[694,1331,614],[684,1378,628],[656,1413,637],
    [617,1427,645],[585,1402,630],[576,1353,616],[552,1306,601],
    [506,1265,598],[482,1235,606]
  ],63,white,FINGER);
  panel([394,1262,634],[
    [333,1208,629],[350,1170,622],[385,1148,618],[425,1155,618],
    [466,1217,617],[457,1260,619],[430,1314,639],[401,1368,655],
    [369,1364,657],[340,1336,657],[323,1283,643],[325,1241,636]
  ],62,white,THUMB);
  panel([472,1144,605],[
    [366,1143,596],[388,1102,585],[421,1081,574],[470,1075,571],
    [523,1083,573],[568,1104,582],[590,1150,598],[578,1181,604],
    [530,1186,602],[477,1184,603],[430,1184,606],[385,1181,607],[363,1163,602]
  ],94,white,CUFF);
  function rib(path:number[][],radius:number){
    const start=cursor;
    const points=path.map(point);
    let last:number[]=[];
    const u=new THREE.Vector3(0,0,1);
    for(let i=0;i<points.length;i++){
      const centre=points[i];
      const tangent=points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      u.projectOnPlane(tangent).normalize();
      const v=tangent.clone().cross(u);
      const ring=Array.from({length:6},(_,j)=>{
        const t=Math.PI*j/3;
        const n=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t));
        return vertex(centre.clone().addScaledVector(n,radius),n,white);
      });
      if(i)bridge(ring,last);
      else cap(vertex(centre,tangent.negate(),white),ring,false);
      if(i===points.length-1)cap(vertex(centre,tangent,white),ring,true);
      last=ring;
    }
    for(let i=start;i<cursor;i++)cut.setXYZ(ids[i],0,0,-STAY);
  }
  rib(pocketLip,12);
  for(const u of [.395,.595]){
    rib(Array.from({length:6},(_,i)=>catchPocket(u,i/5).toArray()),9);
  }
  laceCatcher(geometry);
  bindCatcherFold(geometry);
}

// Replace the decimated, disconnected lace cards with continuous cords.
// Both end loops of each cord disappear into the rolls. Keep the original
// material, skin weights and a single draw call for the whole glove.
function laceCatcher(g:THREE.BufferGeometry){
  const {position,normal,color,_relief:finish}=g.attributes;
  const index=g.index!;
  const lace=(i:number)=>finish.getW(i)===8 && Math.abs(color.getX(i)-.823)<.001;
  const vertices=new Set<number>(),triangles:number[]=[];
  for(let k=0;k<index.count;k+=3){
    const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
    if(lace(a)&&lace(b)&&lace(c)){
      triangles.push(k);
      vertices.add(a).add(b).add(c);
    }else if(lace(a)||lace(b)||lace(c))return;
  }
  if(triangles.length!==837 || vertices.size!==1661)return;
  const ids=[...vertices];
  let vertex=0,face=0;
  const write=(p:THREE.Vector3,n:THREE.Vector3)=>{
    const i=ids[vertex++];
    position.setXYZ(i,p.x*.001,p.y*.001,p.z*.001);
    normal.setXYZ(i,n.x,n.y,n.z);
    finish.setXYZW(i,.86,(p.x-478)*.001,(p.y-1193)*.001,8);
    return i;
  };
  const emit=(a:number,b:number,c:number)=>{
    const k=triangles[face++];
    index.setX(k,a);index.setX(k+1,b);index.setX(k+2,c);
  };
  // Offset alternate crossovers to give the lacing a real over-under
  // profile. The end points remain buried in the binding and the heel.
  const bowl=(u:number,v:number,over:number)=>{
    const at=catchPocket(u,v);
    at.z+=over*2.7;
    return at;
  };
  const weave=(spine:THREE.Vector3[])=>{
    let last:number[]=[];
    const u=new THREE.Vector3(0,0,1);
    for(let i=0;i<spine.length;i++){
      const centre=spine[i];
      const tangent=spine[Math.min(spine.length-1,i+1)].clone().sub(spine[Math.max(0,i-1)]).normalize();
      u.projectOnPlane(tangent).normalize();
      const v=tangent.clone().cross(u);
      const ring=[u,v,u.clone().negate(),v.clone().negate()].map(n=>write(centre.clone().addScaledVector(n,3.35),n));
      if(i)for(let j=0;j<4;j++){
        const k=(j+1)%4;
        emit(last[j],last[k],ring[k]);emit(ring[k],ring[j],last[j]);
      }
      last=ring;
    }
  };
  for(let row=1;row<=6;row++)weave(Array.from({length:10},(_,i)=>bowl(i/9,row/7,(i+row)%2?1:-1)));
  for(const [col,u] of [.125,.265,.5,.728,.87].entries()){
    weave(Array.from({length:11},(_,i)=>bowl(u+(.024*Math.sin(i*Math.PI*.7)),i/10,(i+col)%2?-1:1)));
  }
  // Cull the five residual broken faces, without disturbing other gear.
  const unused=new Set(triangles.slice(face));
  g.setIndex(Array.from(index.array).filter((_,i)=>!unused.has(i-i%3)));
}

// The stitched shell reuses the slots of the old triangles. Replaying
// the imported per-index deltas after that operation tore the leather.
// Recut the fold on the *finished* shell, including the original lace net.
// Evaluate one cylindrical hinge in bind space for every material seam.
// No skinning or geometry mutation is needed during a save.
function bindCatcherFold(g:THREE.BufferGeometry){
  const {position,normal,_relief:finish,_catch_fold:fold,_catch_fold_n:normals}=g.attributes;
  if(!fold || !normals)return;
  // Intermediate pose corrects the chord between open and closed. Without
  // it the finger roll shrinks into the pocket half way through a catch.
  const curve=new THREE.BufferAttribute(new Float32Array(3*position.count),3);
  const tilt=new THREE.BufferAttribute(new Float32Array(3*position.count),3);
  const bend=(x:number,y:number,z:number,amount:number,out:THREE.Vector3)=>{
    const press=amount*THREE.MathUtils.smoothstep(y,1.173,1.304);
    if(press<1e-5)return out.set(x,y,z);
    const pivot=.48+.126*(y-1.195),dx=x-pivot;
    const sign=dx<0?-1:1;
    const distance=Math.abs(dx);
    // Netting sits well behind the hide. Let it gather instead of
    // forcing every strand around the outside radius of a solid pad.
    const deep=z<.59?.014*Math.tanh((z-.59)/.014):z-.59;
    // The thumb stops first. Leave room for the puck inside the web.
    const stop=dx<0?1.012:1.324;
    const seam=.070*stop;
    const arc=Math.min(seam,distance);
    const angle=press*arc/.070;
    const radius=.070/press;
    const sn=Math.sin(angle),cs=Math.cos(angle);
    const lip=(radius-deep)*sn+(distance-arc)*cs;
    const rise=(radius-deep)*(1-cs)+(distance-arc)*sn;
    return out.set(pivot+sign*lip,y-.077*rise,z+rise);
  };
  const at=new THREE.Vector3(),v=new THREE.Vector3(),n=new THREE.Vector3();
  const dx=new THREE.Vector3(),dy=new THREE.Vector3(),dz=new THREE.Vector3();
  const transform=new THREE.Matrix3(),eps=.00001;
  for(let i=0;i<position.count;i++){
    if(finish.getW(i)!==8)continue;
    const {x,y,z}=at.fromBufferAttribute(position,i);
    for(const t of [1,.5]){
      bend(x,y,z,t,v);
      dx.subVectors(bend(x+eps,y,z,t,dx),v).multiplyScalar(1/eps);
      dy.subVectors(bend(x,y+eps,z,t,dy),v).multiplyScalar(1/eps);
      dz.subVectors(bend(x,y,z+eps,t,dz),v).multiplyScalar(1/eps);
      transform.set(dx.x,dy.x,dz.x,dx.y,dy.y,dz.y,dx.z,dy.z,dz.z).invert().transpose();
      n.fromBufferAttribute(normal,i).applyNormalMatrix(transform);
      n.x-=normal.getX(i);n.y-=normal.getY(i);n.z-=normal.getZ(i);
      v.sub(at);
      if(t===1){
        fold.setXYZ(i,v.x,v.y,v.z);
        normals.setXYZ(i,n.x,n.y,n.z);
      }else{
        curve.setXYZ(i,v.x-fold.getX(i)*.5,v.y-fold.getY(i)*.5,v.z-fold.getZ(i)*.5);
        tilt.setXYZ(i,n.x-normals.getX(i)*.5,n.y-normals.getY(i)*.5,n.z-normals.getZ(i)*.5);
      }
    }
  }
  g.setAttribute("_catch_curve",curve);
  g.setAttribute("_catch_curve_n",tilt);
}
