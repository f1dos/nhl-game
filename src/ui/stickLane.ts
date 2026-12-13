import {boardEdge,RINK} from "../engine/rink";

/** When the puck is elsewhere, open the chest towards the available
 * tangent before reaching the boards. The head can still track the play.
 * A skater stopping beside the kick plate must turn *away* from it. */
export function railFacing(x:number,z:number,vx:number,vz:number,facing:number,wanted:number){
  if(Math.abs(x)<RINK.boardsX-RINK.cornerRadius && Math.abs(z)<RINK.boardsZ-3.4)return;
  const edge=boardEdge(x,z);
  const approach=Math.max(0,edge.nx*vx+edge.nz*vz);
  const room=edge.distance-Math.min(1.05,.17*approach);
  if(room>=2.27)return;
  const t=Math.min(1,(2.27-room)/1.3);
  const normal=Math.atan2(edge.nx,edge.nz);
  const delta=Math.atan2(Math.sin(wanted-normal),Math.cos(wanted-normal));
  const tangent=Math.sin(facing-normal);
  const lane=vx*edge.nz-vz*edge.nx;
  const side=Math.sign(Math.abs(tangent)>.13?tangent:Math.abs(lane)>.8?lane:delta)||1;
  const limit=1.84*t*t*(3-2*t);
  let angle=Math.abs(delta)<limit ? normal+side*limit : wanted;
  // When the far tangent becomes available, lead the turn through
  // open ice instead of pulling the shaft across the wall.
  if(side*delta<=-limit && Math.cos(facing-normal)>-.28 && room<1.78)
    angle=normal+Math.sign(tangent||side)*Math.PI;
  return {angle,stop:side};
}

// A one-handed celebration uses the outside half of the puck carrier's
// range. Rotate the query a quarter turn so the grip can trail behind
// the skater, clear of the legs inside the group, for either stick side.
export function celebrationLane(aim:number,previous:number|undefined,reach:number,nearby:LaneBody[],wall:LaneBody|undefined,dt:number){
  const turn=Math.PI*.5;
  const rotate=(b:LaneBody)=>({x:b.z,z:-b.x,r:b.r});
  const from=previous??aim;
  const open=clearLane(aim+turn,from+turn,reach,nearby.map(rotate),wall&&rotate(wall),.79)-turn;
  const delta=open-from,limit=4.8*dt;
  return from+Math.max(-limit,Math.min(limit,delta*(1-Math.exp(-14*dt))));
}

// All dimensions in the unmirrored skater frame. Minimise collisions with
// every pad and the kick plate at once, not in roster iteration order.
export type LaneBody={x:number;z:number;r:number};
export function clearLane(aim:number,previous:number,reach:number,bodies:LaneBody[],wall?:LaneBody,forehand=2.05){
  aim=Math.min(aim,forehand);
  if(!bodies.length&&!wall)return aim;
  function cost(a:number){
    const x=Math.sin(a),z=Math.cos(a);
    let loss=.38*(a-aim)**2+.22*(a-previous)**2;
    if(wall)loss+=95*Math.max(0,reach*(x*wall.x+z*wall.z)-wall.r)**2;
    for(const b of bodies){
      const t=Math.max(0,Math.min(reach,x*b.x+z*b.z));
      const d=Math.hypot(b.x-x*t,b.z-z*t);
      loss+=90*Math.max(0,b.r-d)**2;
      // Do not change sides by sweeping the stick through a nearby leg.
      const across=b.x*z-b.z*x;
      if(t>0 && t<reach && across*(b.x*Math.cos(previous)-b.z*Math.sin(previous))<0)
        loss+=.46*Math.min(1,Math.abs(a-previous)*2);
    }
    return loss;
  }
  let angle=aim,best=cost(aim);
  if(best<.0005)return aim;
  const consider=(a:number)=>{
    if(a< -1.32||a>forehand)return;
    const c=cost(a);
    if(c<best){best=c;angle=a}
  };
  consider(previous);
  for(let i=-13;i<=20;i++)consider(i*.1);
  const mid=angle;
  for(let i=-4;i<=4;i++)consider(mid+i*.02);
  return angle;
}
