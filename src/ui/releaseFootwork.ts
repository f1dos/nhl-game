import type {StrikePose} from "./strikeMotion";

const smooth=(t:number,a:number,b:number)=>{
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
};

// A pair of hands gives with the puck much earlier than the slower
// compression of the support knee. The same envelope drives stick IK.
export function receiveGive(timeLeft:number){
  const age=.36-timeLeft;
  return smooth(age,0,.081)*(1-smooth(age,.081,.32));
}

/** The local frame mirrors with shooting handedness. A reverse-side
 * release shifts to the opposite edge without switching feet mid-stride.
 * Positive load and finish denote the standard forehand support side.
 * Output is reused for every subframe, including replays. */
export class ReleaseFootwork {
  set=0;
  load=0;
  finish=0;
  sink=0;
  reset(){this.set=this.load=this.finish=this.sink=0}
  advance(dt:number,offer:number,catchLeft:number,force:number,catchSide:number,
    pass:{age:number,wind:number}|undefined,passSide:number,
    shot:Pick<StrikePose,"age"|"slap"|"tip"|"reverse"|"wind">|undefined){
    if(dt<=0)return;
    const age=.36-catchLeft;
    const cushion=smooth(age,0,.115)*(1-smooth(age,.115,.35))*force;
    const ready=.49*offer;
    let base=Math.max(ready,.66*cushion);
    let load=-.58*cushion*catchSide,finish=0;
    let sink=.028*ready+.046*cushion;
    if(shot||pass){
      const t=shot?.age??pass!.age;
      const tip=!!shot?.tip, slap=!!shot?.slap;
      const side=shot?(shot.reverse?-1:1):passSide;
      const power=tip?.1:slap?1:shot?.81:.49;
      const end=slap?.44:tip?.24:shot?.34:.20;
      const settle=smooth(t,slap?-.31:shot?-.205:-.24,-.05)*(1-smooth(t,.048,end));
      const commit=smooth(t,-.102,slap?.11:.08)*(1-smooth(t,end*.42,end));
      const take=(shot?.wind??pass!.wind)*power;
      base=Math.max(base,(tip?.74:shot?1:.64)*settle);
      load=take*side+load*(1-Math.max(settle,commit));
      finish=power*commit*side;
      sink=Math.max(sink*(1-commit),.044*settle+.053*take)*(tip?.76:1);
    }
    const a=1-Math.exp(-dt*30);
    this.set+=(base-this.set)*(base>this.set?a:1-Math.exp(-dt*16));
    this.load+=(load-this.load)*a;
    this.finish+=(finish-this.finish)*a;
    this.sink+=(sink-this.sink)*a;
  }
}
