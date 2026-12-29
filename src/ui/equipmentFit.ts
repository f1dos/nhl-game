import * as THREE from 'three';
import {fitGauntlets,closeBlocker,stripGloveCards} from './gauntletFit';
import {neckBinding} from './neckBinding';

// The original upper wraps were baked in a different shaft frame from
// the composite handle. Work on the shared bind geometry once. Keep the
// blade tape, stick grip, collision points and skin weights untouched.
function alignHandleTape(mesh:THREE.SkinnedMesh, keeper:boolean){
  const g=mesh.geometry;
  if(g.userData.alignedWrap)return;
  const {position:p,skinIndex:s,color}=g.attributes;
  const index=(name:string)=>mesh.skeleton.bones.findIndex(b=>(b.userData.name??b.name).replace(".","")===name);
  const knob=keeper?-1:index("StickKnob");
  const joint=keeper?index("HandR"):knob>=0?knob:index("StickSlide");
  if(!s || !color || joint<0)return;
  const wrap:number[]=[];
  const linen=new THREE.Color(0xeae6d3);
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<(keeper?1.255:1.17) || s.getX(i)!==joint)continue;
    if(keeper && Math.abs(color.getX(i)-linen.r)>.001)continue;
    wrap.push(i);
  }
  // Reject other layouts, in particular a re-export with the wrap fixed.
  if(wrap.length!==(keeper?1377:165))return;
  const xyz=new THREE.Vector3();
  if(keeper){
    // The top ring is already seated. Remove increasing sideways shear
    // along the thread in the two directions normal to the paddle.
    const axis=new THREE.Vector3(.526,-1.303,.044).normalize();
    const u=new THREE.Vector3(-axis.y,axis.x,0).normalize(),v=axis.clone().cross(u);
    for(const i of wrap){
      xyz.fromBufferAttribute(p,i);
      const drift=Math.max(0,xyz.dot(axis)+1.467);
      xyz.addScaledVector(u,-.361*drift).addScaledVector(v,.113*drift);
      p.setXYZ(i,xyz.x,xyz.y,xyz.z);
    }
  }else{
    if(wrap.some(i=>p.getZ(i)>.344))return;
    for(const i of wrap)p.setXYZ(i,p.getX(i)-.0047,p.getY(i)-.0026,p.getZ(i)+.02835);
  }
  g.userData.alignedWrap=true;
  p.needsUpdate=true;
  g.computeBoundingSphere();
  g.computeBoundingBox();
}

// The carbon and its tape are modelled about 4 cm ahead of the top
// hand. Rotate their shared bind about the heel. This keeps the shaft
// rigid, the blade contacts fixed and the tape centred on both grips.
const centredKnobs=new WeakSet<THREE.Matrix4>();
function centreGrip(mesh:THREE.SkinnedMesh){
  const knob=mesh.skeleton.bones.findIndex(b=>b.name==="StickKnob");
  if(knob<0)return;
  const inverse=mesh.skeleton.boneInverses[knob];
  if(centredKnobs.has(inverse))return;
  const stick=new THREE.Vector3(.635,-.771,.053).normalize();
  const across=new THREE.Vector3(-stick.y,stick.x,0).normalize();
  const normal=stick.clone().cross(across);
  const correction=across.multiplyScalar(.011).addScaledVector(normal,-.040);
  const length=1.467;
  const heel=new THREE.Vector3().setFromMatrixPosition(inverse.clone().invert()).addScaledVector(stick,length);
  const turn=new THREE.Quaternion().setFromUnitVectors(stick,stick.clone().addScaledVector(correction,-1/length).normalize());
  const transform=new THREE.Matrix4().makeRotationFromQuaternion(turn);
  transform.setPosition(heel.clone().sub(heel.clone().applyQuaternion(turn)));
  inverse.multiply(transform);
  centredKnobs.add(inverse);
}

