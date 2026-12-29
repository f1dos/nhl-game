import * as THREE from "three";
import type {RigInput} from "./hockeyRig";
import {ramp,fightBeat} from "../engine/afterWhistle";

type Scrap=NonNullable<RigInput["scrap"]>;

// Cross-sections in millimetres. +Y follows the forearm, +Z is the
// back of the hand. Curl towards the palm and oppose the thumb outside
// the fingers. All fingers share one draw with the palm and the wrist.
export function fist(side:number){
  const vertices:number[]=[],colour:number[]=[],indices:number[]=[],relaxed:number[]=[];
  type Section=[number,number,number,number,number,number];
  function surface(rows:Section[],axis:THREE.Vector3,steps:number,flex=0,thumb=false){
    const centres=rows.map(([x,y,z])=>new THREE.Vector3(x,y,z));
    const a=vertices.length/3,dir=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3();
    rows.forEach(([x,y,z,w,h,shade],j)=>{
      dir.subVectors(centres[Math.min(rows.length-1,j+1)],centres[Math.max(0,j-1)]).normalize();
      v.crossVectors(dir,axis).normalize();u.crossVectors(v,dir);
      const bend=flex*ramp((j-1)/(rows.length-2));
      for(let k=0;k<steps;k++){
        const angle=2*Math.PI*k/steps,co=Math.cos(angle),si=Math.sin(angle);
        const flat=(x:number)=>Math.sign(x)*Math.abs(x)**.84;
        const lat=flat(co)*w,deep=flat(si)*h;
        const dx=x+lat*u.x+deep*v.x,dy=y+lat*u.y+deep*v.y,dz=z+lat*u.z+deep*v.z;
        const tendon=!flex && dz>12 && y>-72 && y<19 ?
          1.24*Math.sin(Math.PI*(y+72)/91)*Math.cos(.305*dx+.008*y):0;
        vertices.push(side*dx*.001,dy*.001,(dz+tendon)*.001);
        relaxed.push(side*(dx-(thumb?bend*.62:0))*.001,(dy+bend*.28)*.001,(dz+tendon-bend)*.001);
        const nail=thumb && j>=rows.length-4 && j<rows.length-1 && si<-.51;
        const warm=Math.max(0,1-Math.abs(dy-37)/15);
        const occlusion=flex?.83+.17*Math.abs(si):.95+.05*Math.abs(si);
        const tone=shade*occlusion*(nail?1.18:1);
        if(y<=-96)colour.push(.029,.049,.079);
        else colour.push(tone*(1+.035*warm),tone*(.97-.105*warm),tone*(.944-.086*warm));
        if(!j)continue;
        const l=a+(j-1)*steps+k,r=a+(j-1)*steps+(k+1)%steps;
        if(side>0)indices.push(l,r,l+steps,r,r+steps,l+steps);
        else indices.push(l,l+steps,r,r,l+steps,r+steps);
      }
    });
    // Close the cuff and both ends of each digit. This matters when an
    // arm twists towards the camera or the sleeve pulls back on a hook.
    const tip=a+(rows.length-1)*steps;
    for(let k=1;k<steps-1;k++){
      if(side>0)indices.push(a,a+k+1,a+k,tip,tip+k,tip+k+1);
      else indices.push(a,a+k,a+k+1,tip,tip+k+1,tip+k);
    }
  }
  const along=new THREE.Vector3(1,0,0);
  surface([[0,-177,0,48,41,.75],[0,-117,0,44,37,.94],[0,-103,0,43,35,.95],[0,-99,0,44,36,.91],
    [0,-97,0,43,35,.85],[0,-96,0,40,32,.74],[0,-95,0,39,31,.6],[0,-86,0,38,30,.89],[0,-69,0,35,27,.94],
    [0,-54,0,34,25,.89],[0,-46,1,35,26,.99],[-1,-37,1,36,26,.94],[-3,-26,1,40,28,1],
    [-2,-12,2,45,29,1],[0,2,5,45,28,1],[0,17,8,44,25,1.02],
    [-3,27,9,39,20,1],[-9,34,8,31,15,.95],[-12,35,7,.01,.01,.86]],along,32);
  for(let f=0;f<4;f++){
    const x=(f-1.5)*21,y=[36,38,34,27][f],r=[11.6,12.1,11,9.8][f];
    surface([[x,9,19,10,10,.96],[x,y-9,21,r,13,1.01],[x,y,18,r,13,1.09],
      [x,y+4,10,r*.95,11,1],[x,y+3,-2,r*.92,10,.98],[x,y+1,-9,r*.96,10,.91],
      [x,y,-14,r,11,1.03],[x,y-6,-23,r*.98,10,1.01],
      [x-1,y-17,-27,r*.91,9,.89],[x-1,y-20,-27,r*.94,9,.74],
      [x-2,y-23,-26,r*.96,9,.91],[x-3,y-30,-23,r*.91,9,.78],
      [x-4,y-34,-16,8,8,.66],[x-4,y-35,-12,.01,.01,.62]],along,16,7+f*.9);
  }
  surface([[-18,-35,-6,9,10,.85],[-29,-24,-12,17,17,.94],[-37,-14,-19,17,16,1],
    [-40,-6,-26,15,14,1],[-36,0,-34,14,13,1.05],[-26,4,-40,13,12,.98],
    [-19,6,-41,12,11,.85],[-16,7,-42,12,11,.96],[-8,10,-43,11,10,1.02],
    [-1,11,-42,10,9,1],[3,12,-41,7,7,.98],[5,12,-40,.01,.01,.91]],new THREE.Vector3(0,1,0),20,6,true);
  const surfaceMesh=new THREE.BufferGeometry();
  surfaceMesh.setIndex(indices);
  surfaceMesh.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  surfaceMesh.setAttribute("color",new THREE.Float32BufferAttribute(colour,3));
  surfaceMesh.morphAttributes.position=[new THREE.Float32BufferAttribute(relaxed,3)];
  surfaceMesh.computeVertexNormals();
  return surfaceMesh;
}

