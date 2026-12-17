import type {Dot} from "./rink";
export type Strike="slap"|"snap"|"backhand"|"tip";
export interface BladeAction {
  id:string;
  kind:Strike;
  // Time since contact, not since the renderer first saw the event.
  age:number;
  load:number;
  axis:Dot;
  point:Dot & {y:number};
  low?:boolean;
  // Fraction within the last step. A tip can split a flight between ticks.
  turn?:number;
  from?:Dot & {y:number};
}

export function unitAxis(x:number,z:number):Dot{
  const v=Math.hypot(x,z);
  return v<.00001?{x:1,z:0}:{x:x/v,z:z/v};
}
export function shotLoad(kind:Strike,low:boolean,approach:number){
  // If the player is still moving away from the shooting lane he needs
  // a planted inside edge first. A rebound jab has no big backswing.
  if(kind==="slap")return .3;
  return approach< -1.6?.3:low||kind==="backhand"?.2:.1;
}
export function runOn(action:BladeAction|undefined,dt:number){
  if(!action||action.age<0)return;
  const age=action.age+dt;
  if(age<=(action.kind==="tip"?.3:.5)+1e-6)return {...action,age,turn:undefined,from:undefined};
}
export function blendAction(a:BladeAction|undefined,b:BladeAction|undefined,k:number){
  if(!a||!b||a.id!==b.id||a.kind!==b.kind||b.age<a.age)return a;
  const age=a.age+k*(b.age-a.age);
  return {...b,age};
}