// The imported rig assigns weights in narrow rings. A 4 mm edge could
// move 2 cm at the elbow on a reach. Work once per shared cut. Diffuse
// across the sewn mesh, never across the air gap under the arm.
type SweaterJoint={name:string;at:THREE.Vector3};
function relaxArmholes(g:THREE.BufferGeometry,ids:number[],points:THREE.Vector3[],neighbors:Set<number>[],
  joints:SweaterJoint[]){
  const {skinIndex:j,skinWeight:w,uv,clothPrint,sleeveCut}=g.attributes;
  const bone=(name:string)=>joints.findIndex(b=>b.name===name);
  const chest=bone("Chest"),spine=bone("Spine");
  const arms=[bone("UpperArmL"),bone("UpperArmR")];
  const elbows=[bone("ForearmL"),bone("ForearmR")];
  if(!g.index || Math.min(chest,spine,...arms,...elbows)<0)return;
  const count=points.length;
  const arm=new Int8Array(count).fill(-1);
  const fraction=new Float32Array(count),trunk=new Float32Array(count);
  const freedom=new Float32Array(count);
  const ease=THREE.MathUtils.smoothstep;
  for(let i=0;i<ids.length;i++){
    const id=ids[i],height=uv.getY(i)*.2,width=Math.abs(clothPrint.getX(i)+.035);
    if(height<1.09 || height>1.55 || width<.092)continue;
    const side=points[id].x>-.037?0:1;
    let a=0,c=0,s=0,f=0;
    for(let k=0;k<4;k++){
      const index=j.getComponent(i,k),weight=w.getComponent(i,k);
      if(index===arms[side])a+=weight;
      else if(index===elbows[side])f+=weight;
      else if(index===chest)c+=weight;
      else if(index===spine)s+=weight;
    }
    if(a+c+s+f<.99999)continue;
    arm[id]=side;
    // 0 is the trunk, 1 the upper sleeve, 2 the cuff. A scalar field
    // prevents the wrist pulling directly on the player's chest.
    fraction[id]=a+2*f;
    trunk[id]=s;
    const wrist=f>0?ease(sleeveCut.getW(i),.138,.231):1;
    freedom[id]=wrist*ease(height,1.103,1.193)*(1-ease(height,1.46,1.54))*ease(width,.095,.152);
  }
  const t=g.index.array;
  for(let i=0;i<t.length;i++){
    const a=ids[t[i]],b=ids[t[i%3===2?i-2:i+1]];
    if(arm[a]<0 || arm[a]!==arm[b])continue;
    neighbors[a].add(b);neighbors[b].add(a);
  }
  const rings:Array<{id:number;links:Array<[number,number]>;sum:number}>=[];
  const from:number[]=[],to:number[]=[],limit:number[]=[];
  for(let id=0;id<count;id++){
    if(arm[id]<0)continue;
    const links:Array<[number,number]>=[];
    let sum=0;
    for(const n of neighbors[id]){
      if(arm[n]!==arm[id])continue;
      const d2=points[n].distanceToSquared(points[id]);
      const weight=1/(.000018+d2);
      links.push([n,weight]);sum+=weight;
      if(n<=id)continue;
      const pivot=joints[(fraction[id]+fraction[n]>2?elbows:arms)[arm[id]]].at;
      const lever=.5*(points[id].distanceTo(pivot)+points[n].distanceTo(pivot));
      from.push(id);to.push(n);
      // A vertex twice as far from the hinge can only change its
      // influence half as quickly before the seam gets pulled apart.
      limit.push(Math.sqrt(d2)*THREE.MathUtils.clamp(.71/lever,3.24,7.15));
    }
    if(links.length>=2)rings.push({id,links,sum});
  }
  let now=fraction.slice(),next=fraction.slice();
  for(let k=0;k<14;k++){
    for(const {id,links,sum} of rings){
      let avg=0;
      for(const [n,weight] of links)avg+=now[n]*weight;
      next[id]=now[id]+freedom[id]*(.762*(avg/sum-now[id])+.009*(fraction[id]-now[id]));
    }
    const temp=now;now=next;next=temp;
  }
  // Absorb a hard elbow flex across the stitched elbow panel. The
  // imported corrective has a 7 mm jump between vertices 5 mm apart.
  const source=new Int32Array(count);
  for(let i=0;i<ids.length;i++)source[ids[i]]=i;
  for(const [side,key] of ["_pad_l","_pad_r"].entries()){
    const pad=g.getAttribute(key);
    if(!pad)continue;
    const offsets=new Float32Array(count*3);
    for(const {id,links,sum} of rings){
      if(arm[id]!==side || fraction[id]<.89)continue;
      const i=source[id],blend=freedom[id]*ease(fraction[id],.89,1.11);
      for(const [n,weight] of links){
        const scale=weight*blend/sum;
        offsets[id*3]+=(pad.getX(source[n])-pad.getX(i))*scale;
        offsets[id*3+1]+=(pad.getY(source[n])-pad.getY(i))*scale;
        offsets[id*3+2]+=(pad.getZ(source[n])-pad.getZ(i))*scale;
      }
    }
    for(let i=0;i<ids.length;i++){
      const n=ids[i]*3;
      pad.setXYZ(i,pad.getX(i)+offsets[n],pad.getY(i)+offsets[n+1],pad.getZ(i)+offsets[n+2]);
    }
  }
  // Diffusion leaves steep steps on short triangles. Propagate both
  // feasible slope envelopes through the cloth. Their midpoint obeys
  // the same bound, without a direction bias from the triangle order.
  const lo=now.slice(),hi=now.slice();
  for(let pass=0;pass<38;pass++){
    let changed=false;
    for(let k=0;k<from.length;k++){
      const a=from[k],b=to[k],d=limit[k]+1e-6;
      if(lo[b]-lo[a]>d){lo[a]=lo[b]-limit[k];changed=true;}
      else if(lo[a]-lo[b]>d){lo[b]=lo[a]-limit[k];changed=true;}
      if(hi[b]-hi[a]>d){hi[b]=hi[a]+limit[k];changed=true;}
      else if(hi[a]-hi[b]>d){hi[a]=hi[b]+limit[k];changed=true;}
    }
    if(!changed)break;
  }
  for(const {id} of rings)now[id]+=(.5*(lo[id]+hi[id])-now[id])*freedom[id];
  for(let i=0;i<ids.length;i++){
    const id=ids[i],side=arm[id];
    if(side<0 || Math.abs(now[id]-fraction[id])<.00001)continue;
    const f=Math.max(0,now[id]-1),body=Math.max(0,1-now[id]);
    const s=Math.min(body,trunk[id]);
    if(body>.5){
      j.setXYZW(i,chest,arms[side],spine,elbows[side]);
      w.setXYZW(i,body-s,1-f-body,s,f);
    }else{
      j.setXYZW(i,arms[side],elbows[side],chest,spine);
      w.setXYZW(i,1-f-body,f,body-s,s);
    }
  }
}

