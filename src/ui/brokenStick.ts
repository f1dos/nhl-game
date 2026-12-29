import * as THREE from "three";
import {insideRink} from "../engine/rink";
import type {BrokenShaft} from "../engine/stickWear";
import type {RigLike} from "./skinnedRig";

const up=new THREE.Vector3(0,1,0);
const ramp=THREE.MathUtils.smoothstep;
const clamp=THREE.MathUtils.clamp;
const delay=.23;

/** A segment is local +X, centred at its midpoint. Integrate in match time,
 * including pauses. Bounce only after a lower endpoint reaches the ice. */
class Fragment {
  readonly root=new THREE.Group();
  readonly axis=new THREE.Vector3();
  readonly start=new THREE.Vector3();
  private length=0;
  private pitch=0;
  private yaw=0;
  private readonly beam=new THREE.Group();
  constructor(private blade:boolean,carbon:THREE.Material,tape:THREE.Material,core:THREE.Material){
    const box=(parent:THREE.Object3D,size:number[],x:number,y:number,z:number,mat:THREE.Material)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),mat);
      mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;
      parent.add(mesh);return mesh;
    };
    this.root.add(this.beam);
    box(this.beam,[1,.027,.021],0,0,0,carbon);
    const cut=blade?-1:1;
    // The paint gives way to short, staggered strips of exposed laminate.
    for(let i=0;i<3;i++){
      const length=[.076,.042,.058][i];
      const strip=box(this.beam,[length,.009,.009],cut*(.49+length*.27),(i-1)*.008,0,core);
      strip.rotation.z=(i-1)*.08;
    }
    if(blade){
      box(this.beam,[.21,.029,.023],.235,0,0,core);
      const heel=new THREE.Group();this.root.add(heel);
      const paddle=box(heel,[.265,.059,.013],.125,0,0,tape);
      paddle.rotation.y=.048;
      box(heel,[.085,.054,.013],.268,.004,-.013,tape).rotation.y=.19;
      this.paddle=heel;
    }else{
      box(this.beam,[.165,.033,.031],-.42,0,0,tape);
      box(this.beam,[.031,.041,.039],-.499,0,0,tape);
    }
  }
  private paddle?:THREE.Group;
  private orient(){
    this.root.quaternion.setFromEuler(this.turn.set(0,-this.yaw,this.pitch,"YXZ"));
  }
  private turn=new THREE.Euler();
  mount(a:THREE.Vector3,b:THREE.Vector3,toe?:THREE.Vector3){
    this.start.lerpVectors(a,b,.5);
    this.axis.subVectors(b,a);
    this.length=this.beam.scale.x=this.axis.length();
    this.axis.normalize();
    this.pitch=Math.asin(clamp(this.axis.y,-1,1));
    this.yaw=Math.atan2(this.axis.z,this.axis.x);
    this.orient();
    this.root.position.copy(this.start);
    if(this.paddle&&toe){
      this.paddle.position.x=this.length*.5;
      const tangent=toe.clone().sub(b).setY(0).normalize().applyQuaternion(this.root.quaternion.clone().invert());
      this.paddle.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),tangent);
      this.flare=this.paddle.quaternion.clone();
      const yaw=Math.atan2(tangent.z,tangent.x);
      this.rest.setFromAxisAngle(up,-(Math.sign(yaw)||1)*1.22);
    }
  }
  private rest=new THREE.Quaternion();
  private flare=new THREE.Quaternion();
  sample(t:number,event:BrokenShaft){
    const impulse=this.blade?1.27:.28;
    const sign=this.blade?1:-1;
    const tumble=ramp(t,0,.49);
    const drag=(1-Math.exp(-1.66*t))/1.66;
    const slide=drag*(this.blade?1:.52);
    const start=this.start;
    const x=start.x+slide*(event.vx+sign*.44);
    const z=start.z+slide*(event.vz+sign*.15*event.spin);
    const point=insideRink(x,z,.5*this.length+(this.blade?.33:.035));
    const pitch=this.pitch;
    this.pitch=pitch*(1-tumble);
    const yaw=this.yaw;
    this.yaw=yaw+drag*sign*event.spin;
    this.orient();
    const floor=(this.blade?.035:.022)+Math.abs(Math.sin(this.pitch))*.5*this.length;
    const fall=start.y+impulse*t-4.905*t*t;
    const impact=(impulse+Math.sqrt(impulse*impulse+19.62*Math.max(0,start.y-floor)))/9.81;
    const rebound=clamp(t-impact,0,.15);
    this.root.position.set(point.x,Math.max(floor+.73575*rebound-4.905*rebound*rebound,fall),point.z);
    if(this.paddle)this.paddle.quaternion.slerpQuaternions(this.flare,this.rest,tumble);
    this.pitch=pitch;this.yaw=yaw;
  }
}

/** Keep the short end in the glove through the follow-through, then let
 * the handle fall independently. No meshes are allocated before a break. */
export class BrokenStick {
  readonly root=new THREE.Group();
  private shaft?:Fragment;
  private blade?:Fragment;
  private tick=-1;
  private hand=new THREE.Vector3();
  private heel=new THREE.Vector3();
  private toe=new THREE.Vector3();
  private cut=new THREE.Vector3();
  private last=-1;
  constructor(){
    this.root.name="Broken stick";this.reset();
  }
  reset(){this.tick=-1;this.root.visible=false;this.last=-1}
  update(event:BrokenShaft|undefined,t:number,rig?:RigLike){
    if(!event || t<0){this.reset();return}
    if(!this.shaft || !this.blade){
      const tape=new THREE.MeshStandardMaterial({color:0xe4e1d7,roughness:.88});
      const carbon=new THREE.MeshStandardMaterial({color:0x151b26,roughness:.39,metalness:.18});
      const core=new THREE.MeshStandardMaterial({color:0x78838b,roughness:.73});
      this.shaft=new Fragment(false,carbon,tape,core);
      this.blade=new Fragment(true,carbon,tape,core);
      this.root.add(this.shaft.root,this.blade.root);
    }
    const start=event.tick!==this.tick || t<this.last;
    if(start||this.last<delay){
      // A replay can open midway through the flight, or with the owner
      // already on the bench. Anchor those pieces at the recorded break.
      if(t>.4 || !rig?.contactJoint?.("Hand.R",this.hand) || !rig.bladeEnds?.(this.heel,this.toe)){
        this.heel.set(event.x,.034,event.z);
        this.toe.copy(this.heel);this.toe.z+=.28;
        this.hand.set(event.x-.72,1.14,event.z-.35);
      }
      this.cut.lerpVectors(this.hand,this.heel,event.split);
      if(start){
        this.blade.mount(this.cut,this.heel,this.toe);
        this.tick=event.tick;
      }
      this.shaft.mount(this.hand,this.cut);
    }
    this.root.visible=true;this.last=t;
    this.blade.sample(t,event);
    if(t>=delay)this.shaft.sample(t-delay,event);
  }
}
