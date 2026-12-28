import type {StickPlay} from "../engine/bladeCarry";
import type {SpatialFrame} from "../engine/spatialMatch";

type Point={x:number;z:number};
const smooth=(t:number)=>{
  const u=Math.min(1,Math.max(0,t));
  return u*u*(3-2*u);
};

// Keep a long incoming pass independent. Once it crosses the last
// forearm's length, cushion it on the rim instead of jumping to the
// end-of-tick carry pocket. Only the blade target is adjusted.
export function receivePocket(x:number,z:number,disc:Point){
  const dx=disc.x-x,dz=disc.z-z;
  const distance=Math.hypot(dx,dz);
  const close=1-smooth((distance-.24)/.16);
  const yieldToPuck=close*Math.max(0,1-.048/Math.max(.001,distance));
  return {x:x+dx*yieldToPuck,z:z+dz*yieldToPuck,lift:0,ready:distance<.315};
}

// A push pass sweeps from the heel through the puck. After separation
// only the hands follow the outgoing lane, with a much shorter reach.
// Sample at display time, independently of wall FPS, pause and slow motion.
export function samplePass(pass:NonNullable<SpatialFrame["passPlay"]>,progress:number,
  puck:Point,skater:Point & {vx:number;vz:number}){
  const age=pass.age-.1*(1-progress);
  if(age<-.26 || age>=.2)return;
  const speed=Math.hypot(pass.vx,pass.vz);
  if(speed<.1)return;
  const x=pass.vx/speed,z=pass.vz/speed;
  const wind=smooth((age+.245)/.145)*(1-smooth((age+.10)/.1));
  const drive=smooth((age+.11)/.17)*(1-smooth((age-.06)/.14));
  const phase={age,x,z,wind,drive};
  const rim=.047; // puck radius plus the thickness to the blade centreline
  if(age<=0){
    // Compact touch passes use a short draw. On a cross-ice feed load
    // the blade behind the heel before driving through the passing lane.
    const behind=rim+(.108+.097*smooth((speed-5)/8))*wind;
    return {phase,blade:{x:puck.x-x*behind,z:puck.z-z*behind,lift:0}};
  }
  // Release from the same spot even if the receiver has already tipped
  // the pass. Carry some skating momentum, never chase the live disc.
  const seconds=Math.min(age,.145);
  const reach=seconds*(1-seconds/.29);
  const push=Math.min(7.6,speed*.62)*reach-rim;
  return {phase,blade:{
    x:skater.x+pass.dx+x*push-skater.vx*reach*.52,
    z:skater.z+pass.dz+z*push-skater.vz*reach*.52,
    lift:.074*smooth(age/.135)}};
}

// Shortest distance to the finite edge, not its midpoint. The hand can
// close an excessive miss, while the independent inertia of the disc
// determines the daylight during recovery. Never correct a loose puck.
export function bladeReach(heel:Point,toe:Point,disc:Point & {impact:number},target:Point & {lift:number}){
  const x=toe.x-heel.x,z=toe.z-heel.z;
  const u=Math.max(0,Math.min(1,((disc.x-heel.x)*x+(disc.z-heel.z)*z)/Math.max(1e-8,x*x+z*z)));
  const dx=disc.x-heel.x-u*x,dz=disc.z-heel.z-u*z;
  const gap=Math.hypot(dx,dz);
  if(gap>.41)return;
  const stroke=Math.hypot(target.x-disc.x,target.z-disc.z);
  // Leave room for a high crossover, less for a short flat dribble.
  // Between taps the physical blade can be several puck widths behind
  // the coasting disc. Respect that stroke instead of towing the heel
  // after the puck every time the two paths diverge.
  const coast=Math.max(Math.min(.040,.012+.56*Math.max(0,stroke-.043)+.31*target.lift),
    Math.min(.32,stroke-.058));
  const reach=.046+(1-disc.impact)*coast;
  // A low blade should also meet the outside of the disc rather than run
  // through its centre. Ease the normal through zero on a side change.
  const inside=.043*disc.impact-gap;
  if(inside>.001 && target.lift<.015 && gap>.001){
    const k=-inside/Math.max(.011,gap);
    return {x:dx*k,z:dz*k};
  }
  if(gap<=reach+.002)return;
  const k=Math.min(.205,gap-reach)/gap;
  return {x:dx*k,z:dz*k};
}

// Playback reads the same world-space substeps that decided possession.
// The puck track only supplies the small timebase correction at a late tick.
// This code knows nothing about the rendered player's skeleton or blade.
export function sampleCarry(play:StickPlay,u:number,track:{x:number;z:number}){
  const a=play.path;
  const last=a.length-5;
  const t=u*(last/5);
  const i=Math.min(Math.floor(t)*5,last-5);
  const f=t-i/5;
  const read=(k:number)=>a[i+k]+(a[i+5+k]-a[i+k])*f;
  const dx=track.x-(a[0]+u*(a[last]-a[0]));
  const dz=track.z-(a[1]+u*(a[last+1]-a[1]));
  return {x:read(0)+dx,z:read(1)+dz,y:.018,
    blade:{x:read(2)+dx,z:read(3)+dz,lift:read(4)}};
}
