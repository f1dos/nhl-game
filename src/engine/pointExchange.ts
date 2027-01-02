import type { SkaterBody } from "./spatialMatch";
import { RINK, type Dot } from "./rink";
import { clamp } from "./random";

// Show the tape to the passer ahead of the skates. On the wall a full
// forehand extension can put the boots in the lane, so open up diagonally.
// Store an offset on the pass, never a world-space magnet on the puck.
export function wallOffer(from:Dot, wing:Pick<SkaterBody,"x"|"z"|"vx"|"vz">, hand:number):Dot|undefined {
  const x=from.x-wing.x,z=from.z-wing.z;
  const length=Math.hypot(x,z);
  if(length<2 || length>16)return;
  const glide=Math.hypot(wing.vx,wing.vz);
  const across=glide>1 ? (x*wing.vz-z*wing.vx)/length/glide : 0;
  const side=Math.abs(across)>.35?Math.sign(across):-Math.sign(hand);
  const lateral=side*.37;
  return {x:(.62*x-lateral*z)/length,z:(.62*z+lateral*x)/length};
}

export interface PointExchange {
  side:number;
  cutter:string;
  wall:string;
  cover:string;
  start:number;
  depth:number;
  pocket:Dot;
  returning?:boolean;
  controlled?:boolean;
  called?:boolean;
}

// Leave the blue line only after releasing the puck to a real outlet.
// Choose the lane once, so a moving checker can't flip the cut every tick.
export function startExchange(passer:SkaterBody, wing:SkaterBody, partner:SkaterBody,
                              players:SkaterBody[], d:number, time:number, called=false):PointExchange|undefined {
  const depth=passer.x*d, side=passer.side;
  if(depth<RINK.blueLine+.4 || depth>(called?19.1:18.3) || wing.x*d<(called?11.8:12) || wing.x*d>25 ||
     Math.abs(wing.z)<(called?3.7:4) || partner.x*d>17.8 || partner.x*d>depth+4.4 ||
     Math.hypot(passer.x-wing.x,passer.z-wing.z)>17.5) return;
  const wall=Math.sign(wing.z);
  let pocket:Dot|undefined,best=1.15;
  const targets=called?[wall*3.35,wall*1.7,-wall*1.35,-wall*3.4]:[-wall*1.35,wall*2.15,-wall*3.4];
  for(const z of targets){
    const x=d*(called?20.45:Math.abs(z)<2?19.9:19.2);
    // Account for the next half-second of the marker's movement.
    let room=4.5;
    for(const b of players) {
      if(b===passer || b===wing || b===partner || b.goalie) continue;
      room=Math.min(room,Math.hypot(x-b.x-b.vx*.48,z-b.z-b.vz*.48));
    }
    // A vacant pocket is useless if the return crosses a defender.
    // Favour a shorter cut on the puck side when it has a clear seam.
    let seam=4;
    if(called){
      const dx=x-wing.x,dz=z-wing.z;
      for(const b of players){
        if(b.side===side || b.goalie)continue;
        const ax=b.x+.38*b.vx-wing.x,az=b.z+.38*b.vz-wing.z;
        const t=clamp((ax*dx+az*dz)/Math.max(.01,dx*dx+dz*dz),0,1);
        seam=Math.min(seam,Math.hypot(ax-t*dx,az-t*dz));
      }
    }
    if(called && room<1.15)continue;
    const value=room-.09*Math.abs(z-passer.z)-.09*Math.abs(z)+(called?.63*(seam-1.6)+.25*wall*z:0);
    if(value>best){best=value;pocket={x,z}}
  }
  if(pocket) return {side, cutter:passer.id, wall:wing.id, cover:partner.id, start:time, depth, pocket, called};
}

