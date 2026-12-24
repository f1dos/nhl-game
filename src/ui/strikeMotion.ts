import type {BladeAction} from "../engine/bladeAction";
import type {Dot} from "../engine/rink";
import type {ShootingEdge} from "../engine/shootingEdge";
import {MathUtils} from "three";

const {smoothstep:e,clamp}=MathUtils;

// Time the final grip across a full render interval either side of
// release, including a contact falling between two 30 Hz samples.
export function strikeFit(age:number,tip:boolean){
  return e(age,tip?-.089:-.141,-.024)*(1-e(age,.021,tip?.079:.118));
}

// The animation targets the striking face, whereas the two sampled
// landmarks run down the middle of the tape. Offset toward the back
// of the blade, including on an oblique sweep. Fade at a grazing angle
// so a change of side cannot snap the stick across the puck.
export function tapeOffset(dx:number,dz:number,axisX:number,axisZ:number,age:number){
  const n=Math.hypot(dx,dz);
  if(n<.001)return {x:0,z:0};
  const normal=(dz*axisX-dx*axisZ)/n;
  const w=(1-e(Math.abs(age),.01,.066))*clamp(normal/.42,-1,1);
  const correction=(.044-.0381*Math.abs(normal))*w/n;
  return {x:-dz*correction,z:dx*correction};
}

// Match the last rolling touch, sweep under the puck and keep going along
// the measured launch vector. No attachment to the disc once it is airborne.
export function wristSweep(edge:ShootingEdge,puck:Dot){
  const t=edge.age;
  if(t<-.215 || t>=.235)return;
  const axis=edge.axis??{x:Math.sin(edge.aim),z:Math.cos(edge.aim)};
  const anchor=t>0 && edge.contact?edge.contact:puck;
  const u=clamp(t/.155,0,1);
  const reach=-.0381-.103*e(-t,0,.135)+.39*u*(2-u);
  const roll=.093*edge.side*e(t,.003,.15);
  return {x:anchor.x+axis.x*reach-axis.z*roll,z:anchor.z+axis.z*reach+axis.x*roll,
    lift:.25*e(t,.014,.165),weight:e(t,-.215,-.128)*(1-e(t,.078,.235))};
}

// Contact is a point in simulation time. Never use time since the browser
// received a cue, or a shot and its replay produce different hand poses.
export function sampleStrike(a:BladeAction,progress:number,puck:Dot){
  const tip=a.kind==="tip",slap=a.kind==="slap",reverse=a.kind==="backhand";
  const age=a.age-.1*(1-progress);
  const end=tip?.24:slap?.44:.34;
  if(age>=end||age< -a.load-.099)return;
  const backswing=tip?.048:slap?.61:reverse?.218:a.low?.164:.134;
  const start=tip?-.22:-a.load-.086;
  const up=e(age,start,slap?-.134:Math.min(-.072,-a.load*.46));
  const wind=up*(1-e(age,slap?-.132:reverse?-.097:-.093,0));
  const drive=e(age,-.078,.07)*(1-e(age,.117,end));
  const settle=1-e(age,end*.51,end);
  // A low feed skims the ice, the heel follows the shot. A deflection
  // presents a face to the incoming puck and yields a little at impact.
  const through=clamp(age/(tip?.106:slap?.165:.146),0,1);
  // Start accelerating down into the ice behind the puck. Keep a nonzero
  // blade speed on both sides of impact, also on a short backhand scoop.
  const approach=clamp(-age/(slap?.124:tip?.068:.089),0,1);
  const forward=age<0?-backswing*up*approach*(2-approach)
    :(tip?.098:a.low?.29:slap?.58:reverse?.31:.39)*through*(2-through);
  const reach=forward-(tip?.026:.0381);
  const ref=age<0&&!tip?puck:a.point;
  const blade={
    x:ref.x+reach*a.axis.x,z:ref.z+reach*a.axis.z,
    lift:Math.max(0,a.point.y-.018)+(slap?.66:tip?.021:reverse?.009:.04)*up*
      (1-e(age,slap?-.13:-.09,slap?-.016:0))+
      (tip?.068:slap?.59:a.low?.117:reverse?.405:.24)*e(age,reverse?.004:.016,reverse?.129:.17)*settle,
  };
  return {age,tip,slap,wind,drive,settle,blade,x:a.axis.x,z:a.axis.z,reverse};
}
export type StrikePose=NonNullable<ReturnType<typeof sampleStrike>>;

