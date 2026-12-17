import {RINK,insideRink} from '../engine/rink';
import {GOAL_HALF_WIDTH} from '../engine/goalGeometry';

type Point={x:number;z:number};
const front=RINK.goalLine-.76,back=RINK.goalLine+1.86,wing=GOAL_HALF_WIDTH+.84;

/** Two referees work opposite diagonals. The trail takes the lead on a
 * turnover. A pass through the middle changes the depth, never the corner. */
export function refStation(end:number,rail:number,puck:Point){
  const forward=puck.x*end;
  const lane=rail*puck.z;
  const attack=Math.max(0,Math.min(1,(forward-7)/11));
  const wide=Math.max(0,Math.min(1,(lane-3)/5))*attack;
  const progress=Math.max(0,Math.min(1,(forward+20)/27));
  const x=-3.6+24.3*progress+5.25*attack+1.9*wide;
  // When the puck is coming down this wall, take two strides down to
  // the end boards. Keep a view across the paint on the opposite wing.
  return {x:x*end,z:rail*(10.15-3.85*attack-1.6*wide)};
}

// The trailing referee can turn his back to the cage while watching play.
// Leave room for his trailing blade as well as the centre of his hips.
export function routeOfficial(p:Point,x:number,z:number){
  const side=Math.sign(p.x)||1;
  if(Math.abs(p.x)<front-2 || p.z*z>0 && Math.min(Math.abs(p.z),Math.abs(z))>wing) return {x,z};
  const u=p.x*side;
  if(Math.abs(p.z)>wing && x*side<front && p.z*z<0){
    return {x:side*(front-.7),z:Math.sign(p.z)*(wing+.53)};
  }
  if(p.z*z<=0 && x*side>=front && u>front-.3){
    // Commit to the rear lane until the far post is clear.
    return {x:side*(back+.55),z:Math.abs(p.z)<wing+.5 && u<back ? Math.sign(p.z||1)*(wing+.5):z};
  }
  if(Math.abs(p.z)<wing && u>back-.01 && x*side<back)return {x:side*(back+.45),z:Math.sign(z||1)*(wing+.7)};
  return {x,z};
}

type Moving=Point & {vx:number;vz:number};
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

// Assign one end to each linesman after the faceoff. He can pinch inside
// the line on possession, then back out while watching a potential entry.
export function blueLineStation(end:number,rail:number,puck:Point,carrierVX:number){
  const read=(puck.x+.28*carrierVX)*end-RINK.blueLine;
  const depth=limit(read*.34,-1.15,1.37);
  const crowd=limit((puck.z*rail-7)/4,0,1)*limit((7-Math.abs(read))/6,0,1);
  return {x:end*(RINK.blueLine+depth+crowd*1.72),z:rail*(11.12+crowd*.93)};
}

/** Yield to the most urgent lane rather than adding opposing impulses.
 * When centred on an oncoming player, step across his path. Near the rail,
 * choose the direction with actual clearance before starting the step. */
export function yieldLane(o:Moving,traffic:readonly Moving[],dt:number) {
  let strength=0,x=0,z=0;
  for(const b of traffic){
    const dx=o.x-b.x,dz=o.z-b.z;
    if(dx*dx+dz*dz>169)continue;
    const vx=b.vx-o.vx,vz=b.vz-o.vz,v2=vx*vx+vz*vz;
    const arrival=(dx*vx+dz*vz)/Math.max(.001,v2);
    if(arrival<=0 || arrival>.75 || v2<.16)continue;
    const speed=Math.sqrt(v2),sx=-vz/speed,sz=vx/speed;
    const offset=dx*sx+dz*sz;
    const risk=limit((1.53-Math.abs(offset))/1.18,0,1)*limit((.75-arrival)/.37,0,1);
    if(risk<=strength)continue;
    const side=Math.abs(offset)>.08?Math.sign(offset):o.z*sz+o.x*sx>0?-1:1;
    const room=insideRink(o.x+sx*side*1.2,o.z+sz*side*1.2,.65);
    const blocked=(room.x-o.x)*sx*side+(room.z-o.z)*sz*side<.72;
    const step=blocked && Math.abs(offset)<.39?-side:side;
    strength=risk;
    x=sx*step;z=sz*step;
  }
  const accel=limit((4.8-o.vx*x-o.vz*z)*4,0,19)*strength*Math.min(.10,dt);
  o.vx+=x*accel;o.vz+=z*accel;
  return {x:x*strength,z:z*strength};
}

export function clearOfficial(p:Point){
  const safe=insideRink(p.x,p.z,.7);
  const moved=safe.x!==p.x || safe.z!==p.z;
  p.x=safe.x;p.z=safe.z;
  const u=Math.abs(p.x),v=Math.abs(p.z);
  if(u>=back || u<=front || v>=wing)return moved;
  const sign=Math.sign(p.x);
  if(wing-v<Math.min(u-front,back-u))p.z=Math.sign(p.z||1)*wing;
  else p.x=sign*(u-front<back-u ? front : back);
  return true;
}
