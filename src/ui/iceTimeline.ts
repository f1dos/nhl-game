import type { Vector3 } from "three";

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