// Small final yaw around the planted top glove. The mark travels with the
// swing, not with the puck in flight. Work on the finite strip of tape.
type TapeEnd=Dot & {y:number};
export function tapeYaw(heel:TapeEnd,toe:TapeEnd,hand:Dot,shot:StrikePose){
  const phase=1-e(Math.abs(shot.age),.004,.047);
  if(!phase || shot.tip)return 0;
  const x=shot.blade.x+.0381*shot.x,z=shot.blade.z+.0381*shot.z;
  const u=toe.x-heel.x,v=toe.z-heel.z;
  // When the heel lifts in a backhand sweep, only the low end of the
  // tape can push a flat puck. Ignore the part already above the disc.
  const high=shot.blade.lift+.048;
  const height=toe.y-heel.y;
  const split=Math.abs(height)>.001?clamp((high-heel.y)/height,0,1):0;
  const k=clamp(((x-heel.x)*u+(z-heel.z)*v)/Math.max(1e-6,u*u+v*v),
    height<-.001?split:0,height>.001?split:1);
  const px=heel.x+u*k,pz=heel.z+v*k;
  const dx=x-px,dz=z-pz,d=Math.hypot(dx,dz);
  if(d<=.044 || d>.09)return 0;
  // Signed closing speed of this spot per radian of yaw. Dampen
  // nearly radial contacts instead of turning the wrist abruptly.
  const rate=((pz-hand.z)*dx-(px-hand.x)*dz)/d;
  return phase*(1-e(d,.065,.09))*clamp((d-.044)*rate/(rate*rate+.016),-.025,.025);
}

export function tipPosition(a:BladeAction,progress:number,puck:Dot&{y:number}){
  if(!a.from||a.turn===undefined)return;
  const first=progress<a.turn;
  const u=first?a.from:a.point,v=first?a.point:puck;
  const alpha=clamp(first?progress/Math.max(1e-6,a.turn):(progress-a.turn)/Math.max(1e-6,1-a.turn),0,1);
  return {x:u.x+(v.x-u.x)*alpha,z:u.z+(v.z-u.z)*alpha,y:u.y+(v.y-u.y)*alpha};
}

// Elbows and hand spacing in the skater's shooting basis. The skeleton
// mirrors this basis exactly once. Slide down before the accelerating
// sweep, pull the butt back, then relax the grip after the puck leaves.
export function shotGrip(kind:ShootingEdge["kind"]|"tip",age:number,load:number){
  const slap=kind==="slap",tip=kind==="tip",back=kind==="backhand";
  // Start the guide hand a little ahead of a short windup so the
  // glove can reach the power grip without a last-frame jump.
  const set=e(age,-Math.min(.4,Math.max(.245,load+.052)),-.028);
  const release=1-e(age,tip?.025:.051,tip?.193:slap?.38:.29);
  const weight=set*release;
  const pull=e(age,back?-.061:-.09,.046)*release*(tip?.28:back?.6:1);
  // Let the lower glove travel down the shaft BEFORE pressure peaks.
  // Bring it back up as the hands roll over and the elbow opens.
  const loadGrip=e(age,-Math.max(.244,load+.045),-.053);
  const unwind=e(age,.008,slap?.236:.169);
  const power=slap?.091:kind==="wrist"?.073:back?.052:.067;
  const span=tip?.374:(back?.38:.398)+power*loadGrip-(power+.024)*unwind;
  return {weight,span,pull,reverse:back,flare:weight*(slap?1.12:tip?.38:back?.65:.86)};
}
