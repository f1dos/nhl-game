import type { Vector3 } from "three";

// For a single-tick flight the first half of the update ends at contact.
// The incoming track has already advanced by t. Only advance the remaining
// distance, then let the blade follow through independently of the flight.
export function quickRelease(t:number,track:{x:number;z:number;y:number},point:{x:number;z:number;y:number}){
  const u=Math.min(1,2*t);
  const k=t>=.5?1:t/(1-t);
  return {progress:u+Math.max(0,t-.5),disc:{
    x:track.x+k*(point.x-track.x),y:track.y+k*(point.y-track.y),z:track.z+k*(point.z-track.z),
  }};
}

// A half-tick launch is already 50 ms into the follow-through at
// the next publication. Decay that lead over two ticks without running
// the strike backwards or changing the body's skating clock.
export function followThrough(ticks:number,progress:number){
  const t=ticks-1+progress;
  if(ticks<1 || t>=2)return progress;
  const u=t*.5;
  return progress+.5*(1-u*u*(3-2*u));
}

// A substitution changes a roster slot immediately, but the outgoing
// skater is still crossing the ice. Keep his animated figure (including
// both wrists, the shaft and the skating phase) until he leaves the rink.
// Only the hidden duplicate at his seat is safe to rebind to the new man.
export function changeSkaterRigs<R extends { root: { visible: boolean; userData: {playerId?:string} } }>(
  actors: {rig:R;slot:number;side:number}[],
  lines: readonly (readonly {id:string}[])[],
  seats: ReadonlyMap<string,{rig:R;side:number}>,
  onChange:(id:string,spare:R)=>void,
) {
  for(const a of actors){
    if(a.slot===6 || !a.rig.root.visible)continue;
    const id=a.rig.root.userData.playerId;
    if(!id || lines[a.side][a.slot]?.id===id)continue;
    const next=lines[a.side].findIndex(b=>b.id===id);
    if(next>=0)continue;
    const member=seats.get(id);
    if(!member || member.side!==a.side || member.rig.root.visible)continue;
    const spare=member.rig;
    member.rig=a.rig;
    a.rig=spare;
    delete spare.root.userData.playerId;
    onChange(id,spare);
  }
  // With a penalty or a double change, the remaining skaters may move
  // slots. A player already skating should not receive a fresh pose.
  for(const a of actors){
    if(a.slot===6)continue;
    const id=lines[a.side][a.slot]?.id;
    if(!id || a.rig.root.userData.playerId===id && a.rig.root.visible)continue;
    const keep=actors.find(b=>b.slot!==6 && b.side===a.side &&
      b.rig.root.visible && b.rig.root.userData.playerId===id);
    if(keep)[a.rig,keep.rig]=[keep.rig,a.rig];
  }
}

/** Presentation time has no relationship to time spent in the tactics window.
 * Use one monotonic clock for skates, blade samples, puck flights and the lens.
 * The first render of a cut is also the first sample, even after tab suspension. */
export class IceTimeline {
  private last?: number;
  private active = false;
  private position = 0;
  advance(wallMs:number, playing:boolean, cut=false) {
    const interval=this.last===undefined ? 0 : Math.max(0,wallMs-this.last);
    const delta=playing && this.active && !cut ? Math.min(interval,125) : 0;
    this.last=wallMs;
    this.active=playing;
    this.position+=delta;
    return this.position;
  }
}

// With no pre-buffered catch (continuous play, cut-in or older replay)
// lead the stick to the near edge of the receiver's reach. Use relative
// velocity. Never aim at a pass that has already gone behind him.
export function passPocket(body:{x:number;z:number;vx:number;vz:number},
   puck:{x:number;z:number}, feed:{vx:number;vz:number}){
  const x=puck.x-body.x,z=puck.z-body.z;
  const vx=feed.vx-body.vx,vz=feed.vz-body.vz;
  const v2=vx*vx+vz*vz, inward=-(x*vx+z*vz);
  if(inward<=0 || v2<1)return;
  const gap2=x*x+z*z;
  const miss2=Math.max(0,gap2-inward*inward/v2);
  if(miss2>1.3**2)return;
  const eta=Math.max(0,inward-Math.sqrt(Math.max(0,(.72*.72-miss2)*v2)))/v2;
  if(eta>.38)return;
  return {dx:x+vx*eta,dz:z+vz*eta};
}

// Preparing for a check and actually being pinned are different poses.
// A receiver should have time to catch a pass before tucking the stick.
export function padLoad(force:number,ticksUntil:number,receiver:boolean) {
  const x=Math.min(1,Math.max(0,(4-ticksUntil)/(receiver?3:2.5)));
  return Math.min(1.15,Math.max(0,force))*x*x*(3-2*x);
}