// Weld coincident material boundaries for this pass only. The original UVs,
// weights and panel markings remain independent. Work once per shared kit.
function relaxFabric(g:THREE.BufferGeometry,joints:SweaterJoint[]){
  const p=g.attributes.position,n=g.attributes.normal;
  const ids=new Map<string,number>(),map:number[]=[],neighbors:Set<number>[]=[];
  let points:THREE.Vector3[]=[],normals:THREE.Vector3[]=[];
  for(let i=0;i<p.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(p,i);
    const key=[v.x,v.y,v.z].map(a=>Math.round(a*10000)).join('/');
    let id=ids.get(key);
    if(id===undefined){
      id=points.length;ids.set(key,id);points.push(v);neighbors.push(new Set());normals.push(new THREE.Vector3());
    }
    map.push(id);normals[id].add(new THREE.Vector3().fromBufferAttribute(n,i));
  }
  for(const a of normals)a.normalize();
  for(let i=0;i<(g.index?.count??p.count);i+=3){
    for(let k=0;k<3;k++){
      const a=map[g.index?.getX(i+k)??i+k],b=map[g.index?.getX(i+(k+1)%3)??i+(k+1)%3];
      if(normals[a].dot(normals[b])<.17)continue;
      neighbors[a].add(b);neighbors[b].add(a);
    }
  }
  const base=points;
  for(let pass=0;pass<5;pass++){
    const smooth:THREE.Vector3[]=[],soft:THREE.Vector3[]=[];
    for(const [i,v] of points.entries()){
      const delta=new THREE.Vector3(),avg=normals[i].clone().multiplyScalar(2);
      for(const j of neighbors[i]){delta.add(points[j]);avg.add(normals[j])}
      delta.multiplyScalar(1/Math.max(1,neighbors[i].size)).sub(v);
      const relaxed=v.clone().addScaledVector(normals[i],THREE.MathUtils.clamp(delta.dot(normals[i]),-.004,.007)*.62);
      smooth.push(neighbors[i].size<3 || v.y>1.515 ? v : relaxed);
      soft.push(avg.normalize());
    }
    points=smooth;normals=soft;
  }
  for(let i=0;i<p.count;i++){
    const id=map[i],a=points[id],v=new THREE.Vector3().fromBufferAttribute(n,i);
    if(v.dot(normals[id])>.3)v.lerp(normals[id],.68).normalize();
    if(base[id].y<1.515)p.setXYZ(i,a.x,a.y,a.z);
    n.setXYZ(i,v.x,v.y,v.z);
  }
  relaxArmholes(g,map,points,neighbors,joints);
  return map;
}

// The imported mesh splits UVs and hard normals at the piping. The GPU
// displaces vertices along their normals, so both sides of each seam need
// the same displacement axis even when the thread has a sharp highlight.
function bindSeams(g:THREE.BufferGeometry,ids:number[]){
  const normal=g.attributes.normal;
  const sums:THREE.Vector3[]=[];
  const axis=new THREE.Vector3();
  for(let i=0;i<ids.length;i++){
    const sum=sums[ids[i]]??=new THREE.Vector3();
    sum.add(axis.fromBufferAttribute(normal,i));
  }
  for(const s of sums)s.normalize();
  for(let i=0;i<ids.length;i++){
    const s=sums[ids[i]];
    if(s.lengthSq()>.5)normal.setXYZ(i,s.x,s.y,s.z);
  }
}

// Roll the fabric back into the jersey at the two cuffs and waist. Find
// boundaries only after the material primitives have been joined. Each
// inside ring copies the complete skin and morph data of its outside twin.
// There is no separate floating cylinder or additional draw call.
function turnBindings(g:THREE.BufferGeometry,ids:number[]){
  const index=g.index;
  if(!index)return;
  const count=ids.length;
  const halfEdges=new Map<number,[number,number]>();
  const uv=g.attributes.uv;
  for(let i=0;i<index.count;i+=3){
    for(let k=0;k<3;k++){
      const a=index.getX(i+k),b=index.getX(i+(k+1)%3);
      if(uv.getY(a)>6.55||uv.getY(b)>6.55)continue; // dedicated neck binding
      const x=ids[a],y=ids[b];
      if(x===y)continue;
      const key=Math.min(x,y)*count+Math.max(x,y);
      if(!halfEdges.delete(key))halfEdges.set(key,[a,b]);
    }
  }
  const rings=new Map<number,number>(),base:number[]=[];
  const vi=(i:number)=>{
    const vertex=ids[i];
    let start=rings.get(vertex);
    if(start===undefined){
      start=count+base.length*2;
      rings.set(vertex,start);base.push(i);
    }
    return start;
  };
  if(!halfEdges.size)return;
  const next=Array.from(index.array);
  for(const [a,b] of halfEdges.values()){
    const x=vi(a),y=vi(b);
    next.push(b,a,x,b,x,y,y,x,x+1,y,x+1,y+1);
  }
  g.setIndex(next);
  const old=g.attributes.position;
  for(const [key,attr] of Object.entries(g.attributes)){
    const size=attr.itemSize;
    const ArrayType=attr.array.constructor as THREE.TypedArrayConstructor;
    const data=new ArrayType((count+base.length*2)*size);
    data.set(attr.array);
    for(let j=0;j<base.length;j++){
      const to=(count+j*2)*size, from=base[j]*size;
      for(let k=0;k<size;k++)data[to+k]=data[to+size+k]=attr.array[from+k];
    }
    g.setAttribute(key,new THREE.BufferAttribute(data,size,attr.normalized));
  }
  const {position,normal,_relief:finish}=g.attributes;
  const v=new THREE.Vector3(),n=new THREE.Vector3();
  for(let j=0;j<base.length;j++){
    const i=base[j],k=count+j*2;
    const hem=uv.getY(i)<4.5;
    n.fromBufferAttribute(normal,i);
    v.fromBufferAttribute(old,i).addScaledVector(n,-.002);
    position.setXYZ(k,v.x,v.y-(hem?.002:0),v.z);
    if(hem){
      // Move the inner welt toward the pelvis, not upward along a
      // heavily bent normal which can poke out through a tight fold.
      v.x-=.046*(v.x+.004);v.z-=.046*(v.z+.096);
      v.y+=.003;
      finish?.setW(k+1,1);
    }else{
      // Wrap the cuff back towards the forearm to hide its open rim
      // during supination. This retains the original roll at full reach.
      v.addScaledVector(n,-.017);
      finish?.setZ(k+1,1);
    }
    position.setXYZ(k+1,v.x,v.y,v.z);
    finish?.setX(k,finish.getX(i)*.86);
    finish?.setX(k+1,finish.getX(i)*.68);
  }
}

// The jersey is tailored around the pads after its original UVs were laid
// out. Lay the badge on the new bib instead: follow the chest pitch, unwrap
// the shallow cross-section and keep one physical scale along both axes.
// The badge and its border still move with their sewn vertices.
function chestChart(g:THREE.BufferGeometry,keeper:boolean){
  const p=g.attributes.position;
  const chart=new Float32Array(p.count*2);
  const midZ=keeper?.332:.294;
  const size=keeper?.307:.300;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+.035;
    const y=p.getY(i)-1.305;
    const z=p.getZ(i)-midZ-.109*x;
    // The fitted central bib slopes by 36 degrees and wraps around the
    // chest with a radius near .30 m. The final shear corrects the
    // slight roll of the bind pose caused by the two-handed stick grip.
    const v=.808*(y+.027*x)+.589*(z+1.64*x*x);
    chart[2*i]=(x+.048*v)/size;
    chart[2*i+1]=v/size;
  }
  g.setAttribute("crestArc",new THREE.BufferAttribute(chart,2));
}

