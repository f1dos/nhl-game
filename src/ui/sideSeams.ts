import {MathUtils,Vector4} from "three";

/** Left and right underarm seams. Each carries an upper fold and a
 * lower return. The yoke lifts the top of a seam first, the cloth
 * over the floating ribs follows and settles against the waist.
 * Offsets are measured in metres and applied before pad collision. */
export class SideSeams {
  readonly offset={value:new Vector4()};
  private readonly speed=new Vector4();
  private readonly force=new Vector4();
  private fresh=true;
  reset(){
    this.offset.value.setScalar(0);this.speed.setScalar(0);this.fresh=true;
  }
  advance(dt:number,pull:Vector4,lift:Vector4,wind:Vector4,twist:number,goalie:boolean,drop:number,hit:number){
    if(!(dt>0))return;
    const x=this.offset.value,v=this.speed,f=this.force;
    const load=goalie ? MathUtils.clamp(drop,0,1) : 0;
    const limit=goalie?.031:.044;
    for(let i=0;i<2;i++){
      const side=i?-1:1;
      const arm=lift.getComponent(i),compression=lift.getComponent(i+2);
      const stretch=pull.getComponent(i);
      const upper=.028*arm+.018*(stretch-.43)+.013*side*twist-.021*compression;
      const lower=.015*load+.011*(pull.getComponent(i+2)-.5)
        +.013*side*wind.x-.008*wind.y+.018*compression+.007*hit;
      f.setComponent(i,MathUtils.clamp(upper,-limit,limit));
      f.setComponent(i+2,MathUtils.clamp(lower,-limit,limit));
    }
    if(this.fresh||dt>.16){this.fresh=false;x.copy(f);v.setScalar(0);return}
    const steps=Math.ceil(dt*120),h=dt/steps;
    for(let j=0;j<steps;j++){
      // All links see the same positions, independent of which sleeve
      // is processed first. Cross-chest coupling is intentionally weak.
      for(let i=0;i<4;i++){
        const d=x.getComponent(i);
        const drive=(f.getComponent(i)-d)*(i<2?485:232);
        const tension=165*(x.getComponent(i^2)-d)+39*(x.getComponent(i^1)-d);
        const damping=(i<2?24:16)+(goalie?4:0);
        const u=v.getComponent(i);
        v.setComponent(i,u+h*(drive+tension-damping*u));
      }
      x.addScaledVector(v,h).clampScalar(-limit,limit);
    }
  }
}