// The simulator retains a short cue history so a skipped render can't
// swallow an event. A one-tick pose (e.g. wrist release) must not be held
// for the entire history. Pre-cut film has its own synthetic tick numbers.
export function poseCues<T extends {tick?:number}>(cues:readonly T[],tick:number,film:boolean){
  if(film || !cues.length || cues[0].tick===undefined || cues[0].tick===tick)return cues;
  return cues.filter(c=>c.tick===tick || c.tick===undefined);
}

/** A tied draw already reports ice height, a clean win reports handoff
 * height. Both follow the same fall and must discard the official's old
 * hand track, regardless of which team won possession. */
export function landsAtDot(cues:readonly {kind:string}[],stopped:boolean){
  return !stopped && cues.some(c=>c.kind==="faceoff");
}

/** A save/goal update can arrive a render frame earlier than the end of
 * the projected flight. Use the outstanding few milliseconds to finish
 * the actual contact point, then follow the glove, net or rebound.
 * The fastest authored shot is 34 m/s. Only correct publication jitter,
 * never bridge a cut, grab the puck with a stick or change a game event. */
export class FlightFinish {
  private pending?:Vector3;
  reset(){this.pending=undefined}
  step(prior:Vector3,target:Vector3,seconds:number,contact:boolean){
    const allowance=36*seconds;
    const goal=this.pending??target;
    const length=prior.distanceTo(goal);
    if(length<=allowance || length<.001){
      if(this.pending)target.copy(this.pending);
      this.pending=undefined;
      return;
    }
    if(!this.pending && contact)this.pending=target.clone();
    if(seconds>0)target.lerpVectors(prior,goal,allowance/length);
    else target.copy(prior);
  }
}

/** Face-offs are timed by the simulation. The official does not release
 * until gravity can cover the distance from his actual glove to the ice.
 * Positive y is up. A 100 ms sample must not mean a 35 cm staircase. */
export function drawFall(handHeight:number, remaining:number) {
  const fall=Math.sqrt(2*Math.max(.003, handHeight-.018)/9.81);
  const fraction=Math.max(0,Math.min(1,1-remaining/fall));
  return {fraction,height:handHeight+(.018-handHeight)*fraction*fraction};
}


/** Inertial motion of the disc axis, independent of the logo's spin. */
export class DiscTilt {
  angle=0;
  rate=0;
  phase=0;
  private height=.018;
  private descent=0;
  reset(y=.018){
    this.height=y;
    this.angle=this.rate=this.phase=this.descent=0;
  }
  advance(y:number,spin:number,dt:number){
    if(!(dt>0))return;
    if(dt>.12 || Math.abs(y-this.height)>.6){this.reset(y);return}
    const air=Math.min(1,Math.max(0,(y-.023)/.27));
    const fall=(this.height-y)/dt;
    // A flat pass stays flat. A falling disc rocks on its rim, then
    // settles. Fast axial spin stabilises the flight but not the landing.
    if(this.height>.026 && y<=.026){
      this.rate-=Math.min(5,.91*Math.max(this.descent,fall));
    }
    this.descent=fall;
    this.height=y;
    const target=air*.31/(1+Math.abs(spin)*.008);
    const ice=y<=.026;
    this.phase+=dt*(ice?11:5+Math.min(10,Math.abs(spin)*.09));
    for(let t=dt;t>0;t-=1/120){
      const h=Math.min(t,1/120);
      this.rate+=((target-this.angle)*(ice?810:240)-(ice?24:16)*this.rate)*h;
      this.angle=Math.max(-.24,Math.min(.38,this.angle+h*this.rate));
    }
  }
  get floor(){
    return .0127*Math.cos(this.angle)+.0381*Math.abs(Math.sin(this.angle));
  }
}

/** Integrate one uninterrupted release per shot. A new simulation update
 * must not restart the curve: ticks are nominally 100 ms while renders
 * can straddle the boundary by a whole refresh. Catch up gradually after
 * a missed frame and never show the outcome before its authoritative cue. */
export class ShotClock {
  private last=0;
  private position=0;
  start(now:number) {
    this.position=0;
    this.last=now;
  }
  progress(now:number,ticks:number,length:number,speed:number,goal:boolean) {
    const dt=Math.max(0,now-this.last)*speed*.01;
    this.last=now;
    const step=this.position+dt;
    // Ignore up to one refresh of early delivery at 60 Hz.
    const behind=Math.max(0,ticks-step-.19);
    const catchUp=Math.min(dt*.22,behind);
    this.position=Math.max(this.position,Math.min(ticks+1,step+catchUp));
    return Math.min(goal?.997:1,this.position/Math.max(1,length));
  }
}
