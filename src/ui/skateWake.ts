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
  along=0;
  intensity=0;
  edge=1;
  update(frame:number,dt:number,x:number,z:number,yaw:number,stopping:boolean,contact:number) {
    const dx=x-this.x, dz=z-this.z;
    const planted=this.frame===frame-1 && dt>0 && Math.hypot(dx,dz)<dt*17+.02;
    this.x=x;this.z=z;this.frame=frame;
    if(!planted){
      this.intensity=this.speed=this.fraction=this.along=0;
      return 0;
    }
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const slide=(dx*cos-dz*sin)/dt;
    this.along=MathUtils.damp(this.along,(dx*sin+dz*cos)/dt,38,dt);
    this.speed=MathUtils.damp(this.speed,slide,38,dt);
    const lateral=Math.abs(this.speed);
    this.edge=this.speed<0?-1:1;
    // The loaded edge bites before a full two-foot stop. Pressure
    // alone cannot throw ice without lateral slip.
    const bite=stopping?1:MathUtils.clamp(contact,0,1);
    const load=.36+.64*bite;
    this.intensity=load*MathUtils.smoothstep(lateral,1.55-1.17*bite,6.8-2.8*bite);
    if(this.intensity<.04)return 0;
    this.fraction+=dt*235*this.intensity;
    const flakes=Math.floor(this.fraction);
    this.fraction-=flakes;
    return flakes;
  }
}
