import type {SpatialFrame} from "./spatialMatch";
import {RINK,type Dot} from "./rink";
import {clamp} from "./random";

export interface LaneView{
  rail:number;
  rake:number;
  traffic:number;
  leadX:number;
  leadZ:number;
  threat:number;
  relay?:Dot;
}

function cover(f:SpatialFrame, aim:Dot, eyeX:number, eyeZ:number,keeper=false){
  let cost=0;
  for(const a of f.bodies){
    if(keeper && a.goalie)continue;
    const dx=a.x-aim.x,dz=a.z-aim.z;
    const along=dx*eyeX+dz*eyeZ;
    if(along<=.03||along>4.65)continue;
    const radius=(a.goalie?.66:.43)+.038*along;
    const across=Math.abs(dx*eyeZ-dz*eyeX);
    if(across>=radius)continue;
    const obstruct=1-across/radius;
    cost+=obstruct*obstruct*(1-.79*along/4.65);
  }
  return cost;
}

/** Score the camera against both the puck and the goalie's chest, on
 * buffered samples only. Keep the winning bench side for the entire cut. */
export function chooseLane(samples:SpatialFrame[],end:number){
  const side=end||Math.sign(samples[0].puck.x)||1;
  let best=Infinity,rail=1,rake=.27;
  for(const sign of [-1,1])for(const offset of [.08,.32,.61,-.23]){
    const x=-side*offset,z=sign*Math.sqrt(1-offset*offset);
    let cost=0;
    for(const f of samples){
      if(f.stoppage)break;
      const p=f.puck, distance=Math.hypot(p.x-side*RINK.goalLine,p.z);
      const keeper=f.bodies.find(b=>b.goalie && b.x*side>0);
      const goalWeight=clamp((14-distance)/10,0,1);
      const blocked=cover(f,p,x,z);
      cost+=(.8+goalWeight)*blocked+
        (keeper?goalWeight*cover(f,keeper,x,z,true):0);
      // Avoid looking through the near glass or through the back of the net.
      cost+=.14*Math.max(0,p.z*sign-4.9)+.054*Math.abs(offset-.30);
      if(offset<0)cost+=.18*goalWeight;
    }
    if(cost<best){best=cost;rail=sign;rake=offset}
  }
  return {rail,rake};
}

export function readLane(f:SpatialFrame,future:SpatialFrame[],end:number,angle:{rail:number;rake:number}):LaneView{
  const side=end || Math.sign(f.puck.x)||1;
  const x=-side*angle.rake,z=angle.rail*Math.sqrt(1-angle.rake**2);
  let threat=0,traffic=0, leadX=0,leadZ=0;
  let relay:Dot|undefined, longest=3.25;
  let flight=false;
  for(let i=0;i<future.length;i++){
    const a=future[i];
    const p=a.puck;
    // Buffer real travel, not the intended recipient. A broken-up pass
    // should never pan toward a winger who never receives the puck.
    flight ||= !!a.passTarget || a.cues.some(c=>c.kind==="shot" || c.kind==="pass" || c.kind==="save");
    if(flight && i>0 && (!a.stoppage || a.stoppage.phase==="whistle" || a.stoppage.kind==="goal")){
      const dx=p.x-f.puck.x,dz=p.z-f.puck.z;
      const travel=Math.hypot(dx,dz);
      if(travel>longest){
        const scale=Math.min(1,13.4/travel);
        relay={x:dx*scale,z:dz*scale};
        longest=travel;
      }
    }
    if(a.stoppage || (flight && i>0 && a.carrierId && a.carrierId!==f.carrierId))break;
    const depth=side*p.x;
    const inZone=clamp((depth-10)/11,0,1);
    const shot=a.cues.some(c=>c.kind==="shot"||c.kind==="tip"||c.kind==="save");
    if(end)threat=Math.max(threat,inZone*(1-.045*i),shot?1:0);
    const net=a.bodies.find(b=>b.goalie && b.x*side>0);
    const obscured=net?inZone*cover(a,net,x,z,true):0;
    const density=a.bodies.reduce((n,b)=>n+(!b.goalie?Math.max(0,1-Math.hypot(b.x-p.x,b.z-p.z)/4.3):0),0);
    traffic=Math.max(traffic,clamp(Math.max(cover(a,p,x,z),obscured)*1.45+Math.max(0,density-1.6)*.27,0,1)*(1-.064*i));
    if(i===2){
      const dx=p.x-f.puck.x,dz=p.z-f.puck.z;
      const s=Math.min(.71,1.58/Math.max(.1,Math.hypot(dx,dz)));
      leadX=dx*s;leadZ=dz*s;
    }
  }
  return {...angle,traffic,leadX,leadZ,threat,relay};
}
