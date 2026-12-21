import type { SkaterBody } from "./spatialMatch";
import { RINK, type Dot } from "./rink";

export interface LaneBlock {
  shooter:string;
  age:number;
  bearing:number;
  side:number;
  depth:number;
  previous?:number;
  weight:number;
  release?:number;
}

const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const ease=(v:number)=>clamp(v)**2*(3-2*clamp(v));

/** A single low defender can plant during a wind-up. He can read where
 * the shooter is, not the chosen corner or the outcome of the shot.
 * The knee and bearing are committed for the duration of the slide. */
export function prepareBlock(
  players:readonly SkaterBody[], shooter:SkaterBody, origin:Dot, dir:number,
  unavailable:(b:SkaterBody)=>boolean, skill:(id:string)=>number
){
  const dx=RINK.goalLine*dir-origin.x,dz=-origin.z;
  const length=Math.hypot(dx,dz);
  if(dx*dir<1.6 || length>19.6)return;
  const x=dx/length,z=dz/length;
  let winner:SkaterBody|undefined, best=Infinity, side=1,depth=0;
  for(const b of players){
    if(b.goalie || b.side===shooter.side || unavailable(b))continue;
    const px=b.x-origin.x,pz=b.z-origin.z;
    const along=x*px+z*pz;
    if(along<.95 || along>length-1.42 || along>9.6)continue;
    const across=px*z-pz*x;
    const lateral=b.vx*z-b.vz*x;
    const forward=b.vx*x+b.vz*z;
    const speed=Math.hypot(lateral,forward);
    if(speed>6.8 || Math.abs(across)>1.35)continue;
    const ability=clamp((skill(b.id)-52)/42);
    const gap=across+lateral*Math.min(.18,.085+along/40);
    if(Math.abs(gap)>.66+.34*ability)continue;
    const score=Math.abs(gap)+.094*speed+.045*along-.33*ability;
    if(score>=best)continue;
    best=score;winner=b;
    side=Math.sign(gap || lateral || origin.z || 1);
    // Fast trailers use a standing stick check. A balanced defender can
    // bring the inside knee down, keeping the other blade planted.
    depth=(1-ease((speed-2.6)/3.6))*(.74+.26*ability);
  }
  if(!winner)return;
  const bearing=Math.atan2(origin.x-winner.x,origin.z-winner.z);
  return {player:winner,read:{shooter:shooter.id,age:0,bearing,side,depth,weight:0}};
}

export function advanceBlock(read:LaneBlock,loading:boolean,dt:number):LaneBlock|undefined{
  const age=read.age+dt;
  const release=read.release??(loading&&age<.55?undefined:age);
  const elapsed=release===undefined?0:age-release;
  if(elapsed>=.66)return;
  const weight=ease(age/.29)*(1-ease((elapsed-.19)/.47));
  return {...read,age,release,weight,previous:read.weight};
}

/** The stick is in front of the outside skate, laid toward the seam.
 * Return an offset in rink space shared by contact and presentation. */
export function blockReach(brace:LaneBlock){
  const x=Math.sin(brace.bearing),z=Math.cos(brace.bearing);
  const out=.55*brace.side,forward=.79+.11*brace.depth;
  return {x:x*forward+z*out,z:z*forward-x*out};
}
