import {BENCH,RINK} from "../engine/rink";

const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>clamp(x)**2*(3-2*clamp(x));
const move=(a:number,b:number,u:number)=>a+(b-a)*clamp(u);
export const benchStep=.20;
export const vaultTime=1.18;
// Allow for the leading toe on both mirrored skate rigs.
export const railZ=-RINK.boardsZ-.60;
// Arrival and departure use actual metres and elapsed game time. Keep
// momentum at an intermediate waypoint, brake to zero at a seat/queue.
export function exitSpeed(previous:number,remaining:number,limit:number,stop:boolean,dt:number){
  const braking=stop?4.7:6.1;
  const target=Math.min(limit,Math.sqrt(Math.max(0,2*braking*remaining+(stop?0:1.55**2))));
  return previous+Math.max(-braking*dt,Math.min(3.9*dt,target-previous));
}
export function getReady(x:number,z:number,seat:number,side:number,heading:number,called:boolean,meet:boolean,dt:number){
  // Clear the knees of the seated line before walking along the bench.
  // Leave the return lane behind the open door clear for the tired line.
  const gate=BENCH.centerX[side],exit=gate+heading*1.35;
  const station=called?exit:seat;
  const cross=Math.abs(station-x)>.12;
  const end=called||meet||cross?railZ:BENCH.seatZ;
  const lead=ease((z-BENCH.seatZ-.31)/.93);
  const advance=dt*(called?3.7:2.55)*lead;
  const nextX=x+Math.sign(station-x)*Math.min(Math.abs(station-x),advance);
  const nextZ=z+Math.sign(end-z)*Math.min(Math.abs(end-z),dt*(called?3.55:2.45));
  return {x:nextX,z:nextZ};
}
/** A moving destination can otherwise accelerate the replacement
 * beyond the pursuit speed during the last half of the blend. */
export function glideFromRail(prior:{x:number;z:number},next:{x:number;z:number},dt:number) {
  const dx=next.x-prior.x,dz=next.z-prior.z;
  const span=Math.hypot(dx,dz),step=11.15*dt;
  if(span<=step || span===0)return {...next,settled:true};
  return {x:prior.x+dx*step/span,z:prior.z+dz*step/span,settled:false};
}
export function enterIce(t:number,x0:number,z0:number,x:number,z:number,wait:number){
  // The foot nearest the ice comes down first. Follow a continuous arc
  // to the cap, transfer weight onto it, then push onto the ice.
  const progress=clamp((t-wait)/vaultTime);
  const ledge=move(z0,railZ,ease(t/Math.max(.001,wait)));
  const land=wait+vaultTime;
  // Plant and tuck the trailing skate before carrying the hips over
  // the rail. Travel out into the lane as the knees extend.
  const cap=move(ledge,-RINK.boardsZ+.045,ease((progress-.08)/.385));
  const launch=move(cap,BENCH.doorZ,ease((progress-.483)/.432));
  const dist=Math.hypot(x0-x,BENCH.doorZ-z);
  // A target skating away faster than the old catch-up rate could
  // keep extending its own transition indefinitely. Most live swaps
  // land within a stride. Reserve a longer run for a full unit change.
  const duration=.84+Math.min(2.6,Math.max(0,dist-6)*.056);
  const chase=ease((t-land+.117)/duration);
  return {x:move(x0,x,chase),z:move(launch,z,chase),progress,
    done:chase>=1, onRail:t<wait};
}
