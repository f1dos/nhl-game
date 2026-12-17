import type { SkaterBody } from "./spatialMatch";
import type { InsideDuel } from "./insideBattle";
import { boardEdge, insideRink, RINK, type Dot } from "./rink";
import { closestOnPath, netContact } from "./goalGeometry";
import { clamp } from "./random";

export interface WallRead {
  carrier:string;
  outlet:string;
  guard?:string;
  pocket:Dot;
  shade?:Dot;
  load:number;
}
const distance=(a:Dot,b:Dot)=>Math.hypot(a.x-b.x,a.z-b.z);
const projected=(skater:SkaterBody)=>({x:skater.x+.27*skater.vx,z:skater.z+.27*skater.vz});
const inSlot=(b:Dot)=>Math.abs(b.x)>19 && Math.abs(b.z)<4.4;

/** The third player stays off the wall. Offer a reverse or a chip ahead,
 * without pulling a slot defender into the scrum. A single checking forward
 * follows the passing option from the inside. All targets are steering
 * points, never forced changes of position or ownership. */
export function wallRead(pair:InsideDuel,carrier:SkaterBody,players:SkaterBody[],dir:number,
    protectedIds:Set<string>,isD:(b:SkaterBody)=>boolean,last?:WallRead):WallRead|undefined {
  if(pair.zone!=="boards" || pair.outside!==carrier.id || pair.age<.095 || pair.lean<.07)return;
  const edge=boardEdge(carrier.x,carrier.z);
  if(edge.distance>1.82)return;
  const ready=players.filter(b=>!b.goalie && !protectedIds.has(b.id) &&
    b.id!==pair.inside && b!==carrier && !inSlot(b));
  const options=ready.filter(b=>b.side===carrier.side && distance(b,carrier)<12.5 &&
    (!isD(b) || dir*carrier.x< -10));
  if(!options.length)return;
  const rivals=players.filter(b=>b.side!==carrier.side && !b.goalie);
  let best=Infinity,choice:WallRead|undefined;
  const load=clamp((pair.age-.04)/.28,0,1)*clamp(pair.lean*1.6,.25,1);
  for(const sign of [-1,1]){
    const along=sign*3.48;
    const pocket=insideRink(carrier.x-edge.nz*along-edge.nx*1.33,
      carrier.z+edge.nx*along-edge.nz*1.33,1.12);
    if((dir*carrier.x<RINK.blueLine && dir*pocket.x>RINK.blueLine-.48) ||
       (dir*carrier.x>=RINK.blueLine && dir*pocket.x<RINK.blueLine+.28) ||
       inSlot(pocket) || netContact(carrier,pocket))continue;
    let room=4,seam=2;
    for(const b of rivals){
      const o=projected(b);
      room=Math.min(room,distance(o,pocket));
      if(b.id!==pair.inside)seam=Math.min(seam,closestOnPath(carrier,pocket,o).gap);
    }
    if(room<1.16 || seam<.57)continue;
    for(const mate of options){
      const p=projected(mate);
      if(netContact(mate,pocket) || closestOnPath(mate,pocket,carrier).gap<1.08)continue;
      const keep=last?.carrier===carrier.id && last.outlet===mate.id && distance(last.pocket,pocket)<2.2;
      const cost=distance(p,pocket)-.68*room-.51*seam-(keep?2.45:0)
        -.18*dir*(pocket.x-carrier.x)+(isD(mate)?1.7:0);
      if(cost>=best)continue;
      best=cost;choice={carrier:carrier.id,outlet:mate.id,pocket,load};
    }
  }
  if(!choice)return;
  const p=choice.pocket,dx=dir*RINK.goalLine-p.x,dz=-p.z;
  const f=1.86/Math.max(1,Math.hypot(dx,dz));
  const shade=insideRink(p.x+dx*f,p.z+dz*f,1);
  best=8.5;
  for(const b of ready){
    if(b.side===carrier.side || isD(b) || netContact(b,shade))continue;
    const score=distance(projected(b),shade)-(last?.guard===b.id?1.88:0);
    if(score>=best)continue;
    choice.guard=b.id;choice.shade=shade;best=score;
  }
  return choice;
}

export function steerWall(spots:Map<string,Dot>,read:WallRead){
  const steer=(id:string,target:Dot,amount:number)=>{
    const lane=spots.get(id);
    if(!lane)return;
    const w=amount*read.load;
    spots.set(id,insideRink(lane.x+(target.x-lane.x)*w,lane.z+(target.z-lane.z)*w,.78));
  };
  steer(read.outlet,read.pocket,1);
  if(read.guard && read.shade)steer(read.guard,read.shade,.93);
}
