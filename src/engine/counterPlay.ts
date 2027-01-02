import type { SkaterBody } from "./spatialMatch";
import type { TransitionPlan } from "./transition";
import type { PlanReview } from "./gamePlan";
import { RINK, type Dot } from "./rink";

// The clock here is skating time, independent of the playback speed.
export type ChangeStats = { recoveries:number; outlet:number; shots:number; stolen:number };

// Use only the counters visible to the bench. Rate denominators matter:
// their quick steal follows our recovery, while their shot follows theirs.
export function transitionRead(us:ChangeStats, them?:ChangeStats) {
  if (!them || Math.min(us.recoveries,them.recoveries)<24) return;
  const shots=us.shots/us.recoveries, against=them.shots/them.recoveries;
  if (them.shots-us.shots>=3 && against-shots>=.035)
    return {reason:"rush", phase:"backcheck", call:"middleLock"} as const;
  if (them.stolen>=us.stolen+4 && them.stolen/us.recoveries>=.43 &&
      us.outlet/us.recoveries<.26)
    return {reason:"press", phase:"counter", call:"support"} as const;
  if (us.outlet/us.recoveries>=.28 && shots<.045 && against<=.065)
    return {reason:"trail", phase:"join", call:"fourth"} as const;
}
const elapsedLimit=5;
const blank=():ChangeStats=>({recoveries:0,outlet:0,shots:0,stolen:0});
export class PossessionChange {
  private last?:number;
  private first?:string;
  private passed=false;
  private shot=false;
  private at=-Infinity;
  private readonly lane = new Map<string,string>();
  private flank=1;
  reset(side?:number){
    this.last=side;this.at=-Infinity;this.lane.clear();
  }
  active(side:number,time:number){return this.last===side && time>=this.at && time-this.at<=elapsedLimit}
  outletOpen(side:number,time:number){
    return !this.passed && this.active(side,time) && time-this.at<=3;
  }
  age(time:number){return time-this.at}
  // Only an actual change of control counts. A missed poke, the other
  // team's deflection and the first touch of a faceoff do not qualify.
  touch(b:SkaterBody,time:number,even:boolean,completedFrom:string|undefined,review?:PlanReview[]){
    if(!even || b.goalie){this.reset();return}
    const s=b.side;
    if(s!==this.last){
      if(this.last===undefined){this.last=s;return}
      if(time-this.at<=3 && review) {
        const stats=review[s].turnovers??=blank();
        stats.stolen++;
      }
      this.reset(s);this.at=time;this.first=b.id;
      this.passed=false;this.shot=false;
      this.flank=Math.sign(b.z||b.vz||1);
      if(review)(review[s].turnovers??=blank()).recoveries++;
    }else if(this.outletOpen(s,time) && completedFrom===this.first && b.id!==this.first){
      this.passed=true;
      if(review?.[s].turnovers)review[s].turnovers!.outlet++;
    }
  }
  attempt(s:number,time:number,review?:PlanReview[]){
    if(this.shot || !this.active(s,time))return;
    this.shot=true;
    if(review?.[s].turnovers)review[s].turnovers!.shots++;
  }
  // Anchor assignments to player ids for the transition, not array order
  // or a changing distance rank. Release a mark once the player leaves.
  recall(plan:TransitionPlan,spots:Map<string,Dot>,unit:SkaterBody[],rivals:SkaterBody[],
      owner:SkaterBody,d:number,time:number){
    const mode=plan.backcheck;
    if(!mode || mode==="read" || !unit.length || !this.active(owner.side,time))return;
    const x=owner.x*d;
    if(x < -RINK.blueLine-1.6 || x>19)return;
    const side=this.flank;
    const depth=Math.max(-20,x-5.8-Math.max(0,-owner.vx*d)*.35);
    const order=unit.slice().sort((a,b)=>a.x*d-b.x*d);
    const guard=order.find(p=>p.id===this.lane.get("middle"))??order[0];
    this.lane.set("middle",guard.id);
    // F3 comes back through the middle. F2 takes the next lane on the
    // inside of the weak-side forward. F1 already has the carrier.
    const options=rivals.filter(r=>!r.goalie && r.id!==owner.id && r.x*d<x+5.5)
      .sort((a,b)=>(a.x-b.x)*d+(Math.abs(a.z)-Math.abs(b.z))*.42);
    const marked=new Set<string>();
    const wings=order.filter(p=>p!==guard).sort((a,b)=>side*(a.z-b.z));
    const hunter=wings.at(-1);
    for(const f of [guard,...wings]){
      const lock=f===guard;
      let target={x:d*(depth+(lock?0:2.6)),z:lock?owner.z*.18:(wings.length>1 && f===hunter?side:-side)*4.6};
      if(mode==="track"){
        const free=options.filter(p=>!marked.has(p.id));
        const man=free.find(p=>p.id===this.lane.get(f.id))??free[0];
        if(man){
          this.lane.set(f.id,man.id);marked.add(man.id);
          // Inside shoulder, with a skate-length lead toward our net.
          target={x:d*Math.max(-22,Math.min(x-1,man.x*d+man.vx*d*.28-1.15)),
            z:Math.max(-8.8,Math.min(8.8,(man.z+man.vz*.26)*.76))};
        }
      } else if(mode==="hunt" && f===hunter){
        const dist=Math.hypot(f.x-owner.x,f.z-owner.z);
        const catchable=dist<6.2 && (f.x-owner.x)*d<4.4;
        if(catchable)target={x:owner.x+owner.vx*.29+d*1.25,z:owner.z*.83-side*.7};
      }
      spots.set(f.id,target);
    }
  }
  support(plan:TransitionPlan,spots:Map<string,Dot>,owner:SkaterBody,forwards:SkaterBody[],
      defence:SkaterBody[],center:SkaterBody|undefined,d:number,time:number){
    if(!this.active(owner.side,time))return;
    const x=owner.x*d, side=this.flank;
    // Do not invite a winger to cross before the puck.
    const spot=(p:SkaterBody,depth:number,z:number)=>spots.set(p.id,{
      x:d*Math.max(-24,Math.min(RINK.blueLine-.95,depth)),z});
    if(x<RINK.blueLine-1 && forwards.length>=2 && this.outletOpen(owner.side,time)){
      const far=forwards.filter(f=>f!==center).reduce((a,b)=>a.z*side<b.z*side?a:b);
      const near=center??forwards.find(f=>f!==far)!;
      if(plan.counter==="vertical"){
        spot(far,x+15,-side*6.6);
        spot(near,x+7.6,side*1.8);
      }else if(plan.counter==="support"){
        // Show at an angle on the inside shoulder, within a single short
        // pass even when the carrier is tight to the boards.
        spot(near,x+3.6,owner.z-side*Math.min(6.1,3.8+.24*Math.abs(owner.z)));
        spot(far,x+9.2,-side*6.5);
      }else if(plan.counter==="switch"){
        spot(far,x+9.3,-side*8.6);
        spot(near,x+4.8,side*1.9);
        if(defence.length){
          const low=defence.reduce((a,b)=>a.z*side<b.z*side?a:b);
          spot(low,x-2,-side*4.7);
        }
      }
    }
    if(x< -4 || x>15 || defence.length!==2 || !plan.join || plan.join==="read")return;
    const weak=defence.find(p=>p.id===this.lane.get("fourth"))??
      defence.reduce((a,b)=>a.z*side<b.z*side?a:b);
    this.lane.set("fourth",weak.id);
    const cover=defence.find(p=>p!==weak)!;
    const join=plan.join==="fourth" && (cover.x-owner.x)*d< -2.7 && owner.vx*d>1.3;
    const trailer=join?2.9:8.2;
    spots.set(weak.id,{x:d*Math.min(x-trailer,10.8),z:-side*(join?6.6:4.7)});
    spots.set(cover.id,{x:d*Math.min(x-10.4,5.4),z:side*(join?1.7:3.6)});
  }
}

// A passing preference, never a way around interception or offside checks.
export function firstLook(plan:TransitionPlan,x:number,wing:number,z:number,defender:boolean,progress:number,
  length:number,elapsed:number,returned:boolean){
  if(elapsed>3.35 || x>=RINK.blueLine || length<2 || returned)return 0;
  if(plan.counter==="vertical" && progress>4.5 && !defender)return 4.3;
  if(plan.counter==="support" && length<9 && progress> -3)return 3.9;
  if(plan.counter==="switch" && wing*z<0 && Math.abs(z-wing)>4.4 && progress> -5)return 4.9;
  return 0;
}
