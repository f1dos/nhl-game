import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import type {RigInput} from "./hockeyRig";
import {ramp} from "../engine/afterWhistle";

type Scrap=NonNullable<RigInput["scrap"]>;

// The palm axis is local +Y. Build one surface per hand including the
// exposed wrist, curled fingers, thumb and raised knuckles.
function fist(side:number){
  const parts:THREE.BufferGeometry[]=[];
  function add(g:THREE.BufferGeometry,shade:number){
    const c=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for(let i=0;i<c.count;i++)c.setXYZ(i,shade,shade*.985,shade*.974);
    parts.push(g.setAttribute("color",c));
  }
  function roll(x:number,y:number,z:number,w:number,h:number,d:number,angle=0,shade=1){
    add(new THREE.SphereGeometry(1,14,10).scale(w,h,d).rotateZ(angle).translate(x,y,z),shade);
  }
  add(new THREE.CylinderGeometry(.034,.049,.153,18).scale(1,1,.87).translate(0,-.099,0),.94);
  roll(0,-.023,0,.043,.053,.034);
  roll(0,.002,.006,.048,.045,.033);
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.021, y=.034-.0025*i*i;
    roll(x,y,.017,.0139,.016,.018,0,1.04);
    roll(x,y-.009,-.005,.013,.017,.026,0,1-.026*i);
    roll(x,y-.027,-.023,.012,.02,.012,-.09,.86);
  }
  roll(-.032*side,-.012,-.019,.017,.03,.017,-.26*side,.94);
  roll(-.016*side,.001,-.034,.014,.025,.013,-1.16*side,1.02);
  const surface=mergeGeometries(parts)!;
  parts.forEach(g=>g.dispose());
  return surface;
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
      move(s:Scrap){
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
    move(s:Scrap){for(const drop of drops)drop.move(s)},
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
