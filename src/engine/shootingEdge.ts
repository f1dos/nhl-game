import type {Dot} from "./rink";
import {RINK} from "./rink";

export type ShotKind="snap"|"slap"|"wrist"|"backhand";
type Skater=Dot&{vx:number;vz:number};
export interface ShootingEdge {
  kind:ShotKind;
  /** Radians measured from rink +z. Age zero is the release, in skating seconds. */
  from:number; yaw:number; aim:number; age:number; load:number;
  side:number;
  contact?:Dot;
  axis?:Dot;
}

export const arc=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v:number,m:number)=>Math.max(-m,Math.min(m,v));
const bearing=(b:Dot,p:Dot)=>Math.atan2(p.x-b.x,p.z-b.z);
const goal=(b:Dot,d:number)=>Math.atan2(d*RINK.goalLine-b.x,-b.z);

// The chest follows the receiving pocket, even if the skater is coasting
// backwards. A stationary player retains his previous bearing.
export function carryBearing(b:Skater,p:Dot,hand:number,previous?:number){
  const moving=Math.hypot(b.vx,b.vz)>1;
  const pocket=bearing(b,p)-hand*.54;
  const course=moving?Math.atan2(b.vx,b.vz):previous??pocket;
  const want=Math.hypot(p.x-b.x,p.z-b.z)<.28?course:
    pocket-clamp(arc(pocket-course),.49)*(moving?.69:.29);
  return previous===undefined?want:previous+clamp(arc(want-previous)*.76,.72);
}

export function prepareEdge(b:Skater,p:Dot,d:number,hand:number,kind:ShotKind,load:number,facing?:number):ShootingEdge{
  const yaw=facing??carryBearing(b,p,hand),aim=goal(b,d);
  const side=kind==="backhand"?-hand:hand;
  // Set a skate before loading the shaft. Extra ticks are spent on the
  // pivot, never on a stationary hold at maximum backswing.
  const turn=Math.abs(arc(aim-yaw));
  const lead=Math.max(0,Math.ceil((turn-.48)/.51)-Math.floor(load*5));
  const recover=Math.hypot(p.x-b.x,p.z-b.z)>1.12 || Math.cos(bearing(b,p)-aim)<-.24;
  const ticks=Math.max(lead,recover?2:0,kind==="snap" && load<.15 && turn>.48?1:0);
  return {kind,from:yaw,yaw,side,aim,age:-load-ticks*.1,load};
}

export function shiftEdge(a:ShootingEdge,b:Skater,d:number,age:number):ShootingEdge{
  const aim=age>0?a.aim:goal(b,d);
  const set=Math.min(1,Math.max(0,-age/a.load));
  // Leave room for the bottom hand, then open through the target.
  const offset=a.side*(.21*set-.105*Math.min(1,Math.max(0,age/.14)));
  const target=aim-offset;
  const yaw=a.yaw+clamp(arc(target-a.yaw)*.82,age>0?.23:.53);
  return {...a,age,aim,from:a.yaw,yaw};
}

export function shootingPocket(a:ShootingEdge):Dot{
  const t=Math.min(1,Math.max(0,1+a.age/a.load)),w=t*t*(3-2*t);
  const x=Math.sin(a.yaw),z=Math.cos(a.yaw);
  const draw=a.kind==="wrist"?.32:a.kind==="backhand"?.2:.095;
  const reach=.62+.21*w-draw*Math.sin(w*Math.PI);
  const wide=a.side*(.59+.14*Math.sin(Math.PI*w)-.19*w);
  return {x:x*reach+z*wide,z:z*reach-x*wide};
}

// Recheck the *actual* point of contact after the carry and collisions.
// A tap or deflection of a travelling puck is not a new deliberate shot.
export function releaseReady(b:Dot,p:Dot,d:number,a:ShootingEdge,v:Dot){
  const dx=p.x-b.x,dz=p.z-b.z,r=Math.hypot(dx,dz);
  const x=Math.sin(a.yaw),z=Math.cos(a.yaw);
  return b.x*d<RINK.goalLine-.04 && p.x*d<RINK.goalLine-.09 &&
    r>=.28 && r<=1.26 && dx*x+dz*z>=-.055 &&
    Math.cos(goal(b,d)-a.yaw)>.76 && Math.abs(arc(a.yaw-a.from))<.42 &&
    v.x*d>0 && v.x*x+v.z*z>.51*Math.hypot(v.x,v.z);
}
