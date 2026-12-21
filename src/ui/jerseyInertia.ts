import {MathUtils,Vector4} from "three";

// Local shortening between two pinned cuffs and the elbow pads. The
// goalkeeper's apron rides up on the leg pads with a different settling
// time. Inputs are limb poses, not a clock-driven flutter animation.
export class JerseyInertia {
  // x/y: left and right sleeve gathering, z: vertical apron displacement
  // in metres, w: extra space inside the goaltender's chest protector.
  readonly shape={value:new Vector4(0,0,0,0)};
  readonly rates={value:new Vector4(0,0,0,0)};
  private previous=0;
  private first=true;
  reset(){
    this.shape.value.setScalar(0);this.rates.value.setScalar(0);
    this.previous=0;this.first=true;
  }
  advance(dt:number,flex:Vector4,pads:Vector4,keeper:boolean,drop:number,clash:number){
    if(!(dt>0))return;
    const q=this.shape.value,v=this.rates.value;
    const fall=keeper?MathUtils.clamp(drop,0,1):0;
    const cut=this.first || dt>.15;
    const plunge=cut?0:MathUtils.clamp((fall-this.previous)/dt,-7,7);
    this.previous=fall;
    this.first=false;
    for(let i=0;i<3;i++){
      const bend=flex.getComponent(i);
      const load=i===0?pads.z:pads.w;
      const target=i===2?.036*fall+.004*plunge:
        MathUtils.clamp(.75*bend+.38*load+(i===0?.34:.17)*clash+.028*plunge,0,1);
      const stiffness=i===2?287:keeper?282:398;
      const damping=i===2?16:keeper?21:23;
      let speed=cut?0:v.getComponent(i);
      let value=cut?target:q.getComponent(i);
      for(let t=Math.min(dt,.1);t>0;t-=1/120){
        const h=Math.min(t,1/120);
        speed+=((target-value)*stiffness-speed*damping)*h;
        value+=h*speed;
      }
      q.setComponent(i,i===2?MathUtils.clamp(value,-.011,.061):MathUtils.clamp(value,0,1.08));
      v.setComponent(i,speed);
    }
    q.w=keeper?1:0;
  }
}