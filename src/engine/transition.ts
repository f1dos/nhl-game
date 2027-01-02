import {readSeam} from "./passRead";
import type {SkaterBody} from "./spatialMatch";
import type {Team} from "./types";
import {RINK,type Dot} from "./rink";

export const transitionOptions={
  backcheck:["read","middleLock","hunt","track"],
  counter:["read","vertical","support","switch"],
  join:["read","stay","fourth"],
  breakout:["read","close","stretch"],
  entry:["read","carry","chip","soft"],
  regroup:["read","quickUp","hinge"],
  rush:["read","middle","delay"],
  finish:["read","pull","early"],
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

// Neutral-zone regroup: one low switch, then look up ice. On the
// attacking side F2 drives the middle and F3 arrives above the puck.
// Routes are in attack coordinates so the same read works after the swap.
export function transitionRoutes(plan:TransitionPlan, spots:Map<string,Dot>, owner:Runner,
    forwards:Runner[], defence:Runner[], d:number, center:Runner|undefined, fast:boolean){
  const x=owner.x*d, side=owner.z>=0?1:-1;
  if(x>=-6 && x<4 && plan.regroup && plan.regroup!=="read"){
    const hinge=plan.regroup==="hinge";
    const low=defence.reduce<Runner|undefined>((best,b)=>!best || b.z*side<best.z*side?b:best,undefined);
    if(hinge && low)spots.set(low.id,{x:d*(x-3.1),z:-5.5*side});
    const wings=forwards.filter(b=>b!==center);
    if(wings.length){
      const high=wings.reduce((a,b)=>a.z*side>b.z*side?a:b);
      spots.set(high.id,{x:d*Math.min(6.6,x+(hinge?4:9)),z:side*9.65});
      for(const wing of wings)if(wing!==high)spots.set(wing.id,{x:d*6.7,z:-side*7.7});
    }
    if(center)spots.set(center.id,{x:d*Math.min(6.45,x+(hinge?2.4:7)),z:-side*1.25});
  }
  if(!fast || !plan.rush || plan.rush==="read" || x<8 || x>18.6 || forwards.length!==2)return;
  const second=center??forwards[0], third=forwards.find(b=>b!==second)!;
  const delay=plan.rush==="delay" && Math.abs(owner.z)>4;
  if(delay)spots.set(owner.id,{x:d*16.8,z:side*8.15});
  spots.set(second.id,{x:d*Math.min(23.6,x+8.8),z:-side*1.42});
  spots.set(third.id,{x:d*Math.max(9.4,x-(delay?1.1:3.3)),z:-side*(delay?2.75:5.3)});
  return second.id;
}

export function patternPass(plan:TransitionPlan,x:number,wing:number,z:number,defender:boolean,progress:number,returnPass:boolean){
  if(x>=-6 && x<4){
    if(plan.regroup==="quickUp" && !defender && progress>4)return 4.7;
    if(plan.regroup==="hinge"){
      if(returnPass)return -4;
      if(defender && wing*z<=0 && progress>=-5 && progress<1)return 6.8;
    }
  }
  if(x>9 && x<19 && !defender && Math.abs(wing)>4 && Math.abs(z)<3.5){
    if(plan.rush==="middle" && progress>1)return 4.25;
    if(plan.rush==="delay" && progress<=1 && progress>-5)return 5.2;
  }
  return 0;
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
  if(plan?.regroup==="quickUp"){volume+=.014;control+=trap?-2.4:.6}
  if(plan?.regroup==="hinge"){control+=trap?2.7:pressed?-1.35:1;volume-=.009}
  if(plan?.rush==="middle"){danger+=against?.gap==="retreat"?.001:.005;control-=1.4}
  if(plan?.rush==="delay"){control+=against?.gap==="step"?-1:1.55;volume-=.011}
  if(plan?.finish==="pull"){danger+=pressed?.001:.004;volume-=.015}
  if(plan?.finish==="early"){volume+=.016;danger-=.003}
  if(against?.gap==="step"){
    control-=(plan?.entry==="chip" || plan?.entry==="soft") ? .25 : 3.2;
    danger+=plan?.entry==="chip"?.006:.003;
  }
  if(against?.gap==="retreat"){
    volume+=.023;
    danger-=plan?.entry==="carry"?.008:.004;
  }
  // Match each first look with the recovering forwards. The weak side
  // is a release against a middle lock but can be covered man to man.
  const hunt=against?.backcheck==="hunt", lock=against?.backcheck==="middleLock";
  const tracking=against?.backcheck==="track";
  if(plan?.counter==="vertical"){
    control-=trap||lock?2.45:.95;
    volume+=.011;
    danger+=lock?.0005:hunt?.006:.003;
  }
  if(plan?.counter==="switch"){
    control+=tracking?-1.35:lock?2.1:.7;
    volume-=.006;
    danger+=tracking?-.001:.002;
  }
  if(plan?.counter==="support"){
    control+=hunt?2.35:1.55;
    volume-=.012;
    danger-=.001;
  }
  if(hunt){control-=1.55;volume-=.009;danger+=.002}
  if(lock){volume+=.007;danger-=.0038}
  if(tracking){control-=.85;danger+=plan?.entry==="carry"?.002:-.0015}
  if(plan?.join==="fourth"){volume+=.013;danger+=.001}
  if(against?.join==="fourth"){danger+=plan?.counter==="vertical"?.004:.002;volume+=.004}
  if(plan?.join==="stay"){volume-=.009;control-=.65}
  if(against?.join==="stay"){danger-=.0016}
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