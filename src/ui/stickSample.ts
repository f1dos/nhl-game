import type {StickPlay} from "../engine/bladeCarry";
import type {SpatialFrame} from "../engine/spatialMatch";

type Point={x:number;z:number};
const smooth=(t:number)=>{
  const u=Math.min(1,Math.max(0,t));
  return u*u*(3-2*u);
};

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
    const behind=rim+.113*wind;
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
