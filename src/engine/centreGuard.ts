import type { SkaterBody } from "./spatialMatch";

type Skater = Pick<SkaterBody,"id"|"x"|"z"|"vx"|"vz">;
const limit=(z:number,width:number)=>Math.max(-width,Math.min(width,z));

// Local x increases towards our own net. Protect the middle on a change
// of possession without pulling the puck-side checker off a playable puck.
export class CentreGuard {
  private until=-1;
  private cover?:string;
  private high?:string;

  reset(now=-10){
    this.until=now+4.4;
    this.cover=this.high=undefined;
  }

  active(now:number,progress:number,pace:number,carried:number){
    return progress>=-14 && progress<17.5 &&
      (now<this.until && pace>-.8 || carried>3.5 && pace>2.7 && progress-carried<4);
  }

  assign<T extends Skater>(players:T[],isD:(b:T)=>boolean,p:T,dir:number,step:boolean){
    const speed=Math.max(0,dir*p.vx);
    const inside=limit(p.z+p.vz*.32,7.8);
    const gap=Math.max(1.45,Math.min(6,(step?2.45:3.3)+speed*.32-Math.max(0,p.x*dir-3)*.32));
    const depth=Math.min(22.8,p.x*dir+gap);
    // Hold the diagonal into the slot. The weak side D delays the cut,
    // while his partner is free to angle the rush towards the boards.
    const z=limit(inside*.81,4.3);
    let anchor:T|undefined, score=Infinity;
    for(const b of players){
      if(!isD(b) || (b.x-p.x)*dir<-.65)continue;
      const rank=Math.hypot(b.x*dir-depth,b.z-z)-(b.id===this.cover?2:0);
      if(rank<score){score=rank;anchor=b}
    }
    if(!anchor)return;
    const checker=players.find(b=>b!==anchor);
    if(!checker)return;
    // Once within reach, the last defender can engage. Never turn him
    // around to skate back to a station with the carrier on his stick.
    if(Math.hypot(anchor.x-p.x,anchor.z-p.z)<1.85)return;
    this.cover=anchor.id;
    const chaseZ=limit(inside*.49,2.8);
    const chaseX=Math.min(20.8,p.x*dir+Math.min(2.6,.7+speed*.23));
    let high:T|undefined;
    score=Infinity;
    for(const b of players){
      if(b===checker || isD(b))continue;
      const rank=Math.hypot((b.x+b.vx*.22)*dir-chaseX,b.z+b.vz*.22-chaseZ)-(b.id===this.high?2:0);
      if(rank<score){score=rank;high=b}
    }
    this.high=high?.id;
    return {anchor,checker,high,depth:{x:dir*depth,z},inside:{x:dir*chaseX,z:chaseZ}};
  }
}
