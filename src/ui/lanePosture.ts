import type { Dot } from "../engine/rink";

/** The off-puck skater's intent, in rink coordinates. The visual pose
 * never changes a pass, tackle or possession decision. */
export type LaneIntent = { duty:"outlet"|"deny"|"press"; x:number; z:number; weight:number };
type Moving = Dot & {vx:number;vz:number};
const sat=(u:number)=>Math.max(0,Math.min(1,u));
const ramp=(u:number)=>{const a=sat(u);return a*a*(3-2*a)};

export function readLane(body:Moving, carrier:Moving, teammates:Moving[], defending:boolean, outlet:boolean):LaneIntent|undefined{
  const x=carrier.x+.13*carrier.vx, z=carrier.z+.13*carrier.vz;
  const dx=x-body.x, dz=z-body.z, distance=Math.hypot(dx,dz);
  // Give the physical tie-up the last metre. A nearby skater shouldn't
  // shift back to a passing pose until he's actually clear.
  const room=ramp((distance-.95)/1.06);
  if(room===0 || distance>21)return;
  if(!defending){
    if(!outlet || distance<2.1)return;
    const weight=room*ramp((distance-2.1)/2)*ramp((21-distance)/6);
    return {duty:"outlet",x,z,weight};
  }
  if(distance<3.55)return {duty:"press",x,z,weight:room*ramp((3.55-distance)/1.12)};
  // Which passing lane sweeps closest to our skates? Project the
  // runner and recipient forward together, so a moving seam doesn't
  // produce a late sweep towards the passer's old position.
  let best=.085, read:LaneIntent|undefined;
  const feetX=body.x+.13*body.vx, feetZ=body.z+.13*body.vz;
  for(const runner of teammates){
    if(runner===carrier)continue;
    const lineX=runner.x+.32*runner.vx-x,lineZ=runner.z+.32*runner.vz-z;
    const lengthSq=lineX*lineX+lineZ*lineZ;
    if(lengthSq<10 || lengthSq>26*26)continue;
    const t=((feetX-x)*lineX+(feetZ-z)*lineZ)/lengthSq;
    if(t<.11 || t>.99)continue;
    const acrossX=x+t*lineX-feetX,acrossZ=z+t*lineZ-feetZ;
    const separation=Math.hypot(acrossX,acrossZ);
    const weight=ramp((2.3-separation)/1.53)*ramp((distance-3.55)/1.55);
    if(weight<=best)continue;
    best=weight;
    // Keep a little reach upstream, even when straddling the lane.
    read={duty:"deny",x:body.x+acrossX+.82*dx/distance,z:body.z+acrossZ+.82*dz/distance,weight};
  }
  return read;
}

/** Blend an instruction in the skater's mirrored grip frame. Do not
 * snap the top hand to the new lane when possession changes sides. */
export class LanePosture {
  weight=0;
  side=0;
  reach=0;
  offer=0;
  reset(){this.weight=this.side=this.reach=this.offer=0;}
  advance(read:LaneIntent|undefined, feet:Dot, yaw:number,hand:number,dt:number){
    const phi=read?Math.atan2(read.x-feet.x,read.z-feet.z)-yaw:0;
    const side=hand*Math.sin(phi);
    const weight=(read?.weight??0)*ramp((Math.cos(phi)+.23)/.78);
    const rate=1-Math.exp(-dt*(weight>this.weight?10:14));
    this.weight+=rate*(weight-this.weight);
    this.side+=rate*(weight*side-this.side);
    this.reach+=rate*(weight*(read?.duty==="press"?1:read?.duty==="deny"?.83:.44)-this.reach);
    this.offer+=rate*((read?.duty==="outlet"?weight:0)-this.offer);
  }
}
