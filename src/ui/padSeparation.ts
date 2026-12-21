import * as THREE from 'three';
import type {RigLike} from './skinnedRig';
import {insideRink} from '../engine/rink';
import {segmentGap} from './limbClearance';

type Actor={rig:RigLike;goalie:boolean;x:number;z:number;massKg?:number};
const joints=['Head','Chest','Pelvis','UpperArm.L','Forearm.L','Hand.L',
  'UpperArm.R','Forearm.R','Hand.R','Thigh.L','Shin.L','Foot.L','Thigh.R','Shin.R','Foot.R'];
// Pose-space padded volumes, in metres. The shoulder cap is wider than
// the sleeve and the glove can give more than the hard elbow cup.
const helmet=0,core=1,arm=2,hand=3,leg=4;
const spans=[
  [0,0,.151,helmet],[1,1,.231,core],[2,2,.196,core],[1,2,.215,core],
  [1,3,.166,core],[1,6,.166,core],[3,3,.148,core],[6,6,.148,core],
  [3,4,.119,arm],[6,7,.119,arm],[4,5,.093,arm],[7,8,.093,arm],
  [4,4,.102,arm],[7,7,.102,arm],[5,5,.093,hand],[8,8,.093,hand],
  [9,10,.12,leg],[12,13,.12,leg],[10,11,.088,leg],[13,14,.088,leg]
] as const;
const limb=(kind:number)=>kind===arm||kind===hand;
const box=()=>({mid:new THREE.Vector3(),extent:new THREE.Vector3(),r:0});
type Pose={p:THREE.Vector3[];volumes:ReturnType<typeof box>[];frame:number};

export class PadSeparation {
  private cache=new WeakMap<RigLike,Pose>();
  private gap=new THREE.Vector3();
  private frame=0;
  private points(rig:RigLike,goalie:boolean){
    if(!rig.contactJoint)return;
    let data=this.cache.get(rig);
    if(!data){
      data={p:joints.map(()=>new THREE.Vector3()),volumes:spans.map(box),frame:-1};
      this.cache.set(rig,data);
    }
    if(data.frame===this.frame)return data;
    const {p,volumes}=data;
    for(let i=0;i<joints.length;i++){
      if(!rig.contactJoint(joints[i],p[i])){
        if(i!==11&&i!==14)return;
        p[i].copy(p[i-1]);
      }else p[i].sub(rig.root.position);
    }
    for(let i=0;i<spans.length;i++){
      const [a,b,r,kind]=spans[i],v=volumes[i];
      v.r=r+(goalie?(kind===helmet?.016:limb(kind)?.029:.022):0);
      v.mid.lerpVectors(p[a],p[b],.5);
      v.extent.subVectors(p[a],v.mid);
      v.extent.set(Math.abs(v.extent.x)+v.r,Math.abs(v.extent.y)+v.r,Math.abs(v.extent.z)+v.r);
    }
    data.frame=this.frame;
    return data;
  }
  resolve(bodies:Actor[],pinned?:Actor){
    this.frame++;
    // Revisit chains of contacts in a scrum. The rigid root is the last
    // resort after the shoulder and elbow IK, never stretch a bone.
    // A crossed pair of sticks can require > .30 m of clearance in
    // total. Reserve extra iterations for those cases and crowded walls.
    for(let pass=0;pass<7;pass++){
      let moved=false;
      for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
        const a=bodies[i],b=bodies[j];
        const dx=b.x-a.x,dz=b.z-a.z;
        const d2=dx*dx+dz*dz;
        if(d2>1.92**2)continue;
        const p=this.points(a.rig,a.goalie),q=this.points(b.rig,b.goalie);
        if(!p||!q)continue;
        const dist=Math.sqrt(d2),nx=dist<.001?1:dx/dist,nz=dist<.001?0:dz/dist;
        let move=0,load=0;
        for(let u=0;u<spans.length;u++)for(let v=0;v<spans.length;v++){
          const one=p.volumes[u],two=q.volumes[v];
          if(Math.abs(one.mid.y-two.mid.y)>one.extent.y+two.extent.y||
            Math.abs(one.mid.x-two.mid.x-dx)>one.extent.x+two.extent.x||
            Math.abs(one.mid.z-two.mid.z-dz)>one.extent.z+two.extent.z)continue;
          const [i0,i1,,k]=spans[u],[j0,j1,,l]=spans[v];
          const soft=limb(k)&&limb(l),gloves=k===hand&&l===hand;
          // Knitted cuffs can yield a few millimetres. Paired elbow
          // cups should meet before the two upper arms visibly intersect.
          const r=one.r+two.r-(gloves?.006:soft?.002:0);
          const dd=segmentGap(p.p[i0],p.p[i1],q.p[j0],q.p[j1],this.gap,dx,dz);
          if(dd>=r*r)continue;
          if(!pass && k!==helmet && l!==helmet){
            const firmness=k===core && l===core?1:k===leg || l===leg?.52:gloves?.14:.41;
            load=Math.max(load,firmness*Math.min(1,(r-Math.sqrt(dd))/.097));
          }
          const along=this.gap.x*nx+this.gap.z*nz;
          // Even if arms have crossed, move them to their own side.
          // Bound corrections for glancing / deeply entangled contacts.
          const limit=k===helmet||l===helmet?.185:soft?.074:.137;
          move=Math.max(move,Math.min(limit,Math.sqrt(r*r-dd+along*along)-along));
        }
        if(move<.0007)continue;
        moved=true;
        const ma=(a.massKg??90)*(a.goalie?4.5:1),mb=(b.massKg??90)*(b.goalie?4.5:1);
        const share=mb/(ma+mb),rimA=a===pinned?.47:.68,rimB=b===pinned?.47:.68;
        if(load>.001){
          a.rig.padLoad?.(nx,nz,load*(a===pinned?1.12:2*share));
          b.rig.padLoad?.(-nx,-nz,load*(b===pinned?1.12:2*(1-share)));
        }
        const outside=insideRink(a.x-nx*move*share,a.z-nz*move*share,rimA);
        const remaining=move-(a.x-outside.x)*nx-(a.z-outside.z)*nz;
        const inside=insideRink(b.x+nx*remaining,b.z+nz*remaining,rimB);
        const slack=remaining-(inside.x-b.x)*nx-(inside.z-b.z)*nz;
        Object.assign(a,insideRink(outside.x-slack*nx,outside.z-slack*nz,rimA));
        Object.assign(b,inside);
      }
      if(!moved)break;
    }
  }
}