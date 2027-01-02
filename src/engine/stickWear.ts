export type FailureMode="slap"|"snap"|"wrist"|"backhand"|"battle";

export interface BrokenShaft {
  id:string;
  mode:FailureMode;
  tick:number;
  x:number; z:number;
  vx:number; vz:number;
  split:number;
  spin:number;
}

/** Separate equipment stream. A stick surviving a load must not consume
 * any of the rolls used for goals, saves, penalties or line changes. */
export class StickWear {
  private next=0;
  constructor(private state:number){}
  private roll(){
    this.state=(Math.imul(this.state,1664525)+1013904223)>>>0;
    return this.state/4294967296;
  }
  stress(tick:number,id:string,mode:FailureMode,x:number,z:number,vx:number,vz:number,load=1,liveTick=tick){
    // Rendering a replay or a celebration must not age the equipment.
    // Keep the frame timestamp for the visible break only.
    if(liveTick<this.next)return;
    const chance=mode==="slap"?.064:mode==="battle"?.009:mode==="snap"?.004:.0016;
    if(this.roll()>=chance*Math.min(1.25,Math.max(0,load)))return;
    this.next=liveTick+900;
    const spin=this.roll();
    return {tick,id,mode,x,z,vx,vz,split:.55+this.roll()*.21,spin:(spin<.5?-1:1)*(4+spin*5)};
  }
}
