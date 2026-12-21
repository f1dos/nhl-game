import type { SkaterBody } from "./spatialMatch";
import { RINK, type Dot } from "./rink";
import { clamp } from "./random";

export interface PointExchange {
  side:number;
  cutter:string;
  wall:string;
  cover:string;
  start:number;
  depth:number;
  pocket:Dot;
  returning?:boolean;
}

// Leave the blue line only after releasing the puck to a real outlet.
// Choose the lane once, so a moving checker can't flip the cut every tick.
export function startExchange(passer:SkaterBody, wing:SkaterBody, partner:SkaterBody,
                              players:SkaterBody[], d:number, time:number):PointExchange|undefined {
  const depth=passer.x*d, side=passer.side;
  if(depth<RINK.blueLine+.4 || depth>18.3 || wing.x*d<12 || wing.x*d>25 ||
     Math.abs(wing.z)<4 || partner.x*d>17.8 || partner.x*d>depth+4.4 ||
     Math.hypot(passer.x-wing.x,passer.z-wing.z)>17.5) return;
  const wall=Math.sign(wing.z);
  let pocket:Dot|undefined,best=1.15;
  for(const z of [-wall*1.35,wall*2.15,-wall*3.4]){
    const x=d*(Math.abs(z)<2?19.9:19.2);
    // Account for the next half-second of the marker's movement.
    let room=4.5;
    for(const b of players) {
      if(b===passer || b===wing || b===partner || b.goalie) continue;
      room=Math.min(room,Math.hypot(x-b.x-b.vx*.48,z-b.z-b.vz*.48));
    }
    const value=room-.09*Math.abs(z-passer.z)-.09*Math.abs(z);
    if(value>best){best=value;pocket={x,z}}
  }
  if(pocket) return {side, cutter:passer.id, wall:wing.id, cover:partner.id, start:time, depth, pocket};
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
  if(play.returning)return !holder;
  // Until the partner has rotated inside, stay above the hash marks.
  const safe=cover.x*d<=15.6 && Math.abs(cover.z)<6.8;
  spots.set(play.cutter,safe?play.pocket:{x:d*Math.min(16.7,play.depth+2.4),z:play.pocket.z*.7});
  if(holder===play.wall && Math.abs(wing.z)>4) {
    // Roll away from the checking shoulder instead of carrying into it.
    const checker=players.find(b=>b.side!==play.side && !b.goalie && Math.hypot(b.x-wing.x,b.z-wing.z)<3.8);
    const step=checker && (checker.x-wing.x)*d>0?-2.45:1.75;
    const width=Math.abs(wing.z)+(checker && Math.abs(checker.z)<Math.abs(wing.z)?1.35:0);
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
    aim.x*d>15.4 && aim.x*d<22.6 && Math.abs(aim.z)<4.5 && space>1.38 && gap>1.16;
}