// The breezers have a continuous foundation and several unbound
// decorative seam strips. On a flexing thigh those rigid strips fold
// through the cloth. Use the sewn piping in the material in their place.
function seatHipPanels(g:THREE.BufferGeometry,thighs:Set<number>){
  if(!g.index)return;
  const {position:p,skinIndex:j}=g.attributes;
  const index=g.index.array;
  const parent=new Int32Array(p.count).fill(-1);
  const root=(v:number):number=>parent[v]<0?v:(parent[v]=root(parent[v]));
  const join=(x:number,y:number)=>{
    const a=root(x), b=root(y);
    if(a===b)return;
    const main=parent[a]<parent[b]?a:b,other=main===a?b:a;
    parent[main]+=parent[other];
    parent[other]=main;
  };
  const shared=new Map<string,number>();
  for(let i=0;i<p.count;i++){
    if(!thighs.has(j.getX(i)))continue;
    const k=Math.round(p.getX(i)*1000)+"/"+Math.round(p.getY(i)*1000)+"/"+Math.round(p.getZ(i)*1000);
    const v=shared.get(k);
    if(v===undefined)shared.set(k,i);else join(v,i);
  }
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(!thighs.has(j.getX(a)))continue;
    join(a,b);join(a,c);
  }
  const loose=new Set<number>();
  for(const thigh of thighs){
    const panels=new Map<number,number>();
    let total=0;
    for(let i=0;i<p.count;i++){
      if(j.getX(i)!==thigh)continue;
      const panel=root(i);
      panels.set(panel,(panels.get(panel)??0)+1);
      total++;
    }
    // A replacement mesh made up of two full-size panels has no
    // unambiguous underlying shell. Leave its construction untouched.
    if(!Array.from(panels.values()).some(n=>n>total*.7))continue;
    for(const [panel,n] of panels)if(n<total*.1)loose.add(panel);
  }
  if(!loose.size)return;
  let write=0;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    if(loose.has(root(a)) && thighs.has(j.getX(a)) && thighs.has(j.getX(b)) && thighs.has(j.getX(c)))continue;
    index[write++]=a;index[write++]=b;index[write++]=c;
  }
  g.setIndex(new THREE.BufferAttribute(index.slice(0,write),1));
}

/** Lengthen the boot roll in pad space, leaving the knee block and the
 * inner seal untouched. The two authored pads have different bind axes
 * and toe lengths. Preserve the outside piping, UVs and stitched seams. */
function fitPadBoots(mesh:THREE.SkinnedMesh){
  const {position,normal,skinIndex,skinWeight}=mesh.geometry.attributes;
  const p=new THREE.Vector3(),n=new THREE.Vector3();
  for(const [joint,bone] of mesh.skeleton.bones.entries()){
    if(!/^Pad\.?[LR]$/.test(bone.userData.name??bone.name))continue;
    const local=mesh.skeleton.boneInverses[joint].clone().multiply(mesh.bindMatrix);
    const model=local.clone().invert();
    let tip=0;
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==joint)continue;
      tip=Math.max(tip,p.fromBufferAttribute(position,i).applyMatrix4(local).y);
    }
    // Offset from each knee pivot to its ankle, plus the holder.
    const start=.076,extend=(bone.name.endsWith("L")?.613:.609)-tip;
    const crest=.047;
    if(tip<=start || extend<=0)continue;
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==joint)continue;
      p.fromBufferAttribute(position,i).applyMatrix4(local);
      const u=THREE.MathUtils.clamp((p.y-start)/(tip-start),0,1);
      const v=THREE.MathUtils.clamp((p.y+.06)/.345,0,1);
      if(!v)continue;
      // Smooth at both ends so the lacing and toe binding stay round.
      const w=skinWeight.getX(i),fall=w*u*u*(3-2*u),slope=w*6*u*(1-u)/(tip-start);
      p.y+=extend*fall;
      // Build depth before the toe turn so the shin cup can't poke
      // through the landing face when the straps slide under load.
      p.z-=crest*w*v*v*(3-2*v);
      p.applyMatrix4(model);
      position.setXYZ(i,p.x,p.y,p.z);
      n.fromBufferAttribute(normal,i).transformDirection(local);
      n.y=(n.y+crest*w*6*v*(1-v)/.345*n.z)/(1+extend*slope);
      n.transformDirection(model);
      normal.setXYZ(i,n.x,n.y,n.z);
    }
  }
}

/**
 * Fit the shared meshes once before cloning. Expand each padded region about
 * its own skeletal axis. Rigid items, glove sockets, leg lengths, skate
 * contacts and the blade are never rescaled with the sweater.
 */
