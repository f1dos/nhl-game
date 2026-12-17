import type {BladeAction} from "../engine/bladeAction";
import type {Dot} from "../engine/rink";
import {MathUtils} from "three";

const {smoothstep:e,clamp}=MathUtils;

// Contact is a point in simulation time. Never use time since the browser
// received a cue, or a shot and its replay produce different hand poses.
export function sampleStrike(a:BladeAction,progress:number,puck:Dot){
  const tip=a.kind==="tip",slap=a.kind==="slap";
  const age=a.age-.1*(1-progress);
  const end=tip?.24:slap?.44:.34;
  if(age>=end||age< -a.load-.099)return;
  const backswing=tip?.094:slap?.37:a.low?.164:.129;
  const start=tip?-.22:-a.load-.086;
  const wind=e(age,start,Math.min(-.072,-a.load*.46))*(1-e(age,-.098,.009));
  const drive=e(age,-.078,.07)*(1-e(age,.117,end));
  const settle=1-e(age,end*.51,end);
  // A low feed skims the ice, the heel follows the shot. A deflection
  // presents a face to the incoming puck and yields a little at impact.
  const forward=(age<0?-backswing*wind:(tip?.118:a.low?.29:slap?.56:.4)*e(age,0,tip?.102:.152));
  const reach=forward-(tip?.026:.0381);
  const ref=age<0&&!tip?puck:a.point;
  const blade={
    x:ref.x+reach*a.axis.x,z:ref.z+reach*a.axis.z,
    lift:Math.max(0,a.point.y-.018)+(slap?.38:tip?.045:.036)*wind+
      (tip?.081:slap?.52:a.low?.137:.28)*e(age,.016,.166)*settle,
  };
  return {age,tip,slap,wind,drive,settle,blade,x:a.axis.x,z:a.axis.z,reverse:a.kind==="backhand"};
}
export type StrikePose=NonNullable<ReturnType<typeof sampleStrike>>;

export function tipPosition(a:BladeAction,progress:number,puck:Dot&{y:number}){
  if(!a.from||a.turn===undefined)return;
  const first=progress<a.turn;
  const u=first?a.from:a.point,v=first?a.point:puck;
  const alpha=clamp(first?progress/Math.max(1e-6,a.turn):(progress-a.turn)/Math.max(1e-6,1-a.turn),0,1);
  return {x:u.x+(v.x-u.x)*alpha,z:u.z+(v.z-u.z)*alpha,y:u.y+(v.y-u.y)*alpha};
}