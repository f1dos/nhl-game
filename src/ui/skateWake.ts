import {MathUtils} from "three";

/** A skate cuts parallel grooves when gliding. Only the component of its
 * velocity across the runner pushes loose ice up. Angles can be reversed
 * (backwards skating) without flipping the direction of the plume. */
export class SkateWake {
  private x=0;
  private z=0;
  private frame=-1;
  private speed=0;
  private fraction=0;
  intensity=0;
  edge=1;
  update(frame:number,dt:number,x:number,z:number,yaw:number,stopping:boolean,contact:number) {
    const dx=x-this.x, dz=z-this.z;
    const planted=this.frame===frame-1 && dt>0 && Math.hypot(dx,dz)<dt*17+.02;
    this.x=x;this.z=z;this.frame=frame;
    if(!planted){
      this.intensity=this.speed=this.fraction=0;
      return 0;
    }
    const slide=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/dt;
    this.speed=MathUtils.damp(this.speed,slide,38,dt);
    const lateral=Math.abs(this.speed);
    this.edge=this.speed<0?-1:1;
    const load=stopping?1:.36+.5*contact;
    this.intensity=load*MathUtils.smoothstep(lateral,stopping?.38:1.55,stopping?5.4:6.8);
    if(this.intensity<.04)return 0;
    this.fraction+=dt*235*this.intensity;
    const flakes=Math.floor(this.fraction);
    this.fraction-=flakes;
    return flakes;
  }
}
