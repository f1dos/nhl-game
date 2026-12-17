import * as THREE from 'three';

type Rotation=THREE.Quaternion;
type Track={velocity:THREE.Vector3};
const {clamp}=THREE.MathUtils;
const tau=Math.PI*2;

// Inertial transition on the shortest arc. Each joint keeps its incoming
// angular velocity when a stroke, catch, hit or clip supersedes the last.
// Never blend the shaft, the skate contacts or solved grip independently.
export class PoseHandoff {
  private tracks=new Map<THREE.Object3D,Track>();
  private age=1;
  private state="";
  private delta=new THREE.Quaternion();
  private v=new THREE.Vector3();
  private old=new THREE.Quaternion();
  private desired=new THREE.Vector3();
  private arc(from:Rotation,to:Rotation,out:THREE.Vector3){
    const q=this.delta.copy(from).invert().multiply(to);
    const s=q.w<0?-1:1;
    out.set(s*q.x,s*q.y,s*q.z);
    const sin=out.length();
    return out.multiplyScalar(sin<1e-7?2:2*Math.atan2(sin,Math.abs(q.w))/sin);
  }
  begin(key:string,dt:number){
    if(dt>.14)this.reset();
    if(dt<=0)return;
    if(this.state!==key)this.age=this.state?0:1;
    this.state=key;
    this.age+=dt;
  }
  reset(){this.tracks.clear();this.state="";this.age=1}
  filter(joint:THREE.Object3D,shown:Rotation,weight:number,dt:number,rapid:boolean){
    if(dt<=0)return;
    const goal=joint.quaternion;
    let track=this.tracks.get(joint);
    if(!track){
      track={velocity:new THREE.Vector3()};
      this.tracks.set(joint,track);
    }
    const {velocity}=track;
    const head=/Head|Neck/.test(joint.name);
    const core=/Spine|Pelvis|Chest/.test(joint.name);
    const duration=rapid?.068:head?.156:core?.133:.106;
    const incoming=1-THREE.MathUtils.smoothstep(this.age,0,duration);
    this.old.copy(shown);
    const step=this.arc(shown,goal,this.desired).multiplyScalar(weight);
    const limit=rapid?tau*2.7:head?7.3:core?8.35:14;
    if(incoming>0){
      // Avoid coasting into an opposing motion at a sudden reversal.
      const follow=velocity.dot(step)<0?.42:.88;
      step.lerp(this.v.copy(velocity).multiplyScalar(dt),incoming*follow);
    }
    const angle=Math.min(step.length(),limit*dt);
    if(angle>1e-7)shown.multiply(this.delta.setFromAxisAngle(step.normalize(),angle)).normalize();
    velocity.lerp(this.arc(this.old,shown,this.v).multiplyScalar(1/dt),1-Math.exp(-45*dt));
  }
}