export function fitEquipment(mesh:THREE.SkinnedMesh, keeper:boolean, joined=false){
  if(Array.isArray(mesh.material))return;
  if(mesh.material.name.endsWith(keeper?' Equipment':' Blade tape'))alignHandleTape(mesh,keeper);
  if(!keeper && (mesh.material.name==="skater Composite shaft" || mesh.material.name==="skater Blade tape"))centreGrip(mesh);
  if(keeper && mesh.material.name.endsWith(' Jersey'))return stripGloveCards(mesh);
  if(mesh.material.name.endsWith('Knit collar'))return neckBinding(mesh,keeper);
  const cloth=mesh.material.name.includes('Cloth ');
  const gear=mesh.material.name.endsWith(' Equipment');
  const g=mesh.geometry;
  const sock=mesh.material.name.endsWith(' Sock');
  const lining=!keeper && mesh.material.name.endsWith(' Wrist gusset');
  if((!cloth&&!gear&&!sock&&!lining)||g.userData.proFit)return;
  g.userData.proFit=true;
  const {position:p,skinIndex:ids,skinWeight:weights,normal,_relief:finish,_shell_cut:cut}=g.attributes;
  const joints=mesh.skeleton.bones.map((b,i)=>({
    name:(b.userData.name??b.name).replace('.',''),
    at:new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert().premultiply(mesh.bindMatrix.clone().invert()))
  }));
  if(lining){
    fitGauntlets(g,joints,true);
    g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
    return;
  }
  if(gear)seatHipPanels(g,new Set(joints.flatMap((j,i)=>j.name.startsWith("Thigh")?[i]:[])));
  const torso=['Pelvis','Spine','Chest'].map(name=>joints.findIndex(j=>j.name===name));
  const chestIndex=torso[2];
  const at=(name:string)=>joints.find(j=>j.name===name)!.at;
  const links=joints.map(({name,at:a})=>{
    const child=name.startsWith('UpperArm')?'Forearm':name.startsWith('Forearm')?'Hand':name.startsWith('Thigh')?'Shin':name.startsWith('Shin')?'Foot':'';
    if(!child)return;
    const axis=at(child+name.slice(-1)).clone().sub(a);
    const length=axis.length();
    axis.normalize();
    const outside=new THREE.Vector3(Math.sign(a.x),0,0).projectOnPlane(axis).normalize();
    const front=new THREE.Vector3().crossVectors(axis,outside).multiplyScalar(Math.sign(a.x));
    return {axis,length,outside,front,arm:child==='Forearm'||child==='Hand',top:child==='Forearm',shin:child==='Foot'};
  });
  const forearms=new Map(["L","R"].map(side=>[side,links[joints.findIndex(j=>j.name==="Forearm"+side)]]));
  const point=new THREE.Vector3(),radial=new THREE.Vector3(),offset=new THREE.Vector3();
  const shinChart=sock?new Float32Array(p.count*3):undefined;
  const shinJoints=new Map(["L","R"].map(side=>[side,joints.findIndex(j=>j.name==="Shin"+side)]));
  const clothPrint=cloth?new Float32Array(p.count*2):undefined;
  const sleeveCut=cloth?new Float32Array(p.count*4):undefined;
  // The arms were authored at different elbow angles. Ink, stripe hems
  // and folds must use the distance down each arm, not the height above ice.
  const sleeves=cloth?["L","R"].map((side,i)=>{
    const start=at("UpperArm"+side),elbow=at("Forearm"+side);
    const arm=elbow.clone().sub(start).normalize();
    const fore=at("Hand"+side).clone().sub(elbow).normalize();
    const outside=new THREE.Vector3(i?-1:1,0,0).projectOnPlane(arm).normalize();
    const front=new THREE.Vector3().crossVectors(arm,outside).multiplyScalar(i?-1:1);
    const foreIdx=joints.findIndex(j=>j.name==="Forearm"+side);
    const wrist=at("Hand"+side).distanceTo(elbow);
    return {start,arm,fore,elbow,outside,front,foreIdx,wrist};
  }):[];
  const ease=THREE.MathUtils.smoothstep;
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i);offset.setScalar(0);
    if(shinChart){
      // A horizontal stripe measured from the knee stays perpendicular
      // to the shin even when the skater leans onto an outside edge.
      const id=shinJoints.get(joints[ids.getX(i)].name.slice(-1))!;
      const shin=links[id]!;
      radial.subVectors(point,joints[id].at);
      const along=radial.dot(shin.axis);
      const t=along/shin.length;
      radial.addScaledVector(shin.axis,-along);
      shinChart[3*i]=radial.dot(shin.outside);
      shinChart[3*i+1]=along;
      shinChart[3*i+2]=radial.dot(shin.front);
      g.attributes.uv.setY(i,.371+.68*t);
      // Roll the upper lip of the shin guard into a round knee cap;
      // replace the hard bend in the shading, not the planted skate.
      const cap=1-ease(Math.abs(along),.05,.146);
      if(cap>0){
        radial.addScaledVector(shin.axis,.52*along);
        radial.normalize();
        offset.fromBufferAttribute(normal,i);
        if(radial.dot(offset)>.02)offset.lerp(radial,.67*cap).normalize();
        normal.setXYZ(i,offset.x,offset.y,offset.z);
        offset.setScalar(0);
      }
    }
    if(gear && finish){
      // Rest-space material charts for the articulated pads, gloves and
      // blades. The original exporter marked only the shins, not the
      // actual face of the leg pads which rotate over them.
      const id=ids.getX(i),joint=joints[id],name=joint.name;
      const side=Math.sign(joint.at.x);
      // The baked front rivets were above the visor in empty space. Seat
      // their entire cylinders in the new bracket, even at the far LOD.
      if(!keeper && name==="Head" && point.y>1.73 && point.y<1.743 &&
         point.z>.318 && point.z<.336 && Math.abs(point.x+.0388)>.106 &&
         Math.abs(g.attributes.color.getX(i)-.451)<.002){
        offset.x=-Math.sign(point.x+.0388)*.005;
        offset.y=-.0126;
        offset.z=-.003;
      }
      if(name.startsWith("Pad")){
        finish.setY(i,side*(point.x-joint.at.x));
        finish.setZ(i,point.y-joint.at.y);
        finish.setW(i,5);
      }else if(name.startsWith("Foot")){
        const swatch=g.attributes.color.getX(i);
        if(Math.abs(swatch-.799)<.004)finish.setW(i,6);
        if(Math.abs(swatch-.578)<.004)finish.setW(i,7);
        finish.setY(i,point.z-joint.at.z);
        finish.setZ(i,point.y);
      }else if(keeper && name==="HandL"){
        finish.setY(i,point.x-joint.at.x);finish.setZ(i,point.y-joint.at.y);
        finish.setW(i,8);
      }else if(keeper && name==="HandR" && point.y>.78 && point.x<-.27 && point.z>.466){
        // Blocker face sits diagonally across the wrist in the bind pose.
        // Leave the stick and paddle outside its material footprint.
        const x=point.x+.447,y=point.y-1.024,z=point.z-.565;
        finish.setY(i,.864*x+.285*y-.416*z);
        finish.setZ(i,-.263*x+.961*y+.11*z);
        finish.setW(i,9);
      }else if(!keeper && name.startsWith("Hand")){
        const link=forearms.get(name.slice(-1));
        if(link){
          radial.subVectors(point,joint.at);
          finish.setY(i,radial.dot(link.axis));
          finish.setZ(i,radial.dot(link.outside));
        }
      }
    }
    if(clothPrint){
      clothPrint[i*2]=point.x;clothPrint[i*2+1]=point.z;
      if(sleeveCut){
        const left=point.x>-.038;
        const s=sleeves[left?0:1];
        radial.subVectors(point,s.start);
        const along=radial.dot(s.arm);
        radial.addScaledVector(s.arm,-along).normalize();
        const foreLength=offset.subVectors(point,s.elbow).dot(s.fore);
        offset.setScalar(0);
        let foreWeight=0;
        for(let k=0;k<4;k++){
          if(ids.getComponent(i,k)===s.foreIdx)foreWeight+=weights.getComponent(i,k);
        }
        // Sin/cos survive interpolation across the hidden inside seam.
        // The narrow edge transition at elbow level remains plain cloth.
        sleeveCut[i*4]=radial.dot(s.front)*(left?1:-1);
        sleeveCut[i*4+1]=along;
        sleeveCut[i*4+2]=radial.dot(s.outside);
        sleeveCut[i*4+3]=THREE.MathUtils.lerp(s.wrist+.32-along,s.wrist-foreLength,foreWeight);
      }
      // The top plate rides on the shoulder girdle. Only the lower sleeve
      // follows the humerus through its full angle on an overhead reach.
      if(chestIndex>=0 && point.y>1.246){
        const x=Math.abs(point.x+.038);
        const yoke=ease(point.y,1.314,1.491)*(1-ease(x,.192,.295));
        if(yoke>0){
          let dst=-1,spare=-1;
          for(let k=0;k<4;k++){
            if(ids.getComponent(i,k)===chestIndex)dst=k;
            if(weights.getComponent(i,k)===0)spare=k;
          }
          if(dst<0 && spare>=0){dst=spare;ids.setComponent(i,dst,chestIndex)}
          if(dst>=0)for(let k=0;k<4;k++){
            const bone=joints[ids.getComponent(i,k)].name;
            if(!bone.startsWith("UpperArm"))continue;
            const weight=weights.getComponent(i,k),take=weight*yoke*(keeper?.67:.51);
            weights.setComponent(i,k,weight-take);
            weights.setComponent(i,dst,weights.getComponent(i,dst)+take);
          }
        }
      }
      // Treat the sewn chest panel as one piece over the shoulder pads.
      // Let the stretch happen below the crest and distribute it around the belt.
      if(torso.includes(ids.getX(i)) && torso.every(j=>j>=0)){
        const level=g.attributes.uv.getY(i)*.2;
        const center=1-ease(Math.abs(point.x+.035),.134,.221);
        const front=ease(point.z-.65*(level-1.22),.05,.145);
        const chest=ease(level,1.035,1.355-.108*center*front);
        const pelvis=1-ease(level,.838,1.124);
        if([0,1,2,3].every(k=>weights.getComponent(i,k)===0 || torso.includes(ids.getComponent(i,k)))){
          ids.setXYZW(i,torso[0],torso[1],torso[2],0);
          weights.setXYZW(i,pelvis,(1-pelvis)*(1-chest),(1-pelvis)*chest,0);
        }
      }
    }
    for(let k=0;k<4;k++){
      const w=weights.getComponent(i,k);
      if(!w)continue;
      const idx=ids.getComponent(i,k),joint=joints[idx],link=links[idx];
      if(sock){
        if(!link?.shin)continue;
        radial.subVectors(point,joint.at);
        const t=radial.dot(link.axis)/link.length;
        radial.addScaledVector(link.axis,-t*link.length);
        const calf=ease(t,-.16,.11)*(1-ease(t,.59,.88));
        const knee=ease(t,-.25,-.08)*(1-ease(t,.03,.26));
        const crease=ease(t,.1,.24)*(1-ease(t,.44,.68));
        const edge=radial.dot(link.front);
        const wrinkle=.0026*Math.cos(54*t+22*edge+17*point.x)*crease;
        offset.addScaledVector(radial,w*(calf*.087+knee*.093+wrinkle/.07));
        offset.addScaledVector(link.front,w*knee*.011*ease(edge,.005,.056));
      }else if(gear && joint.name==="Pelvis" && point.y>.85 && point.y<1.09){
        // The separate, rigid belt used to expose grey backing between the
        // articulated thigh guards. Shape the lower edge over their pivots.
        const lower=1-ease(point.y,.908,.987);
        offset.x+=w*point.x*(.095+.14*lower);
        offset.z+=w*(point.z+.092)*(.095+.22*lower);
        offset.y-=w*lower*(.076+.037*ease(-point.z,.02,.15));
        if(cut && w>.5)cut.setXYZ(i,0,-.045,.64);
      }else if(keeper && gear && joint.name.startsWith("Pad")){
        // The pad width and outside roll are in the Blender mesh. The
        // strike face can build depth without widening the leg guard.
        const face=ease(point.z-joint.at.z,-.025,.11);
        const boot=ease(point.y,.106,.205);
        offset.z+=w*.026*face*boot;
      }else if(link && !link.shin && link.arm===cloth){
        radial.subVectors(point,joint.at);
        const t=radial.dot(link.axis)/link.length;
        radial.addScaledVector(link.axis,-t*link.length);
        if(!cloth){
          // A signed coordinate across the outside of each thigh yields one
          // continuous side stripe. The old absolute X mapped it twice,
          // on the front and back faces of the same leg.
          if(cut && k===0)cut.setXYZ(i,radial.dot(link.front),t,1+radial.dot(link.outside));
          // A small allowance for the quilted pant, ending above the knee.
          // Padded breezers hold their volume through the front of the thigh.
          const quilting=ease(t,.055,.26)*(1-ease(t,.68,.94));
          const panel=1-ease(radial.length(),.155,.202);
          const bottom=ease(t,.43,.70)*(1-ease(t,.8,.93))*panel;
          offset.addScaledVector(radial,w*((keeper?.15:.103)*quilting*panel+.085*bottom));
          offset.y-=w*bottom*.014;
          offset.z+=w*panel*quilting*.011*ease(radial.z,.02,.08);
        }else{
          // Envelope an elbow pad, then taper over a flexible inner cuff.
          // Preserve the crease between body and arm instead of inflating
          // every vertex by a fixed percentage of its distance to the joint.
          const shoulder=link.top?1-ease(t,.06,.47):0;
          const elbow=link.top?ease(t,.51,.95):1-ease(t,.05,.53);
          const sleeve=link.top?1:1-ease(t,.53,.88);
          const radius=radial.length();
          const under=ease(-radial.y,-.038,.052);
          const angle=radial.z*17+joint.at.x*12;
          const pleat=t*20+angle;
          const crease=(.005*Math.sin(pleat)+.0023*Math.sin(1.81*pleat+.74))*elbow;
          const cap=keeper?.033:.014;
          const easeOut=link.top?(keeper?.037:.03):(keeper?.022:.023)+.007*(1-ease(t,.22,.52));
          const allowance=THREE.MathUtils.lerp(easeOut,cap,shoulder)+(keeper?.017:0);
          // The cloth hangs below a bent elbow rather than outlining the pad.
          const foldZone=ease(t,-.12,.16)*(1-ease(t,.71,.99));
          const slack=link.top?1:1-ease(t,.22,.52);
          const edge=allowance+.007*elbow+.005*under+crease+(!keeper?.004*under*foldZone:0)
            +slack*(.001*elbow+.004*under)+foldZone*slack*(.0045*Math.sin(pleat*1.35)+.005*under);
          const fullness=edge*(1-ease(radius,.093,.149))*(.52+.48*sleeve);
          offset.addScaledVector(radial,w*fullness/Math.max(.058,radius));
          offset.x+=w*Math.sign(joint.at.x)*(keeper?.014:.004)*shoulder;
          offset.y+=w*((keeper?.018:.009)*shoulder-.012*ease(Math.abs(point.x+.035),.245,.36)*shoulder
            -sleeve*(.012+.009*elbow+slack*(.007+.004*elbow))*under);
        }
      } else if(cloth && /^(Chest|Spine|Pelvis)$/.test(joint.name)){
        // The imported sweater already has a flared skirt. Shape the
        // unsupported side walls independently of the chest protector.
        // Leave space for the belt without adding a second silhouette.
        const level=g.attributes.uv.getY(i)*.2;
        const x=point.x+.006+.036*ease(point.y,1.04,1.45);
        const centerZ=point.y<1.065?-.065+(point.y-1.065)*.18:-.065+(point.y-1.065)*.68;
        const z=point.z-centerZ;
        const neck=(1-ease(Math.abs(x),.070,.171))*ease(level,1.388,1.536);
        const yoke=ease(level,1.2,1.42);
        const ribs=ease(Math.abs(x),.055,.20);
        const belt=ease(level,.84,1.026)*(1-ease(level,1.136,1.34));
        const skirt=1-ease(level,.82,1.088);
        const rear=1-ease(z,-.145,.052);
        const bib=ease(z,.01,.155);
        const flap=1-ease(level,1.095,1.287);
        const side=1-ease(level,1.19,1.43);
        const fold=Math.sin(23*x+11*z+4*level)+.47*Math.sin(41*x-9*z-7*level);
        const room=keeper?.113:.017;
        // Grade from the chest guard to a hanging, box-cut waist. The
        // narrowest horizontal ring used to pinch above the waistband.
        const panel=ease(level,.86,1.035)*(1-ease(level,1.18,1.39));
        const girth=.049+.109*belt+.042*side+room-.051*skirt+.061*panel;
        const depth=.053+.112*belt+.059*flap+room-.068*skirt+.021*panel;
        // Slack pools on the hip, with long diagonal folds from the
        // armhole. Keep the centre of the crest legible as the chest turns.
        const bias=keeper?0:side*(.4+.6*ribs)*(1-neck);
        const pleat=Math.sin(38*level+14*x+9*z+1.3*Math.sin(16*x));
        const roll=fold*.009*flap+.007*bias*pleat;
        offset.x+=w*bias*(.013+.011*panel)*Math.sign(x);
        offset.z+=w*bias*(.012*panel+.005*pleat)*(bib-rear);
        offset.y+=w*bias*(.011*pleat-.015*skirt);
        const seam=ease(Math.abs(x),.09,.205);
        const gather=panel*seam*Math.sin(41*level+8*z+2*Math.sin(x*12));
        offset.z+=w*.009*gather*(bib-rear);
        offset.x+=w*.007*gather*Math.sign(x);
        offset.x+=w*x*(1-neck)*(girth+roll);
        offset.z+=w*z*(1-neck)*depth;
        offset.z+=w*(bib*((keeper?.037:.03)*flap+.009*belt)-rear*.008*belt);
        offset.z+=w*roll*(bib-rear);
        // Give the back a longer tail with a soft step at each side vent.
        // Shorter front edge clears the thigh when pushing out of a turn.
        offset.y-=w*(.012*flap+.052*skirt+.012*rear*skirt+.007*ribs*side+roll);
        offset.y+=w*.011*skirt*bib;
        const rim=ease(Math.abs(x),.16,.258);
        offset.y-=w*yoke*rim*(keeper?.011:.019);
        // Seat the front neckline on the actual chest instead of leaving
        // a white ledge between collar binding and sweater.
        offset.z-=w*neck*ease(point.z,.26,.34)*.006;
        offset.y-=w*neck*.002;
      }
    }
    if(cloth){
      const level=g.attributes.uv.getY(i)*.2;
      const x=point.x+.037, width=Math.abs(x);
      const side=Math.sign(x);
      const shoulder=ease(level,1.305,1.465)*ease(width,.054,.157);
      const crown=shoulder*(1-ease(width,.225,.327));
      const rear=1-ease(point.z,.11,.235);
      // The acromion carries a raised flat shoulder pad, with a round
      // return at its outer end. The trapezius closes the rear neckline.
      const peak=1.531-.137*(width-.085)-.046*ease(width,.166,.286)+(keeper?.014:0);
      offset.y+=.68*crown*THREE.MathUtils.clamp(peak-point.y-offset.y,-.017,.02);
      offset.y+=.015*ease(level,1.392,1.534)*rear;
      // Roll the shoulder pad into the raised binding. The nape needs a
      // wider saddle than the V, where the chest has to clear the chin.
      const rise=ease(level,1.385,1.516)*(1-ease(width,.081,.235));
      const nape=1-ease(point.z,.17,.315);
      offset.y+=rise*(.004+.0105*nape);
      offset.z-=rise*.006*nape;
      // The shoulder cap rests on the acromion mount below the neckline.
      // Keep a shallow, broad saddle until the sleeve turns downwards.
      const saddle=ease(width,.083,.194)*(1-ease(width,.242,.337))*ease(level,1.314,1.473);
      offset.y+=saddle*(keeper?.021:.012);
      offset.x+=side*saddle*(keeper?.004:.010);
      offset.z-=.007*shoulder*rear;
      offset.x+=side*(keeper?.018:.009)*crown;
      const armpit=ease(width,.086,.164)*(1-ease(width,.205,.283))
        *ease(level,1.106,1.266)*(1-ease(level,1.346,1.46));
      const plate=ease(point.z-.63*(level-1.22),.053,.14);
      offset.z+=armpit*(.021*plate-.006);
      offset.y-=armpit*.009;
      // Seat both sleeve ends inside the floating glove roll. The
      // authored stick hand stops 5 cm earlier than the sliding hand.
      // Ease towards a common overlap without moving the glove sockets.
      const fore=joints[ids.getX(i)];
      if(fore.name.startsWith("Forearm")){
        const arm=links[ids.getX(i)]!;
        radial.subVectors(point,fore.at).add(offset);
        const along=radial.dot(arm.axis),edge=arm.length-along;
        const low=fore.name==="ForearmL";
        const tip=low?.08:.13;
        const tuck=1-ease(edge,tip+.006,tip+.055);
        const cuff=1-ease(edge,tip+.012,.234);
        radial.addScaledVector(arm.axis,-along);
        const r=radial.length(),opening=keeper?.068:.057;
        if(r>.001)offset.addScaledVector(radial,tuck*.976*(opening/r-1));
        // Allow for relaxation of the two turned layers; otherwise the
        // inside corner of the right cuff protrudes through the glove.
        offset.addScaledVector(arm.axis,cuff*(tip-(low?.098:.103)));
      }
      // Break up a perfectly circular waist with a side gusset and vent.
      const gusset=ease(level,.886,1.06)*(1-ease(level,1.188,1.336));
      offset.x+=side*.008*gusset*ease(width,.098,.19)*(1-ease(width,.21,.272));
    }
    point.add(offset);p.setXYZ(i,point.x,point.y,point.z);
    if(cloth){
      // A restrained normal correction preserves authored seams and folds.
      radial.fromBufferAttribute(normal,i).addScaledVector(offset,1.1).normalize();
      normal.setXYZ(i,radial.x,radial.y,radial.z);
    }
  }
  if(gear && !keeper)fitGauntlets(g,joints);
  if(gear && keeper){closeBlocker(g);fitPadBoots(mesh);}
  if(shinChart)g.setAttribute("shinChart",new THREE.BufferAttribute(shinChart,3));
  if(clothPrint){
    g.setAttribute("clothPrint",new THREE.BufferAttribute(clothPrint,2));
    g.setAttribute("sleeveCut",new THREE.BufferAttribute(sleeveCut!,4));
    const seam=relaxFabric(g,joints);
    // Rebuild the smooth drape normals after fitting. Reflected light must
    // follow the cloth and no longer trace the original anatomical shape.
    const soft=g.attributes.normal.clone();
    if(g.index){
      g.computeVertexNormals();
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(normal,i);
        radial.fromBufferAttribute(soft,i);
        if(radial.dot(point)>.2)radial.lerp(point,.32).normalize();
        const level=g.attributes.uv.getY(i)*.2;
        const x=clothPrint[i*2]+.035,z=clothPrint[i*2+1]-.65*(level-1.22);
        const bib=ease(level,1.115,1.256)*(1-ease(level,1.411,1.51))*
          (1-ease(Math.abs(x),.173,.238))*ease(z,.075,.159);
        if(bib>0)radial.lerp(point.set(x*1.8,-.25,1).normalize(),.75*bib).normalize();
        // The yoke and front are separate draw calls. Across the sewn
        // boundary, share one rounded pad profile in pattern coordinates.
        // Stop at the sleeve so the elbow keeps its own moving highlights.
        const side=Math.abs(x);
        const roll=level+.31*side;
        const crown=ease(roll,1.43,1.565);
        const yoke=ease(roll,1.31,1.446)*(1-ease(roll,1.54,1.598))
          *(1-ease(side,.211,.287))*ease(z,.033,.104);
        if(yoke>0){
          const across=x*(1.9+1.1*ease(side,.116,.22));
          const up=-.21+.84*crown+.48*crown*crown;
          radial.lerp(point.set(across,up,1-.64*crown).normalize(),.88*yoke).normalize();
        }
        normal.setXYZ(i,radial.x,radial.y,radial.z);
      }
    }
    bindSeams(g,seam);
    if(joined)turnBindings(g,seam);
    chestChart(g,keeper);
  }
  g.computeBoundingSphere();g.computeBoundingBox();
}
