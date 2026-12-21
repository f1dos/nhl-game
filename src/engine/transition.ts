import {readSeam} from "./passRead";
import type {SkaterBody} from "./spatialMatch";
import type {Team} from "./types";
import {RINK,type Dot} from "./rink";

export const transitionOptions={
  breakout:["read","close","stretch"],
  entry:["read","carry","chip","soft"],
  gap:["read","step","retreat"]
} as const;
export type TransitionPlan={
  [K in keyof typeof transitionOptions]?: (typeof transitionOptions)[K][number]
};

export function validTransition(value:unknown):value is TransitionPlan {
  return !!value && typeof value==="object" && !Array.isArray(value) &&
    Object.entries(value).every(([key,v])=>Object.hasOwn(transitionOptions,key) &&
      (transitionOptions[key as keyof TransitionPlan] as readonly unknown[]).includes(v));
}

/** Only change at a legal attacking draw. No live teleport across
 * the ice. The coach can still take over from the bench at any time. */
export function extraAttacker(seconds:number|undefined,elapsed:number,deficit:number,
    dot:number,skaters:number,opposing:number){
  return !!seconds && elapsed>=3600-seconds && elapsed<3600 &&
    (deficit===1||deficit===2) && dot>RINK.blueLine && skaters===5 && opposing===5;
}

type Runner=Dot & {id:string};
/** The centre swings low or a weak-side winger stretches the neutral zone.
 * Routes stay inside the far blue line until the puck gets there. */
export function breakoutSupport(
  plan:TransitionPlan, spots:Map<string,Dot>, forwards:Runner[], puck:Dot, d:number, center?:Runner,
){
  if(forwards.length<2 || puck.x*d>=-3)return;
  const side=puck.z>=0?1:-1,advance=puck.x*d;
  if(plan.breakout==="close"){
    const low=center??forwards.reduce((a,b)=>Math.abs(a.z)<Math.abs(b.z)?a:b);
    const high=forwards.filter(f=>f!==low).reduce((a,b)=>a.z*side>b.z*side?a:b);
    spots.set(low.id,{x:d*Math.min(4,advance+5.4),z:puck.z*.36-side*1.65});
    spots.set(high.id,{x:d*Math.min(5.6,advance+8.8),z:side*9.3});
  }
  if(plan.breakout==="stretch"){
    const wings=forwards.filter(f=>f!==center);
    const wide=wings.reduce((a,b)=>a.z*side<b.z*side?a:b);
    spots.set(wide.id,{x:d*Math.min(RINK.blueLine-1.6,advance+19),z:-side*7.9});
    if(center)spots.set(center.id,{x:d*Math.min(3,advance+8),z:puck.z*.43});
  }
}

export function outletValue(plan:TransitionPlan, advance:number,length:number,progress:number,gap:number,space:number){
  if(advance>=-3)return 0;
  if(plan.breakout==="close"){
    if(length>13)return -3.4;
    return gap>.92 && space>1.3 && progress>0 && length<10 ? 3.8:0;
  }
  if(plan.breakout==="stretch" && progress>11 && gap>1.1 && space>1.9)return 4.7;
  return 0;
}

/** Adjust the strong-side defender, preserving a staggered safety valve. */
export function defendEntry(plan:TransitionPlan, spots:Map<string,Dot>, defenders:Runner[],puck:Dot,d:number){
  if(!plan.gap || plan.gap==="read" || defenders.length<2 || Math.abs(puck.x)>RINK.blueLine+4)return;
  const side=puck.z>=0?1:-1;
  const near=defenders.reduce((a,b)=>a.z*side>b.z*side?a:b);
  const challenge=plan.gap==="step";
  const ahead=challenge?3.2:8.7;
  const target=spots.get(near.id);
  if(target)spots.set(near.id,{x:puck.x-d*ahead,z:puck.z*(challenge?.91:.52)});
  for(const other of defenders)if(other!==near){
    const support=spots.get(other.id);
    if(support)spots.set(other.id,{x:d*Math.max(-22,Math.min(support.x*d,puck.x*d-ahead-2.8)),z:-side*(challenge?2.45:1.75)});
  }
}

/** Effect on the condensed 5v5 simulation. Pressure can shut down a
 * stretch pass, stepping up can concede the space behind the defender.
 * 'read' leaves the original baseline and random stream intact. */
export function transitionMatchup(team:Team, opponent:Team){
  const plan=team.tactics.transition, against=opponent.tactics.transition;
  const pressed=opponent.tactics.forecheck==="2-1-2";
  const trap=opponent.tactics.forecheck==="1-3-1";
  let control=0,volume=0,danger=0;
  if(plan?.breakout==="close"){
    control+=pressed?4.7:1.8;
    volume-=.012;
  }
  if(plan?.breakout==="stretch"){
    control-=trap?4.4:2.6;
    danger+=pressed?.009:trap?.001:.005;
  }
  if(plan?.entry==="carry"){
    control+=trap?-1.8:1.7;
    volume-=.01;
    danger+=.005;
  }
  if(plan?.entry==="soft"){
    const space=against?.gap==="step" || trap;
    control+=space?1.7:-1.6;
    volume+=space?.021:-.009;
    danger+=space?.003:-.002;
  }
  if(plan?.entry==="chip"){
    control-=trap?.4:2.3;
    volume+=trap?.044:.029;
    danger-=.006;
  }
  if(against?.gap==="step"){
    control-=(plan?.entry==="chip" || plan?.entry==="soft") ? .25 : 3.2;
    danger+=plan?.entry==="chip"?.006:.003;
  }
  if(against?.gap==="retreat"){
    volume+=.023;
    danger-=plan?.entry==="carry"?.008:.004;
  }
  return {control,volume,danger};
}

/** A short chip is a skating race, not a pass to an assigned stick.
 * Estimate arrival from the moving winger, look across the first checker,
 * and leave the disc in the path of a stride. Return nothing if covered. */
export function softChip(origin:Dot,d:number,forwards:SkaterBody[],rivals:SkaterBody[]){
  let best:{runner:string;aim:Dot;speed:number;score:number}|undefined;
  for(const b of forwards){
    const progress=d*b.x;
    if(progress< -3 || progress>RINK.blueLine || d*b.vx<1.6)continue;
    const flank=Math.sign(b.z+b.vz*.35 || origin.z || 1);
    for(const lane of [8.4,11.4]){
      const aim={x:d*Math.min(16.8,Math.max(11.9,progress+9.4)),z:flank*lane};
      const route=Math.hypot(aim.x-origin.x,aim.z-origin.z);
      const runnerDistance=Math.hypot(aim.x-b.x-.36*b.vx,aim.z-b.z-.36*b.vz);
      const arrival=Math.max(.56,runnerDistance/8.4+.12);
      const speed=Math.max(8.7,Math.min(14.8,route/arrival+.54*arrival));
      const flight=route/speed;
      const seam=readSeam(origin,aim,flight,.2,rivals);
      if(seam.laneGap<.83 || seam.space<1.85 || flight>1.68)continue;
      const lead=Math.abs(flight-arrival);
      const score=seam.space+.86*seam.laneGap-4.1*lead-.27*runnerDistance;
      if(!best || score>best.score)best={runner:b.id,aim,speed,score};
    }
  }
  return best;
}