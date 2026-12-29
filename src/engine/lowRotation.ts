import {RINK,type Dot} from "./rink";
import type {SkaterBody as Body} from "./spatialMatch";
import {clamp} from "./random";

type Assignment={carrier:string;wing:number;far?:string;high?:string;cover?:string};
type Read={carrier:Body;players:Body[];spots:Map<string,Dot>;dir:number;wing:number;
  unavailable:(p:Body)=>boolean;defender:(id:string)=>boolean;
  occupied?:string;marker?:string;previous?:Assignment};

// Below the dots the low forward can pass out either side of the cage.
// Preserve the high forward for the turnover and keep a defender goal-side.
// All targets are steering intents. Only normal skate physics can reach them.
export function readLowPlay(r:Read):Assignment|undefined{
  const {carrier:c,players,spots,dir:d,wing:w,previous}=r;
  const depth=d*c.x,wall=Math.abs(c.z);
  const load=clamp((depth-20.6)/3.9,0,1)*clamp((wall-2.8)/3.6+(depth-24.8)*.21,0,1);
  if(!load)return;
  const last=previous?.carrier===c.id && previous.wing===w?previous:undefined;
  const free=players.filter(p=>!p.goalie && !p.missingStick && p!==c &&
    spots.has(p.id) && !r.unavailable(p) && p.x*d>9);
  const dist=(b:Body,to:Dot)=>Math.hypot(b.x+b.vx*.22-to.x,b.z+b.vz*.22-to.z);
  function best(pool:Body[],to:Dot,hold?:string){
    let result:Body|undefined,low=14;
    for(const p of pool){
      const cost=dist(p,to)-(hold===p.id?2.45:0);
      if(cost<low){low=cost;result=p}
    }
    return result;
  }
  function steer(b:Body,to:Dot,f:number){
    const t=spots.get(b.id)!;
    const a=load*f;
    spots.set(b.id,{x:t.x+(to.x-t.x)*a,z:t.z+(to.z-t.z)*a});
  }
  const screen=players.find(b=>b.id===r.occupied && b.side===c.side && b!==c);
  // Don't stack two forwards in the same lane when the initial screen
  // is already at the weak post. Give the carrier a cutback instead.
  const posted=screen && screen.z*w<-.55 && Math.abs(screen.z)<4.6 && screen.x*d>=RINK.dotX;
  const behind=clamp((depth-24.5)/2.3,0,1);
  const seam={x:d*(RINK.goalLine-3.85+1.68*behind),z:-w*(2.85-.92*behind)};
  const options=free.filter(b=>b.side===c.side && !r.defender(b.id) && b!==screen);
  const far=posted?undefined:best(options,seam,last?.far);
  if(far)steer(far,seam,.87);
  const curl={x:d*(18.7+1.07*behind),z:w*(2.95+wall*.09)};
  const high=best(options.filter(p=>p!==far),curl,last?.high);
  if(high)steer(high,curl,.77);
  // The weak-side defender holds the inside shoulder and denies a
  // one-timer. The first checker and the primary screen marker stay put.
  const threat=posted?screen:far;
  const guard={x:d*(23.36+.99*behind),z:-w*(1.22+.24*behind)};
  const cover=threat && !(posted && r.marker) ? best(free.filter(b=>
    b.side!==c.side && b.id!==r.marker && r.defender(b.id) && dist(b,c)>2.7),guard,last?.cover):undefined;
  if(cover)steer(cover,guard,.86);
  return {carrier:c.id,wing:w,far:far?.id,high:high?.id,cover:cover?.id};
}
