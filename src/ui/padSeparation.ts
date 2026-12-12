import * as THREE from 'three';
import type {RigLike} from './skinnedRig';
import {insideRink} from '../engine/rink';

type Actor={rig:RigLike;goalie:boolean;x:number;z:number;massKg?:number};
const pads=[
  ["Head",.15],["Chest",.231],["Pelvis",.193],
  ["UpperArm.L",.146],["UpperArm.R",.146],
  ["Forearm.L",.101],["Forearm.R",.101],
  ["Hand.L",.089],["Hand.R",.089],
  ["Shin.L",.094],["Shin.R",.094],
  ["Thigh.L",.118],["Thigh.R",.118],
] as const;
// Fill the gaps between the joint centres with a second layer of samples.
// In particular, prevent an elbow passing through the middle of a sleeve.
const spans=[[1,2,.217],[3,5,.12],[4,6,.12],[5,7,.09],[6,8,.09],
  [9,11,.122],[10,12,.122],[1,3,.163],[1,4,.163]] as const;
const radii=[...pads.map(p=>p[1]),...spans.map(s=>s[2])];
const arm=(i:number)=>i>=5 && i<=8 || i>=14 && i<=17;
const radius=(i:number,goalie:boolean)=>radii[i]+(goalie?(i===0?.016:arm(i)?.029:.022):0);

// Broad phase uses the skate centres. Close pairs need actual posed
// shoulders, helmet and gloves; the torso can be well ahead of the feet.
export class PadSeparation {
  private cache=new Map<RigLike,{pose:THREE.Vector3[];frame:number}>();
  private frame=0;
  private points(rig:RigLike){
    if(!rig.contactJoint)return;
    let data=this.cache.get(rig);
    if(!data){
      data={pose:radii.map(()=>new THREE.Vector3()),frame:-1};
      this.cache.set(rig,data);
    }
    if(data.frame!==this.frame){
      for(let i=0;i<pads.length;i++){
        const point=data.pose[i];
        if(!rig.contactJoint(pads[i][0],point))return;
        point.sub(rig.root.position);
      }
      for(let j=0;j<spans.length;j++){
        const [u,v]=spans[j];
        data.pose[pads.length+j].lerpVectors(data.pose[u],data.pose[v],.5);
      }
      data.frame=this.frame;
    }
    return data.pose;
  }
  resolve(bodies:Actor[]){
    this.frame++;
    for(let pass=0;pass<2;pass++)for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
      const a=bodies[i],b=bodies[j];
      const dx=b.x-a.x,dz=b.z-a.z;
      const d2=dx*dx+dz*dz;
      if(d2>1.58**2)continue;
      const p=this.points(a.rig),q=this.points(b.rig);
      if(!p||!q)continue;
      const dist=Math.sqrt(d2),nx=dist<.001?1:dx/dist,nz=dist<.001?0:dz/dist;
      let move=0;
      for(let u=0;u<p.length;u++)for(let v=0;v<q.length;v++){
        const bothArms=arm(u)&&arm(v);
        const x=dx+q[v].x-p[u].x,z=dz+q[v].z-p[u].z;
        const y=q[v].y-p[u].y,across=x*nz-z*nx;
        const hands=u>=7&&u<=8&&v>=7&&v<=8;
        const r=(radius(u,a.goalie)+radius(v,b.goalie))*(hands?.74:bothArms?.87:1);
        const h=r*r-y*y-across*across;
        if(h<=0)continue;
        const along=x*nx+z*nz;
        if(along*along>=h)continue;
        // During a tie-up a wrist can reach past the plane of the
        // opponent's ribs. Pull it clear before testing the next pair.
        // Padded elbows can move the shoulder line. Glove-on-glove
        // contacts still give so the hands can meet on a tied-up stick.
        const limit=bothArms?(hands?.022:.032):u===0||v===0?.19:arm(u)||arm(v)?.112:.15;
        move=Math.max(move,Math.min(limit,Math.sqrt(h)-along));
      }
      if(move<.001)continue;
      const ma=(a.massKg??90)*(a.goalie?4.5:1),mb=(b.massKg??90)*(b.goalie?4.5:1);
      const share=mb/(ma+mb);
      const outside=insideRink(a.x-nx*move*share,a.z-nz*move*share,.68);
      const remaining=move-(a.x-outside.x)*nx-(a.z-outside.z)*nz;
      const inside=insideRink(b.x+nx*remaining,b.z+nz*remaining,.68);
      const slack=remaining-(inside.x-b.x)*nx-(inside.z-b.z)*nz;
      Object.assign(a,insideRink(outside.x-slack*nx,outside.z-slack*nz,.68));
      Object.assign(b,inside);
    }
  }
}