// Only the equipment skin has rigid hand weights. A private palette
// releases those two joints without detaching the wrist or the stick
// from the IK rig. No geometry copies and no shader variants per team.
export function releaseGloves(mesh:THREE.SkinnedMesh,lining:THREE.Object3D|undefined,skin:THREE.Color){
  const original=mesh.skeleton;
  const joints=original.bones;
  const hands=["L","R"].map(side=>joints.findIndex(b=>b.name.replace(".","")==="Hand"+side));
  if(hands.some(i=>i<0 || !joints[i].parent))return;
  const palette=original.clone();
  palette.boneInverses=original.boneInverses.slice();
  const mat=new THREE.MeshStandardMaterial({color:skin,roughness:.65,vertexColors:true});
  const oldLining=lining?.visible;
  if(lining)lining.visible=false;
  const drops=hands.map((i,idx)=>{
    const hand=joints[i],fore=hand.parent!,side=idx?-1:1;
    const cuff=fore.children.find(o=>o.name.startsWith("Floating glove cuff"));
    const showing=cuff?.visible;
    if(cuff)cuff.visible=false;
    const palm=new THREE.Mesh(fist(side),mat);
    palm.name="Clenched hand";
    palm.position.copy(hand.position);
    palm.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),hand.position.clone().normalize());
    palm.rotateY(side*.72);
    const guard=palm.quaternion.clone();
    const rollAxis=new THREE.Vector3(0,1,0),turn=new THREE.Quaternion();
    fore.add(palm);
    const loose=new THREE.Bone();
    palette.bones[i]=loose;
    // fitGauntlets blends the flared cuff into the forearm. This particular
    // equipment mesh has no sleeves, so give both influences the same
    // rigid hand transform. The actual sweater uses its original skeleton.
    const roll=joints.indexOf(fore as THREE.Bone);
    if(roll>=0){
      palette.bones[roll]=loose;
      palette.boneInverses[roll]=palette.boneInverses[i];
    }
    hand.updateWorldMatrix(true,false);
    const origin=new THREE.Vector3(),orient=new THREE.Quaternion(),scale=new THREE.Vector3();
    hand.matrixWorld.decompose(origin,orient,scale);
    const axis=new THREE.Vector3(.63,side*.44,.65).normalize();
    const path=new THREE.Vector3(),q=new THREE.Quaternion();
    const {position,skinIndex}=mesh.geometry.attributes;
    const pts:THREE.Vector3[]=[];
    const transform=new THREE.Matrix4().multiplyMatrices(palette.boneInverses[i],mesh.bindMatrix);
    for(let n=0;n<position.count;n++)if(skinIndex.getX(n)===i)
      pts.push(new THREE.Vector3().fromBufferAttribute(position,n).applyMatrix4(transform));
    // Find a broad resting side around the tumble axis from the actual
    // leather shell. Minimise the height of its centre above the sheet.
    const centre=new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    const centreWorld=new THREE.Vector3();
    function support(){
      const e=loose.matrixWorld.elements;
      let h=0;
      for(const p of pts)h=Math.max(h,-(p.x*e[1]+p.y*e[5]+p.z*e[9]));
      return h+.005;
    }
    let restAngle=0,lowest=Infinity;
    for(let n=0;n<18;n++){
      const angle=side*(1.9+n*.26);
      q.setFromAxisAngle(axis,angle).multiply(orient);
      loose.matrixWorld.compose(path,q,scale);
      const h=support()+centreWorld.copy(centre).applyMatrix4(loose.matrixWorld).y;
      if(h<lowest){lowest=h;restAngle=angle}
    }
    let settled=false;
    return {
      centreWorld,
      move(s:Scrap,beat:ReturnType<typeof fightBeat>){
        const {lock,extend,hook,load,cover,recoil,fatigue}=beat;
        const lead=side===(mesh.matrixWorld.determinant()<0?-1:1);
        const close=lead?lock:Math.min(1,load*.84+extend+cover*.74);
        palm.morphTargetInfluences![0]=(1-close)*(.68+.25*fatigue);
        const wristRoll=lead ? .19*lock-.11*recoil : .44*extend+.21*hook-.21*load-.26*cover;
        palm.quaternion.copy(guard).multiply(turn.setFromAxisAngle(rollAxis,side*wristRoll));
        const dt=Math.max(0,s.t-.46);
        if(dt>=1.36 && settled)return;
        settled=dt>=1.36;
        const sign=s.index?1:-1;
        const angle=s.angle+side*.78;
        const distance=sign*(1.7+.3*idx);
        const slide=1-(1-Math.min(1,dt/1.36))**2.5;
        path.set(s.dropX+distance*Math.cos(angle),0,s.dropZ+distance*Math.sin(angle));
        path.x=THREE.MathUtils.lerp(origin.x,path.x,slide);
        path.z=THREE.MathUtils.lerp(origin.z,path.z,slide);
        q.setFromAxisAngle(axis,restAngle*ramp(dt/.7)).multiply(orient);
        loose.matrixWorld.compose(path,q,scale);
        const e=loose.matrixWorld.elements;
        const floor=support();
        const speed=.77-.45*idx;
        const impact=(speed+Math.sqrt(speed*speed+19.62*Math.max(0,origin.y-floor)))/9.81;
        const bounce=Math.max(0,dt-impact);
        e[13]=Math.max(origin.y+speed*dt-4.905*dt*dt,floor+Math.max(0,.72*bounce-4.905*bounce*bounce));
        centreWorld.copy(centre).applyMatrix4(loose.matrixWorld);
      },
      reset(){
        if(cuff)cuff.visible=!!showing;
        palm.removeFromParent();
        palm.geometry.dispose();
      }
    };
  });
  mesh.skeleton=palette;
  return {
    move(s:Scrap){const beat=fightBeat(s.t,s.index,s.style);for(const drop of drops)drop.move(s,beat)},
    include(){mesh.frustumCulled=false},
    centres:drops.map(g=>g.centreWorld),
    restore(){
      mesh.skeleton=original;
      if(lining)lining.visible=!!oldLining;
      drops.forEach(drop=>drop.reset());
      palette.dispose();
      mat.dispose();
    }
  };
}