// Preserve the normal puck interception target on the return. The second
// defenceman stays between the dots even while the pass is travelling.
export function routeExchange(play:PointExchange,spots:Map<string,Dot>,d:number,players:SkaterBody[],
                              holder:string|undefined, target:string|undefined, now:number) {
  if(now-play.start>3.1 || (holder??target)!==(play.returning?play.cutter:play.wall))return false;
  const cover=players.find(b=>b.id===play.cover),wing=players.find(b=>b.id===play.wall);
  if(!cover||!wing||!spots.has(play.cutter)||cover.x*d>18.6)return false;
  const side=Math.sign(wing.z);
  spots.set(play.cover,{x:d*(RINK.blueLine+2.55),z:clamp(wing.z*.15,-1.7,1.7)});
  if(play.called){
    // Leave the return lane to the cutter. Send the nearest low forward
    // across the goalie's sightline and offer the other stick at the far
    // post. Do not recall a player from a contested puck to the blue line.
    const low=players.filter(p=>p.side===play.side && !p.goalie && p!==wing && p!==cover &&
      p.id!==play.cutter && spots.has(p.id) && p.x*d>RINK.blueLine);
    if(low.length===2){
      const net=low[0].x*d>low[1].x*d?0:1;
      spots.set(low[net].id,{x:d*24.05,z:-side*.8});
      spots.set(low[1-net].id,{x:d*22.2,z:-side*5.45});
    }
  }
  if(play.returning)return !holder;
  // Until the partner has rotated inside, stay above the hash marks.
  const safe=cover.x*d<=15.6 && Math.abs(cover.z)<6.8;
  // A checker can steer the current spot during this tick. Never let a
  // one-tick bump overwrite the agreed receiving pocket. When cutting at
  // speed, edge back early enough to arrive with a balanced shooting base.
  const runner=players.find(b=>b.id===play.cutter);
  if(!runner)return false;
  const brake=play.called?clamp(.42-.039*Math.hypot(play.pocket.x-runner.x,play.pocket.z-runner.z),.09,.38):0;
  // Stay on the same side of the slot but open a shoulder of passing
  // space if a marker closes the original pocket. No teleport or forced feed.
  let seam=play.pocket.z;
  if(play.called && safe && holder===play.wall){
    const toward=Math.sign(seam);
    let adjustment=0;
    for(const marker of players){
      if(marker.side===play.side || marker.goalie)continue;
      const dx=marker.x+marker.vx*.28-play.pocket.x;
      const dz=seam-marker.z-marker.vz*.28;
      const buffer=clamp(2.6-Math.hypot(dx,dz),0,1.35);
      adjustment+=buffer*clamp(dz*1.35,-1,1);
    }
    seam=toward*clamp((seam+adjustment)*toward,1.05,4.1);
  }
  spots.set(play.cutter,safe?
    {x:play.pocket.x-brake*.52*runner.vx,z:seam-brake*runner.vz}:
    {x:d*Math.min(16.7,play.depth+2.4),z:play.pocket.z*.7});
  if(holder===play.wall && Math.abs(wing.z)>4) {
    // Read the closest pressure at the next stride, not the first opponent
    // in the roster. A pinching defender leaves the up-ice shoulder free.
    let gap=3.8,checker:Dot|undefined;
    const stride=play.called ? .26 : 0;
    for(const b of players){
      if(b.side===play.side || b.goalie)continue;
      const x=b.x+(b.vx-wing.vx)*stride,z=b.z+(b.vz-wing.vz)*stride;
      const r=Math.hypot(x-wing.x,z-wing.z);
      if(r<gap){gap=r;checker={x,z}}
    }
    const step=checker && (checker.x-wing.x)*d>0?-2.45:1.75;
    let width=Math.abs(wing.z);
    if(checker){
      if(Math.abs(checker.z)<width)width+=1.35;
      else if(play.called)width-=1.35;
    }
    spots.set(wing.id,{x:d*clamp(wing.x*d+step,12.4,22.5),z:side*clamp(width,5.3,10.8)});
  }
  return true;
}

export function returnLane(play:PointExchange, mate:SkaterBody, aim:Dot, space:number, gap:number, d:number) {
  const depth=mate.x*d;
  // Lead the moving stick into the lane. Do not feed a stationary point
  // man just because his jersey number matches the initial passer.
  const inside=depth>play.depth+.8 || (mate.vx*d>1.25 && aim.x*d>play.depth+1.15);
  return mate.id===play.cutter && inside && depth>13.6 &&
    aim.x*d>15.4 && aim.x*d<22.6 && Math.abs(aim.z)<4.5 && space>1.38 && gap>(play.called?.96:1.16);
}
